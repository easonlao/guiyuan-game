import { describe, it, expect, vi } from 'vitest';
import { CharacterView } from '../../src/minigame/views/character-view.js';
import {
  CHARACTER_PIXEL_SIZE,
  CHARACTER_SPRITE_BOUNDS,
  drawPixelCharacter,
} from '../../src/minigame/pixel-art.js';
import { CharacterActionState } from '../../src/minigame/types.js';
import { createInitialGameState } from '../../src/core/logic/State.js';
import { ActionType, GameState, Polarity, WuXing } from '../../src/core/types/domain.js';
import { RecordingContext } from './helpers/recording-context.js';

/** 受控状态：只覆盖本视图关心的字段（回合 / 玩家 / 血量）。 */
function stateWith(overrides: Partial<GameState> = {}): GameState {
  return { ...createInitialGameState(), ...overrides };
}

function makeView(): CharacterView {
  return new CharacterView({ width: 375, safeTop: 24 });
}

/**
 * 全部角色姿势：`satisfies Record<CharacterActionState, true>` 做类型级穷举——
 * 新增一个姿势却漏在这里，`npm run typecheck` 当场判红，不会静默漏测。
 */
const ALL_POSES = Object.keys({
  idle: true,
  attack: true,
  burst: true,
  hurt: true,
  cast: true,
  celebrate: true,
  win: true,
  lose: true,
} satisfies Record<CharacterActionState, true>) as readonly CharacterActionState[];

/** 归一庆祝与终局胜负：票 03 新增的三类状态，必须有独立画法。 */
const NEW_POSES: readonly CharacterActionState[] = ['celebrate', 'win', 'lose'];

/** 用伪上下文单独渲染一个角色姿势（不经视图布局）。 */
function renderPose(state: CharacterActionState, isPlayer = true, animTick = 0): RecordingContext {
  const ctx = new RecordingContext();
  drawPixelCharacter(ctx.asContext(), 0, 0, isPlayer, state, animTick);
  return ctx;
}

/** 曲线路径的保守包围盒（控制点凸包、描边半径与嵌套位移全部计入）。 */
function boundsOf(ctx: RecordingContext): {
  left: number;
  right: number;
  top: number;
  bottom: number;
  width: number;
  height: number;
} {
  const extents = ctx.paths
    .filter((path) => path.points.length > 0)
    .flatMap((path) =>
      path.points.map((point) => ({
        x: point.x + path.offset.x,
        y: point.y + path.offset.y,
        margin: path.strokeWidth / 2,
      })),
    );
  const left = Math.min(...extents.map((point) => point.x - point.margin));
  const right = Math.max(...extents.map((point) => point.x + point.margin));
  const top = Math.min(...extents.map((point) => point.y - point.margin));
  const bottom = Math.max(...extents.map((point) => point.y + point.margin));
  return { left, right, top, bottom, width: right - left, height: bottom - top };
}

/** P1 ground aura center accent color under the formation sprite. */
function groundAuraColor(ctx: RecordingContext, centerX: number): string | undefined {
  return ctx.gradients.find((grad) => Math.abs(grad.x0 - centerX) < 1e-6 && grad.r0 === 2)?.stops[0]
    ?.color;
}

describe('drawPixelCharacter：卡通修士造型', () => {
  it('待机全身像在屏幕上的高度落在 100–120px（提高逻辑分辨率，不靠视图缩放）', () => {
    const box = boundsOf(renderPose('idle'));
    expect(box.height).toBeGreaterThanOrEqual(100);
    expect(box.height).toBeLessThanOrEqual(120);
  });

  it('每个姿势都画在声明的精灵包围盒内（放大后仍装得进头像框）', () => {
    const limit = {
      left: CHARACTER_SPRITE_BOUNDS.left * CHARACTER_PIXEL_SIZE,
      right: CHARACTER_SPRITE_BOUNDS.right * CHARACTER_PIXEL_SIZE,
      top: CHARACTER_SPRITE_BOUNDS.top * CHARACTER_PIXEL_SIZE,
      bottom: CHARACTER_SPRITE_BOUNDS.bottom * CHARACTER_PIXEL_SIZE,
    };
    // 呼吸 / 跳跃的浮动幅度也算进包围盒：跨多个动画时刻检查。
    for (const state of ALL_POSES) {
      for (const isPlayer of [true, false]) {
        for (const tick of [0, 12, 24, 39]) {
          const box = boundsOf(renderPose(state, isPlayer, tick));
          expect(box.left).toBeGreaterThanOrEqual(limit.left);
          expect(box.right).toBeLessThanOrEqual(limit.right);
          expect(box.top).toBeGreaterThanOrEqual(limit.top);
          expect(box.bottom).toBeLessThanOrEqual(limit.bottom);
        }
      }
    }
  });

  it('七种姿势各自的落笔序列（曲线路径 + 浮动）互不相同，新状态不落回待机', () => {
    const sequences = new Map<string, string>();
    for (const state of ALL_POSES) {
      for (const isPlayer of [true, false]) {
        const ctx = renderPose(state, isPlayer);
        sequences.set(
          `${state}:${String(isPlayer)}`,
          JSON.stringify({ paths: ctx.paths, translations: ctx.translations }),
        );
      }
    }
    const entries = [...sequences.entries()];
    for (const [leftKey, leftSequence] of entries) {
      for (const [rightKey, rightSequence] of entries) {
        if (leftKey >= rightKey) continue;
        expect(leftSequence, `${leftKey} 与 ${rightKey} 的姿势不应相同`).not.toBe(rightSequence);
      }
    }
    // 归一庆祝与终局胜负必须有独立画法，不许静默沿用待机。
    for (const pose of NEW_POSES) {
      expect(sequences.get(`${pose}:true`)).not.toBe(sequences.get('idle:true'));
      expect(sequences.get(`${pose}:false`)).not.toBe(sequences.get('idle:false'));
    }
  });

  it('两名角色都使用曲线塑造轮廓，直接按屏幕尺寸绘制', () => {
    for (const state of ALL_POSES) {
      for (const isPlayer of [true, false]) {
        const ctx = renderPose(state, isPlayer);
        expect(ctx.calls).toContain('quadraticCurveTo');
        expect(ctx.paths.length).toBeGreaterThan(0);
        expect(ctx.scales).toEqual([]);
      }
    }
  });

  it('待机呼吸随时间上下浮动', () => {
    const still = boundsOf(renderPose('idle', true, 0));
    const breathing = boundsOf(renderPose('idle', true, 12));
    expect(breathing.top).not.toBe(still.top);
  });
});

describe('CharacterView：双方角色卡投影', () => {
  it('从只读快照投影回合、血量与当前行动方', () => {
    const view = makeView();
    expect(view.round).toBe(0);
    expect(view.currentPlayer).toBeNull();
    expect(view.hpOf('P1')).toBe(0);
    expect(view.hpOf('P2')).toBe(0);

    const initial = createInitialGameState();
    const state = stateWith({
      round: 7,
      currentPlayer: 'P2',
      players: {
        P1: { hp: 4, board: initial.players.P1.board },
        P2: { hp: 6, board: initial.players.P2.board },
      },
    });
    view.update(state, { isExtraTurn: false });

    expect(view.round).toBe(7);
    expect(view.currentPlayer).toBe('P2');
    expect(view.hpOf('P1')).toBe(4);
    expect(view.hpOf('P2')).toBe(6);
    // 血量上限取规则初值（先手 6、后手 7），与当前血量无关
    expect(view.maxHpOf('P1')).toBe(6);
    expect(view.maxHpOf('P2')).toBe(7);
    expect(view.isExtraTurn).toBe(false);
  });

  it('顶部血条胶囊以「当前/上限」文本显示血量：先手 6、后手 7 上限可见', () => {
    const view = makeView();
    const initial = createInitialGameState();
    view.update(
      stateWith({
        players: {
          P1: { hp: 6, board: initial.players.P1.board },
          P2: { hp: 4, board: initial.players.P2.board },
        },
      }),
    );
    const ctx = new RecordingContext();
    view.render(ctx.asContext());
    // 双方上限写进胶囊文本，玩家一眼看到 6/6 与 4/7（不再只显示裸血量）。
    expect(ctx.texts.some((entry) => entry.text === '你 6/6')).toBe(true);
    expect(ctx.texts.some((entry) => entry.text === '天道 4/7')).toBe(true);
  });

  it('连动回合标记由投影选项给出，且不改变当前行动方', () => {
    const view = makeView();
    view.update(stateWith({ round: 3, currentPlayer: 'P1' }), { isExtraTurn: true });

    expect(view.isExtraTurn).toBe(true);
    expect(view.currentPlayer).toBe('P1');
  });

  it('表情反馈按玩家各自记录，超时后回落待机', () => {
    const view = makeView();
    view.update(stateWith());

    expect(view.getExpression('P1')).toBe('idle');
    expect(view.getExpression('P2')).toBe('idle');

    view.setExpression('P1', 'attack', 0.5);
    view.setExpression('P2', 'hurt', 0.2);
    expect(view.getExpression('P1')).toBe('attack');
    expect(view.getExpression('P2')).toBe('hurt');

    // 0.2 秒后 P2 的表情到期，P1 仍在持续
    view.updateTimers(0.2);
    expect(view.getExpression('P1')).toBe('attack');
    expect(view.getExpression('P2')).toBe('idle');

    view.updateTimers(0.3);
    expect(view.getExpression('P1')).toBe('idle');
  });

  it('表情持续时间内被再次触发时重新计时', () => {
    const view = makeView();
    view.setExpression('P1', 'cast', 0.4);
    view.updateTimers(0.3);
    view.setExpression('P1', 'hurt', 0.4);
    expect(view.getExpression('P1')).toBe('hurt');

    view.updateTimers(0.3);
    expect(view.getExpression('P1')).toBe('hurt');
    view.updateTimers(0.2);
    expect(view.getExpression('P1')).toBe('idle');
  });

  it('气泡播报按玩家记录并按时长消散', () => {
    const view = makeView();
    expect(view.getBubble('P1')).toBeNull();

    view.announce('P1', '势在必行·强化', 1);
    view.announce('P2', '天道推演', 0.5);
    expect(view.getBubble('P1')).toBe('势在必行·强化');
    expect(view.getBubble('P2')).toBe('天道推演');

    view.updateTimers(0.5);
    expect(view.getBubble('P1')).toBe('势在必行·强化');
    expect(view.getBubble('P2')).toBeNull();

    view.updateTimers(0.5);
    expect(view.getBubble('P1')).toBeNull();
  });

  it('横幅播报保留主文案与副文案', () => {
    const view = makeView();
    expect(view.bannerText).toBe('');
    expect(view.bannerSubText).toBe('');

    view.showBanner('玩家回合 · 天干【甲】降临', '属性: 木 (阳)');
    expect(view.bannerText).toBe('玩家回合 · 天干【甲】降临');
    expect(view.bannerSubText).toBe('属性: 木 (阳)');

    view.showBanner('【终轮绝杀·天命抽牌】');
    expect(view.bannerText).toBe('【终轮绝杀·天命抽牌】');
    expect(view.bannerSubText).toBe('');
  });

  it('渲染双方角色、横幅与回合信息不抛错，且确实落笔', () => {
    const view = makeView();
    view.update(stateWith({ round: 4, currentPlayer: 'P1' }), { isExtraTurn: true });
    view.setExpression('P1', 'cast', 0.5);
    view.setExpression('P2', 'hurt', 0.5);
    view.announce('P2', '天道推演生克中', 1);
    view.showBanner('【连动回合】玩家额外行动！', '唯一机缘·破');

    const ctx = new RecordingContext();
    expect(() => view.render(ctx.asContext())).not.toThrow();
    expect(ctx.drawCallCount()).toBeGreaterThan(10);
  });

  it('长文案折行后不越出视口安全边距，顶部采用左右胶囊与中间悬浮提示（无全宽大框）', () => {
    const view = makeView();
    view.update(stateWith({ round: 16, currentPlayer: 'P2' }));
    view.showBanner(
      '【终轮绝杀·天命抽牌】',
      '【天命难违】差之一线·先手锁定胜局！(抽中【壬水】连动额外结算长文案测试)',
    );

    const ctx = new RecordingContext();
    view.render(ctx.asContext());

    // 顶部不再画横贯全屏的大黑框，只保留左右双侧紧凑胶囊，下方各自附带 5 格紧凑五行状态栏。
    const hudPills = ctx.rects.filter((rect) => rect.h >= 30 && rect.w >= 40);
    expect(hudPills.length).toBe(2);
    expect(hudPills.every((rect) => rect.w < 140)).toBe(true);
    const [leftPill, rightPill] = hudPills;
    expect(leftPill.x).toBe(10);
    expect(rightPill.x + rightPill.w).toBe(365);

    const pillTexts = ctx.texts.filter(
      (line) => line.y >= leftPill.y && line.y <= leftPill.y + leftPill.h,
    );
    // 分数系统已取消：胶囊以「当前/上限」文本显示血量与归元进度，不再出现「分」。
    expect(pillTexts.some((line) => line.text === '你 6/6')).toBe(true);
    expect(pillTexts.some((line) => line.text === '天道 7/7')).toBe(true);
    expect(pillTexts.some((line) => line.text.includes('分'))).toBe(false);
    expect(pillTexts.filter((line) => line.text === '归元 0/5')).toHaveLength(2);

    // 回合数保留，但不再显示「x/上限」（血量版平时没有回合上限）。
    expect(ctx.texts.some((line) => line.text === '回合 16')).toBe(true);
    expect(ctx.texts.some((line) => line.text.startsWith('回合') && line.text.includes('/'))).toBe(
      false,
    );

    // 双方顶部各自有一排固定顺序（木 火 土 金 水）的紧凑五行状态栏。
    const statusLabels = ctx.texts.filter((line) =>
      ['木', '火', '土', '金', '水'].includes(line.text),
    );
    expect(statusLabels.map((line) => line.text)).toEqual([
      '木',
      '火',
      '土',
      '金',
      '水',
      '木',
      '火',
      '土',
      '金',
      '水',
    ]);

    // 中央折行正文保持居中且不越出视口左右安全边距。
    const bannerTexts = ctx.texts.filter(
      (line) => line.y > leftPill.y + leftPill.h && line.x === 375 / 2,
    );
    expect(bannerTexts.length).toBeGreaterThanOrEqual(2);
    for (const line of bannerTexts) {
      const upperBound = [...line.text].length * line.fontSize * 1.05;
      expect(line.x - upperBound / 2).toBeGreaterThanOrEqual(10);
      expect(line.x + upperBound / 2).toBeLessThanOrEqual(365);
    }
  });

  it('顶部双血条：按剩余血量比例填充，掉血后缩短，归零后不再填充', () => {
    const initial = createInitialGameState();
    const render = (p1Hp: number, p2Hp: number): RecordingContext => {
      const view = makeView();
      view.update(
        stateWith({
          players: {
            P1: { hp: p1Hp, board: initial.players.P1.board },
            P2: { hp: p2Hp, board: initial.players.P2.board },
          },
        }),
      );
      const ctx = new RecordingContext();
      view.render(ctx.asContext());
      return ctx;
    };

    /** 取出两条血条的填充矩形（血条专用色），按 x 坐标从左到右：先己方、后对方。 */
    const hpFills = (ctx: RecordingContext) =>
      ctx.rects.filter((rect) => rect.color === '#ee8d77').sort((a, b) => a.x - b.x);

    // 满血：先手 6/6、后手 7/7，两条血条都填满整个槽宽（胶囊宽 103 减去左右内边距 12）。
    const full = hpFills(render(6, 7));
    expect(full).toHaveLength(2);
    const [p1Full, p2Full] = full;
    expect(p1Full.w).toBeCloseTo(79, 5);
    expect(p2Full.w).toBeCloseTo(79, 5);
    // 先手血条在左胶囊内，后手血条在右胶囊内，互不重叠。
    expect(p1Full.x).toBe(10 + 12);
    expect(p2Full.x + p2Full.w).toBeCloseTo(375 - 10 - 12, 5);

    // 掉血：先手 4/6、后手 7/7，只有先手血条按比例缩短（4/6 ≈ 52.67）。
    const [p1Hurt, p2Hurt] = hpFills(render(4, 7));
    expect(p1Hurt.w).toBeCloseTo(79 * (4 / 6), 5);
    expect(p2Hurt.w).toBeCloseTo(79, 5);

    // 归零：先手 0/6，不再画填充；后手血条不受影响。
    const zero = hpFills(render(0, 7));
    expect(zero).toHaveLength(1);
    expect(zero[0].w).toBeCloseTo(79, 5);
  });

  it('未加载图集前不绘制旧版像素小人，加载高清图集后正确渲染角色立绘', () => {
    const view = makeView();
    view.update(stateWith({ currentPlayer: 'P1' }));
    view.setExpression('P1', 'celebrate', 0.5);
    view.setExpression('P2', 'lose', 0.5);

    const beforeCtx = new RecordingContext();
    view.render(beforeCtx.asContext());
    expect(beforeCtx.images).toHaveLength(0);
    expect(beforeCtx.calls).not.toContain('quadraticCurveTo');

    const hdImg = {} as CanvasImageSource;
    view.setHdAtlas('P1', {
      image: hdImg,
      width: 1536,
      height: 1280,
      cellWidth: 256,
      cellHeight: 256,
    });
    view.setHdAtlas('P2', {
      image: hdImg,
      width: 1536,
      height: 1280,
      cellWidth: 256,
      cellHeight: 256,
    });
    const afterCtx = new RecordingContext();
    view.render(afterCtx.asContext());
    expect(afterCtx.images).toHaveLength(2);
  });

  it('不绘制人物脚下暗色椭圆阴影或多余地面底盘', () => {
    const view = makeView();
    const hdImg = {} as CanvasImageSource;
    view.setHdAtlas('P1', {
      image: hdImg,
      width: 1536,
      height: 1280,
      cellWidth: 256,
      cellHeight: 256,
    });
    view.setHdAtlas('P2', {
      image: hdImg,
      width: 1536,
      height: 1280,
      cellWidth: 256,
      cellHeight: 256,
    });
    view.update(stateWith({ currentPlayer: 'P1' }));
    const ctx = new RecordingContext();
    view.render(ctx.asContext());
    // 没有任何脚底暗色椭圆阴影渐变（rgba(4, 7, 15, ...)）
    expect(ctx.gradients.some((g) => g.stops.some((s) => s.color.includes('4, 7, 15')))).toBe(
      false,
    );
    expect(groundAuraColor(ctx, view.getCharacterFrame('P1').centerX)).toBeUndefined();
    expect(groundAuraColor(ctx, view.getCharacterFrame('P2').centerX)).toBeUndefined();
  });

  it('取消顶部小头像框，双阵心立绘放大斜向对峙，并支持受击白闪与 P2 悬空呼吸微浮', () => {
    const view = makeView();
    const hdImg = {} as CanvasImageSource;
    view.setHdAtlas('P1', {
      image: hdImg,
      width: 1536,
      height: 1280,
      cellWidth: 256,
      cellHeight: 256,
    });
    view.setHdAtlas('P2', {
      image: hdImg,
      width: 1536,
      height: 1280,
      cellWidth: 256,
      cellHeight: 256,
    });
    view.update({
      ...stateWith({ currentPlayer: 'P1' }),
      players: {
        ...stateWith().players,
        P1: { ...stateWith().players.P1, hp: 3 },
        P2: { ...stateWith().players.P2, hp: 5 },
      },
    });
    const ctx = new RecordingContext();
    view.render(ctx.asContext());

    // 顶部 88×112 小头像框与全宽大黑框均已取消，仅保留左右紧凑微光胶囊。
    expect(ctx.rects.filter((rect) => rect.w <= 120 && rect.h >= 80)).toHaveLength(0);
    expect(ctx.rects.every((rect) => rect.w < 140)).toBe(true);
    // 顶部左右胶囊分别以「当前/上限」文本展示双方血量与归元进度。
    expect(ctx.texts.some((t) => t.text === '你 3/6')).toBe(true);
    expect(ctx.texts.some((t) => t.text === '天道 5/7')).toBe(true);
    expect(ctx.texts.filter((t) => t.text === '归元 0/5')).toHaveLength(2);

    // 双方放大立绘位于左下 P1 与右上 P2 阵心对峙，高度明显放大。
    const p1Frame = view.getCharacterFrame('P1');
    const p2Frame = view.getCharacterFrame('P2');
    expect(p1Frame.height).toBeGreaterThanOrEqual(180);
    expect(p2Frame.height).toBeGreaterThanOrEqual(180);
    expect(p1Frame.centerX).toBeLessThan(p2Frame.centerX);
    expect(p1Frame.centerY).toBeGreaterThan(p2Frame.centerY);

    // 受击触发克制白闪并随时间衰减（居中在胸核处，不再过曝覆盖全身）。
    view.setExpression('P2', 'hurt', 0.4);
    expect(view.getHurtFlash('P2')).toBeGreaterThan(0);
    const hurtCtx = new RecordingContext();
    view.render(hurtCtx.asContext());
    const p2Chest = view.getChestPosition('P2');
    const hurtGradient = hurtCtx.gradients.find(
      (g) => g.r0 === 0 && (g.stops[0]?.color.includes('255, 255, 255') ?? false),
    );
    expect(hurtGradient).toBeDefined();
    expect(hurtGradient!.x0).toBeCloseTo(p2Chest.x, 1);
    expect(Math.abs(hurtGradient!.y0 - p2Chest.y)).toBeLessThanOrEqual(2.5);
    expect(hurtGradient!.r1).toBeLessThanOrEqual(p2Frame.width * 0.25);
    view.updateTimers(0.3);
    expect(view.getHurtFlash('P2')).toBe(0);

    // P2 待机悬空呼吸微浮：随时间推移 P2 垂直绘制偏移发生变化。
    view.resetFeedback();
    view.updateTimers(0.1);
    const ctxA = new RecordingContext();
    view.render(ctxA.asContext());
    view.updateTimers(0.45);
    const ctxB = new RecordingContext();
    view.render(ctxB.asContext());
    const p2ImageY = (rc: RecordingContext) => rc.images[1]?.y ?? 0;
    expect(p2ImageY(ctxA)).not.toBeCloseTo(p2ImageY(ctxB), 5);
  });

  it('视口变化后重新投影不抛错', () => {
    const view = makeView();
    view.update(stateWith({ currentPlayer: 'P2' }));
    view.resize(320, 20);

    const ctx = new RecordingContext();
    expect(() => view.render(ctx.asContext())).not.toThrow();
    expect(view.currentPlayer).toBe('P2');
  });

  it('playAction：破与强破立即进入 attack / burst，化与强化进入 cast，命中后再收招', () => {
    const view = makeView();
    view.playAction('P1', ActionType.ATK, 0.55, 0.35);
    expect(view.getExpression('P1')).toBe('attack');
    view.updateTimers(0.1);
    expect(view.getExpression('P1')).toBe('attack');
    view.updateTimers(0.8);
    expect(view.getExpression('P1')).toBe('idle');

    view.playAction('P1', ActionType.BURST_ATK, 0.72, 0.3);
    expect(view.getExpression('P1')).toBe('burst');
    view.updateTimers(0.1);
    expect(view.getExpression('P1')).toBe('burst');
    view.updateTimers(0.95);
    expect(view.getExpression('P1')).toBe('idle');

    view.setHdAtlas('P1', {
      image: {} as CanvasImageSource,
      width: 1752,
      height: 1280,
      cellWidth: 292,
      cellHeight: 256,
    });
    const idleCtx = new RecordingContext();
    view.render(idleCtx.asContext());
    const idleStrokes = idleCtx.calls.filter((c) => c === 'stroke').length;

    view.playAction('P1', ActionType.CONVERT, 1.4, 0.15, WuXing.FIRE);
    expect(view.getExpression('P1')).toBe('cast');

    // 持印期：仅在角色背后与手心/胸核绘制无边径向柔光，不额外绘制圆形/椭圆 stroke 线框，且立绘 brightness <= 1.18
    view.updateTimers(0.7);
    const castCtx = new RecordingContext();
    const rawCastCtx = castCtx.asContext();
    const recordedFilters: string[] = [];
    let currentFilter = 'none';
    Object.defineProperty(rawCastCtx, 'filter', {
      get: () => currentFilter,
      set: (value: string) => {
        currentFilter = value;
        recordedFilters.push(value);
      },
      configurable: true,
    });
    view.render(rawCastCtx);
    expect(castCtx.gradients.length).toBeGreaterThan(idleCtx.gradients.length);
    expect(castCtx.calls).not.toContain('ellipse');
    expect(castCtx.calls.filter((c) => c === 'stroke').length).toBe(idleStrokes);
    const brightnessValues = recordedFilters
      .map((f) => /brightness\(([\d.]+)\)/.exec(f)?.[1])
      .filter((v): v is string => v !== undefined)
      .map(Number);
    expect(brightnessValues.length).toBeGreaterThan(0);
    for (const b of brightnessValues) {
      expect(b).toBeLessThanOrEqual(1.18);
    }
  });
});

describe('CharacterView: compact native result banner', () => {
  it.each([
    ['你 · 强化', '你·火阴 虚空→加持'],
    ['天道 · 强破', '目标阴阳未变\n天道·木阳 点亮→虚空'],
  ])('keeps %s and long result text inside the 64px banner', (title, detail) => {
    const view = new CharacterView({ width: 320, safeTop: 88, compact: true });
    view.showBanner(title, detail);
    const ctx = new RecordingContext();
    view.render(ctx.asContext());
    const lines = ctx.texts.filter(({ x }) => x === 160);
    const bannerLines = lines.filter(({ text }) => text !== '归元弈' && !text.startsWith('回合'));
    expect(bannerLines.length).toBeGreaterThan(0);
    expect(bannerLines.length).toBeLessThanOrEqual(3);
    for (const line of bannerLines) {
      expect(line.y - line.fontSize / 2).toBeGreaterThanOrEqual(94);
      expect(line.y + line.fontSize / 2).toBeLessThanOrEqual(182);
    }
  });
});

describe('CharacterView: 顶部五行状态栏 3 档与预览/结算脉冲', () => {
  it('清晰绘制 0/1/2 阴/阳分瓣、2+2 亢极赤橙外框，并响应预览呼吸与结算脉冲', () => {
    const view = new CharacterView({ width: 375, safeTop: 24 });
    const base = stateWith();
    const state: GameState = {
      ...base,
      players: {
        ...base.players,
        P1: {
          ...base.players.P1,
          board: {
            ...base.players.P1.board,
            [WuXing.WOOD]: { yin: 2, yang: 2 },
            [WuXing.FIRE]: { yin: 0, yang: 1 },
          },
        },
      },
    };
    view.update(state);
    view.setWuxingPreview([
      { player: 'P1', element: WuXing.FIRE, polarity: Polarity.YANG, delta: 1 },
    ]);
    view.triggerWuxingPulse('P1', WuXing.WOOD, Polarity.YIN, -1, 0.48);

    const ctx = new RecordingContext();
    view.render(ctx.asContext());

    // 2+2 亢极赤橙外框、预览暖金呼吸框、减侧赤红碎裂脉冲框均被绘制
    // （脉冲的 -1 表示「这一下是减」，不是节点等级；道损档已取消）
    expect(ctx.calls).toContain('roundRect');
    expect(ctx.strokedRects.some((r) => r.color === '#ffd875')).toBe(true);
    expect(ctx.strokedRects.some((r) => r.color === '#ff6b35')).toBe(true);

    // 脉冲随 updateTimers 衰减清除
    view.updateTimers(0.55);
    const afterCtx = new RecordingContext();
    view.render(afterCtx.asContext());
    expect(afterCtx.strokedRects.some((r) => r.color === '#ff6b35')).toBe(false);
  });

  it('入体/出体锚点精准对齐主角胸前合印双手与天道胸口青蓝道核，而非脚踝或膝盖', () => {
    const view = makeView();
    const p1Frame = view.getCharacterFrame('P1');
    const p2Frame = view.getCharacterFrame('P2');
    const p1Palm = view.getPalmPosition('P1');
    const p2Palm = view.getPalmPosition('P2');
    const p2Chest = view.getChestPosition('P2');

    // P1 合印双手在立绘上胸区（约 32% 帧高），而非腰胯/脚踝（> 50% 帧高）
    expect((p1Palm.y - p1Frame.y) / p1Frame.height).toBeCloseTo(0.31, 1);
    expect(Math.abs(p1Palm.x - p1Frame.centerX)).toBeLessThan(p1Frame.width * 0.08);

    // P2 锚点与胸口道核重合在青蓝道核中心（约 41.6% 绘宽、32.5% 帧高），而非膝盖
    expect(p2Palm.x).toBeCloseTo(p2Chest.x, 5);
    expect(p2Palm.y).toBeCloseTo(p2Chest.y, 5);
    expect((p2Chest.y - p2Frame.y) / p2Frame.height).toBeCloseTo(0.315, 1);
    expect(p2Chest.x).toBeLessThan(p2Frame.centerX);
  });
});

describe('CharacterView：图集不可用时的占位剪影', () => {
  /** P1 阵营色（`THEME.jade`）的 rgba 形式，与 `withAlpha(…, 0.3)` 一致。 */
  const P1_FILL = 'rgba(128, 214, 186, 0.3)';
  /** P2 阵营色（`THEME.rival`）的 rgba 形式。 */
  const P2_FILL = 'rgba(134, 184, 203, 0.3)';

  it('不空屏：用阵营色画头 + 身体轮廓 + 双腿，站位与立绘同一帧', () => {
    const view = makeView();
    const ctx = new RecordingContext();
    view.renderCharacters(ctx.asContext());

    // 这条用例针对的旧行为：图集没解码成功就一个像素都不画，棋盘上只剩法盘和 HUD。
    expect(ctx.drawCallCount()).toBeGreaterThan(0);
    expect(ctx.images).toHaveLength(0);

    for (const [player, fill] of [
      ['P1', P1_FILL],
      ['P2', P2_FILL],
    ] as const) {
      const frame = view.getCharacterFrame(player);
      // 头：一颗落在帧内的圆，水平居中对齐阵心。
      const head = ctx.arcs.find((arc) => Math.abs(arc.x - frame.centerX) < 1 && arc.radius > 4);
      expect(head, `${player} 应该有头部占位`).toBeDefined();
      expect(head!.y).toBeGreaterThan(frame.y);
      expect(head!.y).toBeLessThan(frame.y + frame.height);
      // 身体 + 双腿：阵营填充色。
      expect(ctx.paths.some((path) => String(path.color) === fill)).toBe(true);
      const legs = ctx.rects.filter(
        (rect) => String(rect.color) === fill && rect.h > frame.height * 0.3,
      );
      expect(legs, `${player} 应该有两条腿`).toHaveLength(2);
      // 脚底不越过帧底（站位锚点与正常立绘一致）。
      expect(Math.max(...legs.map((leg) => leg.y + leg.h))).toBeLessThanOrEqual(
        frame.y + frame.height + 0.001,
      );
    }
    // 每个阵营各一颗头。
    expect(ctx.arcs.filter((arc) => arc.radius > 4)).toHaveLength(2);
  });

  it('缺图集只告警一次，不随每帧刷屏', () => {
    const view = makeView();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    // 加载/解码失败由宿主回调 `setHdAtlas(player, null)` 上报；解码中的空窗期不算失败。
    view.setHdAtlas('P1', null);
    for (let frame = 0; frame < 5; frame += 1) {
      const ctx = new RecordingContext();
      view.renderCharacters(ctx.asContext());
      view.updateTimers(0.016);
    }
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  it('图集可用时不画剪影：只按图集出图', () => {
    const view = makeView();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    view.setHdAtlas('P1', {
      image: {} as CanvasImageSource,
      width: 1500,
      height: 1536,
      cellWidth: 300,
      cellHeight: 256,
    });
    view.setHdAtlas('P2', {
      image: {} as CanvasImageSource,
      width: 1245,
      height: 1536,
      cellWidth: 249,
      cellHeight: 256,
    });
    const ctx = new RecordingContext();
    view.renderCharacters(ctx.asContext());

    expect(ctx.images.length).toBeGreaterThan(0);
    expect(ctx.paths.some((path) => String(path.color) === P1_FILL)).toBe(false);
    expect(ctx.rects.some((rect) => String(rect.color) === P2_FILL)).toBe(false);
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });
});
