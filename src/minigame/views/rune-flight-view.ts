/**
 * 天干飞行动效视图（Layer 3）：中央天干符文的入场浮空、飞向目标五行节点与命中波纹。
 *
 * 三个阶段由独立的补间管线驱动，时钟由调用方每帧传入 `update(dt)`（秒）：
 * 1. 入场：`playEntrance()` 让符文在屏幕中央浮空降临（阳用金乌日冕、阴用玄阴幽光）；
 * 2. 飞行：`flyTo()` 从当前符文位置沿轨迹飞向目标槽位（阳走刚健流星弧线、阴走灵蛇蜿蜒曲线）；
 * 3. 命中：抵达时触发波纹扩散并让符文被吸收，**整段动效结束后**才回调 `onComplete`，
 *    调用方据此把回合控制权交回（`isAnimating` 为 false）。
 *
 * 目标坐标的唯一来源是 `BoardView.getSlot(player, element, polarity)` 的投影（不在这里重算法盘几何），
 * `player` 决定落点在内环（己方盘）还是外环（对方盘）；
 * 因此本视图与 `BoardView` 必须挂在同一父节点下、且两者之间没有额外位移。
 * 数据流与投影契约见 `docs/LLD.md` §4，模块职责见 `docs/HLD.md` §2 Layer 3。
 */

import { ActionType, PlayerId, Polarity, TianGanInfo, WuXing } from '../../core/types/domain.js';
import { isAttackAction } from '../action-semantics.js';
import {
  drawActionAura,
  drawCharacterSoftAura,
  drawCrescentWave,
  drawDissipateOverload,
  drawPalmBurstRing,
  drawShieldShatter,
  lerpHexColor,
} from '../action-effects.js';
import { BoardView, BoardSlotView } from './board-view.js';
import { drawCenterTianGanRune, WUXING_PALETTE } from '../pixel-art.js';
import { Container } from '../scene/container.js';
import { Node } from '../scene/node.js';
import { EASINGS, Tween, TweenSequence } from '../scene/tween.js';

/** 动效阶段：未开始 / 入场 / 待机浮空 / 飞行 / 命中波纹 / 已被吸收。 */
export type RuneFlightPhase = 'hidden' | 'entering' | 'ready' | 'flying' | 'impact' | 'absorbed';

/** 入场光晕样式：阳为金乌日冕，阴为玄阴幽光。 */
export type RuneHaloStyle = 'corona' | 'moonlight';

export interface RuneFlightViewOptions {
  /** 五行法盘视图：目标槽位坐标的唯一来源。 */
  readonly board: BoardView;
  /** 入场与飞行的起点（父坐标系），通常是屏幕中心；默认 (0, 0)。 */
  readonly centerX?: number;
  readonly centerY?: number;
  /** 入场动效时长（秒），默认 0.8。 */
  readonly entranceDuration?: number;
  /** 符文飞行动效时长（秒），默认 0.55。 */
  readonly flightDuration?: number;
  /** 命中波纹时长（秒），默认 0.35。 */
  readonly impactDuration?: number;
}

/** 入场播放选项。 */
export interface PlayEntranceOptions {
  /** 入场播放完成回调。 */
  readonly onComplete?: () => void;
  /** 抽签归属方（P1 己方内环 / P2 对方外环）。 */
  readonly owner?: PlayerId;
  /** 自定义入场时长（秒），缺省时使用实例的 entranceDuration。 */
  readonly duration?: number;
}

const DEFAULT_ENTRANCE_DURATION = 0.8;
const DEFAULT_FLIGHT_DURATION = 0.55;
const DEFAULT_IMPACT_DURATION = 0.44;

/** 每秒钟折算的动画帧计数：复用 `pixel-art` 的帧驱动绘制例程（其呼吸/旋转按 60fps 调参）。 */
const TICK_RATE = 60;

/** 阳：流星弧线的最大法向偏移（像素）。 */
const METEOR_ARC = 34;
/** 阴：灵蛇曲线的摆动幅度（像素）与摆幅次数（整数保证首尾都落在直线上）。 */
const SERPENTINE_AMPLITUDE = 16;
const SERPENTINE_WAVES = 3;

/** 命中波纹的最大半径（像素）。 */
const IMPACT_MAX_RADIUS = 46;

export class RuneFlightView extends Container {
  private readonly board: BoardView;
  private centerX: number;
  private centerY: number;
  private readonly entranceDuration: number;
  private readonly flightDuration: number;
  private readonly impactDuration: number;

  private readonly vortex: QiVortexNode;
  private readonly centerRune: CenterRuneNode;
  private readonly rune: RuneNode;
  private readonly ripple: ImpactNode;
  /** 入场补间写入的进度（0~1），符文透明度与缩放是它的纯投影。 */
  private readonly entranceState = { progress: 0 };
  /** 飞行补间写入的进度（0~1），符文位置是它的纯投影。 */
  private readonly flightState = { progress: 0 };
  /** 波纹补间写入的进度（0~1），扩散半径与符文吸收是它的纯投影。 */
  private readonly impactState = { progress: 0 };

  private _phase: RuneFlightPhase = 'hidden';
  private _tianGan: TianGanInfo | null = null;
  private _haloStyle: RuneHaloStyle = 'corona';
  private tick = 0;

  private entrance: Tween<{ progress: number }> | null = null;
  private entranceOnComplete?: () => void;
  private flight: TweenSequence | null = null;
  private flightOnComplete?: () => void;
  private actionType: ActionType | null = null;
  private caster: PlayerId | null = null;
  private customFrom: { readonly x: number; readonly y: number } | null = null;
  private targetSlot: BoardSlotView | null = null;
  private secondaryTarget: BoardSlotView | null = null;
  private sourceElement: WuXing | null = null;
  private palmOrigin: { x: number; y: number } = { x: 0, y: 0 };
  private targetPos: { x: number; y: number } = { x: 0, y: 0 };
  private bodyTarget: { readonly x: number; readonly y: number } | null = null;
  private hitBall = false;
  private hitBody = false;
  private stage1HitsBall = false;
  private releaseRatio = 0.4;
  private burstDrainFired = false;
  private burstFirstHitFired = false;
  private pass1Overload = false;
  private pass2Overload = false;

  /** Reproject through BoardView on resize; waiting glyphs and in-flight targets share its geometry. */
  public syncCenter(): void {
    const r = Math.max(
      8,
      Math.min(28, this.board.layout.innerRadius - this.board.layout.sealSize - 12),
    );
    this.rune.radius = r;
    this.centerRune.radius = r;
    this.centerX = this.board.layout.centerX;
    this.centerY = this.board.layout.centerY;
    this.centerRune.x = this.centerX;
    this.centerRune.y = this.centerY;
    if (this._phase === 'entering' || this._phase === 'ready') {
      this.rune.x = this.centerX;
      this.rune.y = this.centerY;
    }
    if (this.secondaryTarget !== null)
      this.secondaryTarget = this.board.getSlot(
        this.secondaryTarget.player,
        this.secondaryTarget.element,
        this.secondaryTarget.polarity,
      );
    if (this._phase === 'impact' && this.targetSlot !== null) {
      const target = this.board.getSlot(
        this.targetSlot.player,
        this.targetSlot.element,
        this.targetSlot.polarity,
      );
      this.ripple.x = target.x;
      this.ripple.y = target.y;
      this.rune.x = target.x;
      this.rune.y = target.y;
    }
  }

  public get actionDuration(): number {
    return this.flightDuration + this.impactDuration;
  }

  public cancel(): void {
    this.entrance = null;
    this.flight = null;
    this.entranceOnComplete = undefined;
    this.flightOnComplete = undefined;
    this.caster = null;
    this.customFrom = null;
    this.sourceElement = null;
    this.bodyTarget = null;
    this.hitBall = false;
    this.hitBody = false;
    this.stage1HitsBall = false;
    this.burstDrainFired = false;
    this.burstFirstHitFired = false;
    this.pass1Overload = false;
    this.pass2Overload = false;
    this.rune.isFlying = false;
    this.rune.visible = false;
    this.centerRune.visible = false;
    this.centerRune.alpha = 0;
    this.ripple.visible = false;
    this._phase = 'hidden';
  }

  protected override renderSelf(ctx: CanvasRenderingContext2D): void {
    if (this._phase === 'flying') {
      const t = this.flightState.progress;
      if (this.actionType === ActionType.DISSIPATE) {
        // 亢极散气：直接在目标 (2,2) 亢极球原地触发临界震颤 + 赤橙过载预热，不走普通飞行光束
        const tremorX = Math.sin(t * 95) * 2.5 * t;
        const tremorY = Math.cos(t * 78) * 2.5 * t;
        ctx.save();
        ctx.translate(this.targetPos.x + tremorX, this.targetPos.y + tremorY);
        drawDissipateOverload(ctx, t, 26, true);
        ctx.restore();
      } else if (this.actionType === ActionType.ATK || this.actionType === ActionType.BURST_ATK) {
        const isBurstAtk = this.actionType === ActionType.BURST_ATK;
        const release = this.releaseRatio;
        // 强破前置段：先从己方源节点阳侧抽一道阳流汇入施法者
        if (isBurstAtk && this.sourceElement !== null && this.caster !== null) {
          const srcSlot = this.board.getSlot(this.caster, this.sourceElement, Polarity.YANG);
          const srcColor = WUXING_PALETTE[this.sourceElement].light;
          const drainEnd = Math.min(0.32, release * 0.86);
          if (t < drainEnd) {
            const pIn = EASINGS.inOutQuad(Math.max(0, Math.min(1, t / drainEnd)));
            this.drawCurvedStream(
              ctx,
              srcSlot.x,
              srcSlot.y,
              this.palmOrigin.x,
              this.palmOrigin.y,
              pIn,
              srcColor,
              -24,
              0.95,
              'intoBody',
            );
          }
          if (t >= drainEnd * 0.65 && t < Math.min(1, release + 0.08)) {
            const span = Math.max(0.05, Math.min(1, release + 0.08) - drainEnd * 0.65);
            const gatherP = (t - drainEnd * 0.65) / span;
            drawCharacterSoftAura(
              ctx,
              this.palmOrigin.x,
              this.palmOrigin.y,
              24,
              24,
              '#ffd875',
              0.44 * Math.sin(gatherP * Math.PI),
            );
          }
        }
        // 出掌定格帧：掌心爆气环与月牙掌风同时离手
        if (t >= release && t < Math.min(1, release + 0.35)) {
          const ringP = EASINGS.outQuad((t - release) / Math.min(0.35, 1 - release));
          drawPalmBurstRing(
            ctx,
            this.palmOrigin.x,
            this.palmOrigin.y,
            ringP,
            isBurstAtk ? 34 : 26,
            isBurstAtk ? '#ff7b3a' : '#ffd875',
            isBurstAtk,
          );
        }
        // 强破一段金波：从出掌定格帧起飞，先击中球碎盾（或先击中本体）；二段赤金重波于双掌连击第二掌时紧随而出
        if (isBurstAtk && t >= release) {
          const launch2 = burstSecondWaveRatio(release);
          if (t >= launch2 && t < Math.min(1, launch2 + 0.3)) {
            const ring2P = EASINGS.outQuad((t - launch2) / Math.min(0.3, 1 - launch2));
            drawPalmBurstRing(
              ctx,
              this.palmOrigin.x,
              this.palmOrigin.y,
              ring2P,
              36,
              '#ff6338',
              true,
            );
          }
          const wave1End =
            !this.stage1HitsBall && this.bodyTarget !== null ? this.bodyTarget : this.targetPos;
          const dx = wave1End.x - this.palmOrigin.x;
          const dy = wave1End.y - this.palmOrigin.y;
          const angle = Math.atan2(dy, dx);
          const span = 1 - release;
          const hit1 = release + span * 0.48;
          const shatterEnd = Math.min(1, hit1 + 0.24);
          if (t < hit1) {
            const p1 = EASINGS.outQuad((t - release) / (hit1 - release));
            const w1x = this.palmOrigin.x + dx * p1;
            const w1y = this.palmOrigin.y + dy * p1;
            drawCrescentWave(
              ctx,
              w1x,
              w1y,
              angle,
              Math.max(16, this.rune.radius * 1.1),
              '#ffd875',
              '#fff8d6',
              false,
              1 - 0.2 * p1,
            );
          } else if (t < shatterEnd) {
            const shatterP = EASINGS.outQuad((t - hit1) / (shatterEnd - hit1));
            if (this.stage1HitsBall) {
              const elemColor =
                this.targetSlot !== null
                  ? WUXING_PALETTE[this.targetSlot.element].light
                  : '#ffd875';
              ctx.save();
              ctx.translate(this.targetPos.x, this.targetPos.y);
              drawShieldShatter(ctx, shatterP, 34, elemColor, '#fff8d6');
              ctx.restore();
            } else if (this.bodyTarget !== null) {
              drawPalmBurstRing(ctx, wave1End.x, wave1End.y, shatterP, 28, '#ffd875', false);
            }
          }
        }
      } else if (isRefinementAction(this.actionType) && this.caster !== null) {
        const targetColor =
          this.targetSlot !== null ? WUXING_PALETTE[this.targetSlot.element].light : '#b8f7d4';
        const stemColor =
          this._tianGan !== null ? WUXING_PALETTE[this._tianGan.element].light : targetColor;

        if (this.actionType === ActionType.AUTO) {
          // 吸纳 (AUTO)：天干弧线丝带入体（平滑融入胸核/合印） → sin(p * π) 柔和径向微光 → 峰值顺滑出体注阵
          if (t < 0.44) {
            const pIn = EASINGS.inOutQuad(Math.max(0, Math.min(1, t / 0.44)));
            this.drawCurvedStream(
              ctx,
              this.centerX,
              this.centerY,
              this.palmOrigin.x,
              this.palmOrigin.y,
              pIn,
              stemColor,
              -22,
              1,
              'intoBody',
            );
          }
          if (t >= 0.24 && t < 0.72) {
            const glowP = (t - 0.24) / 0.48;
            drawCharacterSoftAura(
              ctx,
              this.palmOrigin.x,
              this.palmOrigin.y,
              24,
              24,
              stemColor,
              0.48 * Math.sin(glowP * Math.PI),
            );
          }
          if (t >= 0.48) {
            const pOut = EASINGS.inOutQuad(Math.max(0, Math.min(1, (t - 0.48) / 0.52)));
            this.drawCurvedStream(
              ctx,
              this.palmOrigin.x,
              this.palmOrigin.y,
              this.targetPos.x,
              this.targetPos.y,
              pOut,
              targetColor,
              24,
              1,
              'fromBody',
            );
          }
        } else if (this.actionType === ActionType.CONVERT) {
          // 调息 (CONVERT)：原极性色入体溶解 → 胸核/手心 sin(p * π) 极性反转微光 → 峰值顺滑出体注入相反极性侧
          const origPolarity = this._tianGan?.polarity ?? Polarity.YANG;
          const origColor = origPolarity === Polarity.YANG ? '#ffd875' : '#7ce8ff';
          const oppColor = origPolarity === Polarity.YANG ? '#7ce8ff' : '#ffd875';
          if (t < 0.44) {
            const pIn = EASINGS.inOutQuad(Math.max(0, Math.min(1, t / 0.44)));
            this.drawCurvedStream(
              ctx,
              this.centerX,
              this.centerY,
              this.palmOrigin.x,
              this.palmOrigin.y,
              pIn,
              origColor,
              -22,
              1,
              'intoBody',
            );
          }
          if (t >= 0.24 && t < 0.72) {
            const glowP = (t - 0.24) / 0.48;
            const flipP = EASINGS.inOutQuad(Math.max(0, Math.min(1, (t - 0.26) / 0.44)));
            const blendedColor = lerpHexColor(origColor, oppColor, flipP);
            const auraAlpha = 0.54 * Math.sin(glowP * Math.PI);
            drawCharacterSoftAura(
              ctx,
              this.palmOrigin.x,
              this.palmOrigin.y,
              26,
              26,
              blendedColor,
              auraAlpha,
            );
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            ctx.globalAlpha *= auraAlpha * 0.85;
            ctx.strokeStyle = blendedColor;
            ctx.lineWidth = 1.6;
            const spin = flipP * Math.PI * 1.5;
            ctx.beginPath();
            ctx.arc(this.palmOrigin.x, this.palmOrigin.y, 13, spin, spin + Math.PI * 0.85);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(
              this.palmOrigin.x,
              this.palmOrigin.y,
              13,
              spin + Math.PI,
              spin + Math.PI * 1.85,
            );
            ctx.stroke();
            ctx.restore();
          }
          if (t >= 0.48) {
            const pOut = EASINGS.inOutQuad(Math.max(0, Math.min(1, (t - 0.48) / 0.52)));
            this.drawCurvedStream(
              ctx,
              this.palmOrigin.x,
              this.palmOrigin.y,
              this.targetPos.x,
              this.targetPos.y,
              pOut,
              oppColor,
              24,
              1,
              'fromBody',
            );
          }
        } else {
          // 化 (TRANS)：天干轻触己方源节点共鸣 → 汇入胸核/合印溶解为 sin(p * π) 柔光 → 峰值顺滑转出相生流光
          const srcElem = this.sourceElement ?? this._tianGan?.element ?? WuXing.WOOD;
          const srcColor = WUXING_PALETTE[srcElem].light;
          const srcSlot = this.board.getSlot(
            this.caster,
            srcElem,
            this._tianGan?.polarity ?? Polarity.YANG,
          );
          if (t < 0.3) {
            const pTouch = EASINGS.inOutQuad(Math.max(0, Math.min(1, t / 0.295)));
            this.drawCurvedStream(
              ctx,
              this.centerX,
              this.centerY,
              srcSlot.x,
              srcSlot.y,
              pTouch,
              srcColor,
              -18,
              0.9,
              'through',
            );
          }
          if (t >= 0.24 && t < 0.56) {
            const resP = (t - 0.24) / 0.32;
            const resAlpha = 0.55 * Math.sin(resP * Math.PI);
            drawCharacterSoftAura(ctx, srcSlot.x, srcSlot.y, 20, 20, srcColor, resAlpha);
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            ctx.globalAlpha *= (1 - resP) * 0.72;
            ctx.strokeStyle = srcColor;
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.arc(srcSlot.x, srcSlot.y, 8 + resP * 16, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }
          if (t >= 0.34 && t < 0.66) {
            const pGather = EASINGS.inOutQuad(Math.max(0, Math.min(1, (t - 0.34) / 0.32)));
            this.drawCurvedStream(
              ctx,
              srcSlot.x,
              srcSlot.y,
              this.palmOrigin.x,
              this.palmOrigin.y,
              pGather,
              srcColor,
              18,
              0.92,
              'intoBody',
            );
          }
          if (t >= 0.5 && t < 0.86) {
            const castP = (t - 0.5) / 0.36;
            drawCharacterSoftAura(
              ctx,
              this.palmOrigin.x,
              this.palmOrigin.y,
              24,
              24,
              targetColor,
              0.5 * Math.sin(castP * Math.PI),
            );
          }
          if (t >= 0.68) {
            const pOut = EASINGS.inOutQuad(Math.max(0, Math.min(1, (t - 0.68) / 0.32)));
            this.drawCurvedStream(
              ctx,
              this.palmOrigin.x,
              this.palmOrigin.y,
              this.targetPos.x,
              this.targetPos.y,
              pOut,
              targetColor,
              24,
              1,
              'fromBody',
            );
          }
        }
      } else if (
        this.actionType === ActionType.BURST &&
        this.sourceElement !== null &&
        this.caster !== null
      ) {
        const srcSlot = this.board.getSlot(this.caster, this.sourceElement, Polarity.YIN);
        const srcColor = WUXING_PALETTE[this.sourceElement].light;
        const targetColor =
          this.targetSlot !== null ? WUXING_PALETTE[this.targetSlot.element].light : '#ffd875';
        // ① 抽阴入体（0.00～0.36）：从源节点阴侧抽出一道阴流平滑融入胸核/合印
        if (t < 0.36) {
          const pIn = EASINGS.inOutQuad(Math.max(0, Math.min(1, t / 0.36)));
          this.drawCurvedStream(
            ctx,
            srcSlot.x,
            srcSlot.y,
            this.palmOrigin.x,
            this.palmOrigin.y,
            pIn,
            srcColor,
            26,
            0.95,
            'intoBody',
          );
        }
        // ② 体表 sin(p * π) 柔和蓄势（0.22～0.60，峰值在 0.41）
        if (t >= 0.22 && t < 0.6) {
          const gatherP = (t - 0.22) / 0.38;
          const auraAlpha = 0.56 * Math.sin(gatherP * Math.PI);
          drawCharacterSoftAura(
            ctx,
            this.palmOrigin.x,
            this.palmOrigin.y,
            26,
            28,
            '#7ef5c4',
            auraAlpha,
          );
          drawPalmBurstRing(
            ctx,
            this.palmOrigin.x,
            this.palmOrigin.y,
            gatherP,
            24,
            '#ffd875',
            false,
          );
        }
        // ③ 体表微光峰值（0.41）顺滑接出两道相生流光依次命中目标节点
        if (t >= 0.41) {
          const pOut1 = EASINGS.inOutQuad(Math.max(0, Math.min(1, (t - 0.41) / 0.35)));
          this.drawCurvedStream(
            ctx,
            this.palmOrigin.x,
            this.palmOrigin.y,
            this.targetPos.x,
            this.targetPos.y,
            pOut1,
            '#ffd875',
            -24,
            1.0,
            'fromBody',
          );
        }
        // 第一道命中（约 0.76）：若触发亢极反噬则改播散气微爆，否则泛起柔和波纹
        if (t >= 0.76 && t < 0.94) {
          const hit1P = EASINGS.outQuad((t - 0.76) / 0.18);
          if (this.pass1Overload) {
            ctx.save();
            ctx.translate(this.targetPos.x, this.targetPos.y);
            drawDissipateOverload(ctx, hit1P, 22, false);
            ctx.restore();
          } else {
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            ctx.globalAlpha *= (1 - hit1P) * 0.72;
            ctx.strokeStyle = targetColor;
            ctx.lineWidth = 1.4 * (1 - hit1P * 0.35);
            ctx.beginPath();
            ctx.arc(this.targetPos.x, this.targetPos.y, 10 + hit1P * 16, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }
        }
        // 第二道更亮炽金流光（命中时触发 onImpact）
        if (t >= 0.58) {
          const pOut2 = EASINGS.inOutQuad(Math.max(0, Math.min(1, (t - 0.58) / 0.42)));
          const second = this.secondaryTarget ?? this.targetPos;
          this.drawCurvedStream(
            ctx,
            this.palmOrigin.x,
            this.palmOrigin.y,
            second.x,
            second.y,
            pOut2,
            '#ffe999',
            24,
            1.3,
            'fromBody',
          );
        }
      }
    }
    if (this._phase === 'impact' && this.ripple.showImpact && this.secondaryTarget !== null) {
      const target = this.secondaryTarget;
      const progress = this.impactState.progress;
      const inv = 1 - progress;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      if (typeof ctx.createRadialGradient === 'function') {
        const glowR = 10 + progress * 10;
        const grad = ctx.createRadialGradient(target.x, target.y, 0, target.x, target.y, glowR);
        grad.addColorStop(0, this.ripple.lightColor);
        grad.addColorStop(0.45, this.ripple.lightColor);
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.save();
        ctx.globalAlpha *= inv * 0.25;
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(target.x, target.y, glowR, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.globalAlpha *= inv * 0.78;
      ctx.strokeStyle = this.ripple.lightColor;
      ctx.lineWidth = this.actionType === ActionType.BURST_ATK ? 2 : 1.3;
      ctx.beginPath();
      ctx.arc(target.x, target.y, 6 + progress * 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  public get owner(): PlayerId | null {
    return this.rune.owner;
  }

  public constructor(options: RuneFlightViewOptions) {
    super();
    this.board = options.board;
    this.centerX = options.centerX ?? 0;
    this.centerY = options.centerY ?? 0;
    this.entranceDuration = options.entranceDuration ?? DEFAULT_ENTRANCE_DURATION;
    this.flightDuration = options.flightDuration ?? DEFAULT_FLIGHT_DURATION;
    this.impactDuration = options.impactDuration ?? DEFAULT_IMPACT_DURATION;
    this.vortex = new QiVortexNode();
    this.vortex.visible = false;
    this.addChild(this.vortex);
    const initialRadius = Math.max(
      8,
      Math.min(25, this.board.layout.innerRadius - this.board.layout.sealSize - 3),
    );
    this.centerRune = new CenterRuneNode();
    this.centerRune.radius = initialRadius;
    this.centerRune.x = this.centerX;
    this.centerRune.y = this.centerY;
    this.centerRune.visible = false;
    this.addChild(this.centerRune);
    this.rune = new RuneNode();
    this.rune.radius = initialRadius;
    this.rune.x = this.centerX;
    this.rune.y = this.centerY;
    this.rune.visible = false;
    this.addChild(this.rune);
    // 波纹是独立子节点：飞行的符文缩放进节点里，波纹得留在命中点扩散。
    this.ripple = new ImpactNode();
    this.ripple.visible = false;
    this.addChild(this.ripple);
  }

  /** 获取当前灵气光旋节点。 */
  public get vortexNode(): QiVortexNode {
    return this.vortex;
  }

  /** 当前动效阶段。 */
  public get phase(): RuneFlightPhase {
    return this._phase;
  }

  /** 入场 / 飞行 / 波纹是否仍在播放；为 false 时调用方可交回回合控制权。 */
  public get isAnimating(): boolean {
    return this._phase === 'entering' || this._phase === 'flying' || this._phase === 'impact';
  }

  /** 当前天干（未入场时为 null）。 */
  public get tianGan(): TianGanInfo | null {
    return this._tianGan;
  }

  /** 入场光晕样式（阳：金乌日冕，阴：玄阴幽光）。 */
  public get haloStyle(): RuneHaloStyle {
    return this._haloStyle;
  }

  /** 符文锚点在父坐标系里的位置（浮空摆动是绘制内部的视觉偏移，不体现在这里）。 */
  public get position(): { x: number; y: number } {
    return { x: this.rune.x, y: this.rune.y };
  }

  /**
   * 回合启动：设定本回合天干并从屏幕中央浮空降临。
   * 入场结束后回调 `onComplete`，此时阶段回到 `ready`（可以接受 `flyTo`）。
   */
  public playEntrance(tianGan: TianGanInfo, options: PlayEntranceOptions = {}): void {
    // 新回合直接打断上一段未跑完的飞行动效：旧序列停步、旧回调作废（不再交回控制权）。
    this.flight = null;
    this.flightOnComplete = undefined;
    this.actionType = null;
    this.caster = null;
    this.customFrom = null;
    this.sourceElement = null;
    this.rune.actionType = null;
    this.rune.isFlying = false;
    this.secondaryTarget = null;
    this._tianGan = tianGan;
    this._haloStyle = tianGan.polarity === Polarity.YANG ? 'corona' : 'moonlight';
    this.rune.tianGan = tianGan;
    const owner = options.owner ?? 'P1';
    this.rune.owner = owner;
    this.rune.haloStyle = this._haloStyle;
    this.rune.x = this.centerX;
    this.rune.y = this.centerY;
    this.rune.alpha = 1;
    this.rune.scaleX = 1;
    this.rune.scaleY = 1;
    this.rune.visible = false;
    this.centerRune.tianGan = tianGan;
    this.centerRune.x = this.centerX;
    this.centerRune.y = this.centerY;
    this.centerRune.alpha = 0;
    this.centerRune.scaleX = 0.2;
    this.centerRune.scaleY = 0.2;
    this.centerRune.visible = true;
    this.ripple.visible = false;
    this.entranceState.progress = 0;
    this.entranceOnComplete = options.onComplete;
    this._phase = 'entering';

    this.vortex.setup(this.board, owner, tianGan.element, this.centerX, this.centerY);

    const duration = options.duration ?? this.entranceDuration;
    this.entrance = new Tween(
      this.entranceState,
      { progress: 1 },
      {
        duration,
        easing: EASINGS.linear,
        onUpdate: (progress) => this.applyEntrance(progress),
        onComplete: () => {
          this.finishEntrance();
          const onComplete = this.entranceOnComplete;
          this.entranceOnComplete = undefined;
          onComplete?.();
        },
      },
    );
  }

  /** 由调用方每帧驱动；`dt` 单位为秒。 */
  public update(dt: number): void {
    this.tick += dt * TICK_RATE;
    this.rune.tick = this.tick;
    this.centerRune.tick = this.tick;
    this.entrance?.update(dt);
    this.flight?.update(dt);
  }

  /**
   * 动作选定：符文从当前位置飞向目标槽位（坐标取自 `BoardView.getSlot(player, …)`），
   * 命中后触发波纹并让符文被吸收。**波纹也跑完**才回调 `onComplete`，
   * 此时 `isAnimating` 为 false，调用方可以交回回合控制权。
   *
   * `player` 是被作用方的盘：攻击类（破 / 强破）传对方、其余传己方，落点随之落在对应环上。
   * 入场还没跑完就调用时，先把入场收尾再起飞（玩家点得比动画快也不会丢飞行）；
   * 从未 `playEntrance()` 或已在飞行中则直接报错。
   */
  public flyTo(
    player: PlayerId,
    element: WuXing,
    polarity: Polarity,
    options: {
      actionType?: ActionType;
      actor?: PlayerId;
      from?: { readonly x: number; readonly y: number };
      sourceElement?: WuXing;
      secondaryPolarity?: Polarity;
      duration?: number;
      impactDuration?: number;
      bodyTarget?: { readonly x: number; readonly y: number };
      hitBall?: boolean;
      hitBody?: boolean;
      stage1HitsBall?: boolean;
      pass1Overload?: boolean;
      pass2Overload?: boolean;
      showImpact?: boolean;
      onBurstDrain?: () => void;
      onBurstFirstHit?: () => void;
      onImpact?: () => void;
      onComplete?: () => void;
    } = {},
  ): void {
    // 玩家可能点得比入场动效还快：直接把符文落到待机态，不要因此丢掉整段飞行。
    if (this._phase === 'entering') {
      this.finishEntrance();
      this.entranceOnComplete = undefined;
    }
    const tianGan = this._tianGan;
    if (this._phase !== 'ready' || tianGan === null) {
      throw new Error('符文不在待机态，无法起飞；请先 playEntrance() 并等它落地。');
    }
    const effectiveFlightDuration = Math.max(0.01, options.duration ?? this.flightDuration);
    const effectiveImpactDuration = Math.max(0.01, options.impactDuration ?? this.impactDuration);
    this.actionType = options.actionType ?? null;
    this.sourceElement = options.sourceElement ?? null;
    this.releaseRatio =
      this.actionType === ActionType.BURST_ATK && this.sourceElement !== null
        ? 0.38
        : this.actionType === ActionType.ATK || this.actionType === ActionType.BURST_ATK
          ? Math.min(0.45, 0.22 / Math.max(0.05, effectiveFlightDuration))
          : 0.18;
    this.bodyTarget = options.bodyTarget ?? null;
    this.hitBall = options.hitBall ?? false;
    this.hitBody = options.hitBody ?? false;
    this.stage1HitsBall = options.stage1HitsBall ?? true;
    this.pass1Overload = options.pass1Overload ?? false;
    this.pass2Overload = options.pass2Overload ?? false;

    this.rune.actionType = this.actionType;
    this.rune.releaseRatio = this.releaseRatio;
    this.rune.isFlying = true;
    this.rune.alpha = 1;
    this.rune.scaleX = 1;
    this.rune.scaleY = 1;
    this.rune.visible = true;
    this.centerRune.visible = true;
    this.centerRune.x = this.centerX;
    this.centerRune.y = this.centerY;
    this.centerRune.alpha = 1;
    this.centerRune.scaleX = 1;
    this.centerRune.scaleY = 1;
    this.ripple.actionType = this.actionType;
    this.ripple.showImpact = options.showImpact ?? true;
    this.ripple.hitBall = this.hitBall;
    this.ripple.hitBody = this.hitBody;
    this.ripple.pass2Overload = this.pass2Overload;
    const isPass = this.actionType === ActionType.PASS;
    const isAttack = this.actionType !== null && isAttackAction(this.actionType);
    const slotTarget = isPass
      ? { x: this.centerX, y: this.centerY }
      : this.board.getSlot(player, element, polarity);
    const finalTarget =
      !isPass && isAttack && this.hitBody && this.bodyTarget !== null
        ? this.bodyTarget
        : slotTarget;
    this.targetSlot = isPass ? null : this.board.getSlot(player, element, polarity);
    this.secondaryTarget =
      options.secondaryPolarity === undefined
        ? null
        : this.board.getSlot(player, element, options.secondaryPolarity);
    const palmCast = isPalmCastAction(this.actionType);
    const refinement = isRefinementAction(this.actionType);
    const usesCaster = palmCast || refinement || this.actionType === ActionType.BURST;
    this.caster = usesCaster
      ? (options.actor ??
        this.rune.owner ??
        (this.actionType !== null && isAttackAction(this.actionType)
          ? player === 'P1'
            ? 'P2'
            : 'P1'
          : player))
      : null;
    this.customFrom = usesCaster ? (options.from ?? null) : null;
    this.sourceElement = options.sourceElement ?? null;
    if (palmCast && this.caster !== null) {
      const palm = this.customFrom ?? this.board.getCasterPalm(this.caster);
      this.rune.x = palm.x;
      this.rune.y = palm.y;
      this.palmOrigin = { x: palm.x, y: palm.y };
    } else if (usesCaster && this.caster !== null) {
      this.palmOrigin = this.customFrom ?? this.board.getCasterPalm(this.caster);
    } else {
      this.palmOrigin = { x: this.rune.x, y: this.rune.y };
    }
    const startX = this.rune.x;
    const startY = this.rune.y;
    this.targetPos = { x: slotTarget.x, y: slotTarget.y };
    const centerAtStartX = this.centerX;
    const centerAtStartY = this.centerY;
    const isYang = tianGan.polarity === Polarity.YANG;
    this.rune.flightAngle = Math.atan2(
      finalTarget.y - this.palmOrigin.y,
      finalTarget.x - this.palmOrigin.x,
    );

    this.flightState.progress = 0;
    this.burstDrainFired = false;
    this.burstFirstHitFired = false;
    this._phase = 'flying';
    this.flightOnComplete = options.onComplete;
    const flightTween = new Tween(
      this.flightState,
      { progress: 1 },
      {
        duration: effectiveFlightDuration,
        easing: EASINGS.linear,
        onUpdate: (time) => {
          const projectedSlot = isPass
            ? { x: this.centerX, y: this.centerY }
            : this.board.getSlot(player, element, polarity);
          const projected =
            !isPass && isAttack && this.hitBody && this.bodyTarget !== null
              ? this.bodyTarget
              : projectedSlot;
          const palm =
            usesCaster && this.caster !== null
              ? (this.customFrom ?? this.board.getCasterPalm(this.caster))
              : {
                  x: startX + this.centerX - centerAtStartX,
                  y: startY + this.centerY - centerAtStartY,
                };
          this.palmOrigin = { x: palm.x, y: palm.y };
          this.targetPos = { x: projectedSlot.x, y: projectedSlot.y };
          this.rune.progress = time;

          // 中央天干印记始终在中央原地平滑淡出，绝不飞到或盖在五行球上
          const centerFadeSpan = isPass ? 0.95 : 0.22;
          const centerFadeP = Math.min(1, time / centerFadeSpan);
          this.centerRune.x = this.centerX;
          this.centerRune.y = this.centerY;
          this.centerRune.alpha = Math.max(0, 1 - EASINGS.outQuad(centerFadeP));
          const centerScale = 1 - 0.24 * centerFadeP;
          this.centerRune.scaleX = centerScale;
          this.centerRune.scaleY = centerScale;
          this.centerRune.visible = this.centerRune.alpha > 0.01;

          if (refinement && this.caster !== null) {
            // 炼化流转由三段弧线渐变丝带接管（RuneNode 飞行期不绘制实心球，仅同步位置供投影查询）
            const gatherP = EASINGS.inOutQuad(Math.min(1, time / 0.34));
            this.rune.x = this.centerX + (palm.x - this.centerX) * gatherP;
            this.rune.y = this.centerY + (palm.y - this.centerY) * gatherP;
            const fadeP = Math.min(1, time / 0.14);
            this.rune.scaleX = 1 - 0.35 * fadeP;
            this.rune.scaleY = 1 - 0.35 * fadeP;
            this.rune.alpha = 1 - fadeP;
            return;
          }

          if (this.actionType === ActionType.BURST && this.caster !== null) {
            // BURST：由源节点阴气流与相生双发流光接管；同步触发抽阴回落与一发升 1 级
            if (time >= 0.12 && !this.burstDrainFired) {
              this.burstDrainFired = true;
              options.onBurstDrain?.();
            }
            if (time >= 0.76 && !this.burstFirstHitFired) {
              this.burstFirstHitFired = true;
              options.onBurstFirstHit?.();
            }
            this.rune.x = this.centerX;
            this.rune.y = this.centerY;
            const fadeP = Math.min(1, time / 0.14);
            this.rune.scaleX = 1 - 0.35 * fadeP;
            this.rune.scaleY = 1 - 0.35 * fadeP;
            this.rune.alpha = 1 - fadeP;
            return;
          }

          if (this.actionType === ActionType.DISSIPATE) {
            // 亢极散气：中央符文原地淡出，不走普通飞行光束；临界震颤与爆散直接在目标 (2,2) 球绘制
            this.rune.x = this.centerX;
            this.rune.y = this.centerY;
            const fadeP = Math.min(1, time / 0.22);
            this.rune.scaleX = 1 - 0.3 * fadeP;
            this.rune.scaleY = 1 - 0.3 * fadeP;
            this.rune.alpha = 1 - fadeP;
            return;
          }

          if (isPass) {
            // 过牌：中央天干印记原地淡化消散，不产生多余飞线
            this.rune.x = this.centerX;
            this.rune.y = this.centerY;
            this.rune.scaleX = 1 - 0.18 * time;
            this.rune.scaleY = 1 - 0.18 * time;
            this.rune.alpha = Math.max(0, 1 - time);
            return;
          }

          if (this.actionType === ActionType.BURST_ATK && this.caster !== null) {
            if (this.sourceElement !== null && time >= 0.1 && !this.burstDrainFired) {
              this.burstDrainFired = true;
              options.onBurstDrain?.();
            }
            const hit1Time = this.releaseRatio + (1 - this.releaseRatio) * 0.48;
            if (time >= hit1Time && !this.burstFirstHitFired) {
              this.burstFirstHitFired = true;
              options.onBurstFirstHit?.();
            }
          }

          const fromX = palm.x;
          const fromY = palm.y;
          const deltaX = projected.x - fromX;
          const deltaY = projected.y - fromY;
          const length = Math.hypot(deltaX, deltaY) || 1;
          const normalX = -deltaY / length;
          const normalY = deltaX / length;
          this.rune.flightAngle = Math.atan2(deltaY, deltaX);

          const isBurstAtk = this.actionType === ActionType.BURST_ATK;
          const launchAt = isBurstAtk
            ? burstSecondWaveRatio(this.releaseRatio)
            : this.actionType === ActionType.ATK
              ? this.releaseRatio
              : 0.18;
          const progress =
            this.actionType === null
              ? EASINGS.outCubic(time)
              : EASINGS.inOutQuad(Math.max(0, (time - launchAt) / Math.max(0.01, 1 - launchAt)));
          // 阳：刚健流星弧线（全程偏向一侧）；阴：灵蛇蜿蜒（来回摆动）。
          let curve = isYang
            ? -Math.sin(progress * Math.PI) * METEOR_ARC
            : Math.sin(progress * Math.PI * SERPENTINE_WAVES) * SERPENTINE_AMPLITUDE;
          if (this.actionType === ActionType.ATK || this.actionType === ActionType.BURST_ATK)
            curve *= 0.12;
          if (this.actionType !== null) {
            const release = EASINGS.inOutQuad(Math.min(1, Math.max(0, (time - launchAt) / 0.2)));
            const scale =
              time < launchAt
                ? 1 + Math.sin((time / Math.max(0.01, launchAt)) * Math.PI) * 0.12
                : 1 - 0.38 * release;
            this.rune.scaleX = scale;
            this.rune.scaleY = scale;
            if (isPass) this.rune.alpha = 1 - progress;
          }
          this.rune.x = fromX + deltaX * progress + normalX * curve;
          this.rune.y = fromY + deltaY * progress + normalY * curve;
        },
        onComplete: () => {
          // 落点对齐法盘投影或贯体目标坐标（不依赖浮点累加的巧合）。
          const slotArrival = isPass
            ? { x: this.centerX, y: this.centerY }
            : this.board.getSlot(player, element, polarity);
          const arrival =
            !isPass && isAttack && this.hitBody && this.bodyTarget !== null
              ? this.bodyTarget
              : slotArrival;
          this.rune.isFlying = false;
          this.rune.visible = false;
          this.rune.alpha = 0;
          this.rune.x = arrival.x;
          this.rune.y = arrival.y;
          this.centerRune.visible = false;
          this.centerRune.alpha = 0;
          this.ripple.x = arrival.x;
          this.ripple.y = arrival.y;
          this._phase = 'impact';
          if (!isPass) options.onImpact?.();
        },
      },
    );
    this.flight = new TweenSequence(
      [
        flightTween,
        this.buildImpactTween(finalTarget.x, finalTarget.y, element, effectiveImpactDuration),
      ],
      () => {
        this.flight = null;
        this.ripple.visible = false;
        this._phase = 'absorbed';
        const onComplete = this.flightOnComplete;
        this.flightOnComplete = undefined;
        onComplete?.();
      },
    );
  }

  /** 命中波纹：以目标槽位为圆心扩散，同时符文被吸收（缩小 + 淡出）。 */
  private buildImpactTween(
    targetX: number,
    targetY: number,
    element: WuXing,
    duration = this.impactDuration,
  ): Tween<{ progress: number }> {
    const palette = WUXING_PALETTE[element];
    this.impactState.progress = 0;
    this.ripple.x = targetX;
    this.ripple.y = targetY;
    this.ripple.maxRadius = IMPACT_MAX_RADIUS;
    this.ripple.lightColor = palette.light;
    this.ripple.visible = false;
    return new Tween(
      this.impactState,
      { progress: 1 },
      {
        duration,
        easing: EASINGS.outQuad,
        onUpdate: (progress) => this.applyImpact(progress),
      },
    );
  }

  /** 结束入场：符文落到待机态（补间正常跑完与被动作抢跑两条路径共用）。 */
  private finishEntrance(): void {
    this.entrance = null;
    this.vortex.reset();
    this.applyEntrance(1);
    this._phase = 'ready';
  }

  /** 入场进度的投影：灵气光旋粒子推进 + 天元符文展开。 */
  private applyEntrance(progress: number): void {
    this.vortex.progress = progress;
    // 天元符文在气旋凝聚后展开 (0.45 ~ 1.0)
    const runeP = Math.max(0, (progress - 0.45) / 0.55);
    this.centerRune.alpha = Math.min(1, runeP * 1.8);
    const scale = 0.2 + 0.8 * easeOutBack(runeP);
    this.centerRune.scaleX = scale;
    this.centerRune.scaleY = scale;
  }

  /** 命中进度的投影：随公转同步目标槽位坐标 + 波纹半径（符文已在中央淡出，不覆盖目标球）。 */
  private applyImpact(progress: number): void {
    if (this.targetSlot !== null && this.actionType !== ActionType.PASS) {
      const target =
        this.actionType !== null &&
        isAttackAction(this.actionType) &&
        this.hitBody &&
        this.bodyTarget !== null
          ? this.bodyTarget
          : this.board.getSlot(
              this.targetSlot.player,
              this.targetSlot.element,
              this.targetSlot.polarity,
            );
      this.rune.x = target.x;
      this.rune.y = target.y;
      this.ripple.x = target.x;
      this.ripple.y = target.y;
    }
    if (this.secondaryTarget !== null) {
      this.secondaryTarget = this.board.getSlot(
        this.secondaryTarget.player,
        this.secondaryTarget.element,
        this.secondaryTarget.polarity,
      );
    }
    this.ripple.visible = true;
    this.ripple.progress = progress;
    this.ripple.radius = IMPACT_MAX_RADIUS * progress;
    this.ripple.alpha = 1 - progress;
    this.rune.alpha = 0;
    this.rune.visible = false;
    this.centerRune.visible = false;
  }

  /** 绘制沿二次贝塞尔弧线推进的柔和渐变丝带（带平滑淡入淡出与 lighter 柔光头，避免硬截断）。 */
  private drawCurvedStream(
    ctx: CanvasRenderingContext2D,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    progress: number,
    color: string,
    arcOffset: number,
    widthScale = 1,
    flowMode: 'through' | 'intoBody' | 'fromBody' = 'through',
  ): void {
    const p = Math.max(0, Math.min(1, progress));
    if (p <= 0) return;
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const cx = (x0 + x1) * 0.5 + nx * arcOffset;
    const cy = (y0 + y1) * 0.5 + ny * arcOffset;
    const pointAt = (t: number): { x: number; y: number } => {
      const inv = 1 - t;
      return {
        x: inv * inv * x0 + 2 * inv * t * cx + t * t * x1,
        y: inv * inv * y0 + 2 * inv * t * cy + t * t * y1,
      };
    };

    const headP = flowMode === 'intoBody' ? Math.min(1, p / 0.85) : p;
    const tailP =
      flowMode === 'intoBody'
        ? Math.max(0, Math.min(headP, p * 1.18 - 0.32))
        : Math.max(0, headP - 0.32);
    const head = pointAt(headP);
    const tail = pointAt(tailP);

    const fadeIn = Math.min(1, p / 0.14);
    const fadeOut =
      flowMode === 'intoBody'
        ? Math.min(1, (1 - p) / 0.28)
        : flowMode === 'fromBody'
          ? 1
          : Math.min(1, (1 - p) / 0.2);
    const envelope = fadeIn * fadeOut;
    if (envelope <= 0.01) return;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const pulse = Math.sin(p * Math.PI);
    const ribbonAlpha = Math.min(0.85, (0.35 + 0.5 * pulse) * envelope);

    // 二次贝塞尔渐变丝带尾迹
    if (headP - tailP > 0.005) {
      const steps = 8;
      ctx.save();
      ctx.globalAlpha *= ribbonAlpha;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = (2.6 + 1.4 * pulse) * widthScale;
      if (typeof ctx.createLinearGradient === 'function') {
        const ribbonGrad = ctx.createLinearGradient(tail.x, tail.y, head.x, head.y);
        ribbonGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
        ribbonGrad.addColorStop(0.55, color);
        ribbonGrad.addColorStop(1, 'rgba(255, 255, 255, 0.78)');
        ctx.strokeStyle = ribbonGrad;
      } else {
        ctx.strokeStyle = color;
      }
      ctx.beginPath();
      ctx.moveTo(tail.x, tail.y);
      for (let i = 1; i <= steps; i += 1) {
        const tp = tailP + ((headP - tailP) * i) / steps;
        const pt = pointAt(tp);
        ctx.lineTo(pt.x, pt.y);
      }
      ctx.stroke();
      ctx.restore();
    }

    // lighter 半透明辉光头（随 envelope 平滑融入体表微光，不硬截断）
    const headR = 8.5 * widthScale;
    const headAlpha = Math.max(0, Math.min(1, 0.7 * (0.4 + 0.6 * pulse) * envelope));
    if (typeof ctx.createRadialGradient === 'function') {
      const headG = ctx.createRadialGradient(head.x, head.y, 0, head.x, head.y, headR);
      headG.addColorStop(0, 'rgba(255, 255, 255, 0.68)');
      headG.addColorStop(0.38, color);
      headG.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.globalAlpha = headAlpha;
      ctx.fillStyle = headG;
      ctx.beginPath();
      ctx.arc(head.x, head.y, headR, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.globalAlpha = headAlpha;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(head.x, head.y, headR * 0.55, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

/** 是否从施法者掌心直接出掌的冲击波动作（破 / 强破）。 */
function burstSecondWaveRatio(releaseRatio: number): number {
  return Math.min(0.7, releaseRatio + 0.21);
}

function isPalmCastAction(actionType: ActionType | null): boolean {
  return actionType === ActionType.ATK || actionType === ActionType.BURST_ATK;
}

/** 是否三段式炼化动作（吸纳 / 调息 / 化）：天干先入掌 -> 持印变色 -> 精纯灵流点亮己方球。 */
function isRefinementAction(actionType: ActionType | null): boolean {
  return (
    actionType === ActionType.AUTO ||
    actionType === ActionType.CONVERT ||
    actionType === ActionType.TRANS
  );
}

/** 中央天干印记节点：始终锚定在屏幕中央，入场展开、动作触发后原地平滑淡出，绝不飞到五行球上。 */
class CenterRuneNode extends Node {
  public tianGan: TianGanInfo | null = null;
  public tick = 0;
  public radius = 25;

  protected override renderSelf(ctx: CanvasRenderingContext2D): void {
    if (this.tianGan === null || this.alpha <= 0.01) return;
    drawCenterTianGanRune(ctx, 0, 0, this.tianGan, this.tick, this.radius);
  }
}

/** 飞行轨迹节点：飞行中仅绘制 `drawCrescentWave` / `drawActionAura` 灵气丝带与掌风冲击波，绝不绘制天干徽章。 */
class RuneNode extends Node {
  public tianGan: TianGanInfo | null = null;
  public haloStyle: RuneHaloStyle = 'corona';
  public tick = 0;
  public actionType: ActionType | null = null;
  public progress = 0;
  public releaseRatio = 0.4;
  public flightAngle = 0;
  public isFlying = false;
  public owner: PlayerId | null = null;
  public radius = 25;

  protected override renderSelf(ctx: CanvasRenderingContext2D): void {
    if (this.tianGan === null || !this.isFlying) return;
    const action = this.actionType ?? ActionType.AUTO;
    const palette = WUXING_PALETTE[this.tianGan.element];
    if (action === ActionType.ATK) {
      if (this.progress >= this.releaseRatio) {
        const fadeIn = Math.min(1, (this.progress - this.releaseRatio) / 0.1);
        drawCrescentWave(
          ctx,
          0,
          0,
          this.flightAngle,
          Math.max(16, this.radius * 1.2),
          '#ffd875',
          '#fff8d6',
          false,
          fadeIn,
        );
      }
      return;
    }
    if (action === ActionType.BURST_ATK) {
      // 二段赤金重波贯体（出掌定格后紧随金波发射）
      const launch2 = burstSecondWaveRatio(this.releaseRatio);
      if (this.progress >= launch2) {
        const fadeIn = Math.min(1, (this.progress - launch2) / 0.1);
        drawCrescentWave(
          ctx,
          0,
          0,
          this.flightAngle,
          Math.max(20, this.radius * 1.45),
          '#ff6338',
          '#ffe0a3',
          true,
          fadeIn,
        );
      }
      return;
    }
    if (action === ActionType.DISSIPATE) {
      return;
    }
    if (action === ActionType.PASS) {
      drawActionAura(
        ctx,
        ActionType.PASS,
        this.progress,
        Math.max(16, this.radius * 1.15),
        palette.light,
        false,
      );
      return;
    }
    if (isRefinementAction(action) || action === ActionType.BURST) {
      return;
    }
    ctx.save();
    if (isAttackAction(action)) {
      ctx.rotate(this.flightAngle);
    }
    drawActionAura(
      ctx,
      action,
      this.progress,
      Math.max(16, this.radius * 1.25),
      palette.light,
      false,
    );
    ctx.restore();
  }
}

/** A single quiet target pulse: no extra aura, rays or action particles. */
class ImpactNode extends Node {
  public radius = 0;
  public showImpact = true;
  public hitBall = false;
  public hitBody = false;
  public pass2Overload = false;
  public maxRadius = IMPACT_MAX_RADIUS;
  public lightColor = '#ffffff';
  public actionType: ActionType | null = null;
  public progress = 0;
  protected override renderSelf(ctx: CanvasRenderingContext2D): void {
    if (this.radius <= 0 || this.actionType === ActionType.PASS || !this.showImpact) return;
    if (this.actionType === ActionType.BURST && this.pass2Overload) {
      drawDissipateOverload(ctx, this.progress, Math.max(20, this.maxRadius * 0.65), false);
      return;
    }
    if (
      this.actionType !== null &&
      isAttackAction(this.actionType) &&
      this.hitBall &&
      !this.hitBody
    ) {
      drawShieldShatter(ctx, this.progress, Math.max(18, this.maxRadius), this.lightColor);
      return;
    }
    drawActionAura(
      ctx,
      this.actionType ?? ActionType.AUTO,
      this.progress,
      Math.max(18, this.maxRadius),
      this.lightColor,
      true,
    );
  }
}

function easeOutBack(x: number): number {
  if (x >= 1) return 1;
  if (x <= 0) return 0;
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

export interface QiParticle {
  element: WuXing;
  lightColor: string;
  startX: number;
  startY: number;
  startAngle: number;
  startDist: number;
  progressOffset: number;
  speedMult: number;
  spreadAngle: number;
  size: number;
  opacity: number;
}

export interface QiSourceInfo {
  x: number;
  y: number;
  element: WuXing;
  sealSize: number;
}

/** 灵气光旋节点：在天干降临前，从行动方五行主印释放灵气光尘，呈正/反向旋涡汇向中心。 */
export class QiVortexNode extends Node {
  public progress = 0;
  public owner: PlayerId = 'P1';
  public targetElement: WuXing = WuXing.WOOD;
  public centerX = 0;
  public centerY = 0;
  public particles: QiParticle[] = [];
  public sources: QiSourceInfo[] = [];

  /** 初始化克制的灵气光点群（每主印 4 颗，共 20 颗）与发射源坐标。 */
  public setup(
    board: BoardView,
    owner: PlayerId,
    targetElement: WuXing,
    centerX: number,
    centerY: number,
  ): void {
    this.owner = owner;
    this.targetElement = targetElement;
    this.centerX = centerX;
    this.centerY = centerY;
    this.progress = 0;
    this.visible = true;

    // 过滤出当前行动方的 5 个五行主印
    const matched = board.elements.filter((e) => e.player === owner);
    this.sources = matched.map((e) => ({
      x: e.x,
      y: e.y,
      element: e.element,
      sealSize: e.sealSize,
    }));

    // 克制的少数柔和灵气光点（每主印 4 颗，共 20 颗），去除全屏乱飞的白线
    this.particles = [];
    const countPerElement = 4;
    for (let i = 0; i < matched.length; i++) {
      const src = matched[i];
      const palette = WUXING_PALETTE[src.element];
      const startAngle = Math.atan2(src.y - centerY, src.x - centerX);
      const startDist = Math.hypot(src.x - centerX, src.y - centerY);

      for (let k = 0; k < countPerElement; k++) {
        this.particles.push({
          element: src.element,
          lightColor: palette.light,
          startX: src.x,
          startY: src.y,
          startAngle,
          startDist,
          progressOffset: (k / countPerElement) * 0.2,
          speedMult: 0.92 + ((i + k) % 3) * 0.04,
          spreadAngle: (((i * 3 + k) % 5) - 2) * 0.1,
          size: 2.2 + (k % 2) * 0.7,
          opacity: 0.58 + ((i + k) % 3) * 0.1,
        });
      }
    }
  }

  public reset(): void {
    this.visible = false;
    this.progress = 0;
    this.particles = [];
    this.sources = [];
  }

  protected override renderSelf(ctx: CanvasRenderingContext2D): void {
    if (!this.visible || this.progress <= 0 || this.progress >= 1) return;
    const t = this.progress;
    const isP1 = this.owner === 'P1';
    const curlDir = isP1 ? 1 : -1;

    // 1. 起点主印柔光闪烁（lighter 径向辉光，去除实心气泡圆）
    if (t < 0.5) {
      const glow = Math.sin((t / 0.5) * Math.PI);
      for (let i = 0; i < this.sources.length; i++) {
        const src = this.sources[i];
        const palette = WUXING_PALETTE[src.element];
        const glowR = src.sealSize * 1.45;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = glow * 0.42;
        if (typeof ctx.createRadialGradient === 'function') {
          const grad = ctx.createRadialGradient(src.x, src.y, 0, src.x, src.y, glowR);
          grad.addColorStop(0, '#ffffff');
          grad.addColorStop(0.35, palette.light);
          grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = grad;
        } else {
          ctx.fillStyle = palette.light;
        }
        ctx.beginPath();
        ctx.arc(src.x, src.y, glowR, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // 2. 克制的柔和灵气光点向中央聚拢（带 sin(t * π) 淡入淡出，自然衰减至 0 后清理，不硬截断）
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      const rawP = (t - p.progressOffset) / 0.72;
      if (rawP <= 0 || rawP >= 1) continue;

      const progress = Math.min(1, rawP * rawP * p.speedMult);
      const alpha = p.opacity * Math.sin(rawP * Math.PI);
      if (alpha <= 0.01) continue;

      const curAngle =
        p.startAngle + progress * Math.PI * 0.9 * curlDir + p.spreadAngle * (1 - progress);
      const curDist = p.startDist * (1 - progress);

      const px = this.centerX + curDist * Math.cos(curAngle);
      const py = this.centerY + curDist * Math.sin(curAngle);
      const moteRadius = p.size * 2.6;

      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha * 0.85));
      if (typeof ctx.createRadialGradient === 'function') {
        const grad = ctx.createRadialGradient(px, py, 0, px, py, moteRadius);
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.38, p.lightColor);
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(px, py, moteRadius, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = p.lightColor;
        ctx.beginPath();
        ctx.arc(px, py, p.size * 0.9, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();

    // 3. 中心天元气旋凝核 (0.4 ~ 0.7)：统一使用 action-effects 的渐变灵气丝带与加法辉光
    if (t >= 0.4 && t <= 0.7) {
      const vortexP = (t - 0.4) / 0.3;
      const targetPalette = WUXING_PALETTE[this.targetElement];
      ctx.save();
      ctx.translate(this.centerX, this.centerY);
      ctx.rotate(t * 12 * curlDir);
      drawActionAura(
        ctx,
        ActionType.TRANS,
        vortexP,
        Math.max(4, 22 * (1 - vortexP * 0.45)),
        targetPalette.light,
        false,
      );
      ctx.restore();
    }
  }
}
