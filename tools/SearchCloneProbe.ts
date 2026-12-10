/**
 * 阶段 1：真引擎状态克隆与生产 AI 决策耗时探针。
 * 这里不实现 MCTS；计时不代表未来每决策 200 次模拟的耗时。
 * 运行：GIT_COMMIT=$(git rev-parse HEAD) npx tsx tools/SearchCloneProbe.ts
 */

import { writeFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { resolve } from 'node:path';
import { getAvailableActions } from '@guiyuan/game/core/logic/ActionCandidates.js';
import { ActionResolver } from '@guiyuan/game/core/logic/ActionResolver.js';
import { createInitialGameState } from '@guiyuan/game/core/logic/State.js';
import { createPRNG, drawTianGan } from '@guiyuan/game/core/utils/prng.js';
import { balancedStrategy } from '@guiyuan/game/core/ai/Strategy.js';
import type { GameState, TianGanInfo } from '@guiyuan/game/core/types/domain.js';

interface DurationStats {
  readonly mean: number;
  readonly median: number;
  readonly p95: number;
  readonly min: number;
  readonly max: number;
}

interface ProbeChecks {
  readonly sourceUnchanged: boolean;
  readonly cloneReferencesDetached: boolean;
  readonly randomReplayIdentical: boolean;
  readonly branchResultsIdentical: boolean;
}

interface CloneProbeResult {
  readonly engineCommit: string;
  readonly nodeVersion: string;
  readonly seed: number;
  readonly warmupSamples: number;
  readonly samples: number;
  readonly multiCandidateSamples: number;
  readonly productionDecisionMs: DurationStats;
  readonly multiCandidateDecisionMs: DurationStats;
  readonly cloneMs: DurationStats;
  readonly actionResolveMs: DurationStats;
  readonly actionCandidateMs: DurationStats;
  readonly checks: ProbeChecks;
}

function cloneState(state: GameState): GameState {
  return structuredClone(state);
}

function percentile(sorted: number[], fraction: number): number {
  return sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * fraction) - 1)];
}

function durationStats(values: number[]): DurationStats {
  const sorted = [...values].sort((a, b) => a - b);
  return {
    mean: values.reduce((sum, value) => sum + value, 0) / values.length,
    median: percentile(sorted, 0.5),
    p95: percentile(sorted, 0.95),
    min: sorted[0],
    max: sorted[sorted.length - 1],
  };
}

function requireCheck(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(message);
  }
}

interface BranchResult {
  readonly state: GameState;
  readonly tianGan: TianGanInfo;
  readonly result: ReturnType<ActionResolver['resolve']>;
  readonly randomState: number;
}

function runProbe(sampleCount: number, seed: number, warmupSamples: number): CloneProbeResult {
  const prng = createPRNG(seed);
  let state = createInitialGameState();
  const resolver = new ActionResolver();
  const decisionTimes: number[] = [];
  const multiCandidateDecisionTimes: number[] = [];
  const candidateTimes: number[] = [];
  const cloneTimes: number[] = [];
  const resolveTimes: number[] = [];

  for (let index = 0; index < sampleCount; index++) {
    const randomState = prng.getState();
    const tianGan = drawTianGan(prng);
    const candidateStart = performance.now();
    const candidates = getAvailableActions(state, tianGan);
    candidateTimes.push(performance.now() - candidateStart);
    const sourceBefore = structuredClone(state);

    const decisionStart = performance.now();
    const action = balancedStrategy(state, tianGan, candidates);
    const decisionMs = performance.now() - decisionStart;
    decisionTimes.push(decisionMs);
    if (candidates.length > 1) {
      multiCandidateDecisionTimes.push(decisionMs);
    }

    const branch = (randomCheckpoint: number): BranchResult => {
      const clonedPrng = createPRNG(randomCheckpoint);
      const clonedTianGan = drawTianGan(clonedPrng);
      const clonedState = cloneState(state);
      return {
        state: clonedState,
        tianGan: clonedTianGan,
        result: resolver.resolve({ ...clonedState, currentTianGan: clonedTianGan }, candidates[0]),
        randomState: clonedPrng.getState(),
      };
    };

    const cloneStart = performance.now();
    const clonedState = cloneState(state);
    cloneTimes.push(performance.now() - cloneStart);
    const first = branch(randomState);
    const resolveStart = performance.now();
    const liveResult = resolver.resolve({ ...state, currentTianGan: tianGan }, action);
    resolveTimes.push(performance.now() - resolveStart);
    const second = branch(randomState);

    requireCheck(
      JSON.stringify(first) === JSON.stringify(second),
      `第 ${index + 1} 个样本的两个克隆分支结果不一致`,
    );
    requireCheck(
      JSON.stringify(state) === JSON.stringify(sourceBefore),
      `第 ${index + 1} 个样本执行克隆分支后原状态改变`,
    );
    requireCheck(
      JSON.stringify(tianGan) === JSON.stringify(first.tianGan),
      `第 ${index + 1} 个样本恢复 PRNG 后抽干不一致`,
    );
    requireCheck(
      clonedState.players.P1.board !== state.players.P1.board &&
        clonedState.players.P2 !== state.players.P2,
      `第 ${index + 1} 个样本仍共享可变引用`,
    );
    requireCheck(
      JSON.stringify(first.state) === JSON.stringify(state),
      `第 ${index + 1} 个样本的克隆内容与原状态不一致`,
    );

    state = liveResult.nextState;
    if (state.isGameOver) {
      state = createInitialGameState();
    }
  }

  requireCheck(multiCandidateDecisionTimes.length > 0, '样本未覆盖多候选决策');
  return {
    engineCommit: process.env.GIT_COMMIT ?? 'unknown (set GIT_COMMIT)',
    nodeVersion: process.version,
    seed,
    warmupSamples,
    samples: sampleCount,
    multiCandidateSamples: multiCandidateDecisionTimes.length,
    productionDecisionMs: durationStats(decisionTimes),
    multiCandidateDecisionMs: durationStats(multiCandidateDecisionTimes),
    cloneMs: durationStats(cloneTimes),
    actionResolveMs: durationStats(resolveTimes),
    actionCandidateMs: durationStats(candidateTimes),
    checks: {
      sourceUnchanged: true,
      cloneReferencesDetached: true,
      randomReplayIdentical: true,
      branchResultsIdentical: true,
    },
  };
}

const samples = 100;
const warmupSamples = 100;
runProbe(warmupSamples, 20261210, 0);
const result = runProbe(samples, 20261210, warmupSamples);
const outputPath = resolve('.scratch/search-clone-probe.json');
writeFileSync(outputPath, `${JSON.stringify(result, null, 2)}\n`);
console.log(JSON.stringify({ outputPath, ...result }, null, 2));
