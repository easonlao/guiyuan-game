/**
 * 强化 (BURST) 双级作用真值表
 *
 * 规则：源节点消耗阴侧 1 级；相生目标连做两次 `+1`，每次重新读盘面按阴优先选侧；
 * 目标为亢极 (2, 2) 时该次改为阴侧 -1（满溢则亏）。节点等级只有 0/1/2 三档。
 *
 * 接缝：`ActionResolver.resolve`（只断言结算后的盘面、`extraTurn` 与引用相等）。
 */
import { describe, it, expect } from 'vitest';
import { ActionResolver } from '../../src/core/logic/ActionResolver.js';
import { ActionType, NodeLevel, Polarity, WuXing } from '../../src/core/types/index.js';
import { gameStateWith } from '../../tools/BoardFixture.js';

/** 节点状态记法 (阴, 阳)，与表现层「左阴右阳」一致 */
type Side = readonly [yin: NodeLevel, yang: NodeLevel];

interface BurstCell {
  /** 相生目标 FIRE 强化前的 (阴, 阳) */
  readonly before: Side;
  /** 强化后的 (阴, 阳) */
  readonly after: Side;
}

/** 全部 9 格强化真值表（节点等级 0/1/2） */
const TRUTH_TABLE: readonly BurstCell[] = [
  { before: [0, 0], after: [2, 0] },
  { before: [0, 1], after: [2, 1] },
  { before: [0, 2], after: [2, 2] },
  { before: [1, 0], after: [2, 1] },
  { before: [1, 1], after: [2, 2] },
  { before: [1, 2], after: [1, 2] },
  { before: [2, 0], after: [2, 2] },
  { before: [2, 1], after: [1, 2] },
  { before: [2, 2], after: [2, 2] },
];

describe('强化 (BURST) 双级作用真值表', () => {
  const resolver = new ActionResolver();

  // 源节点 WOOD 归一 (1, 1)，强化消耗其阴侧；相生目标是 FIRE
  const burstPayload = {
    actionType: ActionType.BURST,
    player: 'P1' as const,
    sourceElement: WuXing.WOOD,
    consumePolarity: Polarity.YIN,
  };

  const buildState = (target: Side) =>
    gameStateWith({
      P1: {
        [WuXing.WOOD]: { yin: 1, yang: 1 },
        [WuXing.FIRE]: { yin: target[0], yang: target[1] },
      },
    });

  for (const cell of TRUTH_TABLE) {
    const [beforeYin, beforeYang] = cell.before;
    const [afterYin, afterYang] = cell.after;
    const label = `(${beforeYin}, ${beforeYang}) → (${afterYin}, ${afterYang})`;

    it(`${label}`, () => {
      const state = buildState(cell.before);

      const result = resolver.resolve(state, burstPayload);

      expect(result.success).toBe(true);
      expect(result.extraTurn).toBe(true);

      // 相生目标落位
      expect(result.nextState.players.P1.board[WuXing.FIRE]).toEqual({
        yin: afterYin,
        yang: afterYang,
      });

      // 源节点阴侧 -1、阳侧不变
      expect(result.nextState.players.P1.board[WuXing.WOOD]).toEqual({ yin: 0, yang: 1 });

      // 强化是己方建设动作：不改变任何一方的血量
      expect(result.nextState.players.P1.hp).toBe(6);
      expect(result.nextState.players.P2.hp).toBe(7);

      // 盘面不可变性：未改动节点保持引用相等，原状态不被修改
      expect(result.nextState.players.P1.board[WuXing.WATER]).toBe(
        state.players.P1.board[WuXing.WATER],
      );
      expect(result.nextState.players.P2.board).toBe(state.players.P2.board);
      expect(state.players.P1.board[WuXing.FIRE]).toEqual({
        yin: beforeYin,
        yang: beforeYang,
      });
    });
  }

  it('满溢则亏扣阴侧：目标 (2, 1) 先补阳到 (2, 2)，第二次溢出把阴侧扣回 1', () => {
    const state = buildState([2, 1]);

    const result = resolver.resolve(state, burstPayload);

    expect(result.nextState.players.P1.board[WuXing.FIRE]).toEqual({ yin: 1, yang: 2 });
  });

  it('净零爆发 (2, 2) 仍然换到连动', () => {
    const state = buildState([2, 2]);

    const result = resolver.resolve(state, burstPayload);

    expect(result.nextState.players.P1.board[WuXing.FIRE]).toEqual({ yin: 2, yang: 2 });
    expect(result.extraTurn).toBe(true);
  });

  it('作用侧由解析器逐次决定，载荷里的 polarity 不再影响结果', () => {
    const state = buildState([0, 0]);

    const result = resolver.resolve(state, { ...burstPayload, polarity: Polarity.YANG });

    // 阴优先：两级都落在阴侧，而不是载荷预钉的阳侧
    expect(result.nextState.players.P1.board[WuXing.FIRE]).toEqual({ yin: 2, yang: 0 });
  });
});
