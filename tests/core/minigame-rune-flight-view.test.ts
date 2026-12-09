import { describe, it, expect } from 'vitest';
import { BoardView } from '../../src/minigame/views/board-view.js';
import { RuneFlightView } from '../../src/minigame/views/rune-flight-view.js';
import { drawCenterTianGanRune } from '../../src/minigame/pixel-art.js';
import { ActionType, Polarity, TianGanInfo, WuXing } from '../../src/core/types/domain.js';
import { RecordingContext } from './helpers/recording-context.js';

/** 甲：木·阳（金乌日冕）。 */
const TIAN_GAN_JIA: TianGanInfo = { name: '甲', element: WuXing.WOOD, polarity: Polarity.YANG };

/** 乙：木·阴（玄阴幽光）。 */
const TIAN_GAN_YI: TianGanInfo = { name: '乙', element: WuXing.WOOD, polarity: Polarity.YIN };

/** 测试用法盘：固定极坐标参数，槽位坐标由 `getSlot` 给出（不在这里重算几何）。 */
function makeBoardView(): BoardView {
  return new BoardView({
    centerX: 0,
    centerY: 0,
    innerRadius: 100,
    outerRadius: 200,
    sealSize: 24,
    startAngle: -Math.PI / 2,
  });
}

/** 点到「起点→终点」直线的**带符号**垂距：用来独立判定轨迹弯曲方向。 */
function signedDistanceFromLine(
  point: { x: number; y: number },
  from: { x: number; y: number },
  to: { x: number; y: number },
): number {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  return (dx * (point.y - from.y) - dy * (point.x - from.x)) / length;
}

/** 飞满全程并记录每一步的位置（用于观察轨迹形状）。 */
function sampleFlight(
  view: RuneFlightView,
  duration: number,
  steps: number,
): { x: number; y: number }[] {
  const samples: { x: number; y: number }[] = [];
  for (let index = 0; index < steps; index += 1) {
    view.update(duration / steps);
    samples.push(view.position);
  }
  return samples;
}

describe('Minigame RuneFlightView: 天干入场浮空', () => {
  it('入场动效跑满时长后停在待机态，回调只触发一次', () => {
    const view = new RuneFlightView({
      board: makeBoardView(),
      centerX: 0,
      centerY: 0,
      entranceDuration: 0.4,
    });
    const completions: string[] = [];

    expect(view.phase).toBe('hidden');
    expect(view.isAnimating).toBe(false);

    view.playEntrance(TIAN_GAN_JIA, { onComplete: () => completions.push('entrance') });
    expect(view.phase).toBe('entering');
    expect(view.isAnimating).toBe(true);
    expect(view.tianGan).toEqual(TIAN_GAN_JIA);

    view.update(0.2);
    expect(view.phase).toBe('entering');
    expect(completions).toEqual([]);

    view.update(0.2);
    expect(view.phase).toBe('ready');
    expect(view.isAnimating).toBe(false);
    expect(completions).toEqual(['entrance']);
    expect(view.position).toEqual({ x: 0, y: 0 });

    view.update(1);
    expect(completions).toEqual(['entrance']);
  });

  it('阳天干取金乌日冕、阴天干取玄阴幽光', () => {
    const view = new RuneFlightView({ board: makeBoardView(), entranceDuration: 0.4 });

    view.playEntrance(TIAN_GAN_JIA);
    expect(view.haloStyle).toBe('corona');

    view.playEntrance(TIAN_GAN_YI);
    expect(view.haloStyle).toBe('moonlight');
    expect(view.tianGan).toEqual(TIAN_GAN_YI);
  });

  it('支持传入 options.duration 动态覆盖默认入场时长（连动加速）', () => {
    const view = new RuneFlightView({ board: makeBoardView(), entranceDuration: 0.8 });
    const completions: string[] = [];

    view.playEntrance(TIAN_GAN_JIA, {
      duration: 0.4,
      onComplete: () => completions.push('done'),
    });
    expect(view.phase).toBe('entering');

    view.update(0.39);
    expect(view.phase).toBe('entering');
    expect(completions).toEqual([]);

    view.update(0.02);
    expect(view.phase).toBe('ready');
    expect(completions).toEqual(['done']);
  });

  it('五行灵气光旋粒子系统依据行动方正确初始化并在 update 中推进', () => {
    const board = makeBoardView();
    const view = new RuneFlightView({ board, entranceDuration: 0.8 });

    // 己方 P1
    view.playEntrance(TIAN_GAN_JIA, { owner: 'P1' });
    expect(view.vortexNode.visible).toBe(true);
    expect(view.vortexNode.owner).toBe('P1');
    expect(view.vortexNode.sources).toHaveLength(5);
    expect(view.vortexNode.particles).toHaveLength(20);

    // 验证 P1 粒子源 2.5D 椭圆半径对应 P1 阵 (100)
    const p1Center = board.getFormationCenter('P1');
    for (const src of view.vortexNode.sources) {
      const dist = Math.hypot(
        src.x - p1Center.x,
        (src.y - p1Center.y) / board.layout.ellipseYScale,
      );
      expect(dist).toBeCloseTo(100, 1);
    }

    // 推进 0.4 秒 (progress = 0.5)
    view.update(0.4);
    expect(view.vortexNode.progress).toBeCloseTo(0.5, 2);
    expect(view.vortexNode.visible).toBe(true);

    // 推进到完成 (0.8 秒)
    view.update(0.4);
    expect(view.phase).toBe('ready');
    expect(view.vortexNode.visible).toBe(false);
    expect(view.vortexNode.particles).toHaveLength(0);
  });

  it('对方 P2 触发时粒子源对齐对方阵椭圆半径且旋向为逆时针', () => {
    const board = makeBoardView();
    const view = new RuneFlightView({ board, entranceDuration: 0.8 });

    view.playEntrance(TIAN_GAN_YI, { owner: 'P2' });
    expect(view.vortexNode.owner).toBe('P2');
    expect(view.vortexNode.sources).toHaveLength(5);

    // 验证 P2 粒子源 2.5D 椭圆半径对应 P2 阵 (200)
    const p2Center = board.getFormationCenter('P2');
    for (const src of view.vortexNode.sources) {
      const dist = Math.hypot(
        src.x - p2Center.x,
        (src.y - p2Center.y) / board.layout.ellipseYScale,
      );
      expect(dist).toBeCloseTo(200, 1);
    }
  });

  it('提前打断时粒子系统立即回收并归零', () => {
    const board = makeBoardView();
    const view = new RuneFlightView({ board, entranceDuration: 0.8 });

    view.playEntrance(TIAN_GAN_JIA, { owner: 'P1' });
    view.update(0.2);
    expect(view.vortexNode.visible).toBe(true);

    // 提前起飞打断入场
    view.flyTo('P1', WuXing.WOOD, Polarity.YIN);
    expect(view.phase).toBe('flying');
    expect(view.vortexNode.visible).toBe(false);
    expect(view.vortexNode.particles).toHaveLength(0);
  });
});

describe('Minigame RuneFlightView: 渲染', () => {
  it('render 在 Canvas 2D 上下文上落笔（未入场时也不崩）', () => {
    const hidden = new RecordingContext();
    const view = new RuneFlightView({ board: makeBoardView() });
    expect(() => view.render(hidden.asContext())).not.toThrow();
    expect(hidden.drawCallCount()).toBe(0);

    const entered = new RecordingContext();
    view.playEntrance(TIAN_GAN_JIA);
    view.update(0.2);
    expect(() => view.render(entered.asContext())).not.toThrow();
    expect(entered.drawCallCount()).toBeGreaterThan(0);

    // 命中波纹扩散中也要能落笔（复用 pixel-art 的冲击效果例程）。
    const impact = new RecordingContext();
    view.update(0.24);
    view.flyTo('P1', WuXing.WOOD, Polarity.YIN);
    view.update(0.55);
    expect(view.phase).toBe('impact');
    view.update(0.15);
    expect(() => view.render(impact.asContext())).not.toThrow();
    expect(impact.drawCallCount()).toBeGreaterThan(0);
  });
});

describe('Minigame RuneFlightView: 符文飞行与命中', () => {
  it('从屏幕中央飞向目标槽位，波纹结束后才交回控制权', () => {
    const board = makeBoardView();
    const view = new RuneFlightView({
      board,
      centerX: 150,
      centerY: 320,
      entranceDuration: 0.4,
      flightDuration: 0.5,
      impactDuration: 0.3,
    });
    const completions: string[] = [];
    view.playEntrance(TIAN_GAN_JIA);
    view.update(0.4);

    const start = view.position;
    const target = board.getSlot('P1', WuXing.WOOD, Polarity.YIN);
    expect(start).toEqual({ x: 150, y: 320 });

    view.flyTo('P1', WuXing.WOOD, Polarity.YIN, { onComplete: () => completions.push('flight') });
    expect(view.phase).toBe('flying');
    expect(view.isAnimating).toBe(true);
    // 未步进时仍停在起点，不会瞬间吸过去。
    expect(view.position).toEqual(start);

    // 半程（时长过半）：已离开起点，且不在起点—终点的直线上。
    view.update(0.25);
    const mid = view.position;
    expect(Math.hypot(mid.x - start.x, mid.y - start.y)).toBeGreaterThan(50);
    expect(Math.abs(signedDistanceFromLine(mid, start, target))).toBeGreaterThan(5);

    // 飞满时长：落在目标槽位的投影坐标上，波纹开始、控制权还没交回。
    view.update(0.25);
    expect(view.position.x).toBeCloseTo(target.x, 6);
    expect(view.position.y).toBeCloseTo(target.y, 6);
    expect(view.phase).toBe('impact');
    expect(view.isAnimating).toBe(true);
    expect(completions).toEqual([]);

    // 波纹跑完：控制权交回，且只回调一次。
    view.update(0.3);
    expect(view.phase).toBe('absorbed');
    expect(view.isAnimating).toBe(false);
    expect(completions).toEqual(['flight']);

    view.update(1);
    expect(completions).toEqual(['flight']);
    expect(view.position.x).toBeCloseTo(target.x, 6);
    expect(view.position.y).toBeCloseTo(target.y, 6);
  });

  it('阳天干走流星弧线：全程只偏向直线一侧', () => {
    const board = makeBoardView();
    const view = new RuneFlightView({ board, entranceDuration: 0.4, flightDuration: 0.5 });
    view.playEntrance(TIAN_GAN_JIA);
    view.update(0.4);

    const start = view.position;
    const target = board.getSlot('P1', WuXing.FIRE, Polarity.YANG);
    view.flyTo('P1', WuXing.FIRE, Polarity.YANG);

    const offsets = sampleFlight(view, 0.5, 10).map((point) =>
      signedDistanceFromLine(point, start, target),
    );

    // 流星弧线只偏向一侧（不越过直线），且偏移量确实存在。
    expect(offsets.every((offset) => offset <= 0)).toBe(true);
    expect(Math.min(...offsets)).toBeLessThan(-5);
  });

  it('阴天干走灵蛇蜿蜒：轨迹在直线两侧交替偏移', () => {
    const board = makeBoardView();
    const view = new RuneFlightView({ board, entranceDuration: 0.4, flightDuration: 0.5 });
    view.playEntrance(TIAN_GAN_YI);
    view.update(0.4);

    const start = view.position;
    const target = board.getSlot('P1', WuXing.FIRE, Polarity.YIN);
    view.flyTo('P1', WuXing.FIRE, Polarity.YIN);

    const offsets = sampleFlight(view, 0.5, 10).map((point) =>
      signedDistanceFromLine(point, start, target),
    );

    expect(offsets.some((offset) => offset > 5)).toBe(true);
    expect(offsets.some((offset) => offset < -5)).toBe(true);
    expect(Math.abs(offsets[offsets.length - 1])).toBeCloseTo(0, 6);
  });

  it('player 决定落点所在阵且化/破从施法者掌心起飞：对方落在右上天道阵、己方落在左下玩家阵', () => {
    const board = makeBoardView();
    const view = new RuneFlightView({
      board,
      centerX: 0,
      centerY: 0,
      entranceDuration: 0.4,
      flightDuration: 0.5,
      impactDuration: 0.3,
    });
    view.playEntrance(TIAN_GAN_JIA);
    view.update(0.4);

    view.flyTo('P2', WuXing.WOOD, Polarity.YIN);
    view.update(0.5);

    const ownTarget = board.getSlot('P1', WuXing.WOOD, Polarity.YIN);
    const opponentTarget = board.getSlot('P2', WuXing.WOOD, Polarity.YIN);
    const p1Center = board.getFormationCenter('P1');
    const p2Center = board.getFormationCenter('P2');
    expect(view.position.x).toBeCloseTo(opponentTarget.x, 6);
    expect(view.position.y).toBeCloseTo(opponentTarget.y, 6);
    expect(p2Center.x).toBeGreaterThan(p1Center.x);
    expect(p2Center.y).toBeLessThan(p1Center.y);
    const p2Dist = Math.hypot(
      view.position.x - p2Center.x,
      (view.position.y - p2Center.y) / board.layout.ellipseYScale,
    );
    expect(Math.abs(p2Dist - board.layout.outerRadius)).toBeLessThan(board.layout.sealSize);
    expect(ownTarget.x).not.toBeCloseTo(opponentTarget.x, 2);

    // 炼化（TRANS）与破（ATK）均从施法者掌心起飞，直接命中目标阵印。
    view.playEntrance(TIAN_GAN_JIA, { owner: 'P1' });
    view.update(0.4);
    view.flyTo('P1', WuXing.FIRE, Polarity.YANG, { actionType: ActionType.TRANS, actor: 'P1' });
    const p1Palm = board.getCasterPalm('P1');
    // 化（TRANS）一段先从中央飞入施法者胸前/手心，再从手心射向己方五行球
    expect(view.position.x).toBeCloseTo(board.layout.centerX, 6);
    expect(view.position.y).toBeCloseTo(board.layout.centerY, 6);
    view.update(0.17);
    expect(view.position.x).toBeCloseTo(p1Palm.x, 6);
    expect(view.position.y).toBeCloseTo(p1Palm.y, 6);
    view.update(0.33);
    const fireTarget = board.getSlot('P1', WuXing.FIRE, Polarity.YANG);
    expect(view.position.x).toBeCloseTo(fireTarget.x, 6);
    expect(view.position.y).toBeCloseTo(fireTarget.y, 6);

    view.playEntrance(TIAN_GAN_JIA, { owner: 'P2' });
    view.update(0.4);
    view.flyTo('P1', WuXing.EARTH, Polarity.YANG, { actionType: ActionType.ATK, actor: 'P2' });
    const p2Palm = board.getCasterPalm('P2');
    expect(view.position.x).toBeCloseTo(p2Palm.x, 6);
    expect(view.position.y).toBeCloseTo(p2Palm.y, 6);
    view.update(0.5);
    const earthTarget = board.getSlot('P1', WuXing.EARTH, Polarity.YANG);
    expect(view.position.x).toBeCloseTo(earthTarget.x, 6);
    expect(view.position.y).toBeCloseTo(earthTarget.y, 6);
  });

  it('未入场就起飞会直接报错，不会静默吞掉', () => {
    const board = makeBoardView();
    const view = new RuneFlightView({ board });

    expect(() => view.flyTo('P1', WuXing.WOOD, Polarity.YIN)).toThrow();
  });

  it('入场还没跑完就派发动作：符文直接落到待机态并起飞，不丢飞行', () => {
    const board = makeBoardView();
    const view = new RuneFlightView({
      board,
      centerX: 150,
      centerY: 320,
      entranceDuration: 0.4,
      flightDuration: 0.5,
      impactDuration: 0.3,
    });
    const completions: string[] = [];
    view.playEntrance(TIAN_GAN_JIA);
    view.update(0.1);

    view.flyTo('P1', WuXing.WOOD, Polarity.YIN, { onComplete: () => completions.push('flight') });
    expect(view.phase).toBe('flying');

    view.update(0.5);
    const target = board.getSlot('P1', WuXing.WOOD, Polarity.YIN);
    expect(view.position.x).toBeCloseTo(target.x, 6);
    expect(view.position.y).toBeCloseTo(target.y, 6);

    view.update(0.3);
    expect(view.phase).toBe('absorbed');
    expect(completions).toEqual(['flight']);
  });

  it('飞行途中重新入场会打断旧动效，两条动效不会互相抢符文', () => {
    const board = makeBoardView();
    const view = new RuneFlightView({
      board,
      centerX: 150,
      centerY: 320,
      entranceDuration: 0.4,
      flightDuration: 0.5,
      impactDuration: 0.3,
    });
    view.playEntrance(TIAN_GAN_JIA);
    view.update(0.4);
    const completions: string[] = [];
    view.flyTo('P1', WuXing.WOOD, Polarity.YIN, { onComplete: () => completions.push('flight') });
    view.update(0.25);

    view.playEntrance(TIAN_GAN_YI);
    expect(view.phase).toBe('entering');
    expect(view.position).toEqual({ x: 150, y: 320 });

    view.update(0.4);
    expect(view.phase).toBe('ready');
    expect(view.position).toEqual({ x: 150, y: 320 });
    expect(completions).toEqual([]);
  });
});

describe('Minigame 专项视觉修正: 中央天干符印与流光特效', () => {
  it('drawCenterTianGanRune 为五行绘制独立阵框并移除下方胶囊，仅保留居中天干单字且阴阳色彩与能量球统一', () => {
    const stems: TianGanInfo[] = [
      { name: '甲', element: WuXing.WOOD, polarity: Polarity.YANG },
      { name: '丙', element: WuXing.FIRE, polarity: Polarity.YANG },
      { name: '戊', element: WuXing.EARTH, polarity: Polarity.YANG },
      { name: '庚', element: WuXing.METAL, polarity: Polarity.YANG },
      { name: '壬', element: WuXing.WATER, polarity: Polarity.YANG },
      { name: '乙', element: WuXing.WOOD, polarity: Polarity.YIN },
      { name: '丁', element: WuXing.FIRE, polarity: Polarity.YIN },
    ];
    const pathSignatures = new Set<string>();
    for (const tg of stems) {
      const ctx = new RecordingContext();
      drawCenterTianGanRune(ctx.asContext(), 100, 120, tg, 0, 28);
      pathSignatures.add(JSON.stringify(ctx.paths.map((p) => p.points.length)));
      const centerText = ctx.texts.find((t) => t.text === tg.name);
      const pillText = ctx.texts.find((t) => t.text.includes('·阳') || t.text.includes('·阴'));
      expect(centerText).toBeDefined();
      expect(pillText).toBeUndefined();
      expect(ctx.texts).toHaveLength(1);
    }
    // 5 种五行各自几何阵框结构互不完全雷同
    expect(pathSignatures.size).toBeGreaterThanOrEqual(4);
  });

  it('QiVortexNode 仅绘制柔和灵气光点，不再产生全屏乱飞的白色长划痕线段', () => {
    const board = makeBoardView();
    const view = new RuneFlightView({ board, entranceDuration: 0.8 });
    view.playEntrance(TIAN_GAN_JIA, { owner: 'P1' });
    view.update(0.25);

    const ctx = new RecordingContext();
    view.vortexNode.render(ctx.asContext());
    expect(ctx.paths.every((p) => p.points.length !== 2)).toBe(true);
  });

  it('BURST_ATK 在约 0.22s 出掌定格帧才发射掌心爆气环与两段连波，BURST 绘制源节点阴气流与相生流光', () => {
    const board = makeBoardView();
    const view = new RuneFlightView({ board, entranceDuration: 0.4, flightDuration: 0.5 });

    view.playEntrance(TIAN_GAN_JIA, { owner: 'P1' });
    view.update(0.4);
    view.flyTo('P2', WuXing.EARTH, Polarity.YIN, { actionType: ActionType.BURST_ATK, actor: 'P1' });
    // 出掌前（< 0.22s）：尚未发射掌风冲击波
    view.update(0.1);
    const windupCtx = new RecordingContext();
    view.render(windupCtx.asContext());
    expect(windupCtx.arcs.length).toBe(0);

    // 越过 0.22s 出掌定格帧：掌心爆气环与两段连波同时离手
    view.update(0.18);
    const burstAtkCtx = new RecordingContext();
    view.render(burstAtkCtx.asContext());
    expect(burstAtkCtx.arcs.length).toBeGreaterThanOrEqual(2);
    expect(burstAtkCtx.gradients.length).toBeGreaterThanOrEqual(1);

    view.playEntrance(TIAN_GAN_JIA, { owner: 'P1' });
    view.update(0.4);
    view.flyTo('P1', WuXing.FIRE, Polarity.YIN, {
      actionType: ActionType.BURST,
      actor: 'P1',
      sourceElement: WuXing.WOOD,
      secondaryPolarity: Polarity.YANG,
    });
    // 一段：源节点阴气流汇入施法者
    view.update(0.1);
    const burstInCtx = new RecordingContext();
    view.render(burstInCtx.asContext());
    expect(burstInCtx.gradients.length).toBeGreaterThan(0);
    expect(burstInCtx.paths.every((p) => p.points.length !== 2)).toBe(true);

    // 三段：两道相生流光先后命中目标球
    view.update(0.28);
    const burstOutCtx = new RecordingContext();
    view.render(burstOutCtx.asContext());
    expect(burstOutCtx.gradients.length).toBeGreaterThan(0);
    expect(burstOutCtx.paths.every((p) => p.points.length !== 2)).toBe(true);
  });

  it('CONVERT 三段曲线丝带不画实心白球与过曝大白星，BURST 依次触发抽阴回落、过载微环与一发/二发命中', () => {
    const board = makeBoardView();
    const view = new RuneFlightView({ board, entranceDuration: 0.4, flightDuration: 1.35 });

    // 1. CONVERT：入体段弧线丝带 + 注阵段弧线丝带 + 命中双层涟漪（无 fillRect 大白星）
    view.playEntrance(TIAN_GAN_JIA, { owner: 'P1' });
    view.update(0.4);
    view.flyTo('P1', WuXing.WOOD, Polarity.YIN, {
      actionType: ActionType.CONVERT,
      actor: 'P1',
      duration: 1.35,
      impactDuration: 0.15,
    });
    view.update(0.24);
    const convInCtx = new RecordingContext();
    view.render(convInCtx.asContext());
    expect(convInCtx.paths.some((p) => p.points.length >= 6)).toBe(true);

    view.update(0.9);
    const convOutCtx = new RecordingContext();
    view.render(convOutCtx.asContext());
    expect(convOutCtx.paths.some((p) => p.points.length >= 6)).toBe(true);

    // 命中阶段：双层涟漪 + 余烬，不再绘制十字白矩形大白光块
    view.update(0.25);
    const convImpactCtx = new RecordingContext();
    view.render(convImpactCtx.asContext());
    expect(convImpactCtx.arcs.length).toBeGreaterThanOrEqual(2);
    expect(convImpactCtx.calls).not.toContain('fillRect');

    // 2. BURST：0.00~0.42s 抽阴入体 + onBurstDrain + 过载微环；0.76~1.42s 两发流光 + onBurstFirstHit
    view.update(0.2);
    view.playEntrance(TIAN_GAN_JIA, { owner: 'P1' });
    view.update(0.4);
    let drainCount = 0;
    let firstHitCount = 0;
    view.flyTo('P1', WuXing.FIRE, Polarity.YIN, {
      actionType: ActionType.BURST,
      actor: 'P1',
      sourceElement: WuXing.WOOD,
      secondaryPolarity: Polarity.YANG,
      duration: 1.42,
      impactDuration: 0.16,
      onBurstDrain: () => {
        drainCount += 1;
      },
      onBurstFirstHit: () => {
        firstHitCount += 1;
      },
    });

    view.update(0.22);
    expect(drainCount).toBe(1);
    expect(firstHitCount).toBe(0);

    // 0.42s~0.60s：施法者翠金过载微环
    view.update(0.24);
    const overloadCtx = new RecordingContext();
    view.render(overloadCtx.asContext());
    expect(overloadCtx.arcs.length).toBeGreaterThanOrEqual(2);

    // 1.12s：第一道相生流光命中并触发 onBurstFirstHit
    view.update(0.66);
    expect(firstHitCount).toBe(1);
  });

  it('DISSIPATE 原地触发临界震颤与赤橙过载爆散（不飞光束），PASS 中央符文原地淡化消散', () => {
    const board = makeBoardView();
    const view = new RuneFlightView({
      board,
      centerX: 180,
      centerY: 320,
      entranceDuration: 0.4,
      flightDuration: 0.6,
      impactDuration: 0.3,
    });

    // DISSIPATE：符文留在中央淡出，目标槽位原地触发临界震颤 + 赤橙过载爆散
    view.playEntrance(TIAN_GAN_JIA, { owner: 'P1' });
    view.update(0.4);
    let impactFired = false;
    view.flyTo('P1', WuXing.WOOD, Polarity.YIN, {
      actionType: ActionType.DISSIPATE,
      actor: 'P1',
      onImpact: () => {
        impactFired = true;
      },
    });
    view.update(0.3);
    expect(view.position).toEqual({ x: 180, y: 320 });
    const tremorCtx = new RecordingContext();
    view.render(tremorCtx.asContext());
    expect(tremorCtx.gradients.some((g) => g.stops.some((s) => s.color === '#ff6b35'))).toBe(true);

    view.update(0.35);
    expect(impactFired).toBe(true);
    const burstCtx = new RecordingContext();
    view.render(burstCtx.asContext());
    expect(burstCtx.gradients.some((g) => g.stops.some((s) => s.color === '#ff6b35'))).toBe(true);

    // PASS：中央天干印记原地淡化消散，不产生多余飞线也不触发 onImpact
    view.playEntrance(TIAN_GAN_JIA, { owner: 'P1' });
    view.update(0.4);
    let passImpact = false;
    view.flyTo('P1', WuXing.WOOD, Polarity.YANG, {
      actionType: ActionType.PASS,
      actor: 'P1',
      showImpact: false,
      onImpact: () => {
        passImpact = true;
      },
    });
    view.update(0.3);
    expect(view.position).toEqual({ x: 180, y: 320 });
    const passCtx = new RecordingContext();
    view.render(passCtx.asContext());
    expect(passCtx.paths.every((p) => p.points.length !== 2)).toBe(true);
    view.update(0.7);
    expect(passImpact).toBe(false);
  });

  it('BURST_ATK 带源节点时依次触发抽阳前置、一段命中与二段命中，BURST 亢极反噬播放赤橙散气微爆', () => {
    const board = makeBoardView();
    const view = new RuneFlightView({
      board,
      centerX: 180,
      centerY: 320,
      entranceDuration: 0.4,
      flightDuration: 1.0,
      impactDuration: 0.3,
    });

    view.playEntrance(TIAN_GAN_JIA, { owner: 'P1' });
    view.update(0.4);
    let drainCount = 0;
    let firstHitCount = 0;
    let impactCount = 0;
    view.flyTo('P2', WuXing.EARTH, Polarity.YIN, {
      actionType: ActionType.BURST_ATK,
      actor: 'P1',
      sourceElement: WuXing.WOOD,
      onBurstDrain: () => {
        drainCount += 1;
      },
      onBurstFirstHit: () => {
        firstHitCount += 1;
      },
      onImpact: () => {
        impactCount += 1;
      },
    });

    view.update(0.15);
    expect(drainCount).toBe(1);
    expect(firstHitCount).toBe(0);

    view.update(0.6);
    expect(firstHitCount).toBe(1);
    expect(impactCount).toBe(0);

    view.update(0.3);
    expect(impactCount).toBe(1);

    // BURST 亢极反噬：pass1Overload / pass2Overload 触发赤橙过载微爆
    view.update(0.4);
    view.playEntrance(TIAN_GAN_JIA, { owner: 'P1' });
    view.update(0.4);
    view.flyTo('P1', WuXing.FIRE, Polarity.YIN, {
      actionType: ActionType.BURST,
      actor: 'P1',
      sourceElement: WuXing.WOOD,
      pass1Overload: true,
      pass2Overload: true,
      duration: 1.0,
      impactDuration: 0.2,
    });
    view.update(0.82);
    const overload1Ctx = new RecordingContext();
    view.render(overload1Ctx.asContext());
    expect(overload1Ctx.gradients.some((g) => g.stops.some((s) => s.color === '#ff6b35'))).toBe(
      true,
    );

    view.update(0.25);
    const overload2Ctx = new RecordingContext();
    view.render(overload2Ctx.asContext());
    expect(overload2Ctx.gradients.some((g) => g.stops.some((s) => s.color === '#ff6b35'))).toBe(
      true,
    );
  });

  it('AUTO / CONVERT / TRANS 三者因果流转各具独立渲染特征', () => {
    const board = makeBoardView();
    const view = new RuneFlightView({
      board,
      centerX: 180,
      centerY: 320,
      entranceDuration: 0.4,
      flightDuration: 1.0,
      impactDuration: 0.15,
    });

    // TRANS：先轻触己方源节点共鸣（绘制源节点共鸣环）
    view.playEntrance(TIAN_GAN_JIA, { owner: 'P1' });
    view.update(0.4);
    view.flyTo('P1', WuXing.FIRE, Polarity.YANG, {
      actionType: ActionType.TRANS,
      actor: 'P1',
      sourceElement: WuXing.WOOD,
    });
    view.update(0.32);
    const transCtx = new RecordingContext();
    view.render(transCtx.asContext());
    expect(transCtx.arcs.length).toBeGreaterThanOrEqual(1);
    view.update(0.9);

    // CONVERT：入体后体表呈现「原极性色 → 相反极性色」双弧反转过渡
    view.playEntrance(TIAN_GAN_JIA, { owner: 'P1' });
    view.update(0.4);
    view.flyTo('P1', WuXing.WOOD, Polarity.YIN, {
      actionType: ActionType.CONVERT,
      actor: 'P1',
    });
    view.update(0.45);
    const convertCtx = new RecordingContext();
    view.render(convertCtx.asContext());
    expect(convertCtx.arcs.length).toBeGreaterThanOrEqual(2);
  });

  it('中央天干印记在动作触发后仅在中央原地淡出，绝不飞到或盖在目标五行球上，且默认爆发帧 >= 0.40s', () => {
    const board = makeBoardView();
    const view = new RuneFlightView({
      board,
      centerX: 180,
      centerY: 320,
      entranceDuration: 0.4,
      flightDuration: 0.5,
    });
    expect(view.actionDuration).toBeGreaterThanOrEqual(0.5 + 0.4);
    expect(view.actionDuration).toBeLessThanOrEqual(0.5 + 0.48);

    view.playEntrance(TIAN_GAN_JIA, { owner: 'P1' });
    view.update(0.4);
    view.flyTo('P2', WuXing.EARTH, Polarity.YIN, {
      actionType: ActionType.ATK,
      actor: 'P1',
    });

    // 飞行初期：天干单字仅在中央原地淡出，不出现在目标球坐标
    view.update(0.05);
    const earlyCtx = new RecordingContext();
    view.render(earlyCtx.asContext());
    const earlyStem = earlyCtx.texts.find((t) => t.text === '甲');
    expect(earlyStem).toBeDefined();
    expect(
      earlyCtx.translations.some((tr) => Math.abs(tr.x - 180) < 1 && Math.abs(tr.y - 320) < 1),
    ).toBe(true);

    // 飞行末期与命中爆发阶段：天干徽章已完全淡出，不再绘制任何天干单字覆盖五行球
    view.update(0.45);
    expect(view.phase).toBe('impact');
    const impactCtx = new RecordingContext();
    view.render(impactCtx.asContext());
    expect(impactCtx.texts.some((t) => t.text === '甲')).toBe(false);
    expect(impactCtx.calls).not.toContain('fillRect');
  });

  it('AUTO / CONVERT 入体流光到达锚点时平滑消融为 sin(p * π) 体表微光，峰值瞬间顺滑接出注阵丝带', () => {
    const board = makeBoardView();
    const view = new RuneFlightView({
      board,
      centerX: 180,
      centerY: 320,
      entranceDuration: 0.4,
      flightDuration: 1.0,
      impactDuration: 0.15,
    });
    const p1Anchor = board.getCasterPalm('P1');

    view.playEntrance(TIAN_GAN_JIA, { owner: 'P1' });
    view.update(0.4);
    view.flyTo('P1', WuXing.WOOD, Polarity.YANG, {
      actionType: ActionType.AUTO,
      actor: 'P1',
    });

    // t = 0.435（入体尾声）：入体光点已平滑消融，保留以胸前合印为中心的 sin(p * π) 径向微光
    view.update(0.435);
    const mergeCtx = new RecordingContext();
    view.render(mergeCtx.asContext());
    expect(
      mergeCtx.translations.some(
        (tr) => Math.abs(tr.x - p1Anchor.x) < 1 && Math.abs(tr.y - p1Anchor.y) < 1,
      ),
    ).toBe(true);
    expect(mergeCtx.gradients.some((g) => g.r0 === 0 && g.r1 === 24)).toBe(true);

    // t = 0.54（体表微光峰值期）：顺滑接出飞向目标五行球的流光丝带，与体表微光无缝叠合
    view.update(0.105);
    const peakCtx = new RecordingContext();
    view.render(peakCtx.asContext());
    expect(peakCtx.paths.some((p) => p.points.length >= 6)).toBe(true);
    expect(
      peakCtx.translations.some(
        (tr) => Math.abs(tr.x - p1Anchor.x) < 1 && Math.abs(tr.y - p1Anchor.y) < 1,
      ),
    ).toBe(true);
  });
});
