/**
 * MCTS 阶段 2 / 第 1 步：真引擎上的均匀随机走子推演。
 * 选择候选只消耗 PRNG；天干、连动和终局全部由现有核心引擎处理。
 * 运行：npx tsx tools/RandomRolloutProbe.ts --games 1 --seed 20261210
 */

import { writeFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { EndReason, GameState, PlayerId } from '@guiyuan/game/core/types/domain.js';
import { TurnManager, type TurnStrategy } from '@guiyuan/game/core/logic/TurnManager.js';
import { createPRNG } from '@guiyuan/game/core/utils/prng.js';

export interface RandomMatchResult {
  readonly winner: PlayerId | 'DRAW' | null;
  readonly endReason: EndReason | null;
  readonly rounds: number;
  readonly actions: number;
  readonly durationMs: number;
  readonly finalState: GameState;
}

/** 用一个 PRNG 同时驱动天干和均匀随机选子；回合调度交给生产 TurnManager。 */
export function runRandomMatch(seed: number): RandomMatchResult {
  const prng = createPRNG(seed);
  const strategy: TurnStrategy = (_state, _tianGan, actions) => {
    if (actions.length === 0) throw new Error('非终局回合没有合法候选');
    return actions[prng.nextInt(0, actions.length - 1)];
  };
  const manager = new TurnManager({ prng });
  const start = performance.now();
  let actions = 0;
  while (!manager.getState().isGameOver) {
    const result = manager.executeTurn(strategy);
    if (!result.success) throw new Error(result.message ?? '随机动作执行失败');
    actions++;
    manager.endTurn();
  }
  const finalState = manager.getState();
  if (!finalState.endReason || !finalState.winner) throw new Error('终局缺少原因或胜负');
  return {
    winner: finalState.winner,
    endReason: finalState.endReason,
    rounds: finalState.round,
    actions,
    durationMs: performance.now() - start,
    finalState,
  };
}

export interface RandomBatchResult {
  readonly seed: number;
  readonly games: number;
  readonly totalDurationMs: number;
  readonly meanGameMs: number;
  readonly meanRounds: number;
  readonly roundRange: readonly [number, number];
  readonly winners: Record<PlayerId | 'DRAW', number>;
  readonly endReasons: Record<EndReason, number>;
}

export function summarizeRandomMatches(
  results: readonly RandomMatchResult[],
  seed: number,
): RandomBatchResult {
  const winners = { P1: 0, P2: 0, DRAW: 0 };
  const endReasons = { GUI_YUAN: 0, HP_ZERO: 0, ROUND_LIMIT: 0 };
  for (const result of results) {
    if (result.winner === null || result.endReason === null) {
      throw new Error('批量汇总收到不完整终局');
    }
    winners[result.winner]++;
    endReasons[result.endReason]++;
  }
  const totalDurationMs = results.reduce((sum, result) => sum + result.durationMs, 0);
  const rounds = results.map((result) => result.rounds);
  return {
    seed,
    games: results.length,
    totalDurationMs,
    meanGameMs: totalDurationMs / results.length,
    meanRounds: rounds.reduce((sum, value) => sum + value, 0) / results.length,
    roundRange: [Math.min(...rounds), Math.max(...rounds)],
    winners,
    endReasons,
  };
}

function main(): void {
  const games = Number(process.argv[process.argv.indexOf('--games') + 1] || 1);
  const seed = Number(process.argv[process.argv.indexOf('--seed') + 1] || 20261210);
  if (!Number.isInteger(games) || games < 1) throw new Error('--games 必须是正整数');
  const results = Array.from({ length: games }, (_, index) => runRandomMatch(seed + index));
  const summary = summarizeRandomMatches(results, seed);
  const outputPath = resolve(`.scratch/random-rollout-${games}-${seed}.json`);
  writeFileSync(outputPath, `${JSON.stringify({ summary, results }, null, 2)}\n`);
  console.log(JSON.stringify({ outputPath, ...summary }, null, 2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main();
}
