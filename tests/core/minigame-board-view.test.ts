import { describe, it, expect } from 'vitest';
import {
  BACK_ORB_DEPTH_SCALE,
  BoardView,
  CANDIDATE_BREATH_PERIOD,
  candidateBreathAlpha,
  drawCandidateMark,
  drawNodeMark,
  drawYinYangFish,
  ELLIPSE_Y_SCALE,
  FRONT_ORB_DEPTH_SCALE,
  FRONT_ORB_SIN_THRESHOLD,
  getOrbVisualTransform,
  GUIYI_RING_INK,
  isFrontOrbAngle,
  NODE_AURA_OUTSET_RATIO,
  NODE_RING_OUTSET_RATIO,
  OPPONENT_SEAL_SCALE as OPPONENT_SCALE,
  orbDepthScale,
  PREVIEW_BREATH_SPEED,
  resolveActionPath,
} from '../../src/minigame/views/board-view.js';
import { ActionType, NodeLevel, PlayerId, Polarity, WuXing } from '../../src/core/types/domain.js';
import { ENERGY_ORB_PALETTE, WUXING_PALETTE } from '../../src/minigame/pixel-art.js';
import { THEME } from '../../src/minigame/theme.js';
import { boardWith } from '../../tools/BoardFixture.js';
import { RecordingContext } from './helpers/recording-context.js';

const RING_STEP = (Math.PI * 2) / 5;
const P1_CENTER = { x: -60, y: 100 };
const P2_CENTER = { x: 60, y: -100 };
const INNER_RADIUS = 106;
const OUTER_RADIUS = 97.52;
const START_ANGLE = -Math.PI / 2;

const OVERCOMING_RAY_PAIRS: readonly [WuXing, WuXing][] = [
  [WuXing.WOOD, WuXing.EARTH],
  [WuXing.FIRE, WuXing.METAL],
  [WuXing.EARTH, WuXing.WATER],
  [WuXing.METAL, WuXing.WOOD],
  [WuXing.WATER, WuXing.FIRE],
];

const RING_ORDER: readonly WuXing[] = [
  WuXing.WOOD,
  WuXing.FIRE,
  WuXing.EARTH,
  WuXing.METAL,
  WuXing.WATER,
];

function expectedPos(center: { x: number; y: number }, radius: number, angle: number) {
  return {
    x: center.x + radius * Math.cos(angle),
    y: center.y + radius * ELLIPSE_Y_SCALE * Math.sin(angle),
  };
}

function sealOf(view: BoardView, player: PlayerId, element: WuXing) {
  const seal = view.elements.find((entry) => entry.player === player && entry.element === element);
  if (seal === undefined) {
    throw new Error(`测试找不到 ${player} 的 ${element} 主印。`);
  }
  return seal;
}

describe('Minigame BoardView: 双阵 2.5D 椭圆对峙几何', () => {
  it('左下己方阵（P1）与右上天道阵（P2）对峙：十个主印按 y 轴椭圆分布，相生序不变', () => {
    const view = new BoardView();

    expect(view.elements).toHaveLength(10);
    const own = view.elements.filter((entry) => entry.player === 'P1');
    const opponent = view.elements.filter((entry) => entry.player === 'P2');
    expect(own.map((entry) => entry.element)).toEqual(RING_ORDER);
    expect(opponent.map((entry) => entry.element)).toEqual(RING_ORDER);

    for (let i = 0; i < RING_ORDER.length; i += 1) {
      const elem = RING_ORDER[i];
      const p1Expected = expectedPos(P1_CENTER, INNER_RADIUS, START_ANGLE + i * RING_STEP);
      const p1Seal = own.find((e) => e.element === elem)!;
      expect(p1Seal.x).toBeCloseTo(p1Expected.x, 5);
      expect(p1Seal.y).toBeCloseTo(p1Expected.y, 5);

      const p2Angle = START_ANGLE + ((i + 3) % 5) * RING_STEP;
      const p2Expected = expectedPos(P2_CENTER, OUTER_RADIUS, p2Angle);
      const p2Seal = opponent.find((e) => e.element === elem)!;
      expect(p2Seal.x).toBeCloseTo(p2Expected.x, 5);
      expect(p2Seal.y).toBeCloseTo(p2Expected.y, 5);
    }
  });

  it('外环逆时针偏移 2 格：每根射线上「己方克对方」且内外不同五行', () => {
    const view = new BoardView();

    for (let ray = 0; ray < RING_ORDER.length; ray += 1) {
      const rayAngle = START_ANGLE + ray * RING_STEP;
      const own = view.elements.find(
        (entry) => entry.player === 'P1' && Math.abs(entry.angle - rayAngle) < 1e-9,
      );
      const opponent = view.elements.find(
        (entry) => entry.player === 'P2' && Math.abs(entry.angle - rayAngle) < 1e-9,
      );

      expect(own).toBeDefined();
      expect(opponent).toBeDefined();
      // 每根射线：内环是相生序第 ray 个，外环是「内克外」的配对目标。
      expect(own?.element).toBe(RING_ORDER[ray]);
      expect(opponent?.element).toBe(OVERCOMING_RAY_PAIRS[ray][1]);
      expect(own?.element).not.toBe(opponent?.element);
    }

    // 等价说法：同一五行的外环角度 = 内环角度 - 2 * RING_STEP（按 2π 取模）。
    for (const element of RING_ORDER) {
      const own = sealOf(view, 'P1', element);
      const opponent = sealOf(view, 'P2', element);
      const delta =
        (((opponent.angle - (own.angle - 2 * RING_STEP)) % (Math.PI * 2)) + Math.PI * 2) %
        (Math.PI * 2);
      expect(delta).toBeCloseTo(0, 9);
    }
  });
});

describe('Minigame BoardView: 槽位投影与 getSlot', () => {
  it('getSlot(player, …) 返回对应环上阴/阳半环一侧的点，角度为主印射线角', () => {
    const view = new BoardView();
    const sealRadius = view.layout.sealSize;

    const ownWood = sealOf(view, 'P1', WuXing.WOOD);
    const ownYin = view.getSlot('P1', WuXing.WOOD, Polarity.YIN);
    const ownYang = view.getSlot('P1', WuXing.WOOD, Polarity.YANG);
    expect(ownYin.x - ownWood.x).toBeCloseTo(-(ownYang.x - ownWood.x), 9);
    expect(ownYin.x).toBeLessThan(ownWood.x);
    expect(ownYang.x).toBeGreaterThan(ownWood.x);
    expect(Math.abs(ownYin.x - ownWood.x)).toBeLessThan(sealRadius);
    expect(ownYin.y).toBeCloseTo(ownWood.y, 5);
    expect(ownYang.y).toBeCloseTo(ownWood.y, 5);
    expect(ownYin.angle).toBeCloseTo(START_ANGLE, 9);
    expect(ownYang.angle).toBeCloseTo(START_ANGLE, 9);

    const opponentYin = view.getSlot('P2', WuXing.WOOD, Polarity.YIN);
    const opponentYang = view.getSlot('P2', WuXing.WOOD, Polarity.YANG);
    const opponentSeal = sealOf(view, 'P2', WuXing.WOOD);
    const ownOffset = ownYang.x - ownWood.x;
    const opponentOffset = opponentYang.x - opponentSeal.x;
    expect(opponentYin.x).toBeCloseTo(opponentSeal.x - opponentOffset, 5);
    expect(opponentOffset).toBeGreaterThan(0);
    expect(opponentOffset / opponentSeal.sealSize).toBeCloseTo(ownOffset / sealRadius, 7);
    expect(opponentYin.y).toBeCloseTo(opponentSeal.y, 5);
    expect(opponentYin.angle).toBeCloseTo(START_ANGLE + 3 * RING_STEP, 9);
  });

  it('两块盘各自投影：同一五行在内外环上的等级互不串台', () => {
    const view = new BoardView();
    view.update(
      boardWith({ [WuXing.WOOD]: { yin: 1, yang: 1 } }),
      boardWith({ [WuXing.WOOD]: { yin: 0, yang: 2 }, [WuXing.WATER]: { yin: 2, yang: 2 } }),
    );

    expect(view.getSlot('P1', WuXing.WOOD, Polarity.YIN).level).toBe(1);
    expect(view.getSlot('P1', WuXing.WOOD, Polarity.YANG).level).toBe(1);
    expect(view.getSlot('P2', WuXing.WOOD, Polarity.YIN).level).toBe(0);
    expect(view.getSlot('P2', WuXing.WOOD, Polarity.YANG).level).toBe(2);

    // 归一/亢极是节点级高亮，按归属盘计算：己方木归一、对方水亢极、对方木都不算。
    expect(view.getSlot('P1', WuXing.WOOD, Polarity.YIN).isGuiYi).toBe(true);
    expect(view.getSlot('P2', WuXing.WOOD, Polarity.YIN).isGuiYi).toBe(false);
    expect(view.getSlot('P2', WuXing.WATER, Polarity.YIN).isKangJi).toBe(true);
    expect(view.getSlot('P1', WuXing.WATER, Polarity.YIN).isKangJi).toBe(false);
  });

  it('未投影快照前，内外环全部阴阳槽位按虚空 (0) 呈现', () => {
    const view = new BoardView();

    // 十个主印各带阴/阳两个槽位：内外环各十个，共二十个。
    expect(view.slots).toHaveLength(20);
    expect(view.slots.filter((slot) => slot.player === 'P1')).toHaveLength(10);
    expect(view.slots.filter((slot) => slot.player === 'P2')).toHaveLength(10);
    expect(view.slots.every((slot) => slot.level === 0)).toBe(true);
    expect(view.slots.map((slot) => slot.element)).toEqual([
      ...RING_ORDER.flatMap((element) => [element, element]),
      ...RING_ORDER.flatMap((element) => [element, element]),
    ]);
  });

  it('未知玩家 / 未知元素抛错，不静默返回别的槽位', () => {
    const view = new BoardView();

    expect(() => view.getSlot('P3' as unknown as PlayerId, WuXing.WOOD, Polarity.YIN)).toThrow();
    expect(() => view.getSlot('P1', 'NOPE' as unknown as WuXing, Polarity.YIN)).toThrow();
  });
});

describe('Minigame BoardView: 相生边与跨环径向线', () => {
  it('十条连线：五条内环相生边 + 五条跨环径向线，内环不再有相克星弦', () => {
    const view = new BoardView();

    const generation = view.connections.filter((line) => line.kind === 'generation');
    const attack = view.connections.filter((line) => line.kind === 'attack');
    expect(view.connections).toHaveLength(10);
    expect(generation).toHaveLength(5);
    expect(attack).toHaveLength(5);

    // 相生边：内环内部，木生火、火生土、土生金、金生水、水生木。
    expect(generation.map((line) => [line.from, line.to])).toEqual([
      [WuXing.WOOD, WuXing.FIRE],
      [WuXing.FIRE, WuXing.EARTH],
      [WuXing.EARTH, WuXing.METAL],
      [WuXing.METAL, WuXing.WATER],
      [WuXing.WATER, WuXing.WOOD],
    ]);
    // 径向线：内环五行指向同射线上的外环五行（内克外）。
    expect(attack.map((line) => [line.from, line.to])).toEqual(
      OVERCOMING_RAY_PAIRS.map((pair) => [...pair]),
    );

    for (const line of generation) {
      const source = sealOf(view, 'P1', line.from);
      const target = sealOf(view, 'P1', line.to);
      expect([line.x1, line.y1, line.x2, line.y2]).toEqual([
        source.x,
        source.y,
        target.x,
        target.y,
      ]);
    }
    for (const line of attack) {
      const source = sealOf(view, 'P1', line.from);
      const target = sealOf(view, 'P2', line.to);
      expect([line.x1, line.y1, line.x2, line.y2]).toEqual([
        source.x,
        source.y,
        target.x,
        target.y,
      ]);
    }

    for (const line of view.connections) {
      const isInnerTarget = RING_ORDER.some((element) => {
        const p1 = sealOf(view, 'P1', element);
        return Math.abs(line.x2 - p1.x) < 1e-6 && Math.abs(line.y2 - p1.y) < 1e-6;
      });
      expect(isInnerTarget).toBe(line.kind === 'generation');
    }
  });

  it('连线高亮不再由盘面等级驱动：源主印全亮也不点亮任何连线', () => {
    const view = new BoardView();
    view.update(
      boardWith({ [WuXing.WOOD]: { yin: 1, yang: 1 } }),
      boardWith({ [WuXing.EARTH]: { yin: 1, yang: 1 } }),
    );

    expect(view.connections.every((line) => !line.isActive)).toBe(true);
  });

  it('setActivePaths 只点亮给定的 (kind, from)，其余九条静默', () => {
    const view = new BoardView();

    view.setActivePaths([
      { kind: 'generation', from: WuXing.WOOD },
      { kind: 'attack', from: WuXing.WATER },
    ]);

    expect(
      view.connections
        .filter((line) => line.isActive)
        .map((line) => [line.kind, line.from, line.to]),
    ).toEqual([
      ['generation', WuXing.WOOD, WuXing.FIRE],
      ['attack', WuXing.WATER, WuXing.FIRE],
    ]);
  });

  it('setActivePaths([]) 清空高亮；换盘面快照不清除已设置的高亮', () => {
    const view = new BoardView();
    view.setActivePaths([{ kind: 'attack', from: WuXing.WOOD }]);
    expect(view.connections.filter((line) => line.isActive)).toHaveLength(1);

    // 高亮由动作驱动、与盘面等级解耦：投影新快照只换数据，不换高亮。
    view.update(boardWith(), boardWith());
    expect(view.connections.filter((line) => line.isActive)).toHaveLength(1);

    view.setActivePaths([]);
    expect(view.connections.every((line) => !line.isActive)).toBe(true);
  });
});

describe('Minigame BoardView: 动作到连线路径的映射（票 02）', () => {
  it('化 / 强化走相生边，破 / 强破走径向线，其余动作不指向任何连线', () => {
    // 映射表来自票面契约：路径类型由动作决定，起点是当前天干的五行。
    expect(resolveActionPath(ActionType.TRANS, WuXing.WOOD)).toEqual({
      kind: 'generation',
      from: WuXing.WOOD,
    });
    expect(resolveActionPath(ActionType.BURST, WuXing.FIRE)).toEqual({
      kind: 'generation',
      from: WuXing.FIRE,
    });
    expect(resolveActionPath(ActionType.ATK, WuXing.EARTH)).toEqual({
      kind: 'attack',
      from: WuXing.EARTH,
    });
    expect(resolveActionPath(ActionType.BURST_ATK, WuXing.WATER)).toEqual({
      kind: 'attack',
      from: WuXing.WATER,
    });

    for (const actionType of [
      ActionType.AUTO,
      ActionType.CONVERT,
      ActionType.DISSIPATE,
      ActionType.PASS,
    ]) {
      expect(resolveActionPath(actionType, WuXing.WOOD)).toBeNull();
    }
  });
});

describe('Minigame BoardView: 归一分层与进度读数', () => {
  it('归一/亢极高亮按环半径分层，读数统计各环归一个数', () => {
    const view = new BoardView();
    view.update(
      boardWith({
        [WuXing.WOOD]: { yin: 1, yang: 1 },
        [WuXing.FIRE]: { yin: 1, yang: 1 },
        [WuXing.EARTH]: { yin: 1, yang: 1 },
      }),
      boardWith({ [WuXing.METAL]: { yin: 2, yang: 2 } }),
    );

    const ownGuiYi = sealOf(view, 'P1', WuXing.WOOD);
    const opponentKangJi = sealOf(view, 'P2', WuXing.METAL);
    expect(ownGuiYi.isGuiYi).toBe(true);
    expect(opponentKangJi.isKangJi).toBe(true);
    const ctx = new RecordingContext();
    view.render(ctx.asContext());
    expect(ctx.texts.map((entry) => entry.text)).not.toContain('你 3/5');
    expect(ctx.texts.map((entry) => entry.text)).not.toContain('天道 1/5');
  });
});

describe('Minigame BoardView: 归一金环流光与亢极元素外溢（票 02）', () => {
  /** 六种阴阳配对：只有两侧均 ≥1 才有金环，只有 (2, 2) 才外溢。 */
  const PAIRS: readonly (readonly [NodeLevel, NodeLevel, 0 | 1 | 2])[] = [
    [0, 0, 0],
    [2, 0, 0],
    [1, 1, 1],
    [2, 1, 1],
    [1, 2, 1],
    [2, 2, 2],
  ];
  const GOLD = GUIYI_RING_INK;
  const SEAL = 20;

  function rgbOf(hex: string): string {
    const value = Number.parseInt(hex.slice(1), 16);
    return `${String((value >> 16) & 0xff)}, ${String((value >> 8) & 0xff)}, ${String(value & 0xff)}`;
  }

  /** 直接画一个节点的标记层（不含鱼身），隔离出它自己的落笔。 */
  function mark(layers: 0 | 1 | 2, element: WuXing, time: number) {
    const ctx = new RecordingContext();
    drawNodeMark(ctx.asContext(), 0, 0, SEAL, element, layers, time);
    return ctx;
  }

  it('标记层数由节点级归一 / 亢极决定：0 层不画、1 层暖金微光晕、2 层暖金微光晕 + 元素色外溢', () => {
    expect(mark(0, WuXing.WOOD, 0).paths).toHaveLength(0);
    expect(mark(0, WuXing.WOOD, 0).gradients).toHaveLength(0);

    // 归一 = 柔和暖金径向微光晕（没有元素色外溢）。
    const guiYi = mark(1, WuXing.WOOD, 0);
    expect(guiYi.gradients.length).toBe(1);
    expect(guiYi.gradients[0].stops.some((stop) => stop.color.includes(rgbOf(GOLD.light)))).toBe(
      true,
    );

    // 亢极 = 暖金微光晕之外再叠元素色柔光 + 涟漪。
    const kangJi = mark(2, WuXing.WOOD, 0);
    const palette = WUXING_PALETTE[WuXing.WOOD];
    expect(kangJi.gradients.length).toBeGreaterThan(1);
    expect(
      kangJi.gradients.some((gradient) =>
        gradient.stops.some(
          (stop) =>
            stop.color.includes(rgbOf(palette.light)) || stop.color.includes(rgbOf(palette.main)),
        ),
      ),
    ).toBe(true);
  });

  it('归一暖金微光晕随时间流转偏移焦点', () => {
    const at0 = mark(1, WuXing.WOOD, 0).gradients[0];
    const at2 = mark(1, WuXing.WOOD, 2).gradients[0];
    expect(at2.x0).not.toBeCloseTo(at0.x0, 5);
  });

  it('盘面渲染：归一节点有暖金微光晕无外溢、亢极节点有暖金微光晕有元素外溢、虚空节点不画', () => {
    const view = new BoardView();
    view.update(
      boardWith({ [WuXing.WOOD]: { yin: 1, yang: 1 }, [WuXing.FIRE]: { yin: 2, yang: 2 } }),
      boardWith(),
    );
    const ctx = new RecordingContext();
    view.render(ctx.asContext());

    const aurasAt = (seal: { x: number; y: number }) =>
      ctx.gradients.filter(
        (gradient) =>
          Math.abs(gradient.x1 - seal.x) < 1e-6 && Math.abs(gradient.y1 - seal.y) < 1e-6,
      );

    // 归一木：只有暖金微光晕，无元素色外溢。
    const wood = sealOf(view, 'P1', WuXing.WOOD);
    const woodPalette = WUXING_PALETTE[WuXing.WOOD];
    expect(
      aurasAt(wood).some((g) => g.stops.some((s) => s.color.includes(rgbOf(GOLD.light)))),
    ).toBe(true);
    expect(
      aurasAt(wood).some((g) => g.stops.some((s) => s.color.includes(rgbOf(woodPalette.light)))),
    ).toBe(false);

    // 亢极火：既有暖金微光晕，另有元素色外溢渐变。
    const fire = sealOf(view, 'P1', WuXing.FIRE);
    const firePalette = WUXING_PALETTE[WuXing.FIRE];
    expect(
      aurasAt(fire).some((g) => g.stops.some((s) => s.color.includes(rgbOf(firePalette.light)))),
    ).toBe(true);

    // 虚空土：既无暖金微光晕，也无元素外溢。
    const earth = sealOf(view, 'P1', WuXing.EARTH);
    expect(
      aurasAt(earth).some((g) => g.stops.some((s) => s.color.includes(rgbOf(GOLD.light)))),
    ).toBe(false);
  });

  it('归一节点流光采用独立起转时钟：不同时机归一的节点相位错开，失去重置，进阶亢极平滑延续', () => {
    const view = new BoardView();
    // 初始木节点归一（clock = 0）
    view.update(boardWith({ [WuXing.WOOD]: { yin: 1, yang: 1 } }), boardWith());
    expect(view.getGuiYiFormedAt('P1', WuXing.WOOD)).toBe(0);
    expect(view.getGuiYiNodeTime('P1', WuXing.WOOD)).toBe(0);

    // 时间推进 2 秒后，火节点达成归一（clock = 2）
    view.tick(2);
    view.update(
      boardWith({
        [WuXing.WOOD]: { yin: 1, yang: 1 },
        [WuXing.FIRE]: { yin: 1, yang: 1 },
      }),
      boardWith(),
    );
    expect(view.getGuiYiFormedAt('P1', WuXing.WOOD)).toBe(0);
    expect(view.getGuiYiNodeTime('P1', WuXing.WOOD)).toBe(2);
    expect(view.getGuiYiFormedAt('P1', WuXing.FIRE)).toBe(2);
    expect(view.getGuiYiNodeTime('P1', WuXing.FIRE)).toBe(0);

    // 渲染时两节点的暖金微光晕焦点偏移相位错开（木节点已转动 2s，火节点刚从 0 起转）
    const ctx = new RecordingContext();
    view.render(ctx.asContext());
    const woodSeal = sealOf(view, 'P1', WuXing.WOOD);
    const fireSeal = sealOf(view, 'P1', WuXing.FIRE);
    const glowAt = (seal: { x: number; y: number }) =>
      ctx.gradients.find(
        (g) =>
          Math.abs(g.x1 - seal.x) < 1e-6 &&
          Math.abs(g.y1 - seal.y) < 1e-6 &&
          g.stops.some((s) => s.color.includes(rgbOf(GOLD.light))),
      );
    const woodGlow = glowAt(woodSeal);
    const fireGlow = glowAt(fireSeal);
    expect(woodGlow).toBeDefined();
    expect(fireGlow).toBeDefined();
    const woodAngle = Math.atan2(woodGlow!.y0 - woodSeal.y, woodGlow!.x0 - woodSeal.x);
    const fireAngle = Math.atan2(fireGlow!.y0 - fireSeal.y, fireGlow!.x0 - fireSeal.x);
    expect(woodAngle).not.toBeCloseTo(fireAngle, 4);

    // 火节点进阶至亢极（clock 推进到 3.5s 时）：formedAt 保留，平滑延续
    view.tick(1.5);
    view.update(
      boardWith({
        [WuXing.WOOD]: { yin: 1, yang: 1 },
        [WuXing.FIRE]: { yin: 2, yang: 2 },
      }),
      boardWith(),
    );
    expect(view.getGuiYiFormedAt('P1', WuXing.FIRE)).toBe(2);
    expect(view.getGuiYiNodeTime('P1', WuXing.FIRE)).toBeCloseTo(1.5);

    // 木节点失去归一（受到攻击）：记录移除
    view.update(
      boardWith({
        [WuXing.WOOD]: { yin: 0, yang: 1 },
        [WuXing.FIRE]: { yin: 2, yang: 2 },
      }),
      boardWith(),
    );
    expect(view.getGuiYiFormedAt('P1', WuXing.WOOD)).toBeUndefined();
    expect(view.getGuiYiNodeTime('P1', WuXing.WOOD)).toBe(0);

    // 时间推进到 6s，木节点重新达成归一：从 6s 重新起转
    view.tick(2.5);
    view.update(
      boardWith({
        [WuXing.WOOD]: { yin: 1, yang: 1 },
        [WuXing.FIRE]: { yin: 2, yang: 2 },
      }),
      boardWith(),
    );
    expect(view.getGuiYiFormedAt('P1', WuXing.WOOD)).toBe(6);
    expect(view.getGuiYiNodeTime('P1', WuXing.WOOD)).toBe(0);

    // resetGuiYiTimes 清空
    view.resetGuiYiTimes();
    expect(view.getGuiYiFormedAt('P1', WuXing.WOOD)).toBeUndefined();
    expect(view.getGuiYiFormedAt('P1', WuXing.FIRE)).toBeUndefined();
  });

  it('六种配对在内外两盘得到相同的标记层数（一视同仁）', () => {
    for (const [yin, yang, layers] of PAIRS) {
      const node = { yin, yang };
      const view = new BoardView();
      view.update(boardWith({ [WuXing.WOOD]: node }), boardWith({ [WuXing.WOOD]: node }));
      for (const player of ['P1', 'P2'] as const) {
        const seal = sealOf(view, player, WuXing.WOOD);
        const ctx = new RecordingContext();
        drawNodeMark(ctx.asContext(), seal.x, seal.y, seal.sealSize, seal.element, layers, 0);
        const hasGuiYiGlow = ctx.gradients.some((g) =>
          g.stops.some((s) => s.color.includes(rgbOf(GOLD.light))),
        );
        expect(hasGuiYiGlow, `${player} 在 (${String(yin)},${String(yang)}) 有归一微光晕`).toBe(
          layers > 0,
        );
        expect(
          ctx.gradients.length > 1,
          `${player} 在 (${String(yin)},${String(yang)}) 的外溢层数`,
        ).toBe(layers === 2);
      }
    }
  });

  it('亢极外溢整个周期都不越出法盘底晕（内外两盘、三尺寸）', () => {
    const allKangJi = boardWith(
      Object.fromEntries(Object.values(WuXing).map((element) => [element, { yin: 2, yang: 2 }])),
    );
    // 涟漪周期 7.5s；扫一个完整周期，不只采 `_clock = 0` 那个最内圈的瞬间。
    const TIMES = Array.from({ length: 11 }, (_, index) => index * 0.75);
    for (const [width, height] of [
      [320, 568],
      [390, 844],
      [460, 900],
    ] as const) {
      for (const time of TIMES) {
        const where = `${String(width)}x${String(height)} @${time.toFixed(2)}s`;
        const view = new BoardView();
        view.resize(width, height);
        view.update(allKangJi, allKangJi);
        view.tick(time);
        const ctx = new RecordingContext();
        view.render(ctx.asContext());
        const p1Center = view.getFormationCenter('P1');
        const p2Center = view.getFormationCenter('P2');
        for (const seal of view.elements) {
          const center = seal.player === 'P1' ? p1Center : p2Center;
          const rx = seal.player === 'P1' ? view.layout.innerRadius : view.layout.outerRadius;
          const haloRadius = rx + view.layout.sealSize * NODE_AURA_OUTSET_RATIO;
          const fromCenter = Math.hypot(seal.x - center.x, seal.y - center.y);
          for (const gradient of ctx.gradients) {
            if (Math.abs(gradient.x1 - seal.x) > 1e-6 || Math.abs(gradient.y1 - seal.y) > 1e-6)
              continue;
            expect(
              fromCenter + gradient.r1,
              `${where} ${seal.player}${seal.element}`,
            ).toBeLessThanOrEqual(haloRadius + 1e-9);
          }
          for (const arc of ctx.arcs) {
            if (Math.abs(arc.x - seal.x) > 1e-6 || Math.abs(arc.y - seal.y) > 1e-6) continue;
            expect(
              fromCenter + arc.radius,
              `${where} ${seal.player}${seal.element} 金环`,
            ).toBeLessThanOrEqual(haloRadius + 1e-9);
          }
        }
      }
    }
  });
});

interface MatrixState {
  a: number;
  b: number;
  c: number;
  d: number;
  tx: number;
  ty: number;
}

interface RecordedStroke {
  color: string;
  strokeWidth: number;
  alpha: number;
  composite: string;
  tx: number;
  ty: number;
  scale: number;
  rotation: number;
  arcRadii: number[];
}

interface RecordedWorldText {
  text: string;
  x: number;
  y: number;
  rotation: number;
  scale: number;
}

/** 局部带 2D 仿射矩阵追踪的测试上下文，用于核对旋转、呼吸缩放与位移同步。 */
class MatrixRecordingContext extends RecordingContext {
  public globalCompositeOperation: GlobalCompositeOperation = 'source-over';
  private matrix: MatrixState = { a: 1, b: 0, c: 0, d: 1, tx: 0, ty: 0 };
  private readonly matrixStack: MatrixState[] = [];
  private readonly compositeStack: GlobalCompositeOperation[] = [];
  private currentArcRadii: number[] = [];
  public readonly strokes: RecordedStroke[] = [];
  public readonly worldTexts: RecordedWorldText[] = [];

  public override save(): void {
    super.save();
    this.matrixStack.push({ ...this.matrix });
    this.compositeStack.push(this.globalCompositeOperation);
  }

  public override restore(): void {
    super.restore();
    this.matrix = this.matrixStack.pop() ?? { a: 1, b: 0, c: 0, d: 1, tx: 0, ty: 0 };
    this.globalCompositeOperation = this.compositeStack.pop() ?? 'source-over';
  }

  public override translate(x: number, y: number): void {
    super.translate(x, y);
    const { a, b, c, d, tx, ty } = this.matrix;
    this.matrix = {
      a,
      b,
      c,
      d,
      tx: tx + a * x + c * y,
      ty: ty + b * x + d * y,
    };
  }

  public override scale(sx: number, sy: number): void {
    super.scale(sx, sy);
    this.matrix = {
      ...this.matrix,
      a: this.matrix.a * sx,
      b: this.matrix.b * sx,
      c: this.matrix.c * sy,
      d: this.matrix.d * sy,
    };
  }

  public override rotate(angle: number): void {
    super.rotate(angle);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const { a, b, c, d, tx, ty } = this.matrix;
    this.matrix = {
      a: a * cos + c * sin,
      b: b * cos + d * sin,
      c: -a * sin + c * cos,
      d: -b * sin + d * cos,
      tx,
      ty,
    };
  }

  public override beginPath(): void {
    super.beginPath();
    this.currentArcRadii = [];
  }

  public override arc(
    x: number,
    y: number,
    radius: number,
    start: number,
    end: number,
    anticlockwise?: boolean,
  ): void {
    super.arc(x, y, radius, start, end, anticlockwise);
    this.currentArcRadii.push(radius);
  }

  public override stroke(): void {
    super.stroke();
    this.strokes.push({
      color: String(this.strokeStyle),
      strokeWidth: this.lineWidth,
      alpha: this.globalAlpha,
      composite: this.globalCompositeOperation,
      tx: this.matrix.tx,
      ty: this.matrix.ty,
      scale: Math.hypot(this.matrix.a, this.matrix.b),
      rotation: Math.atan2(this.matrix.b, this.matrix.a),
      arcRadii: [...this.currentArcRadii],
    });
  }

  public override fillText(text: string, x: number, y: number): void {
    super.fillText(text, x, y);
    const { a, b, c, d, tx, ty } = this.matrix;
    this.worldTexts.push({
      text,
      x: tx + a * x + c * y,
      y: ty + b * x + d * y,
      rotation: Math.atan2(b, a),
      scale: Math.hypot(a, b),
    });
  }
}

function normalizeAngle(angle: number): number {
  let out = angle % (Math.PI * 2);
  if (out > Math.PI) out -= Math.PI * 2;
  if (out <= -Math.PI) out += Math.PI * 2;
  return out;
}

describe('Minigame BoardView: 候选落点半身标记与同相位慢呼吸（票 03）', () => {
  /** `#rrggbb` → `r, g, b`，用来在记录里按元素色找落笔。 */
  function rgbOf(hex: string): string {
    const value = Number.parseInt(hex.slice(1), 16);
    return `${String((value >> 16) & 0xff)}, ${String((value >> 8) & 0xff)}, ${String(value & 0xff)}`;
  }

  /**
   * 候选半身标记的识别口径：在共用局部变换坐标系内、`globalCompositeOperation === 'lighter'`
   * 且包含该五行亮色 `WUXING_PALETTE[element].light` 的半身轮廓外晕描边。
   */
  function candidateContourStrokes(
    ctx: MatrixRecordingContext,
    view: BoardView,
    player: 'P1' | 'P2',
    element: WuXing,
  ) {
    const seal = sealOf(view, player, element);
    const indexOffset = RING_ORDER.indexOf(element);
    const transform = getOrbVisualTransform(seal.yin, seal.yang, 0, indexOffset);
    const cx = seal.x + transform.dx;
    const cy = seal.y + transform.dy;
    const elementRgb = rgbOf(WUXING_PALETTE[element].light);
    return ctx.strokes.filter(
      (stroke) =>
        stroke.composite === 'lighter' &&
        stroke.color.includes(elementRgb) &&
        stroke.arcRadii.includes(seal.sealSize) &&
        Math.hypot(stroke.tx - cx, stroke.ty - cy) < 2.5,
    );
  }

  /** 被标记的半身：按旋转角匹配阴侧（`transform.rotation`）或阳侧（`transform.rotation + π`）。 */
  function markedSides(
    ctx: MatrixRecordingContext,
    view: BoardView,
    player: 'P1' | 'P2',
    element: WuXing,
  ): Polarity[] {
    const seal = sealOf(view, player, element);
    const indexOffset = RING_ORDER.indexOf(element);
    const transform = getOrbVisualTransform(seal.yin, seal.yang, 0, indexOffset);
    const yinRot = normalizeAngle(transform.rotation);
    const yangRot = normalizeAngle(transform.rotation + Math.PI);
    const sides: Polarity[] = [];
    for (const stroke of candidateContourStrokes(ctx, view, player, element)) {
      const rot = normalizeAngle(stroke.rotation);
      if (Math.abs(normalizeAngle(rot - yinRot)) < 1e-4) sides.push(Polarity.YIN);
      else if (Math.abs(normalizeAngle(rot - yangRot)) < 1e-4) sides.push(Polarity.YANG);
    }
    return sides;
  }

  function markedSide(
    ctx: MatrixRecordingContext,
    view: BoardView,
    player: 'P1' | 'P2',
    element: WuXing,
  ): Polarity | null {
    const sides = markedSides(ctx, view, player, element);
    const yin = sides.filter((s) => s === Polarity.YIN).length;
    const yang = sides.filter((s) => s === Polarity.YANG).length;
    if (yin === yang) return null;
    return yin > yang ? Polarity.YIN : Polarity.YANG;
  }

  /** 标记层的落笔透明度：呼吸轨迹从候选轮廓描边里读。 */
  function markAlphas(
    ctx: MatrixRecordingContext,
    view: BoardView,
    player: 'P1' | 'P2',
    element: WuXing,
  ): number[] {
    return candidateContourStrokes(ctx, view, player, element).map((stroke) => stroke.alpha);
  }

  function render(view: BoardView): MatrixRecordingContext {
    const ctx = new MatrixRecordingContext();
    view.render(ctx.asContext());
    return ctx;
  }

  it('阴 / 阳鱼本身在闪：标记落在会变的那半身，不从抽中天干的极性推导', () => {
    // 同一根阳木天干（甲木）：抽中侧是阳，但三个候选各自落在自己要变的那一侧。
    const view = new BoardView();
    view.setCandidates([
      { player: 'P1', element: WuXing.WOOD, polarity: Polarity.YANG }, // 吸纳：源节点阳侧
      { player: 'P1', element: WuXing.FIRE, polarity: Polarity.YIN }, // 化：相生目标阴侧
      { player: 'P2', element: WuXing.EARTH, polarity: Polarity.YIN }, // 破：对方相克目标阴侧
    ]);
    const ctx = render(view);

    for (const [player, element, polarity] of [
      ['P1', WuXing.WOOD, Polarity.YANG],
      ['P1', WuXing.FIRE, Polarity.YIN],
      ['P2', WuXing.EARTH, Polarity.YIN],
    ] as const) {
      expect(markedSide(ctx, view, player, element), `${player} ${element} 闪的半身`).toBe(
        polarity,
      );
    }
    // 没被候选点到的节点两侧都没有候选标记。
    for (const [player, element] of [
      ['P1', WuXing.METAL],
      ['P2', WuXing.FIRE],
    ] as const) {
      expect(markedSide(ctx, view, player, element), `${player} ${element} 不该有标记`).toBeNull();
    }

    // 标记色采用对应元素亮色：三个不同五行的候选（木 / 火 / 土）各自绘制轮廓描边。
    for (const element of [WuXing.WOOD, WuXing.FIRE, WuXing.EARTH]) {
      const elementRgb = rgbOf(WUXING_PALETTE[element].light);
      expect(
        ctx.paths.filter((path) => path.strokeWidth > 0 && path.color.includes(elementRgb)).length,
        `${element} 的元素亮色标记`,
      ).toBeGreaterThanOrEqual(1);
    }
  });

  it('同一节点两侧各被一个候选点到时是两个半身；同侧重复候选不叠第二层', () => {
    const view = new BoardView();
    view.setCandidates([
      { player: 'P1', element: WuXing.WOOD, polarity: Polarity.YIN },
      { player: 'P1', element: WuXing.WOOD, polarity: Polarity.YIN },
    ]);

    expect(view.candidates).toHaveLength(1);
    const single = render(view);
    expect(markedSide(single, view, 'P1', WuXing.WOOD)).toBe(Polarity.YIN);
    expect(markedSides(single, view, 'P1', WuXing.WOOD)).toEqual([Polarity.YIN]);

    view.setCandidates([
      { player: 'P1', element: WuXing.WOOD, polarity: Polarity.YIN },
      { player: 'P1', element: WuXing.WOOD, polarity: Polarity.YANG },
    ]);
    expect(view.candidates).toHaveLength(2);
    const both = render(view);
    expect(markedSides(both, view, 'P1', WuXing.WOOD)).toEqual([Polarity.YIN, Polarity.YANG]);
  });

  it('setCandidates([]) 清空标记；标记与盘面快照、连线高亮互不影响', () => {
    const view = new BoardView();
    view.setCandidates([{ player: 'P1', element: WuXing.WOOD, polarity: Polarity.YANG }]);
    expect(markedSide(render(view), view, 'P1', WuXing.WOOD)).toBe(Polarity.YANG);

    // 换盘面快照只换数据，不动候选（投影与候选解耦，与连线高亮同一约定）。
    view.update(boardWith(), boardWith());
    expect(markedSide(render(view), view, 'P1', WuXing.WOOD)).toBe(Polarity.YANG);

    view.setCandidates([]);
    expect(markedSide(render(view), view, 'P1', WuXing.WOOD)).toBeNull();
  });

  it('同相位慢呼吸：所有候选标记共用一条透明度曲线，相位 0 / 0.5 分别是低位与满值', () => {
    const view = new BoardView();
    view.setCandidates([
      { player: 'P1', element: WuXing.WOOD, polarity: Polarity.YANG },
      { player: 'P2', element: WuXing.EARTH, polarity: Polarity.YIN },
    ]);

    view.tick(0);
    expect(view.breathPhase).toBe(0);
    const low = [
      ...markAlphas(render(view), view, 'P1', WuXing.WOOD),
      ...markAlphas(render(view), view, 'P2', WuXing.EARTH),
    ];
    // 决策期全程可见：低位不是 0，玩家仍知道「这里能打」；两处此刻透明度相同（同相位）。
    expect(low.length).toBeGreaterThan(0);
    for (const alpha of low) {
      expect(alpha).toBeCloseTo(candidateBreathAlpha(0), 9);
      expect(alpha).toBeGreaterThan(0.5);
    }
    expect(new Set(low.map((alpha) => alpha.toFixed(9))).size).toBe(1);

    // 半周期后到满值：同一个相位、同一个透明度（不是逐节点各走各的）。
    view.tick(CANDIDATE_BREATH_PERIOD / 2);
    expect(view.breathPhase).toBeCloseTo(0.5, 9);
    const highCtx = render(view);
    const p2Earth = sealOf(view, 'P2', WuXing.EARTH);
    const p1Wood = sealOf(view, 'P1', WuXing.WOOD);
    const highAlphas = [p1Wood, p2Earth].flatMap((seal) =>
      highCtx.strokes
        .filter(
          (stroke) =>
            stroke.composite === 'lighter' &&
            stroke.color.includes(rgbOf(WUXING_PALETTE[seal.element].light)) &&
            stroke.arcRadii.includes(seal.sealSize),
        )
        .map((stroke) => stroke.alpha),
    );
    expect(highAlphas.length).toBeGreaterThan(0);
    for (const alpha of highAlphas) {
      expect(alpha).toBeCloseTo(candidateBreathAlpha(0.5), 9);
      expect(alpha).toBeGreaterThan(low[0]);
    }

    // 一整圈回到起点；相位按周期取模，不会无限增大。
    view.tick(CANDIDATE_BREATH_PERIOD / 2);
    expect(view.breathPhase).toBeCloseTo(0, 9);
  });

  it('候选标记不越出法盘底晕（三尺寸）', () => {
    // 全亢极盘 + 决策期候选：金环、外溢与候选标记同时在场，取最坏情况。
    const allKangJi = boardWith(
      Object.fromEntries(Object.values(WuXing).map((element) => [element, { yin: 2, yang: 2 }])),
    );
    for (const [width, height] of [
      [320, 568],
      [390, 844],
      [460, 900],
    ] as const) {
      const view = new BoardView();
      view.resize(width, height);
      view.update(allKangJi, allKangJi);
      for (const polarity of [Polarity.YIN, Polarity.YANG]) {
        view.setCandidates([{ player: 'P2', element: WuXing.WOOD, polarity }]);
        const ctx = render(view);
        expect(markedSide(ctx, view, 'P2', WuXing.WOOD), `${String(width)}x${String(height)}`).toBe(
          polarity,
        );
        const p2Center = view.getFormationCenter('P2');
        const haloRadius = view.layout.outerRadius + view.layout.sealSize * NODE_AURA_OUTSET_RATIO;
        for (const stroke of candidateContourStrokes(ctx, view, 'P2', WuXing.WOOD)) {
          const fromCenter = Math.hypot(stroke.tx - p2Center.x, stroke.ty - p2Center.y);
          expect(
            fromCenter + sealOf(view, 'P2', WuXing.WOOD).sealSize * stroke.scale,
            `${String(width)}x${String(height)} 候选标记越出底晕`,
          ).toBeLessThanOrEqual(haloRadius + 1e-9);
        }
      }
    }
  });

  it('drawCandidateMark 保持 6/7 参旧签名向后兼容', () => {
    const ctx = new MatrixRecordingContext();
    expect(() => drawCandidateMark(ctx.asContext(), 40, 50, 18, Polarity.YIN, 0.25)).not.toThrow();
    expect(ctx.strokes.length).toBeGreaterThanOrEqual(2);
    expect(ctx.strokes[0]!.tx).toBeCloseTo(40, 6);
    expect(ctx.strokes[0]!.ty).toBeCloseTo(50, 6);
  });
});

describe('Minigame BoardView: 按住预览的路径箭头与幽灵态（票 04）', () => {
  /** 旧版压暗遮罩颜色（新版已彻底移除）。 */
  function scrimFills(ctx: RecordingContext) {
    return ctx.paths.filter((path) => path.color === THEME.ink && path.strokeWidth === 0);
  }

  /** `#rrggbb` → `r, g, b`，用来按颜色在落笔记录里找回箭头。 */
  function rgbOf(hex: string): string {
    const value = Number.parseInt(hex.slice(1), 16);
    return `${String((value >> 16) & 0xff)}, ${String((value >> 8) & 0xff)}, ${String(value & 0xff)}`;
  }

  /** 新版幽灵态在目标半身轮廓上绘制的高光描边（`lighter` 叠加鱼形轮廓）。 */
  function ghostHighlightStrokes(
    ctx: MatrixRecordingContext,
    view: BoardView,
    player: 'P1' | 'P2',
    element: WuXing,
    clock = 0,
  ) {
    const seal = sealOf(view, player, element);
    const transform = getOrbVisualTransform(
      seal.yin,
      seal.yang,
      clock,
      RING_ORDER.indexOf(element),
    );
    const cx = seal.x + transform.dx;
    const cy = seal.y + transform.dy;
    const pal = ENERGY_ORB_PALETTE[element];
    const allowedColors = [
      pal.yinRim,
      pal.yangRim,
      '#ff9494',
      rgbOf(pal.yinRim),
      rgbOf(pal.yangRim),
      rgbOf('#ff9494'),
    ];
    return ctx.strokes.filter(
      (stroke) =>
        stroke.composite === 'lighter' &&
        stroke.arcRadii.includes(seal.sealSize) &&
        stroke.arcRadii.includes(seal.sealSize / 2) &&
        allowedColors.some((c) => stroke.color.includes(c)) &&
        Math.hypot(stroke.tx - cx, stroke.ty - cy) < 2.5,
    );
  }

  function render(view: BoardView): MatrixRecordingContext {
    const ctx = new MatrixRecordingContext();
    view.render(ctx.asContext());
    return ctx;
  }

  it('按住时连线高亮收窄到这一下的路径，松开恢复决策期的全部候选', () => {
    const view = new BoardView();
    view.update(boardWith(), boardWith());
    view.setActivePaths([
      { kind: 'generation', from: WuXing.WOOD },
      { kind: 'attack', from: WuXing.WOOD },
    ]);
    const active = () =>
      view.connections.filter((line) => line.isActive).map((line) => `${line.kind}:${line.from}`);

    expect(active()).toEqual(['generation:WOOD', 'attack:WOOD']);

    view.setPreview({ path: { kind: 'attack', from: WuXing.WOOD }, ghost: null });
    expect(active()).toEqual(['attack:WOOD']);

    view.setPreview(null);
    expect(active()).toEqual(['generation:WOOD', 'attack:WOOD']);
  });

  it('化 / 强化走内环顺时针弧箭：两节点之间一段弧 + 箭尖', () => {
    const view = new BoardView();
    view.setPreview({ path: { kind: 'generation', from: WuXing.WOOD }, ghost: null });
    const ctx = render(view);

    // 箭尖：强调色落笔。
    const arrowHead = rgbOf(THEME.candidateLit);
    expect(
      ctx.paths.filter((path) => path.strokeWidth > 0 && path.color.includes(arrowHead)).length,
      '弧线 + 箭尖',
    ).toBeGreaterThanOrEqual(2);
  });

  it('破 / 强破在敌方目标节点呈现柔和呼吸光晕（不再画跨阵紫色直线激光）', () => {
    const view = new BoardView();
    view.setPreview({ path: { kind: 'attack', from: WuXing.WOOD }, ghost: null });
    const ctx = render(view);
    const target = view.connections.find(
      (line) => line.kind === 'attack' && line.from === WuXing.WOOD,
    )!;
    expect(
      ctx.gradients.some(
        (g) => Math.abs(g.x1 - target.x2) < 1e-6 && Math.abs(g.y1 - target.y2) < 1e-6,
      ),
    ).toBe(true);
  });

  it('调息走漩涡：从当前点亮侧（大半径）螺旋卷入对侧（小半径）', () => {
    const view = new BoardView();
    const seal = sealOf(view, 'P1', WuXing.WOOD);
    const vortexInk = [rgbOf(THEME.candidateDeep), rgbOf(THEME.candidateLit)];
    const vortexPoints = (ctx: RecordingContext) =>
      ctx.paths
        .filter(
          (path) => path.points.length === 2 && vortexInk.some((ink) => path.color.includes(ink)),
        )
        .flatMap((path) => path.points);

    // 阴（左，大半径）-> 阳（右，小半径）。
    view.setPreview({
      path: null,
      convert: { player: 'P1', element: WuXing.WOOD, from: Polarity.YIN, to: Polarity.YANG },
      ghost: null,
    });
    const points = vortexPoints(render(view));
    expect(points.length).toBeGreaterThan(50);
    const radii = points.map((point) => Math.hypot(point.x - seal.x, point.y - seal.y));
    const maxRadius = Math.max(...radii);
    const minRadius = Math.min(...radii);
    expect(maxRadius).toBeCloseTo(seal.sealSize * 1.4, 1);
    expect(minRadius).toBeCloseTo(seal.sealSize * 0.95, 1);
    expect(points[radii.indexOf(maxRadius)].x).toBeLessThan(seal.x);
    expect(points[radii.indexOf(minRadius)].x).toBeGreaterThan(seal.x);

    // 阳（右）-> 阴（左）：方向反过来。
    view.setPreview({
      path: null,
      convert: { player: 'P1', element: WuXing.WOOD, from: Polarity.YANG, to: Polarity.YIN },
      ghost: null,
    });
    const flipped = vortexPoints(render(view));
    const flippedRadii = flipped.map((point) => Math.hypot(point.x - seal.x, point.y - seal.y));
    expect(flipped[flippedRadii.indexOf(Math.max(...flippedRadii))].x).toBeGreaterThan(seal.x);
    expect(flipped[flippedRadii.indexOf(Math.min(...flippedRadii))].x).toBeLessThan(seal.x);

    // 没有调息就不画漩涡。
    view.setPreview({ path: null, ghost: null });
    expect(vortexPoints(render(view))).toHaveLength(0);
  });

  it('未按住时不画任何路径箭头：决策期只靠候选半身标记', () => {
    const view = new BoardView();
    view.setActivePaths([
      { kind: 'generation', from: WuXing.WOOD },
      { kind: 'attack', from: WuXing.WOOD },
    ]);
    const arrowHead = rgbOf(THEME.candidateLit);
    const ctx = render(view);

    expect(ctx.paths.filter((path) => path.color.includes(arrowHead))).toHaveLength(0);
  });

  it('幽灵态只画真的会变的那几侧且使用新版通透流光轮廓（无黑底压暗遮罩与旧版鱼眼）', () => {
    const view = new BoardView();
    view.update(boardWith(), boardWith());

    // 火 (0,0) -> 阴侧升到点亮：只有阴半身进入幽灵态。
    view.setPreview({
      path: null,
      ghost: { player: 'P1', element: WuXing.FIRE, yin: 1, yang: 0 },
    });
    const oneSide = render(view);
    expect(scrimFills(oneSide)).toHaveLength(0);
    expect(oneSide.paths.some((p) => p.color === '#112129' || p.color === '#e5eee4')).toBe(false);
    expect(ghostHighlightStrokes(oneSide, view, 'P1', WuXing.FIRE)).toHaveLength(1);

    // 阳侧也变：两个半身都进幽灵态。
    view.setPreview({
      path: null,
      ghost: { player: 'P1', element: WuXing.FIRE, yin: 1, yang: 1 },
    });
    const twoSides = render(view);
    expect(scrimFills(twoSides)).toHaveLength(0);
    expect(ghostHighlightStrokes(twoSides, view, 'P1', WuXing.FIRE)).toHaveLength(2);

    // 结算前后完全相同：不画（净零变化不伪造预览）。
    view.setPreview({
      path: null,
      ghost: { player: 'P1', element: WuXing.FIRE, yin: 0, yang: 0 },
    });
    expect(ghostHighlightStrokes(render(view), view, 'P1', WuXing.FIRE)).toHaveLength(0);
  });

  it('预览期候选呼吸加快，松开后恢复原速，共用同一个时钟', () => {
    const baseline = new BoardView();
    baseline.tick(CANDIDATE_BREATH_PERIOD / 4);
    expect(baseline.breathPhase).toBeCloseTo(0.25, 9);

    const view = new BoardView();
    view.setPreview({ path: null, ghost: null });
    view.tick(CANDIDATE_BREATH_PERIOD / 4);
    expect(view.breathPhase).toBeCloseTo(0.25 * PREVIEW_BREATH_SPEED, 9);

    // 松开后从当前相位继续，按原速推进。
    view.setPreview(null);
    const phase = view.breathPhase;
    view.tick(CANDIDATE_BREATH_PERIOD / 4);
    expect(view.breathPhase).toBeCloseTo((phase + 0.25) % 1, 9);
  });

  it('setPreview(null) 清空箭头与幽灵态，不影响候选标记与盘面投影', () => {
    const view = new BoardView();
    view.update(boardWith(), boardWith());
    view.setCandidates([{ player: 'P1', element: WuXing.WOOD, polarity: Polarity.YANG }]);
    view.setPreview({
      path: { kind: 'attack', from: WuXing.WOOD },
      ghost: { player: 'P2', element: WuXing.EARTH, yin: -1, yang: 0 },
    });
    expect(view.preview).not.toBeNull();
    expect(ghostHighlightStrokes(render(view), view, 'P2', WuXing.EARTH).length).toBeGreaterThan(0);

    view.setPreview(null);
    expect(view.preview).toBeNull();
    expect(ghostHighlightStrokes(render(view), view, 'P2', WuXing.EARTH)).toHaveLength(0);
    // 候选标记是另一条通道，不受预览清除影响。
    expect(view.candidates).toHaveLength(1);
  });

  it('幽灵态轮廓不越出太极球自身轮廓（三尺寸）', () => {
    for (const [width, height] of [
      [320, 568],
      [390, 844],
      [460, 900],
    ] as const) {
      const view = new BoardView();
      view.resize(width, height);
      view.update(boardWith(), boardWith());
      view.setPreview({
        path: null,
        ghost: { player: 'P2', element: WuXing.WOOD, yin: 2, yang: 2 },
      });
      const ctx = render(view);
      const seal = sealOf(view, 'P2', WuXing.WOOD);
      const expectedScale = orbDepthScale(seal.angle);
      const strokes = ghostHighlightStrokes(ctx, view, 'P2', WuXing.WOOD);
      expect(strokes).toHaveLength(2);
      for (const stroke of strokes) {
        expect(stroke.scale, `${String(width)}x${String(height)} 幽灵态缩放`).toBeCloseTo(
          expectedScale,
          6,
        );
        expect(
          Math.hypot(stroke.tx - seal.x, stroke.ty - seal.y),
          `${String(width)}x${String(height)} 幽灵态偏移`,
        ).toBeLessThan(1e-6);
      }
    }
  });

  it('太极球、候选半身、幽灵半身、源消耗提示共用同一套实时变换（浮沉/呼吸/旋转/纵深缩放），数值浮标保持正立', () => {
    // 校验 getOrbVisualTransform：全虚空 / 无点亮侧零变换，点亮后随时间浮沉、呼吸、旋转。
    expect(getOrbVisualTransform(0, 0, 1.5, 2)).toMatchObject({
      dx: 0,
      dy: 0,
      breath: 1,
      rotation: 0,
    });
    expect(getOrbVisualTransform(-1, 0, 1.5, 2)).toMatchObject({
      dx: 0,
      dy: 0,
      breath: 1,
      rotation: 0,
    });
    const litTransform = getOrbVisualTransform(0, 1, 1.8, 4);
    expect(litTransform.dy).not.toBe(0);
    expect(litTransform.breath).not.toBe(1);
    expect(litTransform.rotation).toBeCloseTo(1.8 * 0.65 + 4 * 1.25, 9);
    const kangJiTransform = getOrbVisualTransform(2, 2, 1.8, 1);
    expect(kangJiTransform.dx).not.toBe(0);
    expect(kangJiTransform.rotation).toBeCloseTo(1.8 * 1.65 + 1 * 1.25, 9);

    // 真实场景（水 0,1 调息转阴，火 1,0 源消耗 + 目标 +1）：推进时钟到 1.8s，核对所有局部矩阵严丝合缝。
    const view = new BoardView();
    view.resize(390, 844);
    view.update(
      boardWith({
        [WuXing.WATER]: { yin: 0, yang: 1 },
        [WuXing.FIRE]: { yin: 1, yang: 0 },
      }),
      boardWith(),
    );
    view.tick(1.8);
    view.setCandidates([
      { player: 'P1', element: WuXing.WATER, polarity: Polarity.YIN },
      { player: 'P1', element: WuXing.FIRE, polarity: Polarity.YANG },
    ]);
    view.setPreview({
      path: null,
      convert: { player: 'P1', element: WuXing.WATER, from: Polarity.YANG, to: Polarity.YIN },
      ghost: { player: 'P1', element: WuXing.WATER, yin: 1, yang: 0 },
      sourceConsume: { player: 'P1', element: WuXing.FIRE, polarity: Polarity.YIN, delta: -1 },
      targetBadge: { player: 'P1', element: WuXing.WATER, delta: 1 },
    });

    const ctx = render(view);
    const waterSeal = sealOf(view, 'P1', WuXing.WATER);
    const waterTransform = getOrbVisualTransform(
      waterSeal.yin,
      waterSeal.yang,
      1.8,
      RING_ORDER.indexOf(WuXing.WATER),
    );
    const waterCx = waterSeal.x + waterTransform.dx;
    const waterCy = waterSeal.y + waterTransform.dy;

    // 1) 水球本体外圈描边、候选半身、幽灵半身共享完全一致的 (tx, ty, scale, rotation)。
    const orbRimStroke = ctx.strokes.find(
      (s) =>
        s.color === 'rgba(14, 20, 36, 0.82)' &&
        s.arcRadii.includes(waterSeal.sealSize) &&
        Math.hypot(s.tx - waterCx, s.ty - waterCy) < 1e-6,
    );
    expect(orbRimStroke).toBeDefined();
    expect(orbRimStroke!.rotation).toBeCloseTo(normalizeAngle(waterTransform.rotation), 6);

    const waterCand = ctx.strokes.find(
      (s) =>
        s.composite === 'lighter' &&
        s.color.includes(rgbOf(WUXING_PALETTE[WuXing.WATER].light)) &&
        s.arcRadii.includes(waterSeal.sealSize) &&
        Math.hypot(s.tx - waterCx, s.ty - waterCy) < 1e-6,
    );
    expect(waterCand).toBeDefined();
    expect(waterCand!.scale).toBeCloseTo(orbRimStroke!.scale, 6);
    expect(waterCand!.rotation).toBeCloseTo(normalizeAngle(waterTransform.rotation), 6);

    const waterGhosts = ghostHighlightStrokes(ctx, view, 'P1', WuXing.WATER, 1.8);
    expect(waterGhosts).toHaveLength(2);
    for (const ghostStroke of waterGhosts) {
      expect(ghostStroke.tx).toBeCloseTo(waterCx, 6);
      expect(ghostStroke.ty).toBeCloseTo(waterCy, 6);
      expect(ghostStroke.scale).toBeCloseTo(orbRimStroke!.scale, 6);
    }
    const ghostRots = waterGhosts.map((s) => normalizeAngle(s.rotation));
    expect(
      ghostRots.some((r) => Math.abs(normalizeAngle(r - waterTransform.rotation)) < 1e-4),
    ).toBe(true);
    expect(
      ghostRots.some(
        (r) => Math.abs(normalizeAngle(r - (waterTransform.rotation + Math.PI))) < 1e-4,
      ),
    ).toBe(true);

    // 2) 火球源消耗半身提示与火球本体同步旋转、缩放与偏移。
    const fireSeal = sealOf(view, 'P1', WuXing.FIRE);
    const fireTransform = getOrbVisualTransform(
      fireSeal.yin,
      fireSeal.yang,
      1.8,
      RING_ORDER.indexOf(WuXing.FIRE),
    );
    const fireCx = fireSeal.x + fireTransform.dx;
    const fireCy = fireSeal.y + fireTransform.dy;
    const fireOrbRim = ctx.strokes.find(
      (s) =>
        s.color === 'rgba(14, 20, 36, 0.82)' &&
        s.arcRadii.includes(fireSeal.sealSize) &&
        Math.hypot(s.tx - fireCx, s.ty - fireCy) < 1e-6,
    );
    const consumeStroke = ctx.strokes.find(
      (s) =>
        s.color === '#f6ad55' &&
        s.arcRadii.includes(fireSeal.sealSize) &&
        Math.hypot(s.tx - fireCx, s.ty - fireCy) < 1e-6,
    );
    expect(fireOrbRim).toBeDefined();
    expect(consumeStroke).toBeDefined();
    expect(consumeStroke!.scale).toBeCloseTo(fireOrbRim!.scale, 6);
    expect(consumeStroke!.rotation).toBeCloseTo(normalizeAngle(fireTransform.rotation), 6);

    // 3) +1 与 -1 消耗数值浮标跟随 (x + dx, y + dy) 与深度缩放，且始终保持正立不旋转。
    const plusOneText = ctx.worldTexts.find((t) => t.text === '+1');
    const consumeText = ctx.worldTexts.find((t) => t.text === '-1 消耗');
    expect(plusOneText).toBeDefined();
    expect(consumeText).toBeDefined();
    expect(plusOneText!.rotation).toBe(0);
    expect(plusOneText!.scale).toBe(1);
    expect(plusOneText!.x).toBeCloseTo(waterCx, 6);
    const waterDepth = orbDepthScale(waterSeal.angle);
    expect(plusOneText!.y).toBeLessThan(waterCy - waterSeal.sealSize * waterDepth);

    expect(consumeText!.rotation).toBe(0);
    expect(consumeText!.scale).toBe(1);
    expect(consumeText!.x).toBeCloseTo(fireCx, 6);
    const fireDepth = orbDepthScale(fireSeal.angle);
    expect(consumeText!.y).toBeLessThan(fireCy - fireSeal.sealSize * fireDepth);
  });
});

describe('Minigame BoardView: 自适应视口布局', () => {
  it('构造时可覆盖圆心与内外环半径', () => {
    const view = new BoardView({ centerX: 100, centerY: 50, innerRadius: 60, outerRadius: 110 });

    const p1Center = view.getFormationCenter('P1');
    const p2Center = view.getFormationCenter('P2');
    expect(sealOf(view, 'P1', WuXing.WOOD).x).toBeCloseTo(p1Center.x, 5);
    expect(sealOf(view, 'P1', WuXing.WOOD).y).toBeCloseTo(p1Center.y - 60 * ELLIPSE_Y_SCALE, 5);
    expect(sealOf(view, 'P2', WuXing.EARTH).x).toBeCloseTo(p2Center.x, 5);
    expect(sealOf(view, 'P2', WuXing.EARTH).y).toBeCloseTo(p2Center.y - 110 * ELLIPSE_Y_SCALE, 5);
    expect(view.layout.innerRadius).toBe(60);
    expect(view.layout.outerRadius).toBe(110);
  });

  it('resize 后法盘居中、按可用高度缩放，主印够大且不溢出视口', () => {
    const view = new BoardView();
    view.resize(375, 667);

    expect(view.layout.centerX).toBe(187.5);
    expect(view.layout.centerY).toBe(333.5);
    expect(view.layout.innerRadius).toBeGreaterThan(0);
    expect(view.layout.outerRadius).toBeGreaterThan(0);
    expect(view.layout.sealSize).toBeGreaterThan(14);

    for (const point of [...view.elements, ...view.slots]) {
      expect(point.x).toBeGreaterThanOrEqual(0);
      expect(point.x).toBeLessThanOrEqual(375);
      expect(point.y).toBeGreaterThanOrEqual(0);
      expect(point.y).toBeLessThanOrEqual(667);
    }
    for (const player of ['P1', 'P2'] as const) {
      const center = view.getFormationCenter(player);
      const ring = view.elements.filter((entry) => entry.player === player);
      const sumX = ring.reduce((acc, entry) => acc + (entry.x - center.x), 0);
      const sumY = ring.reduce((acc, entry) => acc + (entry.y - center.y), 0);
      expect(sumX).toBeCloseTo(0, 6);
      expect(sumY).toBeCloseTo(0, 6);
    }
  });

  it('窄视口按短边缩放，法盘不溢出', () => {
    const view = new BoardView();
    view.resize(300, 900);

    expect(view.layout.centerX).toBe(150);
    expect(view.layout.centerY).toBe(450);
    // 横向不越界：外环上最外两枚主印的本体在视口内。
    expect(view.layout.outerRadius + view.layout.sealSize * OPPONENT_SCALE).toBeLessThanOrEqual(
      150,
    );
    for (const point of [...view.elements, ...view.slots]) {
      expect(point.x).toBeGreaterThanOrEqual(0);
      expect(point.x).toBeLessThanOrEqual(300);
      expect(point.y).toBeGreaterThanOrEqual(0);
      expect(point.y).toBeLessThanOrEqual(900);
    }
  });
});

describe('Minigame BoardView: 外环放大与环间距重算（票 05）', () => {
  /** 验收视口：320×568（微信胶囊吃掉的窄屏）、390×844、460×900。 */
  const VIEWPORTS: readonly (readonly [number, number])[] = [
    [320, 568],
    [390, 844],
    [460, 900],
  ];
  /** `GameScene.layoutBoard` 在窄屏 / 有胶囊时给的内容边界（法盘只许用这一段）。 */
  const BOUNDS: Record<string, { top: number; bottom: number }> = {
    '320x568': { top: 188, bottom: 484 },
    '390x844': { top: 175, bottom: 746 },
    '460x900': { top: 216, bottom: 802 },
  };

  /** 全亢极盘：节点级标记（归一金环 + 元素外溢）画到最大，避让按最坏情况算。 */
  const allKangJi = boardWith(
    Object.fromEntries(Object.values(WuXing).map((element) => [element, { yin: 2, yang: 2 }])),
  );

  it('外环主印放大到接近内环（≈0.92），内外仍然一眼分得开', () => {
    for (const [width, height] of VIEWPORTS) {
      const view = new BoardView();
      view.resize(width, height, BOUNDS[`${String(width)}x${String(height)}`]);
      const own = sealOf(view, 'P1', WuXing.WOOD);
      const opponent = sealOf(view, 'P2', WuXing.WOOD);

      // 「接近内环」：对方主印仍有 0.9 倍上下，不是一眼看去小一圈。
      expect(opponent.sealSize / own.sealSize).toBeGreaterThan(0.88);
      expect(opponent.sealSize / own.sealSize).toBeLessThan(1);
      // 主次仍在：对方盘不会被放到与己方一样大。
      expect(opponent.sealSize).toBeLessThan(own.sealSize);
    }
  });

  it('外环最外的两枚主印本体不越出视口半宽（三尺寸 + 无边界路径）', () => {
    // 横向不靠 `resize` 的显式约束，而是靠外环半径按短边比例（恒小于半宽）自洽；
    // 这里钉住这个事实，免得有人把比例调大后盘面默默溢出。
    for (const [width, height] of [...VIEWPORTS, [300, 900], [375, 667], [200, 900]] as const) {
      const bounds = BOUNDS[`${String(width)}x${String(height)}`];
      const withBounds = new BoardView();
      const withoutBounds = new BoardView();
      if (bounds !== undefined) withBounds.resize(width, height, bounds);
      else withBounds.resize(width, height);
      withoutBounds.resize(width, height);
      for (const layout of [withBounds, withoutBounds]) {
        const where = `${String(width)}x${String(height)}`;
        // 直接量投影出来的十个主印（不拿三角函数猜哪个角度最靠边，那才是真越界的地方）。
        for (const seal of layout.elements) {
          const right = Math.abs(seal.x - layout.layout.centerX) + seal.sealSize;
          expect(right, `${where} ${seal.player}${seal.element} 越出半宽`).toBeLessThanOrEqual(
            width / 2 + 1e-6,
          );
        }
      }
    }
  });

  it('resize 后环间距按金环外沿预留：同环相邻主印与跨环主印的环都不相交', () => {
    const SIN_STEP = Math.sin(RING_STEP / 2);
    for (const [width, height] of VIEWPORTS) {
      const view = new BoardView();
      view.resize(width, height, BOUNDS[`${String(width)}x${String(height)}`]);
      const { sealSize } = view.layout;
      const own = view.elements.filter((entry) => entry.player === 'P1');
      const opponent = view.elements.filter((entry) => entry.player === 'P2');
      const where = `${String(width)}x${String(height)}`;

      // 同环：相邻两枚主印中心的弦长 ≥ 两枚金环的外沿之和。
      for (const ring of [own, opponent]) {
        for (let i = 0; i < ring.length; i += 1) {
          const a = ring[i]!;
          const b = ring[(i + 1) % ring.length]!;
          const chord = Math.hypot(a.x - b.x, a.y - b.y);
          const outset = (a.sealSize + b.sealSize) * NODE_RING_OUTSET_RATIO;
          expect(chord, `${where} 同环金环相交`).toBeGreaterThanOrEqual(outset - 1e-6);
        }
      }
      // 跨环：每根射线上，内环主印的环外沿 ≤ 外环主印的环外沿（最近的一对就是同射线）。
      for (const inner of own) {
        const outer = opponent.reduce((best, entry) =>
          Math.hypot(entry.x - inner.x, entry.y - inner.y) <
          Math.hypot(best.x - inner.x, best.y - inner.y)
            ? entry
            : best,
        );
        expect(inner.sealSize, `${where} 内环缩放`).toBe(sealSize);
        expect(outer.sealSize, `${where} 外环缩放`).toBeCloseTo(sealSize * OPPONENT_SCALE, 9);
        const gap =
          Math.hypot(outer.x - inner.x, outer.y - inner.y) -
          (inner.sealSize + outer.sealSize) * NODE_RING_OUTSET_RATIO;
        expect(gap, `${where} 跨环金环相交`).toBeGreaterThan(0);
      }
      // 弦长口径（`sin(π/5)`）就是同环相邻的充分条件：环半径不小于它，两枚金环就不相交。
      // 上面逐对量的是结果，这里钉的是口径本身——改动环半径口径时这条会先红。
      expect(view.layout.innerRadius).toBeGreaterThanOrEqual(
        (sealSize * NODE_RING_OUTSET_RATIO) / SIN_STEP - 1e-6,
      );
      expect(view.layout.outerRadius).toBeGreaterThanOrEqual(
        (sealSize * OPPONENT_SCALE * NODE_RING_OUTSET_RATIO) / SIN_STEP - 1e-6,
      );
    }
  });

  it('resize 后法盘整体落在内容边界内：标记外沿与归元图例都不越出上下沿', () => {
    for (const [width, height] of VIEWPORTS) {
      const view = new BoardView();
      const bounds = BOUNDS[`${String(width)}x${String(height)}`]!;
      view.resize(width, height, bounds);
      view.update(allKangJi, allKangJi);
      const ctx = new RecordingContext();
      view.render(ctx.asContext());
      const { centerX, centerY, outerRadius, sealSize } = view.layout;
      const where = `${String(width)}x${String(height)}`;
      // 上沿：最外一圈的亢极元素外溢（`NODE_AURA_OUTSET_RATIO`）。
      const top = centerY - outerRadius - sealSize * OPPONENT_SCALE * NODE_AURA_OUTSET_RATIO;
      expect(top, `${where} 顶部外溢越界`).toBeGreaterThanOrEqual(bounds.top - 1e-6);
      // 下沿：盘下的归元图例「你 x/5」「天道 y/5」。
      for (const text of ctx.texts.filter((entry) => /^你 \d\/5$/.test(entry.text))) {
        expect(text.y, `${where} 归元图例越界`).toBeLessThanOrEqual(bounds.bottom + 1e-6);
      }
      // 盘面横向也不越出视口。
      for (const seal of view.elements) {
        expect(seal.x, `${where} 主印越出左边界`).toBeGreaterThanOrEqual(0);
        expect(seal.x, `${where} 主印越出右边界`).toBeLessThanOrEqual(width);
      }
      expect(centerX).toBeCloseTo(width / 2, 9);
    }
  });

  it('可用高度变小时主印等比缩小，但环间距的保证不破（三档可用高度）', () => {
    const CONTENT_TOP = 200;
    const sizes: number[] = [];
    // 最紧的一档：内容区只剩一条缝，内环半径被可读性下限顶住，环间距公式成为 `outer` 的获胜项
    // （宽裕时 `OUTER_RADIUS_RATIO` 单独就够，测不到跨环公式）。
    for (const available of [586, 400, 240, 150, 130]) {
      const view = new BoardView();
      view.resize(390, 900, { top: CONTENT_TOP, bottom: CONTENT_TOP + available });
      const { sealSize } = view.layout;
      sizes.push(sealSize);
    }
    // 高度越大主印越大：缩放仍是单调的，不是被某个下限卡成一样大。
    expect(sizes[0]).toBeGreaterThan(sizes[1]!);
    expect(sizes[1]).toBeGreaterThan(sizes[2]!);
    // 再紧也不缩到零：可读性下限打过折仍要留住一个能认的盘面（低于它宁可让标记越界）。
    // 最后两档都由内环半径下限接管，不再保证单调——那里的主印已经小到只是「还在」而已。
    expect(sizes[3]).toBeGreaterThan(0);
    expect(sizes[4]).toBeGreaterThan(0);
  });

  it('对方盘没有节点级标记时，盘外沿只按金环预留（省下的高度归主印）', () => {
    const bounds = { top: 188, bottom: 484 };
    // 对方盘有亢极节点时：按最坏情况预留，外沿不越界。
    const marked = new BoardView();
    marked.update(boardWith(), boardWith({ [WuXing.WOOD]: { yin: 2, yang: 2 } }));
    marked.resize(320, 568, bounds);
    expect(
      marked.layout.centerY -
        marked.layout.outerRadius -
        marked.layout.sealSize * OPPONENT_SCALE * NODE_AURA_OUTSET_RATIO,
    ).toBeGreaterThanOrEqual(bounds.top - 1e-6);
    // 对方盘还没有归一 / 亢极节点时：只需避开金环，主印因此更大而不是一样大。
    const unmarked = new BoardView();
    unmarked.update(boardWith(), boardWith());
    unmarked.resize(320, 568, bounds);
    expect(unmarked.layout.sealSize).toBeGreaterThan(marked.layout.sealSize);
  });
});

describe('Minigame BoardView: 只读快照投影', () => {
  it('投影深冻结的双盘快照不会写入（严格模式下写入会抛错）', () => {
    const own = boardWith({ [WuXing.WOOD]: { yin: 2, yang: 1 } });
    const opponent = boardWith({ [WuXing.EARTH]: { yin: 0, yang: 1 } });
    for (const board of [own, opponent]) {
      for (const node of Object.values(board)) {
        Object.freeze(node);
      }
      Object.freeze(board);
    }
    const view = new BoardView();

    expect(() => view.update(own, opponent)).not.toThrow();

    expect(view.getSlot('P1', WuXing.WOOD, Polarity.YIN).level).toBe(2);
    expect(view.getSlot('P1', WuXing.WOOD, Polarity.YANG).level).toBe(1);
    expect(view.getSlot('P2', WuXing.EARTH, Polarity.YANG).level).toBe(1);
  });
});

describe('Minigame BoardView: 环带与归元图例版面', () => {
  /** 全归一 / 全亢极的盘面：半环与归一外环都画到最大，读数的避让按最坏情况算。 */
  const fullGuiYi = boardWith({
    [WuXing.WOOD]: { yin: 1, yang: 1 },
    [WuXing.FIRE]: { yin: 1, yang: 1 },
    [WuXing.EARTH]: { yin: 1, yang: 1 },
    [WuXing.METAL]: { yin: 1, yang: 1 },
    [WuXing.WATER]: { yin: 1, yang: 1 },
  });
  const fullKangJi = boardWith({
    [WuXing.WOOD]: { yin: 2, yang: 2 },
    [WuXing.FIRE]: { yin: 2, yang: 2 },
    [WuXing.EARTH]: { yin: 2, yang: 2 },
    [WuXing.METAL]: { yin: 2, yang: 2 },
    [WuXing.WATER]: { yin: 2, yang: 2 },
  });

  /** 常见竖屏视口（含 spec 点名的 375 与更宽的 390 / 414）。 */
  const VIEWPORTS: readonly (readonly [number, number])[] = [
    [375, 667],
    [375, 812],
    [390, 844],
    [414, 896],
    [300, 900],
  ];

  it('归元图例已迁移至顶部 HUD，法盘本身保持纯净不画图例文字', () => {
    const narrow = new BoardView();
    narrow.resize(375, 667);
    const wide = new BoardView();
    wide.resize(414, 896);
    expect(wide.layout.sealSize).toBeGreaterThan(narrow.layout.sealSize);

    narrow.update(fullGuiYi, fullKangJi);
    const narrowCtx = new RecordingContext();
    narrow.render(narrowCtx.asContext());
    expect(narrowCtx.texts.map((entry) => entry.text)).not.toContain('你 5/5');
    expect(narrowCtx.texts.map((entry) => entry.text)).not.toContain('天道 5/5');

    wide.update(fullGuiYi, fullKangJi);
    const wideCtx = new RecordingContext();
    wide.render(wideCtx.asContext());
    expect(wideCtx.texts.map((entry) => entry.text)).not.toContain('你 5/5');
    expect(wideCtx.texts.map((entry) => entry.text)).not.toContain('天道 5/5');
  });

  it('双方主印在常见视口内全部落入边界，且不互相重叠', () => {
    for (const [width, height] of VIEWPORTS) {
      const view = new BoardView();
      view.resize(width, height);
      view.update(fullGuiYi, fullKangJi);
      const where = `${String(width)}x${String(height)}`;
      expect(view.elements).toHaveLength(10);
      for (const seal of view.elements) {
        expect(seal.x - seal.sealSize, `${where} 左越界`).toBeGreaterThanOrEqual(0);
        expect(seal.x + seal.sealSize, `${where} 右越界`).toBeLessThanOrEqual(width);
        expect(seal.y - seal.sealSize, `${where} 上越界`).toBeGreaterThanOrEqual(0);
        expect(seal.y + seal.sealSize, `${where} 下越界`).toBeLessThanOrEqual(height);
      }
    }
  });

  it('环级区分落到主印本体：己方盘主印比对方盘大', () => {
    const view = new BoardView();
    const own = sealOf(view, 'P1', WuXing.WOOD);
    const opponent = sealOf(view, 'P2', WuXing.WOOD);
    expect(own.sealSize).toBeGreaterThan(opponent.sealSize);
    expect(opponent.sealSize).toBeGreaterThan(0);
  });
});

describe('Minigame BoardView: 渲染', () => {
  it('render 画出十颗纯净太极能量球，不再绘制球旁五行浮动文字或盘内图例（未投影快照也不崩）', () => {
    const view = new BoardView();
    const empty = new RecordingContext();
    expect(() => view.render(empty.asContext())).not.toThrow();

    const texts = empty.texts.map((entry) => entry.text);
    for (const element of RING_ORDER) {
      expect(texts).not.toContain(WUXING_PALETTE[element].name);
    }
    expect(texts).not.toContain('你');
    expect(texts).not.toContain('天道');
    expect(texts).not.toContain('你 0/5');
    expect(texts).not.toContain('天道 0/5');

    const populated = new RecordingContext();
    view.update(
      boardWith({ [WuXing.WATER]: { yin: 2, yang: 2 } }),
      boardWith({ [WuXing.WOOD]: { yin: -1, yang: 1 } }),
    );
    expect(() => view.render(populated.asContext())).not.toThrow();
    const populatedTexts = populated.texts.map((entry) => entry.text);
    expect(populatedTexts).not.toContain('你 1/5');
    expect(populatedTexts).not.toContain('天道 0/5');
  });

  it('公转太极能量球保持纯净环绕，不再绘制球旁五行浮动文字标签，同时保留透视缩放', () => {
    const view = new BoardView();
    view.resize(320, 568, { top: 148, bottom: 438 });
    const ctx = new RecordingContext();
    view.render(ctx.asContext());

    const elementNames = new Set(RING_ORDER.map((elem) => WUXING_PALETTE[elem].name));
    const labelTexts = ctx.texts.filter((entry) => elementNames.has(entry.text));
    expect(labelTexts).toHaveLength(0);

    expect(ELLIPSE_Y_SCALE).toBeGreaterThanOrEqual(0.38);
    expect(ELLIPSE_Y_SCALE).toBeLessThanOrEqual(0.44);
    expect(orbDepthScale(-Math.PI / 2)).toBeCloseTo(BACK_ORB_DEPTH_SCALE, 6);
    expect(orbDepthScale(Math.PI / 2)).toBeCloseTo(FRONT_ORB_DEPTH_SCALE, 6);
    expect(orbDepthScale(Math.PI / 2)).toBeGreaterThan(orbDepthScale(-Math.PI / 2));
  });

  it('按 sin(angle) <= 0.1 / > 0.1 拆分前后半圈能量球并支持 2.5D 角色穿插遮挡', () => {
    const view = new BoardView();
    const backAll = view.getBackElements();
    const frontAll = view.getFrontElements();
    expect(backAll.length + frontAll.length).toBe(10);
    for (const el of backAll) {
      expect(Math.sin(el.angle)).toBeLessThanOrEqual(FRONT_ORB_SIN_THRESHOLD);
      expect(isFrontOrbAngle(el.angle)).toBe(false);
    }
    for (const el of frontAll) {
      expect(Math.sin(el.angle)).toBeGreaterThan(FRONT_ORB_SIN_THRESHOLD);
      expect(isFrontOrbAngle(el.angle)).toBe(true);
    }

    const events: string[] = [];
    const ctx = new RecordingContext();
    let arcsAtChar = -1;
    view.setCharacterLayerRenderer((c) => {
      events.push('characters');
      arcsAtChar = ctx.arcs.length;
      c.fillText('CHAR_MARKER', 0, 0);
    });
    view.render(ctx.asContext());
    expect(events).toEqual(['characters']);
    expect(arcsAtChar).toBeGreaterThan(0);
    expect(ctx.arcs.length).toBeGreaterThan(arcsAtChar);
  });
});

describe('Minigame BoardView: independent yin-yang fish', () => {
  /** 鱼身本体（`moveTo` 起步的闭合路径）的填充与描边，按落笔顺序：先填充后描边。 */
  function bodyPaths(ctx: RecordingContext) {
    return ctx.paths.filter((path) => path.points.length === 1);
  }

  it('uses complementary S outlines and clips cracks / sparks for all sixteen level pairs', () => {
    const levels = [-1, 0, 1, 2] as const;
    for (const yin of levels)
      for (const yang of levels) {
        const ctx = new RecordingContext();
        drawYinYangFish(ctx.asContext(), 0, 0, 20, Polarity.YIN, yin, WuXing.WOOD);
        drawYinYangFish(ctx.asContext(), 0, 0, 20, Polarity.YANG, yang, WuXing.WOOD);
        const outer = ctx.arcs.filter((arc) => arc.radius === 20);
        expect(outer.map((arc) => arc.anticlockwise)).toEqual([true, false]);
        expect(ctx.arcs.filter((arc) => arc.radius === 10)).toHaveLength(4);
        // 只有道损（裂纹）与加持（闪点）需要裁进鱼身；虚空 / 点亮不裁剪。
        expect(ctx.calls.filter((call) => call === 'clip')).toHaveLength(
          [yin, yang].filter((level) => level === -1 || level === 2).length,
        );
      }
  });

  it('encodes the four levels as a brightness ladder, all keeping an elemental outline', () => {
    const palette = WUXING_PALETTE[WuXing.WOOD];

    // 道损：暗化的元素色填充 + 暗化元素色描边 + 裂纹。
    const damaged = new RecordingContext();
    drawYinYangFish(damaged.asContext(), 0, 0, 20, Polarity.YANG, -1, WuXing.WOOD);
    expect(bodyPaths(damaged).map((path) => path.color)).toEqual([palette.dark, palette.dark]);
    expect(bodyPaths(damaged)[0].strokeWidth).toBe(0);
    expect(bodyPaths(damaged)[1].strokeWidth).toBeGreaterThan(0);
    expect(damaged.paths.some((path) => path.color === '#0b1d24' && path.strokeWidth === 2.5)).toBe(
      true,
    );

    // 虚空：空心，只有元素色淡描边；没有元素色实心填充（剩下的实心是阴阳对照眼）。
    const empty = new RecordingContext();
    drawYinYangFish(empty.asContext(), 0, 0, 20, Polarity.YANG, 0, WuXing.WOOD);
    const emptyBody = bodyPaths(empty);
    expect(emptyBody).toHaveLength(1);
    expect(emptyBody[0].strokeWidth).toBeGreaterThan(0);
    expect(emptyBody[0].color).toBe('rgba(99, 186, 140, 0.55)');
    expect(empty.paths.filter((path) => path.strokeWidth === 0).map((path) => path.color)).toEqual([
      '#e5eee4',
    ]);

    // 点亮：元素本色实心 + 本色描边。
    const lit = new RecordingContext();
    drawYinYangFish(lit.asContext(), 0, 0, 20, Polarity.YANG, 1, WuXing.WOOD);
    expect(bodyPaths(lit).map((path) => path.color)).toEqual([palette.main, palette.main]);
    expect(bodyPaths(lit)[0].strokeWidth).toBe(0);

    // 加持：径向光晕填充 + 亮色描边 + 闪点。
    const blessed = new RecordingContext();
    drawYinYangFish(blessed.asContext(), 0, 0, 20, Polarity.YANG, 2, WuXing.WOOD);
    expect(blessed.gradients).toHaveLength(1);
    const stops = blessed.gradients[0].stops;
    expect(stops[0].color).toBe(palette.light);
    expect(stops.at(-1)!.color).toBe(palette.main);
    const blessedBody = bodyPaths(blessed);
    expect(blessedBody[0].color).toBe('[object Object]');
    expect(blessedBody[1].color).toBe(palette.light);
    expect(
      blessed.paths.some((path) => path.color === palette.light && path.strokeWidth === 1.5),
    ).toBe(true);
  });

  it('keeps blessed colors elemental and leaves void fish without any elemental fill', () => {
    const blessedColors: string[] = [];
    const voidOutlines: string[] = [];
    for (const element of Object.values(WuXing)) {
      const glow = new RecordingContext();
      drawYinYangFish(glow.asContext(), 0, 0, 20, Polarity.YANG, 2, element);
      expect(glow.gradients).toHaveLength(1);
      const stops = glow.gradients[0].stops;
      expect(stops[0].color).toBe(WUXING_PALETTE[element].light);
      expect(stops.at(-1)!.color).toBe(WUXING_PALETTE[element].main);
      blessedColors.push(stops.at(-1)!.color);
      const empty = new RecordingContext();
      drawYinYangFish(empty.asContext(), 0, 0, 20, Polarity.YANG, 0, element);
      // 虚空只剩描边（元素色淡描边）与对照眼，没有元素色实心填充。
      expect(
        empty.paths.filter((path) => path.strokeWidth === 0).map((path) => path.color),
      ).toEqual(['#e5eee4']);
      const voidBody = bodyPaths(empty);
      expect(voidBody).toHaveLength(1);
      expect(voidBody[0].strokeWidth).toBeGreaterThan(0);
      expect(voidBody[0].color.startsWith('rgba(')).toBe(true);
      voidOutlines.push(voidBody[0].color);
    }
    expect(new Set(blessedColors).size).toBe(5);
    expect(new Set(voidOutlines).size).toBe(5);
  });

  it('triggerGuiYiCelebration 在刚达成归一的太极球位置绘制翠金谐振光环与星芒涟漪，并随 tick 衰减', () => {
    const view = new BoardView();
    view.update(boardWith({ [WuXing.WOOD]: { yin: 1, yang: 1 } }), boardWith({}));
    view.triggerGuiYiCelebration('P1', WuXing.WOOD, 0.8);
    expect(view.getGuiYiCelebration('P1', WuXing.WOOD)).toBe(1);

    view.tick(0.2);
    expect(view.getGuiYiCelebration('P1', WuXing.WOOD)).toBeCloseTo(0.75, 5);
    const woodPos = view.getElementPos('P1', WuXing.WOOD);
    const ctx = new RecordingContext();
    view.render(ctx.asContext());
    expect(
      ctx.arcs.some(
        (arc) =>
          Math.abs(arc.x - woodPos.x) < 1e-6 &&
          Math.abs(arc.y - woodPos.y) < 1e-6 &&
          arc.radius > view.layout.sealSize * 0.9,
      ),
    ).toBe(true);

    view.tick(0.7);
    expect(view.getGuiYiCelebration('P1', WuXing.WOOD)).toBe(0);
  });
});
