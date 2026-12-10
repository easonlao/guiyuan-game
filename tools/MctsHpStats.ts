/**
 * MCTS 阶段 3：三档初始血量正式统计。
 * - AI：UCT 搜索，每决策 200 次模拟，C = √2，无手写权重。
 * - 三档共用同一批 seed（--seed 起连号），保证可比性。
 * - 揭牌统计：用生产 TurnManager + EventBus 重放决策序列，监听 showdown:draw 事件。
 *   重放同时逐决策校验天干/行动方/终局状态，交叉验证 UCT 探针与生产回合流转一致。
 * 运行：npx tsx tools/MctsHpStats.ts --tier C --games 200 --seed 20261210
 */

import { writeFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { ActionPayload, EndReason, PlayerId } from '@guiyuan/game/core/types/domain.js';
import { INITIAL_HP } from '@guiyuan/game/core/types/domain.js';
import { createPRNG } from '@guiyuan/game/core/utils/prng.js';
import { createInitialGameState } from '@guiyuan/game/core/logic/State.js';
import { EventBus } from '@guiyuan/game/core/logic/EventBus.js';
import { TurnManager } from '@guiyuan/game/core/logic/TurnManager.js';
import { runMctsMatch, type InitialHp } from './MctsRollout.js';

export const TIERS: Record<string, InitialHp> = {
  A: { P1: 6, P2: 6 },
  B: { P1: 7, P2: 7 },
  C: { P1: INITIAL_HP.P1, P2: INITIAL_HP.P2 },
};

export const SIMULATIONS = 200;
const ROUND_LIMIT = 80;

function flag(name: string, fallback: string): string {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : fallback;
}

export interface GameRecord {
  readonly seed: number;
  readonly winner: PlayerId | 'DRAW';
  readonly endReason: EndReason;
  readonly rounds: number;
  readonly actions: number;
  readonly durationMs: number;
  readonly showdown: boolean;
  readonly extraTurnDecisions: number;
}

/** 重放决策序列，返回是否发生天命揭牌；全程断言与 UCT 探针一致。 */
export function replayAndDetectShowdown(
  result: ReturnType<typeof runMctsMatch>,
  hp: InitialHp,
): boolean {
  const prng = createPRNG(result.seed);
  const initial = createInitialGameState();
  const eventBus = new EventBus();
  let showdown = false;
  eventBus.on('showdown:draw', () => {
    showdown = true;
  });
  const manager = new TurnManager({
    initialState: {
      ...initial,
      players: {
        P1: { ...initial.players.P1, hp: hp.P1 },
        P2: { ...initial.players.P2, hp: hp.P2 },
      },
    },
    prng,
    eventBus,
  });
  let index = 0;
  const strategy = (_state: unknown, tianGan: { name: string }, _actions: ActionPayload[]) => {
    const record = result.decisions[index++];
    if (!record) throw new Error('重放时决策记录耗尽');
    if (record.tianGan !== tianGan.name) throw new Error('重放天干与探针不一致');
    return record.action;
  };
  while (!manager.getState().isGameOver) {
    const outcome = manager.executeTurn(strategy);
    if (!outcome.success) throw new Error(outcome.message ?? '重放动作失败');
    manager.endTurn();
  }
  if (index !== result.decisions.length) throw new Error('重放后仍有未消费决策');
  if (JSON.stringify(manager.getState()) !== JSON.stringify(result.finalState)) {
    throw new Error('重放终局状态与探针不一致');
  }
  return showdown;
}

function percentile(sorted: readonly number[], p: number): number {
  if (sorted.length === 0) return Number.NaN;
  const index = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[Math.max(0, index)];
}

function mean(values: readonly number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

/** 比例的 95% 置信区间（Wilson score interval）。 */
function wilson95(k: number, n: number): readonly [number, number] {
  const z = 1.96;
  const p = k / n;
  const denom = 1 + (z * z) / n;
  const center = (p + (z * z) / (2 * n)) / denom;
  const spread = (z / denom) * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return [center - spread, center + spread];
}

function ratio(k: number, n: number) {
  return { count: k, rate: k / n, ci95: wilson95(k, n) };
}

export function summarize(
  records: readonly GameRecord[],
  hp: InitialHp,
  tier: string,
  totalMs: number,
) {
  const n = records.length;
  const winners = { P1: 0, P2: 0, DRAW: 0 };
  const endReasons: Record<EndReason, number> = { GUI_YUAN: 0, HP_ZERO: 0, ROUND_LIMIT: 0 };
  for (const record of records) {
    winners[record.winner]++;
    endReasons[record.endReason]++;
  }
  const rounds = records.map((record) => record.rounds).sort((a, b) => a - b);
  const showdowns = records.filter((record) => record.showdown).length;
  return {
    tier,
    initialHp: hp,
    simulations: SIMULATIONS,
    games: n,
    totalDurationMs: totalMs,
    meanGameMs: mean(records.map((record) => record.durationMs)),
    p95GameMs: percentile(
      records.map((r) => r.durationMs).sort((a, b) => a - b),
      95,
    ),
    winRates: {
      P1: ratio(winners.P1, n),
      P2: ratio(winners.P2, n),
      DRAW: ratio(winners.DRAW, n),
    },
    endReasons: {
      GUI_YUAN: ratio(endReasons.GUI_YUAN, n),
      HP_ZERO: ratio(endReasons.HP_ZERO, n),
      ROUND_LIMIT: ratio(endReasons.ROUND_LIMIT, n),
    },
    rounds: {
      mean: mean(rounds),
      median: percentile(rounds, 50),
      p95: percentile(rounds, 95),
      min: rounds[0],
      max: rounds[rounds.length - 1],
    },
    roundLimitTriggered: ratio(records.filter((record) => record.rounds >= ROUND_LIMIT).length, n),
    showdown: ratio(showdowns, n),
    extraTurnDecisionsPerGame: mean(records.map((record) => record.extraTurnDecisions)),
  };
}

function main(): void {
  const tier = flag('--tier', 'C');
  const games = Number(flag('--games', '200'));
  const baseSeed = Number(flag('--seed', '20261210'));
  const hp = TIERS[tier];
  if (!hp) throw new Error(`未知档位 ${tier}，可选 A/B/C`);
  if (!Number.isInteger(games) || games < 1) throw new Error('--games 必须是正整数');
  if (!Number.isInteger(baseSeed)) throw new Error('--seed 必须是整数');

  const records: GameRecord[] = [];
  const start = performance.now();
  for (let index = 0; index < games; index++) {
    const seed = baseSeed + index;
    const result = runMctsMatch(seed, SIMULATIONS, hp);
    records.push({
      seed,
      winner: result.finalState.winner ?? 'DRAW',
      endReason: result.finalState.endReason ?? 'ROUND_LIMIT',
      rounds: result.finalState.round,
      actions: result.decisions.length,
      durationMs: result.durationMs,
      showdown: replayAndDetectShowdown(result, hp),
      extraTurnDecisions: result.decisions.filter((d) => d.isExtraTurn).length,
    });
    if ((index + 1) % 20 === 0) {
      const elapsed = performance.now() - start;
      console.log(
        `tier=${tier} ${index + 1}/${games} elapsed=${(elapsed / 1000).toFixed(1)}s ` +
          `eta=${(((elapsed / (index + 1)) * (games - index - 1)) / 1000).toFixed(1)}s`,
      );
    }
  }
  const totalMs = performance.now() - start;

  const summary = summarize(records, hp, tier, totalMs);
  const outputPath = resolve(`.scratch/mcts-hp-stats-${tier}-${games}-${baseSeed}.json`);
  writeFileSync(outputPath, `${JSON.stringify({ summary, records }, null, 2)}\n`);
  console.log(JSON.stringify({ outputPath, summary }, null, 2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main();
}
