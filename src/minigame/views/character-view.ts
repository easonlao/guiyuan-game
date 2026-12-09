/**
 * 双方对战角色视图（Layer 3）：顶部简洁回合/天干状态/双方血条与归元进度信息栏，以及直接立于
 * 左下角（P1）与右上角（P2）五行阵中心的放大 5×6 高清动态立绘。
 *
 * 数据流是单向的（`docs/LLD.md` §4）：`update(state, options)` 只读 `GameState` 快照投影
 * 回合 / 血量 / 归元进度 / 当前行动方，本视图不缓存也不改写任何核心状态。
 * 表情、受击白闪与气泡是纯表现态，由调用方（`GameScene`）触发，靠 `updateTimers(dt)` 自行衰减。
 */

import {
  ActionType,
  BoardState,
  GameState,
  INITIAL_HP,
  NodeLevel,
  PlayerId,
  Polarity,
  WuXing,
} from '../../core/types/domain.js';
import { isNodeGuiYi, isNodeKangJi } from '../../core/logic/State.js';
import type { BoardView } from './board-view.js';
import { CharacterActionState } from '../types.js';
import {
  CharacterSpriteAtlas,
  drawAnimatedCharacterSprite,
  drawCharacterSprite,
  HD_ANIM_TIMINGS,
  HD_ATLAS_COLUMNS,
  HdAnimatedAtlas,
  resolveHdAnimRow,
} from '../character-sprite.js';
import { ENERGY_ORB_PALETTE, WUXING_PALETTE } from '../pixel-art.js';
import { drawPanel, THEME } from '../theme.js';
import { drawCharacterSoftAura } from '../action-effects.js';
import { Container } from '../scene/container.js';
import { estimateTextWidth } from '../text-metrics.js';

export interface CharacterViewOptions {
  /** 视口宽度（父坐标系）。 */
  readonly width: number;
  /** 安全区顶部偏移（刘海屏），默认 24。 */
  readonly safeTop?: number;
  readonly compact?: boolean;
}

/** 投影选项：连动回合是核心状态之外的回合语义，由调用方传入。 */
export interface CharacterProjectionOptions {
  /** Keep the visual turn marker on the casting actor until the animation finishes. */
  readonly actingPlayer?: PlayerId;
  /** 当前是否处于爆发连动带来的额外行动中。 */
  readonly isExtraTurn?: boolean;
}

export interface CharacterFormationAnchor {
  readonly x: number;
  readonly y: number;
  readonly rx: number;
}

export interface CharacterFrameRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly centerX: number;
  readonly centerY: number;
}

/** 顶部五行状态栏的预览高亮或结算脉冲目标。 */
export interface WuxingSlotHighlight {
  readonly player: PlayerId;
  readonly element: WuXing;
  readonly polarity: Polarity;
  readonly delta: number;
  /** 'consume' 表示消耗己方源节点（-1 消耗），'target' 表示最终作用目标增量。 */
  readonly kind?: 'consume' | 'target';
}

/** 顶部轻量悬浮 HUD 尺寸与边距。 */
const SIDE_MARGIN = 10;
/** 顶部胶囊高度：两行信息（名字/归元进度 + 血条）。 */
const HUD_PILL_HEIGHT = 50;
/** 血条距胶囊内边距与高度。 */
const HP_BAR_PADDING = 12;
const HP_BAR_HEIGHT = 7;
const HURT_FLASH_DURATION = 0.24;

/* 配色（仅本视图使用）。 */
const EXTRA_TURN_COLOR = THEME.jade;
const TEXT_COLOR = THEME.ivory;
const MUTED_COLOR = THEME.muted;
const P1_COLOR = THEME.jade;
const P2_COLOR = THEME.rival;

function defaultFormations(width: number): Record<PlayerId, CharacterFormationAnchor> {
  const centerX = width / 2;
  const dx = Math.round(Math.min(84, Math.max(44, width * 0.18)));
  const rxP1 = Math.max(54, Math.min(108, width * 0.26));
  return {
    P1: { x: centerX - dx, y: 410, rx: rxP1 },
    P2: { x: centerX + dx, y: 266, rx: rxP1 * 0.92 },
  };
}

export class CharacterView extends Container {
  private _width: number;
  private _spriteAtlas: CharacterSpriteAtlas | null = null;
  private _hdAtlases: Partial<Record<PlayerId, HdAnimatedAtlas>> = {};
  private _hdFrames: Record<PlayerId, number> = { P1: 0, P2: 0 };
  private _hdElapsedMs: Record<PlayerId, number> = { P1: 0, P2: 0 };
  private _safeTop: number;
  private _compact: boolean;
  private _formations: Record<PlayerId, CharacterFormationAnchor>;
  private _interleavedWithBoard = false;
  /** 已上报图集加载失败的阵营：只有真失败才告警，解码中的正常空窗期不算失败。 */
  private readonly _hdAtlasFailed = new Set<PlayerId>();
  /** 已为哪些阵营打过占位告警：这个分支每帧都跑，逐帧告警会直接刷爆小游戏日志。 */
  private readonly _placeholderWarned = new Set<PlayerId>();

  private _round = 0;
  private _currentPlayer: PlayerId | null = null;
  private _isExtraTurn = false;
  /** 双方当前血量与血量上限（先手 6、后手 7），用于绘制顶部血条。 */
  private _hp: Record<PlayerId, number> = { P1: 0, P2: 0 };
  private _maxHp: Record<PlayerId, number> = { P1: 0, P2: 0 };
  private _guiYiCounts: Record<PlayerId, number> = { P1: 0, P2: 0 };
  private _boards: Record<PlayerId, BoardState | null> = { P1: null, P2: null };
  private _wuxingPreviews: readonly WuxingSlotHighlight[] = [];
  private _wuxingPulses: Array<WuxingSlotHighlight & { elapsed: number; duration: number }> = [];
  private _expressions: Record<PlayerId, CharacterActionState> = { P1: 'idle', P2: 'idle' };
  private _expressionTimers: Record<PlayerId, number> = { P1: 0, P2: 0 };
  private _hurtFlashTimers: Record<PlayerId, number> = { P1: 0, P2: 0 };
  private _bubbles: Record<PlayerId, { text: string; timer: number } | null> = {
    P1: null,
    P2: null,
  };
  private _bannerText = '';
  private _bannerSubText = '';
  /** 角色呼吸与悬空微浮动画的累积时间（秒）。 */
  private _tick = 0;
  private readonly motions: Partial<
    Record<
      PlayerId,
      { action: ActionType; elapsed: number; flight: number; total: number; element?: WuXing }
    >
  > = {};

  private readonly transitions: Partial<
    Record<
      PlayerId,
      { from: CharacterActionState; fromFrame?: number; elapsed: number; duration: number }
    >
  > = {};

  private changePose(player: PlayerId, pose: CharacterActionState, duration = 0): boolean {
    const previous = this._expressions[player];
    if (previous === pose) {
      if (pose === 'hurt') {
        this._hdFrames[player] = 0;
        this._hdElapsedMs[player] = 0;
        return true;
      }
      return false;
    }
    if (duration > 0) {
      this.transitions[player] = {
        from: previous,
        fromFrame: this._hdFrames[player],
        elapsed: 0,
        duration,
      };
    } else {
      delete this.transitions[player];
    }
    this._expressions[player] = pose;
    this._hdFrames[player] = 0;
    this._hdElapsedMs[player] = 0;
    return true;
  }

  /** Anticipation, release and recovery share the rune clock, including custom playback durations. */
  public playAction(
    player: PlayerId,
    action: ActionType,
    flight: number,
    impact: number,
    element?: WuXing,
  ): void {
    const initialPose: CharacterActionState =
      action === ActionType.BURST_ATK ? 'burst' : action === ActionType.ATK ? 'attack' : 'cast';
    const wasSamePose = this._expressions[player] === initialPose;
    this.setExpression(
      player,
      initialPose,
      0,
      action === ActionType.BURST_ATK || action === ActionType.ATK
        ? Math.min(0.05, flight * 0.1)
        : Math.min(0.08, flight * 0.18),
    );
    if (wasSamePose) {
      this._hdFrames[player] = 0;
      this._hdElapsedMs[player] = 0;
    }
    this.motions[player] = { action, elapsed: 0, flight, total: flight + impact, element };
  }

  private motionOffset(player: PlayerId): { x: number; y: number } | undefined {
    const motion = this.motions[player];
    if (motion === undefined) return undefined;
    const t = motion.elapsed / motion.flight;
    const direction = player === 'P1' ? 1 : -1;
    if (t < 0.18)
      return {
        x: -direction * 1.5 * Math.sin((t / 0.18) * Math.PI),
        y: Math.sin((t / 0.18) * Math.PI),
      };
    const attack = motion.action === ActionType.ATK || motion.action === ActionType.BURST_ATK;
    const release = Math.sin(Math.min(1, (t - 0.18) / 0.82) * Math.PI);
    const recovery = Math.max(
      0,
      1 - (motion.elapsed - motion.flight) / (motion.total - motion.flight),
    );
    return {
      x: attack ? direction * 2.5 * release : 0,
      y: t < 1 ? -release * 1.5 : -Math.sin(recovery * Math.PI),
    };
  }

  public constructor(options: CharacterViewOptions) {
    super();
    this._width = options.width;
    this._safeTop = options.safeTop ?? 24;
    this._compact = options.compact ?? false;
    this._formations = defaultFormations(this._width);
  }

  /** 是否由 `BoardView` 穿插渲染角色（场景层开启，避免与独立 HUD 重复绘制立绘）。 */
  public setInterleavedWithBoard(interleaved: boolean): void {
    this._interleavedWithBoard = interleaved;
  }

  /** 同步双阵中心与半径，使双方高清立绘直接立于各自五行阵中心。 */
  public syncWithBoard(board: BoardView): void {
    const layout = board.layout;
    this._formations = {
      P1: { x: layout.p1CenterX, y: layout.p1CenterY, rx: layout.innerRadius },
      P2: { x: layout.p2CenterX, y: layout.p2CenterY, rx: layout.outerRadius },
    };
  }

  /** 获取指定玩家立绘绘制框与中心坐标（阵心落点置于角色腰胯与小腿之间，让 5 颗太极球干净环绕身周）。 */
  public getCharacterFrame(player: PlayerId): CharacterFrameRect {
    const anchor = this._formations[player];
    const heightScale = player === 'P2' ? 2.3 : 2.02;
    const height = Math.max(150, Math.round(anchor.rx * heightScale));
    const width = Math.max(170, Math.round(height * 1.16));
    return {
      x: anchor.x - width / 2,
      y: anchor.y - height * 0.66,
      width,
      height,
      centerX: anchor.x,
      centerY: anchor.y,
    };
  }

  /** 获取施法者入体/出体锚点坐标（P1 对齐胸前合印双手，P2 对齐胸口青蓝道核中心）。 */
  public getPalmPosition(player: PlayerId): { x: number; y: number } {
    const frame = this.getCharacterFrame(player);
    if (player === 'P1') {
      const drawW = frame.height * (292 / 256);
      return {
        x: frame.centerX + drawW * 0.04,
        y: frame.y + frame.height * 0.322 - 2,
      };
    }
    const drawW = frame.height * (249 / 256);
    return {
      x: frame.centerX - drawW * 0.084,
      y: frame.y + frame.height * 0.325 - 2,
    };
  }

  /** 获取角色胸口/道核中心坐标：致道损（0→-1）贯体冲击波与受击反馈落点。 */
  public getChestPosition(player: PlayerId): { x: number; y: number } {
    const frame = this.getCharacterFrame(player);
    if (player === 'P2') {
      const drawW = frame.height * (249 / 256);
      return {
        x: frame.centerX - drawW * 0.084,
        y: frame.y + frame.height * 0.325 - 2,
      };
    }
    return {
      x: frame.centerX,
      y: frame.y + frame.height * 0.325 - 2,
    };
  }

  /** 获取受击白闪剩余强度（0..1）。 */
  public getHurtFlash(player: PlayerId): number {
    return Math.min(1, Math.max(0, this._hurtFlashTimers[player] / HURT_FLASH_DURATION));
  }

  /** Hosts inject per-player 5×6 HD animated atlases once decoded. */
  public setHdAtlas(player: PlayerId, atlas: HdAnimatedAtlas | null): void {
    if (
      atlas !== null &&
      Number.isFinite(atlas.width) &&
      Number.isFinite(atlas.height) &&
      atlas.width > 0 &&
      atlas.height > 0
    ) {
      this._hdAtlases[player] = atlas;
      this._hdAtlasFailed.delete(player);
    } else {
      delete this._hdAtlases[player];
      // 宿主只在加载/解码失败时回调 `null`：记下来，占位态才告警（解码中的空窗期不算失败）。
      this._hdAtlasFailed.add(player);
    }
  }

  /** Hosts inject the decoded image only after loading has completed. */
  public setSpriteAtlas(atlas: CharacterSpriteAtlas | null): void {
    this._spriteAtlas =
      atlas !== null &&
      Number.isFinite(atlas.width) &&
      Number.isFinite(atlas.height) &&
      atlas.width > 0 &&
      atlas.height > 0
        ? atlas
        : null;
  }

  /** 回合数（未投影时为 0）。 */
  public get round(): number {
    return this._round;
  }

  /** 当前行动方（未投影时为 null）。 */
  public get currentPlayer(): PlayerId | null {
    return this._currentPlayer;
  }

  /** 当前是否处于连动额外行动。 */
  public get isExtraTurn(): boolean {
    return this._isExtraTurn;
  }

  /** 指定玩家的当前血量（未投影时为 0）。 */
  public hpOf(player: PlayerId): number {
    return this._hp[player];
  }

  /** 指定玩家的血量上限（未投影时为 0）。 */
  public maxHpOf(player: PlayerId): number {
    return this._maxHp[player];
  }

  /** 指定玩家的归元节点数（0..5）。 */
  public guiYiCountOf(player: PlayerId): number {
    return this._guiYiCounts[player];
  }

  /** 当前横幅主文案。 */
  public get bannerText(): string {
    return this._bannerText;
  }

  /** 当前横幅副文案。 */
  public get bannerSubText(): string {
    return this._bannerSubText;
  }

  /** 按只读快照投影回合、血量、归元进度与当前行动方。 */
  public update(state: GameState, options: CharacterProjectionOptions = {}): void {
    this._round = state.round;
    this._currentPlayer = options.actingPlayer ?? state.currentPlayer;
    this._isExtraTurn = options.isExtraTurn ?? false;
    this._hp = { P1: state.players.P1.hp, P2: state.players.P2.hp };
    this._maxHp = { P1: INITIAL_HP.P1, P2: INITIAL_HP.P2 };
    this._boards = { P1: state.players.P1.board, P2: state.players.P2.board };
    this._guiYiCounts = {
      P1: Object.values(state.players.P1.board).filter((node) => isNodeGuiYi(node)).length,
      P2: Object.values(state.players.P2.board).filter((node) => isNodeGuiYi(node)).length,
    };
  }

  /** 视口自适应（安全区与宽度变化时调用）。 */
  public resize(width: number, safeTop?: number, compact?: boolean): void {
    this._width = width;
    this._safeTop = safeTop ?? this._safeTop;
    this._compact = compact ?? this._compact;
    this._formations = defaultFormations(this._width);
  }

  /**
   * 表情反馈：`holdSeconds` 秒后自动回落待机；`holdSeconds <= 0` 表示**持续**到下一次表情
   * 覆盖或 `resetFeedback()`（终局胜 / 负用）。重复触发会重新计时。
   */
  public setExpression(
    player: PlayerId,
    expression: CharacterActionState,
    holdSeconds = 0.6,
    transitionSeconds = 0,
  ): void {
    delete this.motions[player];
    this.changePose(player, expression, transitionSeconds);
    this._expressionTimers[player] = expression === 'idle' ? 0 : Math.max(0, holdSeconds);
    if (expression === 'hurt') {
      this._hurtFlashTimers[player] = HURT_FLASH_DURATION;
    }
  }

  /** 指定玩家当前的表情。 */
  public getExpression(player: PlayerId): CharacterActionState {
    return this._expressions[player];
  }

  /** 清空双方表情与气泡（重开一局时调用）：终局胜 / 负的持续姿势不跨局残留。 */
  public resetFeedback(): void {
    for (const player of PLAYER_IDS) {
      delete this.motions[player];
      delete this.transitions[player];
      this._expressions[player] = 'idle';
      this._expressionTimers[player] = 0;
      this._hurtFlashTimers[player] = 0;
      this._bubbles[player] = null;
    }
  }

  /** 气泡播报：`holdSeconds` 秒后消散。 */
  public announce(player: PlayerId, text: string, holdSeconds = 1.6): void {
    this._bubbles[player] = { text, timer: Math.max(0, holdSeconds) };
  }

  /** 指定玩家当前的气泡文案（无气泡时为 null）。 */
  public getBubble(player: PlayerId): string | null {
    return this._bubbles[player]?.text ?? null;
  }

  /** 横幅播报：主文案 + 可选副文案，常驻直到下一次播报。 */
  public showBanner(mainText: string, subText = ''): void {
    this._bannerText = mainText;
    this._bannerSubText = subText;
  }

  /** 设置按钮悬停/按住时顶部五行状态栏的高亮呼吸预览。 */
  public setWuxingPreview(highlights: readonly WuxingSlotHighlight[] | null): void {
    this._wuxingPreviews = highlights ?? [];
  }

  /** 触发结算瞬间顶部五行状态栏对应极性槽的脉冲闪烁（+1 暖金/本色脉冲，-1 赤红碎裂脉冲）。 */
  public triggerWuxingPulse(
    player: PlayerId,
    element: WuXing,
    polarity: Polarity,
    delta: number,
    duration = 0.45,
  ): void {
    this._wuxingPulses.push({ player, element, polarity, delta, elapsed: 0, duration });
  }

  /** 由调用方每帧驱动（秒）：推进呼吸动画与表情/气泡的衰减。 */
  public updateTimers(dt: number): void {
    this._tick += dt;
    if (this._wuxingPulses.length > 0) {
      this._wuxingPulses = this._wuxingPulses.filter((pulse) => {
        pulse.elapsed += dt;
        return pulse.elapsed < pulse.duration;
      });
    }
    for (const player of PLAYER_IDS) {
      const hasHdAtlas = this._hdAtlases[player] !== undefined;
      let hdOneShotActive = false;
      if (hasHdAtlas) {
        const pose = this._expressions[player];
        const rowKey = resolveHdAnimRow(pose);
        const timing = HD_ANIM_TIMINGS[player][rowKey];
        hdOneShotActive = !timing.loop && pose !== 'win' && pose !== 'lose' && pose !== 'idle';
        this._hdElapsedMs[player] += dt * 1000;
        const maxStep = (timing.frames ? timing.frames.length : HD_ATLAS_COLUMNS) - 1;
        while (true) {
          const dur = timing.durationsMs[this._hdFrames[player]] ?? 150;
          if (this._hdElapsedMs[player] < dur) break;
          this._hdElapsedMs[player] -= dur;
          if (this._hdFrames[player] < maxStep) {
            this._hdFrames[player] += 1;
          } else if (timing.loop) {
            this._hdFrames[player] = 0;
          } else {
            this._hdElapsedMs[player] = 0;
            if (hdOneShotActive) {
              hdOneShotActive = false;
              this._expressionTimers[player] = 0;
              delete this.motions[player];
              this.changePose(player, 'idle', 0.08);
            }
            break;
          }
        }
      }
      const transition = this.transitions[player];
      if (transition !== undefined) {
        transition.elapsed += dt;
        if (transition.elapsed >= transition.duration) delete this.transitions[player];
      }
      const motion = this.motions[player];
      if (motion !== undefined) {
        motion.elapsed += dt;
        if (!hasHdAtlas) {
          const releaseAt = motion.flight * 0.18;
          const recoverAt = motion.flight + (motion.total - motion.flight) * 0.75;
          const recovering = motion.elapsed >= recoverAt;
          const isBurstAtk = motion.action === ActionType.BURST_ATK;
          const isAtk = motion.action === ActionType.ATK;
          const pose = recovering ? 'idle' : isBurstAtk ? 'burst' : isAtk ? 'attack' : 'cast';
          const duration = recovering
            ? Math.min(0.08, (motion.total - motion.flight) * 0.25)
            : Math.min(0.08, motion.flight * 0.18);
          if (this.changePose(player, pose, duration)) {
            const next = this.transitions[player];
            if (next !== undefined) {
              next.elapsed = Math.max(0, motion.elapsed - (recovering ? recoverAt : releaseAt));
              if (next.elapsed >= next.duration) delete this.transitions[player];
            }
          }
        }
        if (motion.elapsed >= motion.total) delete this.motions[player];
      }
      if (this._expressionTimers[player] > 0) {
        this._expressionTimers[player] -= dt;
        if (this._expressionTimers[player] <= 0) {
          this._expressionTimers[player] = 0;
          if (!hdOneShotActive) {
            this.changePose(player, 'idle', 0.08);
          }
        }
      }
      if (this._hurtFlashTimers[player] > 0) {
        this._hurtFlashTimers[player] = Math.max(0, this._hurtFlashTimers[player] - dt);
      }
      const bubble = this._bubbles[player];
      if (bubble !== null) {
        bubble.timer -= dt;
        if (bubble.timer <= 0) {
          this._bubbles[player] = null;
        }
      }
    }
  }

  /**
   * 渲染层：穿插模式（挂入 `BoardView` 前后半圈之间时）仅画顶部简洁信息栏；
   * 独立渲染时先画双阵中心立绘，再画顶部信息栏。
   */
  protected override renderSelf(ctx: CanvasRenderingContext2D): void {
    if (!this._interleavedWithBoard) {
      this.renderCharacters(ctx);
    }
    this.renderHud(ctx);
  }

  /** 绘制双方阵心放大动态立绘（由 `BoardView` 在后半圈与前半圈之间穿插调用）。 */
  public renderCharacters(ctx: CanvasRenderingContext2D): void {
    for (const player of PLAYER_IDS) {
      this.drawCharacterAtFormation(ctx, player);
    }
  }

  /** 绘制顶部「左-中-右」轻量悬浮 HUD（左右双侧紧凑微光胶囊，中间悬浮回合与行动提示字）。 */
  public renderHud(ctx: CanvasRenderingContext2D): void {
    this.drawTopFloatingHud(ctx);
  }

  private drawHudCapsule(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    width: number,
    height: number,
    fillColor: string,
    strokeColor: string,
  ): void {
    const radius = Math.min(height / 2, width / 2);
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(x, y, width, height, radius);
    } else {
      ctx.rect(x, y, width, height);
    }
    ctx.fillStyle = fillColor;
    ctx.fill();
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  /**
   * 绘制一条血条：底槽 + 按剩余血量比例填充。
   * 每一点血之间画一道细分隔，让玩家能直接数出「还剩几血」（先手 6、后手 7）。
   */
  private drawHpBar(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    width: number,
    hp: number,
    maxHp: number,
  ): void {
    const height = HP_BAR_HEIGHT;
    const radius = height / 2;
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(x, y, width, height, radius);
    } else {
      ctx.rect(x, y, width, height);
    }
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.fill();

    const safeMax = Math.max(1, maxHp);
    const ratio = Math.max(0, Math.min(1, hp / safeMax));
    if (ratio <= 0) {
      return;
    }
    const fillWidth = width * ratio;
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(x, y, fillWidth, height, radius);
    } else {
      ctx.rect(x, y, fillWidth, height);
    }
    ctx.fillStyle = THEME.damage;
    ctx.fill();

    // 每一点血之间的分隔线：只画在已填充的范围内
    ctx.fillStyle = 'rgba(8, 27, 34, 0.55)';
    const segment = width / safeMax;
    for (let i = 1; i < safeMax; i++) {
      const dividerX = x + segment * i;
      if (dividerX >= x + fillWidth) {
        break;
      }
      ctx.fillRect(dividerX - 0.5, y + 1, 1, height - 2);
    }
  }

  private drawTopFloatingHud(ctx: CanvasRenderingContext2D): void {
    const topY = this._safeTop + 6;
    const pillWidth = Math.min(112, Math.max(84, Math.round(this._width * 0.275)));
    const p1Active = this._currentPlayer === 'P1';
    const p2Active = this._currentPlayer === 'P2';

    ctx.save();
    // 左侧：P1 紧凑暗金微光胶囊
    const p1X = SIDE_MARGIN;
    this.drawHudCapsule(
      ctx,
      p1X,
      topY,
      pillWidth,
      HUD_PILL_HEIGHT,
      'rgba(14, 34, 40, 0.52)',
      p1Active ? 'rgba(216, 184, 118, 0.78)' : 'rgba(216, 184, 118, 0.34)',
    );
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.font = `bold 12px ${THEME.font}`;
    ctx.fillStyle = THEME.gold;
    ctx.fillText(`你 ${this._hp.P1}/${this._maxHp.P1}`, p1X + HP_BAR_PADDING, topY + 13);
    ctx.font = `11px ${THEME.font}`;
    ctx.textAlign = 'right';
    ctx.fillStyle = P1_COLOR;
    ctx.fillText(`归元 ${this._guiYiCounts.P1}/5`, p1X + pillWidth - HP_BAR_PADDING, topY + 13);
    this.drawHpBar(
      ctx,
      p1X + HP_BAR_PADDING,
      topY + 26,
      pillWidth - HP_BAR_PADDING * 2,
      this._hp.P1,
      this._maxHp.P1,
    );

    // 右侧：P2 紧凑暗青微光胶囊
    const p2X = this._width - SIDE_MARGIN - pillWidth;
    this.drawHudCapsule(
      ctx,
      p2X,
      topY,
      pillWidth,
      HUD_PILL_HEIGHT,
      'rgba(12, 30, 38, 0.52)',
      p2Active ? 'rgba(134, 184, 203, 0.78)' : 'rgba(134, 184, 203, 0.34)',
    );
    ctx.textAlign = 'left';
    ctx.font = `bold 12px ${THEME.font}`;
    ctx.fillStyle = P2_COLOR;
    ctx.fillText(`天道 ${this._hp.P2}/${this._maxHp.P2}`, p2X + HP_BAR_PADDING, topY + 13);
    ctx.font = `11px ${THEME.font}`;
    ctx.textAlign = 'right';
    ctx.fillStyle = MUTED_COLOR;
    ctx.fillText(`归元 ${this._guiYiCounts.P2}/5`, p2X + pillWidth - HP_BAR_PADDING, topY + 13);
    this.drawHpBar(
      ctx,
      p2X + HP_BAR_PADDING,
      topY + 26,
      pillWidth - HP_BAR_PADDING * 2,
      this._hp.P2,
      this._maxHp.P2,
    );

    // 顶部左右双侧「五行状态栏」（固定顺序：木 火 土 金 水，每格 22~26px 宽、留足间距）
    const statusBarY = topY + HUD_PILL_HEIGHT + 8;
    const statusCellGap = 4;
    const maxBarBudget = Math.floor((this._width - SIDE_MARGIN * 2 - 48) / 2);
    const statusCellW = Math.max(
      22,
      Math.min(26, Math.floor((maxBarBudget - statusCellGap * 4) / 5)),
    );
    const statusBarWidth = statusCellW * 5 + statusCellGap * 4;
    if (this._boards.P1 !== null) {
      this.drawWuxingStatusBar(ctx, p1X, statusBarY, statusBarWidth, this._boards.P1, 'P1');
    }
    if (this._boards.P2 !== null) {
      this.drawWuxingStatusBar(
        ctx,
        this._width - SIDE_MARGIN - statusBarWidth,
        statusBarY,
        statusBarWidth,
        this._boards.P2,
        'P2',
      );
    }

    // 中间：仅保留清晰易读的「回合 x」与当前行动方提示（「你的回合」/「天道回合」），适当放大字号与行距。
    // 血量版没有回合上限（只在兜底回合才结算），所以不再显示「x/上限」。
    const centerX = this._width / 2;
    const centerGap = Math.max(40, this._width - (SIDE_MARGIN + pillWidth) * 2 - 10);
    const fullTextWidth = Math.max(80, this._width - SIDE_MARGIN * 2 - 16);
    const roundFontSize = this._width < 350 ? 12 : 13;
    const turnFontSize = this._width < 350 ? 13 : 14;

    ctx.textAlign = 'center';
    ctx.font = `bold ${roundFontSize}px ${THEME.font}`;
    ctx.fillStyle = this._isExtraTurn ? EXTRA_TURN_COLOR : MUTED_COLOR;
    ctx.fillText(`回合 ${this._round}${this._isExtraTurn ? ' · 连动' : ''}`, centerX, topY + 11);

    const hasBanner = this._bannerText !== '' || this._bannerSubText !== '';
    const turnLabel =
      this._currentPlayer === 'P1'
        ? '你的回合'
        : this._currentPlayer === 'P2'
          ? '天道回合'
          : '等待开局';
    const turnColor =
      this._currentPlayer === 'P1'
        ? P1_COLOR
        : this._currentPlayer === 'P2'
          ? P2_COLOR
          : TEXT_COLOR;

    if (!hasBanner) {
      ctx.font = `bold ${turnFontSize}px ${THEME.font}`;
      ctx.fillStyle = turnColor;
      ctx.fillText(turnLabel, centerX, topY + 32);
      ctx.restore();
      return;
    }

    const fitsInCenter =
      this._bannerText !== '' && estimateTextWidth(this._bannerText, turnFontSize) <= centerGap;
    if (fitsInCenter) {
      ctx.font = `bold ${turnFontSize}px ${THEME.font}`;
      ctx.fillStyle = this._bannerSubText === '' ? turnColor : TEXT_COLOR;
      ctx.fillText(this._bannerText, centerX, topY + 32);
      if (this._bannerSubText !== '') {
        const subLines = wrapText(this._bannerSubText, fullTextWidth, 12, this._compact ? 2 : 3);
        let cursor = this._compact ? topY + 49 : statusBarY + 46;
        ctx.font = `12px ${THEME.font}`;
        ctx.fillStyle = MUTED_COLOR;
        for (const line of subLines) {
          ctx.fillText(line, centerX, cursor);
          cursor += 15;
        }
      }
    } else {
      ctx.font = `bold ${turnFontSize}px ${THEME.font}`;
      ctx.fillStyle = turnColor;
      ctx.fillText(turnLabel, centerX, topY + 32);

      const mainLines = wrapText(this._bannerText, fullTextWidth, 13, this._compact ? 1 : 2);
      const subLines = wrapText(this._bannerSubText, fullTextWidth, 12, this._compact ? 2 : 3);
      let cursor = statusBarY + 46;
      ctx.font = `bold 13px ${THEME.font}`;
      ctx.fillStyle = TEXT_COLOR;
      for (const line of mainLines) {
        ctx.fillText(line, centerX, cursor);
        cursor += 16;
      }
      ctx.font = `12px ${THEME.font}`;
      ctx.fillStyle = MUTED_COLOR;
      for (const line of subLines) {
        ctx.fillText(line, centerX, cursor);
        cursor += 15;
      }
    }

    ctx.restore();
  }

  /**
   * 顶部「五行状态栏」：按 木 火 土 金 水 固定顺序横向排列 5 格，
   * 每格顶部标元素单字、底部左右分瓣清晰显示 阴/阳 3 档状态（0 空心 / 1 半亮 / 2 满亮高光，2+2 亢极带赤橙外框），
   * 并支持按钮预览高亮呼吸与结算瞬间脉冲闪烁。
   */
  private drawWuxingStatusBar(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    width: number,
    board: BoardState,
    player: PlayerId,
  ): void {
    const gap = 4;
    const cellW = (width - gap * (WUXING_ORDER.length - 1)) / WUXING_ORDER.length;
    const cellH = 34;
    // 稳定呼吸曲线（4 rad/s、0.65..1.0），避免悬停/点按预览闪烁
    const breath = 0.65 + 0.35 * (0.5 + 0.5 * Math.sin(this._tick * 4));
    const floatingBadges: Array<{
      x: number;
      y: number;
      text: string;
      tone: 'gain' | 'damage' | 'consume';
    }> = [];

    ctx.save();
    for (let i = 0; i < WUXING_ORDER.length; i += 1) {
      const element = WUXING_ORDER[i];
      const node = board[element];
      const elemPal = WUXING_PALETTE[element];
      const orbPal = ENERGY_ORB_PALETTE[element];
      const guiYi = isNodeGuiYi(node);
      const kangJi = isNodeKangJi(node);

      const cellPreviews = this._wuxingPreviews.filter(
        (h) => h.player === player && h.element === element,
      );
      const yinPreview = cellPreviews.find((h) => h.polarity === Polarity.YIN);
      const yangPreview = cellPreviews.find((h) => h.polarity === Polarity.YANG);
      const yinPulse = this._wuxingPulses.find(
        (p) => p.player === player && p.element === element && p.polarity === Polarity.YIN,
      );
      const yangPulse = this._wuxingPulses.find(
        (p) => p.player === player && p.element === element && p.polarity === Polarity.YANG,
      );
      const activePreview = yinPreview ?? yangPreview;
      const activePulse = yinPulse ?? yangPulse;
      const pulseP =
        activePulse !== undefined
          ? Math.min(1, activePulse.elapsed / Math.max(0.01, activePulse.duration))
          : 0;
      const pulseScale = activePulse !== undefined ? 1 + 0.22 * Math.sin(pulseP * Math.PI) : 1;

      const cx = x + i * (cellW + gap);
      const cy = y;

      ctx.save();
      if (pulseScale !== 1) {
        const midX = cx + cellW / 2;
        const midY = cy + cellH / 2;
        ctx.translate(midX, midY);
        ctx.scale(pulseScale, pulseScale);
        ctx.translate(-midX, -midY);
      }

      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(cx, cy, cellW, cellH, 5);
      } else {
        ctx.rect(cx, cy, cellW, cellH);
      }
      ctx.fillStyle = kangJi
        ? 'rgba(72, 26, 14, 0.88)'
        : guiYi
          ? 'rgba(26, 46, 36, 0.86)'
          : 'rgba(14, 22, 38, 0.82)';
      ctx.fill();

      let borderStroke = kangJi
        ? 'rgba(255, 118, 56, 0.98)'
        : guiYi
          ? 'rgba(236, 204, 132, 0.94)'
          : 'rgba(205, 222, 248, 0.38)';
      let borderWidth = kangJi ? 1.8 : guiYi ? 1.35 : 0.95;
      if (activePreview !== undefined) {
        borderStroke =
          activePreview.kind === 'consume'
            ? '#f6ad55'
            : activePreview.delta < 0
              ? '#ff5c5c'
              : '#ffd875';
        borderWidth = 1.6;
      }
      if (activePulse !== undefined) {
        borderStroke = activePulse.delta < 0 ? '#ff4d4d' : '#ffe388';
        borderWidth = 2.0;
      }
      ctx.strokeStyle = borderStroke;
      ctx.lineWidth = borderWidth;
      ctx.stroke();

      // 悬停/选中预览时格周亮起稳定呼吸提示光框
      if (activePreview !== undefined) {
        ctx.save();
        ctx.globalAlpha *= breath;
        ctx.strokeStyle =
          activePreview.kind === 'consume'
            ? '#fbd38d'
            : activePreview.delta < 0
              ? '#ff7070'
              : '#ffe494';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        if (typeof ctx.roundRect === 'function') {
          ctx.roundRect(cx - 1.5, cy - 1.5, cellW + 3, cellH + 3, 6);
        } else {
          ctx.rect(cx - 1.5, cy - 1.5, cellW + 3, cellH + 3);
        }
        ctx.stroke();
        ctx.restore();
      }

      // 元素名称与五行色
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `bold 10px ${THEME.font}`;
      ctx.fillStyle = elemPal.light;
      ctx.fillText(elemPal.name, cx + cellW / 2, cy + 8.5);

      // 底部「左（阴）| 右（阳）」两枚独立竖条
      const slotW = Math.max(7, Math.floor((cellW - 7) / 2));
      const slotH = 14;
      const slotY = cy + 16;
      const yinX = cx + cellW / 2 - slotW - 1.25;
      const yangX = cx + cellW / 2 + 1.25;
      this.drawPolarityMiniSlot(
        ctx,
        yinX,
        slotY,
        slotW,
        slotH,
        node.yin,
        orbPal.yin,
        orbPal.yinRim,
        false,
        yinPreview,
        yinPulse,
        breath,
        elemPal.light,
      );
      this.drawPolarityMiniSlot(
        ctx,
        yangX,
        slotY,
        slotW,
        slotH,
        node.yang,
        orbPal.yang,
        orbPal.yangRim,
        true,
        yangPreview,
        yangPulse,
        breath,
        elemPal.light,
      );

      // 收集本格浮动角标（-1 消耗挂对应极性侧下方，+1/+2/-1/-2 浮在目标格上方）
      const consumeHighlight = cellPreviews.find((h) => h.kind === 'consume');
      if (consumeHighlight !== undefined) {
        const slotCenterX =
          consumeHighlight.polarity === Polarity.YIN ? yinX + slotW / 2 : yangX + slotW / 2;
        floatingBadges.push({
          x: slotCenterX,
          y: cy + cellH + 11,
          text: '-1 消耗',
          tone: 'consume',
        });
      }
      const targetHighlights = cellPreviews.filter((h) => h.kind !== 'consume');
      if (targetHighlights.length > 0) {
        const totalDelta = targetHighlights.reduce((sum, item) => sum + item.delta, 0);
        if (totalDelta !== 0) {
          floatingBadges.push({
            x: cx + cellW / 2,
            y: cy - 6,
            text: totalDelta > 0 ? `+${totalDelta}` : String(totalDelta),
            tone: totalDelta > 0 ? 'gain' : 'damage',
          });
        }
      }
      ctx.restore();
    }
    for (const badge of floatingBadges) {
      this.drawStatusPreviewBadge(ctx, badge.x, badge.y, badge.text, badge.tone);
    }
    ctx.restore();
  }

  private drawStatusPreviewBadge(
    ctx: CanvasRenderingContext2D,
    centerX: number,
    centerY: number,
    text: string,
    tone: 'gain' | 'damage' | 'consume',
  ): void {
    const fontSize = tone === 'consume' ? 9.5 : 10.5;
    const width = Math.max(
      tone === 'consume' ? 42 : 24,
      Math.ceil(estimateTextWidth(text, fontSize) + 10),
    );
    const height = 15;
    const clampedX = Math.max(
      SIDE_MARGIN + width / 2,
      Math.min(this._width - SIDE_MARGIN - width / 2, centerX),
    );
    const x = Math.round(clampedX - width / 2);
    const y = Math.round(centerY - height / 2);
    const fill =
      tone === 'gain'
        ? 'rgba(10, 34, 30, 0.94)'
        : tone === 'consume'
          ? 'rgba(42, 22, 12, 0.94)'
          : 'rgba(44, 14, 18, 0.94)';
    const stroke = tone === 'gain' ? '#80d6ba' : tone === 'consume' ? '#f6ad55' : '#ff6b6b';
    const textColor = tone === 'gain' ? '#b8ffe6' : tone === 'consume' ? '#fbd38d' : '#ff9e9e';

    ctx.save();
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(x, y, width, height, height / 2);
    } else {
      ctx.rect(x, y, width, height);
    }
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.1;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `bold ${fontSize}px ${THEME.font}`;
    ctx.fillStyle = textColor;
    ctx.fillText(text, clampedX, y + height / 2 + 0.5);
    ctx.restore();
  }

  private drawPolarityMiniSlot(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    level: NodeLevel,
    fillColor: string,
    rimColor: string,
    isYang: boolean,
    preview?: WuxingSlotHighlight,
    pulse?: WuxingSlotHighlight & { elapsed: number; duration: number },
    breath = 1,
    elemLightColor = '#ffd875',
  ): void {
    const jitterX =
      pulse !== undefined && pulse.delta < 0
        ? Math.sin((pulse.elapsed / pulse.duration) * Math.PI * 6) * 1.4
        : 0;
    const sx = x + jitterX;

    if (level === 0) {
      // 虚空 (0)：空心暗框
      ctx.fillStyle = 'rgba(12, 18, 32, 0.65)';
      ctx.fillRect(sx, y, w, h);
      ctx.strokeStyle = 'rgba(182, 202, 232, 0.48)';
      ctx.lineWidth = 0.95;
      ctx.strokeRect(sx, y, w, h);
    } else if (level === 1) {
      // 半亮 (1)：半亮实色（阴冷暗 / 阳暖亮）
      ctx.fillStyle = 'rgba(12, 18, 32, 0.55)';
      ctx.fillRect(sx, y, w, h);
      ctx.strokeStyle = isYang ? 'rgba(255, 224, 165, 0.68)' : 'rgba(165, 212, 245, 0.65)';
      ctx.lineWidth = 0.85;
      ctx.strokeRect(sx, y, w, h);
      const halfH = Math.ceil(h * 0.56);
      ctx.fillStyle = isYang ? fillColor : rimColor;
      ctx.fillRect(sx, y + h - halfH, w, halfH);
      ctx.fillStyle = isYang ? 'rgba(255, 248, 220, 0.62)' : 'rgba(200, 236, 255, 0.52)';
      ctx.fillRect(sx, y + h - halfH, w, 1.3);
    } else {
      // 满亮 (2)：饱满高亮 + 白金高光点
      ctx.fillStyle = isYang ? fillColor : rimColor;
      ctx.fillRect(sx, y, w, h);
      ctx.strokeStyle = isYang ? 'rgba(255, 245, 205, 0.86)' : 'rgba(210, 242, 255, 0.84)';
      ctx.lineWidth = 0.9;
      ctx.strokeRect(sx, y, w, h);
      ctx.fillStyle = '#fff8dc';
      ctx.beginPath();
      ctx.arc(sx + w / 2, y + 3.4, Math.min(2.1, w * 0.28), 0, Math.PI * 2);
      ctx.fill();
    }

    // 悬停/选中预览：具体阴/阳侧亮起稳定呼吸提示光框（消耗侧使用琥珀高亮）
    if (preview !== undefined) {
      ctx.save();
      ctx.globalAlpha *= breath;
      ctx.strokeStyle =
        preview.kind === 'consume' ? '#f6ad55' : preview.delta < 0 ? '#ff5252' : '#ffd875';
      ctx.lineWidth = 1.65;
      ctx.strokeRect(sx - 1, y - 1, w + 2, h + 2);
      ctx.restore();
    }

    // 结算瞬间脉冲光效（+1 暖金/本色脉冲，-1 赤红碎裂脉冲）
    if (pulse !== undefined) {
      const p = Math.min(1, pulse.elapsed / pulse.duration);
      const fade = Math.sin(p * Math.PI);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha *= fade;
      const pulseColor = pulse.delta < 0 ? '#ff4d4d' : elemLightColor;
      ctx.strokeStyle = pulse.delta < 0 ? '#ff6b35' : '#ffd875';
      ctx.lineWidth = 1.8 * (1 - p * 0.4) + 0.6;
      const expand = 1 + p * 3.2;
      ctx.strokeRect(sx - expand, y - expand, w + expand * 2, h + expand * 2);
      ctx.fillStyle = pulseColor;
      ctx.globalAlpha *= 0.5;
      ctx.fillRect(sx, y, w, h);
      ctx.restore();
    }
  }

  private drawCharacterAtFormation(ctx: CanvasRenderingContext2D, player: PlayerId): void {
    const hdAtlas = this._hdAtlases[player];
    // 图集不可用不等于「这里没有角色」：走占位剪影（见 `drawCharacterPlaceholder`），
    // 站位锚点与正常立绘共用同一个 `CharacterFrameRect`。
    const frame = this.getCharacterFrame(player);
    const expression = this._expressions[player];
    const hurtFlash = this.getHurtFlash(player);
    const baseMotion = this.motionOffset(player);
    const hurtShake =
      hurtFlash > 0
        ? {
            x: Math.sin(this._tick * 58) * 4 * hurtFlash,
            y: Math.cos(this._tick * 47) * 2 * hurtFlash,
          }
        : undefined;
    const combinedMotion =
      baseMotion !== undefined || hurtShake !== undefined
        ? {
            x: (baseMotion?.x ?? 0) + (hurtShake?.x ?? 0),
            y: (baseMotion?.y ?? 0) + (hurtShake?.y ?? 0),
          }
        : undefined;

    ctx.save();

    // CONVERT / TRANS / AUTO / BURST 持印转换期与归一金辉：在胸核/合印处绘制克制的无边径向柔光团。
    const activeMotion = this.motions[player];
    let castGlowAlpha = 0;
    let castGlowColor: string | null = null;
    if (
      activeMotion !== undefined &&
      activeMotion.element !== undefined &&
      (activeMotion.action === ActionType.CONVERT ||
        activeMotion.action === ActionType.TRANS ||
        activeMotion.action === ActionType.AUTO ||
        activeMotion.action === ActionType.BURST)
    ) {
      const elemPalette = WUXING_PALETTE[activeMotion.element];
      const progress = Math.min(1, activeMotion.elapsed / Math.max(0.01, activeMotion.flight));
      const isOverload = activeMotion.action === ActionType.BURST;
      const isTrans = activeMotion.action === ActionType.TRANS;
      const winStart = isOverload ? 0.22 : isTrans ? 0.5 : 0.24;
      const winEnd = isOverload ? 0.6 : isTrans ? 0.86 : 0.72;
      const localP =
        progress >= winStart && progress <= winEnd
          ? (progress - winStart) / (winEnd - winStart)
          : -1;
      castGlowAlpha = localP >= 0 ? Math.sin(localP * Math.PI) * (isOverload ? 0.22 : 0.16) : 0;
      castGlowColor = elemPalette.main;
    }

    const chestPos = this.getChestPosition(player);
    const auraCenterX = chestPos.x + (combinedMotion?.x ?? 0);
    const auraCenterY = chestPos.y + (combinedMotion?.y ?? 0);
    if (castGlowAlpha > 0.01 && castGlowColor !== null) {
      drawCharacterSoftAura(
        ctx,
        auraCenterX,
        auraCenterY,
        frame.width * 0.28,
        frame.height * 0.3,
        castGlowColor,
        castGlowAlpha,
      );
    }

    const silhouetteGlow =
      castGlowAlpha > 0.01 && castGlowColor !== null
        ? { color: castGlowColor, intensity: Math.min(1, castGlowAlpha / 0.22) }
        : undefined;

    const transition = this.transitions[player];
    const drawPose = (pose: CharacterActionState, alpha: number): void => {
      if (alpha <= 0) return;
      ctx.save();
      ctx.globalAlpha *= alpha;
      if (silhouetteGlow !== undefined) {
        if (typeof ctx.filter === 'string') {
          ctx.filter = `brightness(${(1 + silhouetteGlow.intensity * 0.06).toFixed(2)}) drop-shadow(0 0 ${Math.round(2 + silhouetteGlow.intensity * 3)}px ${silhouetteGlow.color})`;
        }
        ctx.shadowColor = silhouetteGlow.color;
        ctx.shadowBlur = 2 + silhouetteGlow.intensity * 3;
      }
      if (hdAtlas !== undefined) {
        const frameIdx =
          transition !== undefined && pose === transition.from && transition.fromFrame !== undefined
            ? transition.fromFrame
            : this._hdFrames[player];
        drawAnimatedCharacterSprite(
          ctx,
          hdAtlas,
          player,
          pose,
          frameIdx,
          this._tick * 60,
          frame.x,
          frame.y,
          frame.width,
          frame.height,
          combinedMotion,
        );
      } else if (this._spriteAtlas !== null) {
        drawCharacterSprite(
          ctx,
          this._spriteAtlas,
          player,
          pose,
          this._tick * 60,
          frame.x,
          frame.y,
          frame.width,
          frame.height,
          combinedMotion,
        );
      } else {
        // 图集没解码成功（读包 / 缓存 / 解码任一步失败）也不留空棋盘：画一个能看出「这里有角色」的剪影。
        this.drawCharacterPlaceholder(ctx, player, frame, pose, combinedMotion);
      }
      ctx.restore();
    };
    if (transition === undefined) drawPose(expression, 1);
    else {
      const t = Math.min(1, transition.elapsed / transition.duration);
      const weight = t * t * (3 - 2 * t);
      drawPose(transition.from, 1 - weight);
      drawPose(expression, weight);
    }

    // 体表转换期：以胸前合印双手 / 天道胸口青蓝道核为中心叠加克制的 sin(p * π) 柔和径向微光。
    if (castGlowAlpha > 0.01 && castGlowColor !== null) {
      const palm = this.getPalmPosition(player);
      drawCharacterSoftAura(
        ctx,
        palm.x + (combinedMotion?.x ?? 0),
        palm.y + (combinedMotion?.y ?? 0),
        frame.width * 0.16,
        frame.width * 0.16,
        castGlowColor,
        castGlowAlpha * 0.9,
      );
    }

    // 受击闪光：克制的胸核径向微光高光，降低叠加亮度避免整体过曝白团。
    if (hurtFlash > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha *= Math.min(0.28, hurtFlash * 0.28);
      const flashX = chestPos.x + (combinedMotion?.x ?? 0);
      const flashY = chestPos.y + (combinedMotion?.y ?? 0);
      const flashR = frame.width * 0.24;
      if (typeof ctx.createRadialGradient === 'function') {
        const flash = ctx.createRadialGradient(flashX, flashY, 0, flashX, flashY, flashR);
        flash.addColorStop(0, 'rgba(255, 255, 255, 0.58)');
        flash.addColorStop(0.5, 'rgba(255, 210, 196, 0.22)');
        flash.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = flash;
      } else {
        ctx.fillStyle = 'rgba(255, 232, 224, 0.35)';
      }
      ctx.beginPath();
      ctx.arc(flashX, flashY, flashR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    const bubble = this._bubbles[player];
    if (bubble !== null) {
      this.drawBubble(ctx, frame, bubble.text);
    }
    ctx.restore();
  }

  /**
   * 图集不可用时的占位剪影（头 + 身体轮廓 + 阵营配色）：站位锚点与正常立绘共用
   * 同一个 `CharacterFrameRect`，让人能看出「这里有一个角色，只是资源没加载出来」。
   * 不允许新增图片资源，全部走 Canvas 绘图 API。
   */
  private drawCharacterPlaceholder(
    ctx: CanvasRenderingContext2D,
    player: PlayerId,
    frame: CharacterFrameRect,
    pose: CharacterActionState,
    motion: { x: number; y: number } | undefined,
  ): void {
    if (this._hdAtlasFailed.has(player) && !this._placeholderWarned.has(player)) {
      this._placeholderWarned.add(player);
      console.warn('[Guiyuan] 人物图集不可用，改用占位剪影', { player });
    }
    const accent = player === 'P1' ? P1_COLOR : P2_COLOR;
    const fill = withAlpha(accent, 0.3);
    const rim = withAlpha(accent, 0.82);
    // 呼吸与出手前倾都压得很小：占位态只需「像个人站在阵心」，不要抢画面。
    const breathe = 1 + Math.sin(this._tick * 2.1) * 0.012;
    const lean = pose === 'attack' || pose === 'burst' || pose === 'cast' ? 0.03 : 0;
    const height = frame.height * breathe;
    const centerX = frame.centerX + (motion?.x ?? 0) + frame.width * lean;
    const top = frame.y + frame.height - height + (motion?.y ?? 0);
    const footY = top + height;
    const headRadius = height * 0.085;
    const headCenterY = top + headRadius * 1.25;
    // 肩膀要接住头的下沿（留缝会读成「飘着的头」）。
    const shoulderY = headCenterY + headRadius * 1.2;
    const hipY = top + height * 0.6;
    // 胸核/合印锚点在 `frame.y + 0.325 * height`（见 `getChestPosition`），身体轮廓盖住这一带。
    // 肩宽 ≈ 0.25 身高（真人比例区间），太窄会读成一根竖条。
    const shoulderHalf = height * 0.125;
    const hipHalf = height * 0.095;

    ctx.strokeStyle = rim;
    ctx.fillStyle = fill;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(centerX, headCenterY, headRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(centerX - shoulderHalf, shoulderY);
    ctx.lineTo(centerX + shoulderHalf, shoulderY);
    ctx.lineTo(centerX + hipHalf, hipY);
    ctx.lineTo(centerX - hipHalf, hipY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 两条腿：细长竖条，让剪影读得出「站着」而不是一块色块。
    const legWidth = height * 0.06;
    const legGap = height * 0.018;
    ctx.fillRect(centerX - legGap - legWidth, hipY, legWidth, footY - hipY);
    ctx.fillRect(centerX + legGap, hipY, legWidth, footY - hipY);
  }

  /** 气泡：挂在阵心角色头顶上方，限宽在视口内。 */
  private drawBubble(ctx: CanvasRenderingContext2D, frame: CharacterFrameRect, text: string): void {
    const maxWidth = Math.max(96, this._width * 0.46);
    const fontSize = 10;
    const label = truncateToWidth(text, maxWidth - 12, fontSize);
    const width = estimateTextWidth(label, fontSize) + 12;
    const height = 20;
    const x = Math.max(
      SIDE_MARGIN,
      Math.min(this._width - SIDE_MARGIN - width, frame.centerX - width / 2),
    );
    const minY = this._safeTop + 56;
    const y = Math.max(minY, frame.y - height - 2);

    drawPanel(ctx, x, y, width, height, EXTRA_TURN_COLOR);
    ctx.fillStyle = TEXT_COLOR;
    ctx.font = `${fontSize}px ${THEME.font}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + width / 2, y + height / 2 + 1);
  }
}

const PLAYER_IDS: readonly PlayerId[] = ['P1', 'P2'];
const WUXING_ORDER: readonly WuXing[] = [
  WuXing.WOOD,
  WuXing.FIRE,
  WuXing.EARTH,
  WuXing.METAL,
  WuXing.WATER,
];

/**
 * 按可用宽度折行：最多 `maxLines` 行；放不下的部分在末行以省略号收尾。
 * 折行以「可读单元」为单位：`【…】` 整组不可拆（否则会出现「天干【庚」/「】降临」这种断在括号里的难看折行）。
 */
function wrapText(text: string, maxWidth: number, fontSize: number, maxLines: number): string[] {
  if (text === '') {
    return [];
  }
  const lines: string[] = [];
  let current = '';
  for (const unit of textUnits(text)) {
    if (unit === '\n') {
      lines.push(current);
      current = '';
      if (lines.length === maxLines) break;
      continue;
    }
    const next = current + unit;
    if (current !== '' && estimateTextWidth(next, fontSize) > maxWidth) {
      lines.push(current);
      current = unit;
      if (lines.length === maxLines) {
        break;
      }
    } else {
      current = next;
    }
  }
  if (lines.length < maxLines && current !== '') {
    lines.push(current);
  }
  if ([...lines.join('')].length < [...text.replace(/\n/g, '')].length) {
    const last = lines[lines.length - 1] ?? '';
    lines[lines.length - 1] = `${truncateToWidth(last, maxWidth, fontSize)}…`;
  }
  return lines;
}

/** 把文案切成折行的最小单位：`【…】` 整组一个单位，其余逐字。 */
function textUnits(text: string): string[] {
  const units: string[] = [];
  let bracket = '';
  for (const char of text) {
    if (bracket !== '') {
      bracket += char;
      if (char === '】') {
        units.push(bracket);
        bracket = '';
      }
      continue;
    }
    if (char === '【') {
      bracket = char;
      continue;
    }
    units.push(char);
  }
  if (bracket !== '') {
    units.push(bracket);
  }
  return units;
}

/** 截断到可用宽度（超出部分用省略号）。 */
function truncateToWidth(text: string, maxWidth: number, fontSize: number): string {
  if (estimateTextWidth(text, fontSize) <= maxWidth) {
    return text;
  }
  const chars = [...text];
  while (chars.length > 1 && estimateTextWidth(`${chars.join('')}…`, fontSize) > maxWidth) {
    chars.pop();
  }
  return `${chars.join('')}…`;
}

/** 把 `#rrggbb` 主题色转成带透明度的 `rgba()`；非该形式原样返回（渐变等已自带 alpha）。 */
function withAlpha(color: string, alpha: number): string {
  const hex = /^#([0-9a-f]{6})$/i.exec(color);
  if (hex === null) {
    return color;
  }
  const value = Number.parseInt(hex[1], 16);
  return `rgba(${(value >> 16) & 0xff}, ${(value >> 8) & 0xff}, ${value & 0xff}, ${alpha})`;
}
