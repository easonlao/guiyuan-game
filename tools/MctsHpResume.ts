/**
 * 三档千局补跑（带断点续跑）：与 MctsHpStats.ts 同一套单局逻辑，但每局写完即落盘。
 * - 断点文件：.scratch/mcts-hp-stats-<tier>-1000-<baseSeed>.partial.json（含已完成 records）。
 * - 重启时按 seed 跳过已完成局，重复执行不会重复跑、不会漏局。
 * - 全部 1000 局完成后，写最终 .scratch/mcts-hp-stats-<tier>-1000-<baseSeed>.json（schema 与原脚本一致）。
 *   再删除 partial 文件。
 *
 * 运行：npx tsx tools/MctsHpResume.ts --tier A --games 1000 --seed 20261210
 */
import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { runMctsMatch } from './MctsRollout.js';
import {
  replayAndDetectShowdown,
  summarize,
  SIMULATIONS,
  TIERS,
  type GameRecord,
} from './MctsHpStats.js';

function flag(name: string, fallback: string): string {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : fallback;
}

const tier = flag('--tier', 'C');
const games = Number(flag('--games', '1000'));
const baseSeed = Number(flag('--seed', '20261210'));
const hp = TIERS[tier];
if (!hp) throw new Error(`未知档位 ${tier}，可选 A/B/C`);
if (!Number.isInteger(games) || games < 1) throw new Error('--games 必须是正整数');
if (!Number.isInteger(baseSeed)) throw new Error('--seed 必须是整数');

const finalPath = `.scratch/mcts-hp-stats-${tier}-${games}-${baseSeed}.json`;
const partialPath = `.scratch/mcts-hp-stats-${tier}-${games}-${baseSeed}.partial.json`;

let records: GameRecord[] = [];
let resumedFrom = 0;
if (existsSync(partialPath)) {
  const partial = JSON.parse(readFileSync(partialPath, 'utf8'));
  records = partial.records;
  resumedFrom = records.length;
  console.log(`发现断点：已完成 ${resumedFrom} 局，从 seed ${baseSeed + resumedFrom} 继续`);
}

const start = performance.now();
for (let index = resumedFrom; index < games; index++) {
  const seed = baseSeed + index;
  const gameStart = performance.now();
  const result = runMctsMatch(seed, SIMULATIONS, hp);
  const record: GameRecord = {
    seed,
    winner: result.finalState.winner ?? 'DRAW',
    endReason: result.finalState.endReason ?? 'ROUND_LIMIT',
    rounds: result.finalState.round,
    actions: result.decisions.length,
    durationMs: performance.now() - gameStart,
    showdown: replayAndDetectShowdown(result, hp),
    extraTurnDecisions: result.decisions.filter((d) => d.isExtraTurn).length,
  };
  records.push(record);
  writeFileSync(
    partialPath,
    `${JSON.stringify({ records, lastCompletedIndex: index }, null, 2)}\n`,
  );

  if ((index + 1) % 20 === 0) {
    const elapsed = performance.now() - start;
    const remaining = games - index - 1;
    console.log(
      `tier=${tier} ${index + 1}/${games} elapsed=${(elapsed / 1000).toFixed(1)}s ` +
        `eta=${(((elapsed / (index + 1 - resumedFrom)) * remaining) / 1000).toFixed(1)}s`,
    );
  }
}

const totalMs = performance.now() - start;
const summary = summarize(records, hp, tier, totalMs);
const tmpPath = `${finalPath}.tmp`;
writeFileSync(tmpPath, `${JSON.stringify({ summary, records }, null, 2)}\n`);
renameSync(tmpPath, finalPath);
rmSync(partialPath);
console.log(JSON.stringify({ outputPath: finalPath, summary }, null, 2));
