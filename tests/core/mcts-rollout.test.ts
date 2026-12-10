import { describe, expect, it } from 'vitest';
import { chooseMctsAction, runMctsMatch, type SearchContext } from '../../tools/MctsRollout.js';
import { createInitialGameState } from '../../src/core/logic/State.js';
import { getAvailableActions } from '../../src/core/logic/ActionCandidates.js';
import { createPRNG, drawTianGan } from '../../src/core/utils/prng.js';
import { gameStateWith } from '../../tools/BoardFixture.js';
import { ActionType, INITIAL_HP, TIAN_GAN_LIST } from '../../src/core/types/domain.js';

function initialContext(seed: number): SearchContext {
  const prng = createPRNG(seed);
  const tianGan = drawTianGan(prng);
  return {
    state: { ...createInitialGameState(), currentTianGan: tianGan },
    prngState: prng.getState(),
    isExtraTurn: false,
  };
}

describe('UCT 单决策', () => {
  it('同一 seed 与模拟次数得到相同候选统计，且所有模拟都落到候选上', () => {
    const first = chooseMctsAction(initialContext(20261210), {
      simulations: 20,
      seed: 20261210,
    });
    const second = chooseMctsAction(initialContext(20261210), {
      simulations: 20,
      seed: 20261210,
    });

    expect(second).toEqual(first);
    expect(first.candidates).toHaveLength(1);
    expect(first.candidates[0].visits).toBe(20);
    expect(first.candidates[0].wins).toBeGreaterThanOrEqual(0);
    expect(first.candidates[0].wins).toBeLessThanOrEqual(20);
    expect(first.candidates[0].chanceSamples.reduce((sum, sample) => sum + sample.visits, 0)).toBe(
      20,
    );
    expect(
      new Set(first.candidates[0].chanceSamples.map((sample) => sample.tianGan?.name ?? '终局'))
        .size,
    ).toBeGreaterThan(1);
  });
});

describe('UCT 连动与多候选', () => {
  it('连动上下文不生成二次爆发，模拟次数覆盖全部合法候选', () => {
    const state = {
      ...gameStateWith({
        P1: { WOOD: { yin: 0, yang: 1 } },
        P2: { EARTH: { yin: 1, yang: 0 } },
      }),
      currentTianGan: TIAN_GAN_LIST[0],
    };
    const context: SearchContext = { state, prngState: 20261210, isExtraTurn: true };
    const legal = getAvailableActions(state, TIAN_GAN_LIST[0], { isExtraTurn: true });
    expect(legal.length).toBeGreaterThan(1);
    expect(getAvailableActions(state, TIAN_GAN_LIST[0])).toEqual(legal);

    const decision = chooseMctsAction(context, { simulations: 40, seed: 20261210 });
    const replay = chooseMctsAction(context, { simulations: 40, seed: 20261210 });

    expect(replay).toEqual(decision);
    expect(decision.candidates.map((candidate) => candidate.action)).toEqual(legal);
    expect(decision.candidates.reduce((sum, candidate) => sum + candidate.visits, 0)).toBe(40);
    expect(decision.candidates.every((candidate) => candidate.visits > 0)).toBe(true);
    const chanceSamples = decision.candidates.map((candidate) =>
      candidate.chanceSamples.map((sample) => sample.tianGan?.name ?? '终局'),
    );
    expect(chanceSamples.every((samples) => samples.length > 1)).toBe(true);
    expect(new Set(chanceSamples.flat()).size).toBeGreaterThan(chanceSamples[0].length);
    for (const candidate of decision.candidates) {
      expect(candidate.chanceSamples.reduce((sum, sample) => sum + sample.visits, 0)).toBe(
        candidate.visits,
      );
    }
    expect(decision.candidates.map((candidate) => candidate.action.actionType)).toEqual([
      'CONVERT',
      'ATK',
    ]);
    expect(decision.action).toEqual(
      decision.candidates.reduce((best, candidate) =>
        candidate.visits > best.visits ? candidate : best,
      ).action,
    );
  });
});

describe('UCT 双方视角', () => {
  it('立即归元胜的候选被选中，对手层不会反向替根玩家选败着', () => {
    // P1 仅缺 WOOD 阴侧即五行归元；甲木阳下 CONVERT 立即归元胜，ATK 进入对手层。
    const state = {
      ...gameStateWith({
        P1: {
          WOOD: { yin: 0, yang: 1 },
          FIRE: { yin: 1, yang: 1 },
          EARTH: { yin: 1, yang: 1 },
          METAL: { yin: 1, yang: 1 },
          WATER: { yin: 1, yang: 1 },
        },
        P2: { EARTH: { yin: 1, yang: 0 } },
        currentPlayer: 'P1',
      }),
      currentTianGan: TIAN_GAN_LIST[0], // 甲 木阳
    };
    const decision = chooseMctsAction(
      { state, prngState: 1, isExtraTurn: false },
      { simulations: 60, seed: 20261210 },
    );
    expect(decision.action.actionType).toBe(ActionType.CONVERT);
    const convert = decision.candidates.find((c) => c.action.actionType === ActionType.CONVERT)!;
    const atk = decision.candidates.find((c) => c.action.actionType === ActionType.ATK)!;
    expect(convert.winRate).toBe(1);
    expect(convert.visits).toBeGreaterThan(atk.visits);
  });
});

describe('UCT 完整对局', () => {
  it('指定初始血量从 7 起算，省略参数时使用规则默认血量', () => {
    const custom = runMctsMatch(20261212, 4, { P1: 7, P2: 7 });
    const lowHp = runMctsMatch(20261212, 4, { P1: 1, P2: 1 });
    const fallback = runMctsMatch(20261212, 4);

    expect(custom.initialHp).toEqual({ P1: 7, P2: 7 });
    expect(custom.finalState.players.P1.hp).toBeLessThanOrEqual(7);
    expect(custom.finalState.players.P2.hp).toBeLessThanOrEqual(7);
    expect(lowHp.finalState.endReason).toBe('HP_ZERO');
    expect(fallback.initialHp).toEqual(INITIAL_HP);
  });

  it('同一 seed 可复现终局与决策序列，并记录每次决策耗时', () => {
    const first = runMctsMatch(20261211, 8);
    const second = runMctsMatch(20261211, 8);

    const stripTimings = (result: typeof first) => ({
      seed: result.seed,
      simulations: result.simulations,
      finalState: result.finalState,
      decisions: result.decisions.map(({ durationMs: _durationMs, ...decision }) => decision),
    });
    expect(stripTimings(second)).toEqual(stripTimings(first));
    expect(first.finalState.isGameOver).toBe(true);
    expect(first.finalState.winner).not.toBeNull();
    expect(first.finalState.endReason).not.toBeNull();
    expect(first.decisions.length).toBeGreaterThan(0);
    expect(first.decisions.every((decision) => decision.durationMs >= 0)).toBe(true);
    const extraDecisions = first.decisions.filter(
      (decision) => decision.isExtraTurn && decision.candidates.length > 1,
    );
    expect(extraDecisions.length).toBeGreaterThan(0);
    expect(
      extraDecisions.every((decision) =>
        decision.candidates.every(
          (candidate) =>
            candidate.action.actionType !== ActionType.BURST &&
            candidate.action.actionType !== ActionType.BURST_ATK,
        ),
      ),
    ).toBe(true);
  });
});
