import { describe, expect, it } from 'vitest';
import { runRandomMatch, summarizeRandomMatches } from '../../tools/RandomRolloutProbe.js';
import { ActionResolver } from '../../src/core/logic/ActionResolver.js';
import { getAvailableActions } from '../../src/core/logic/ActionCandidates.js';
import { TIAN_GAN_LIST, ActionType } from '../../src/core/types/domain.js';
import { gameStateWith } from '../../tools/BoardFixture.js';

describe('随机推演器', () => {
  it('同一 seed 复现同一终局，且终局原因、回合数与动作数完整', () => {
    const first = runRandomMatch(20261210);
    const second = runRandomMatch(20261210);

    const { durationMs: _firstDuration, ...firstOutcome } = first;
    const { durationMs: _secondDuration, ...secondOutcome } = second;
    expect(secondOutcome).toEqual(firstOutcome);
    expect(firstOutcome.endReason).toBe('HP_ZERO');
    expect(firstOutcome.rounds).toBe(19);
    expect(firstOutcome.actions).toBe(44);
  });

  it('一百局全部由真引擎正常终局，没有非法动作或无候选空转', () => {
    const results = Array.from({ length: 100 }, (_, index) => runRandomMatch(20261210 + index));
    const summary = summarizeRandomMatches(results, 20261210);

    expect(summary.games).toBe(100);
    expect(Object.values(summary.winners).reduce((sum, count) => sum + count, 0)).toBe(100);
    expect(Object.values(summary.endReasons).reduce((sum, count) => sum + count, 0)).toBe(100);
    expect(results.every((result) => result.rounds >= 1 && result.rounds <= 80)).toBe(true);
    expect(results.every((result) => result.actions > 0)).toBe(true);
    expect(summary.winners).toEqual({ P1: 40, P2: 60, DRAW: 0 });
    expect(summary.endReasons).toEqual({ GUI_YUAN: 67, HP_ZERO: 33, ROUND_LIMIT: 0 });
  });

  it('生产连动上下文禁止额外行动二次爆发，且保留非爆发候选', () => {
    const state = gameStateWith({ P1: { WOOD: { yin: 1, yang: 1 } } });
    const candidates = getAvailableActions(state, TIAN_GAN_LIST[0], { isExtraTurn: true });
    expect(candidates.length).toBeGreaterThan(0);
    expect(
      candidates.every(
        (candidate) =>
          candidate.actionType !== ActionType.BURST &&
          candidate.actionType !== ActionType.BURST_ATK,
      ),
    ).toBe(true);
    const negativeControl = getAvailableActions(state, TIAN_GAN_LIST[0]);
    expect(negativeControl.some((candidate) => candidate.actionType === ActionType.BURST)).toBe(
      true,
    );
    const result = new ActionResolver().resolve(
      { ...state, currentTianGan: TIAN_GAN_LIST[0] },
      candidates[0],
    );
    expect(result.success).toBe(true);
  });
});
