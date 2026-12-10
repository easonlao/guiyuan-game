/** 血量版规则回归（2026-12 规则切片）。 */
import { describe, expect, it } from 'vitest';
import {
  ActionType,
  INITIAL_HP,
  Polarity,
  ROUND_LIMIT,
  WuXing,
} from '../../src/core/types/domain.js';
import { clampNodeLevel, createInitialGameState } from '../../src/core/logic/State.js';
import { ActionResolver } from '../../src/core/logic/ActionResolver.js';
import { getAvailableActions } from '../../src/core/logic/ActionCandidates.js';
import { gameStateWith, type BoardOverrides } from '../../tools/BoardFixture.js';

const resolver = new ActionResolver();
/** 木克土：以木为源，落点是对方土节点。 */
const TARGET = WuXing.EARTH;
const atk = () => ({
  actionType: ActionType.ATK as const,
  player: 'P1' as const,
  sourceElement: WuXing.WOOD,
});

describe('血量与初始状态', () => {
  it('先手 6 血、后手 7 血，兜底回合为 80', () => {
    const state = createInitialGameState();
    expect(INITIAL_HP).toEqual({ P1: 6, P2: 7 });
    expect(state.players.P1.hp).toBe(6);
    expect(state.players.P2.hp).toBe(7);
    expect(ROUND_LIMIT).toBe(80);
    expect(state.maxRounds).toBe(80);
  });

  it('玩家状态不再带分数字段', () => {
    const state = createInitialGameState();
    expect('score' in state.players.P1).toBe(false);
    expect('score' in state.players.P2).toBe(false);
  });

  it('取消道损：clampNodeLevel 下限为 0', () => {
    expect(clampNodeLevel(-1)).toBe(0);
    expect(clampNodeLevel(-5)).toBe(0);
    expect(clampNodeLevel(0)).toBe(0);
    expect(clampNodeLevel(1)).toBe(1);
    expect(clampNodeLevel(2)).toBe(2);
    expect(clampNodeLevel(3)).toBe(2);
  });
});

describe('阴挡刀命中判定', () => {
  it('阴侧 >= 1：挡下，阴侧 -1，不掉血', () => {
    const state = gameStateWith({ P2: { [TARGET]: { yin: 1, yang: 1 } } });
    const result = resolver.resolve(state, atk());
    expect(result.damageDealt).toBe(0);
    expect(result.nextState.players.P2.hp).toBe(7);
    expect(result.nextState.players.P2.board[TARGET]).toEqual({ yin: 0, yang: 1 });
  });

  it('阴侧 = 0 且阳侧 > 0：打中，对手掉 1 血，盘面不变', () => {
    const state = gameStateWith({ P2: { [TARGET]: { yin: 0, yang: 1 } } });
    const result = resolver.resolve(state, atk());
    expect(result.damageDealt).toBe(1);
    expect(result.nextState.players.P2.hp).toBe(6);
    expect(result.nextState.players.P2.board[TARGET]).toEqual({ yin: 0, yang: 1 });
  });
});

describe('强破两下独立结算', () => {
  /** 强破：源节点（木）须已归一。 */
  const burstAtk = () => ({
    actionType: ActionType.BURST_ATK as const,
    player: 'P1' as const,
    sourceElement: WuXing.WOOD,
  });
  const burstState = (earth: { yin: 0 | 1 | 2; yang: 0 | 1 | 2 }) =>
    gameStateWith({
      P1: { [WuXing.WOOD]: { yin: 1, yang: 1 } },
      P2: { [TARGET]: earth },
    });

  it('第一下被阴侧挡下、第二下打中：阴 -1 且掉 1 血', () => {
    const result = resolver.resolve(burstState({ yin: 1, yang: 1 }), burstAtk());
    expect(result.damageDealt).toBe(1);
    expect(result.nextState.players.P2.hp).toBe(6);
    expect(result.nextState.players.P2.board[TARGET]).toEqual({ yin: 0, yang: 1 });
  });

  it('阴侧 2：两下都被挡下，不掉血，阴侧降为 0', () => {
    const result = resolver.resolve(burstState({ yin: 2, yang: 1 }), burstAtk());
    expect(result.damageDealt).toBe(0);
    expect(result.nextState.players.P2.hp).toBe(7);
    expect(result.nextState.players.P2.board[TARGET]).toEqual({ yin: 0, yang: 1 });
  });

  it('阴侧 0：两下都打中，掉 2 血', () => {
    const result = resolver.resolve(burstState({ yin: 0, yang: 1 }), burstAtk());
    expect(result.damageDealt).toBe(2);
    expect(result.nextState.players.P2.hp).toBe(5);
  });

  it('致命强破：两击累计 2 伤钳制到 0 血，判血量获胜并撤销连动', () => {
    const dying = gameStateWith({
      P1: { [WuXing.WOOD]: { yin: 1, yang: 1 } },
      P2: { [TARGET]: { yin: 0, yang: 1 } },
      hp: { P1: 6, P2: 1 },
    });
    const result = resolver.resolve(dying, burstAtk());
    expect(result.damageDealt).toBe(2);
    expect(result.nextState.players.P2.hp).toBe(0);
    expect(result.nextState.isGameOver).toBe(true);
    expect(result.nextState.endReason).toBe('HP_ZERO');
    expect(result.nextState.winner).toBe('P1');
    expect(result.extraTurn).toBe(false);
    expect(result.nextState.currentPlayer).toBe('P1');
  });

  it('代价仍是本节点阳侧 -1，并获得连动', () => {
    const result = resolver.resolve(burstState({ yin: 1, yang: 1 }), burstAtk());
    expect(result.nextState.players.P1.board[WuXing.WOOD]).toEqual({ yin: 1, yang: 0 });
    expect(result.extraTurn).toBe(true);
  });
});

describe('血量归零判负与归元获胜', () => {
  it('血量归零：对局立即结束，判对手负', () => {
    const dying = gameStateWith({
      P2: { [TARGET]: { yin: 0, yang: 1 } },
      hp: { P1: 6, P2: 1 },
    });
    const result = resolver.resolve(dying, atk());
    expect(result.nextState.isGameOver).toBe(true);
    expect(result.nextState.winner).toBe('P1');
    expect(result.nextState.endReason).toBe('HP_ZERO');
    expect(result.nextState.players.P2.hp).toBe(0);
  });

  it('归元：五个节点双侧都 >= 1，立即获胜', () => {
    const state = gameStateWith({
      P1: {
        [WuXing.WOOD]: { yin: 1, yang: 1 },
        [WuXing.FIRE]: { yin: 1, yang: 1 },
        [WuXing.EARTH]: { yin: 1, yang: 1 },
        [WuXing.METAL]: { yin: 1, yang: 1 },
        [WuXing.WATER]: { yin: 1, yang: 0 },
      },
    });
    // 吸纳壬水（阳）把最后一个未点亮侧补上 → 归元
    const result = resolver.resolve(
      { ...state, currentTianGan: { name: '壬', element: WuXing.WATER, polarity: Polarity.YANG } },
      { actionType: ActionType.AUTO, player: 'P1', element: WuXing.WATER, polarity: Polarity.YANG },
    );
    expect(result.nextState.isGameOver).toBe(true);
    expect(result.nextState.winner).toBe('P1');
    expect(result.nextState.endReason).toBe('GUI_YUAN');
  });

  it('对手双侧都是 0：「破」不在合法候选里', () => {
    const state = gameStateWith({
      P1: { [WuXing.WOOD]: { yin: 0, yang: 1 } },
      P2: { [TARGET]: { yin: 0, yang: 0 } },
    });
    const actions = getAvailableActions(state, {
      name: '甲',
      element: WuXing.WOOD,
      polarity: Polarity.YANG,
    });
    expect(actions.some((action) => action.actionType === ActionType.ATK)).toBe(false);
  });

  it('归元优先于血量：先手已锁定归元，后手把先手打到 0 血，仍判先手胜', () => {
    const state = gameStateWith({
      currentPlayer: 'P2',
      lockedGuiYuan: { P1: true, P2: false },
      P2: { [WuXing.WOOD]: { yin: 1, yang: 1 } },
      P1: { [TARGET]: { yin: 0, yang: 1 } },
      hp: { P1: 2, P2: 7 },
    });
    const result = resolver.resolve(state, {
      actionType: ActionType.BURST_ATK,
      player: 'P2',
      sourceElement: WuXing.WOOD,
    });
    expect(result.damageDealt).toBe(2);
    expect(result.nextState.players.P1.hp).toBe(0);
    expect(result.nextState.winner).toBe('P1');
    expect(result.nextState.endReason).toBe('GUI_YUAN');
  });
});

describe('80 回合兜底结算', () => {
  /** 第 80 回合、轮到后手；后手吸纳壬水（阴）不影响任何终局条件。 */
  const closingState = (hp: { P1: number; P2: number }, P1: BoardOverrides, P2: BoardOverrides) =>
    gameStateWith({
      round: ROUND_LIMIT,
      currentPlayer: 'P2',
      hp,
      P1,
      P2,
    });
  const close = (state: ReturnType<typeof gameStateWith>) =>
    resolver.resolve(state, {
      actionType: ActionType.AUTO,
      player: 'P2',
      element: WuXing.WATER,
      polarity: Polarity.YIN,
    });
  const none: BoardOverrides = {};

  it('回合闭合仍未分出：比剩余血量，血多者胜', () => {
    const result = close(
      closingState({ P1: 5, P2: 7 }, none, { [WuXing.WATER]: { yin: 0, yang: 0 } }),
    );
    expect(result.nextState.isGameOver).toBe(true);
    expect(result.nextState.endReason).toBe('ROUND_LIMIT');
    expect(result.nextState.winner).toBe('P2');
  });

  it('血量相同：比未点亮侧数，少者胜', () => {
    // 双方血量同为 4；先手未点亮 3 侧，后手未点亮 5 侧
    const result = close(
      closingState(
        { P1: 4, P2: 4 },
        {
          [WuXing.WOOD]: { yin: 1, yang: 0 },
          [WuXing.FIRE]: { yin: 1, yang: 0 },
          [WuXing.EARTH]: { yin: 1, yang: 1 },
          [WuXing.METAL]: { yin: 1, yang: 0 },
          [WuXing.WATER]: { yin: 1, yang: 0 },
        },
        {
          [WuXing.WOOD]: { yin: 1, yang: 0 },
          [WuXing.EARTH]: { yin: 1, yang: 1 },
        },
      ),
    );
    expect(result.nextState.winner).toBe('P1');
  });

  it('血量与未点亮侧数都相同：平局', () => {
    // 后手这一招会把水阴侧从 0 点到 1，所以给先手预先多点亮这一侧，招后双方相同
    const result = close(
      closingState({ P1: 4, P2: 4 }, { [WuXing.WATER]: { yin: 1, yang: 0 } }, none),
    );
    expect(result.nextState.winner).toBe('DRAW');
  });
});
