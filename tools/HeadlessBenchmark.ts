/**
 * 归元弈 (Guiyuan) - 万局无头推演基线评测器 (HeadlessBenchmark)
 * 纯 TS 实现，零 DOM/BOM 依赖，可在脱水/Node.js/CI 环境中执行海量批量推演与性能/GC 诊断
 *
 * 所有对局指标的唯一口径定义在 Metrics.ts；本文件只负责批量循环、耗时与内存采集，
 * 以及把指标渲染成人读报告。
 */

import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { HeadlessMatch, type StrategySpec, resolveStrategy } from './HeadlessMatch.js';
import {
  accumulateMatchMetrics,
  createGameMetricsAccumulator,
  deriveMatchMetrics,
  finalizeGameMetrics,
  type GameMetrics,
} from './Metrics.js';
import { BALANCED_WEIGHTS } from '@guiyuan/game/core/ai/Strategy.js';
import { POINTS_CONFIG, PointsConfig } from '@guiyuan/game/core/logic/ScoreCalculator.js';
import { RuleSwitches } from '@guiyuan/game/core/logic/ActionCandidates.js';
import { ROUND_LIMIT } from '@guiyuan/game/core/types/domain.js';

export interface BenchmarkOptions {
  matches: number;
  baseSeed?: number;
  maxRounds?: number;
  /**
   * 策略规格：既接受已构造的 DecisionStrategy（按自身估值器运行），
   * 也接受 StrategyWeights 权重模板（用 scoreConfig/rules 构造 score-bound 策略）。
   */
  strategyP1?: StrategySpec;
  strategyP2?: StrategySpec;
  /** 批量推演使用的计分配置；同时到达解析器与（权重模板策略的）AI 估值器 */
  scoreConfig?: PointsConfig;
  /** 批量推演使用的规则开关；只到达（权重模板策略的）AI 估值器，候选生成不读 rules */
  rules?: RuleSwitches;
  /** board-only 实验模式：回合上限时按盘面进度判定胜负，不读取计分。默认 false */
  isBoardSettlement?: boolean;
}

/** 批量评测指标 = 对局指标 (Metrics.ts) + 运行期指标 (耗时 / 内存) */
export interface BenchmarkMetrics extends GameMetrics {
  totalDurationMs: number;
  avgDurationMs: number;
  tps: number;
  /** 终局先手平均剩余血量 */
  avgP1Hp: number;
  /** 终局后手平均剩余血量 */
  avgP2Hp: number;
  heapUsedDeltaMB: number;
  heapUsedStartMB: number;
  heapUsedEndMB: number;
}

export class HeadlessBenchmark {
  private readonly headlessMatch: HeadlessMatch;

  constructor(headlessMatch?: HeadlessMatch) {
    this.headlessMatch = headlessMatch ?? new HeadlessMatch();
  }

  run(options?: Partial<BenchmarkOptions>): BenchmarkMetrics {
    const totalMatches = options?.matches ?? 10000;
    const baseSeed = options?.baseSeed ?? 10000;
    const maxRounds = options?.maxRounds ?? ROUND_LIMIT;
    const scoreConfig = options?.scoreConfig;
    const rules = options?.rules;
    const isBoardSettlement = options?.isBoardSettlement ?? false;
    // 权重模板策略用同一份注入配置构造，使一份 scoreConfig/rules 同时到达
    // AI 估值器与解析器；已构造的 DecisionStrategy 按其自身估值器运行。
    const strategyP1 = resolveStrategy(
      options?.strategyP1 ?? BALANCED_WEIGHTS,
      scoreConfig ?? POINTS_CONFIG,
      rules ?? {},
    );
    const strategyP2 = resolveStrategy(
      options?.strategyP2 ?? BALANCED_WEIGHTS,
      scoreConfig ?? POINTS_CONFIG,
      rules ?? {},
    );

    // 内存检测前置准备（若处于 expose-gc 环境则尽可能触发全量 GC 获得干净初始基线）
    if (typeof globalThis.gc === 'function') {
      globalThis.gc();
    }
    const memStart =
      typeof process !== 'undefined' && process.memoryUsage ? process.memoryUsage().heapUsed : 0;
    const startMs = performance.now();

    // 单局统计始终采集：压制/建设度量是测量台输出的一部分
    const accumulator = createGameMetricsAccumulator();
    let totalP1Hp = 0;
    let totalP2Hp = 0;

    for (let i = 0; i < totalMatches; i++) {
      const matchResult = this.headlessMatch.run(strategyP1, strategyP2, {
        seed: baseSeed + i,
        maxRounds,
        scoreConfig,
        rules,
        shouldCollectStats: true,
        isBoardSettlement,
        recordActions: false,
      });

      totalP1Hp += matchResult.finalP1Hp;
      totalP2Hp += matchResult.finalP2Hp;
      accumulateMatchMetrics(accumulator, deriveMatchMetrics(matchResult));
    }

    const endMs = performance.now();
    const memEnd =
      typeof process !== 'undefined' && process.memoryUsage ? process.memoryUsage().heapUsed : 0;

    const totalDurationMs = Math.max(0, endMs - startMs);
    const avgDurationMs = totalMatches > 0 ? totalDurationMs / totalMatches : 0;
    const durationSeconds = totalDurationMs / 1000;
    const tps = durationSeconds > 0 ? totalMatches / durationSeconds : 0;

    const gameMetrics = finalizeGameMetrics(accumulator);
    const avgP1Hp = totalMatches > 0 ? totalP1Hp / totalMatches : 0;
    const avgP2Hp = totalMatches > 0 ? totalP2Hp / totalMatches : 0;

    const heapUsedStartMB = memStart / (1024 * 1024);
    const heapUsedEndMB = memEnd / (1024 * 1024);
    const heapUsedDeltaMB = (memEnd - memStart) / (1024 * 1024);

    return {
      ...gameMetrics,
      totalDurationMs,
      avgDurationMs,
      tps,
      avgP1Hp,
      avgP2Hp,
      heapUsedDeltaMB,
      heapUsedStartMB,
      heapUsedEndMB,
    };
  }

  formatReport(metrics: BenchmarkMetrics): string {
    const p1Pct = (metrics.p1WinRate * 100).toFixed(2);
    const p2Pct = (metrics.p2WinRate * 100).toFixed(2);
    const drawPct =
      metrics.totalMatches > 0 ? ((metrics.draws / metrics.totalMatches) * 100).toFixed(2) : '0.00';
    const gyPct = (metrics.guiYuanRate * 100).toFixed(2);
    const mrPct = (metrics.maxRoundsRate * 100).toFixed(2);
    const tps = Math.round(metrics.tps);
    const avgMs = metrics.avgDurationMs.toFixed(3);
    const deltaSign = metrics.heapUsedDeltaMB >= 0 ? '+' : '';
    const deltaMB = `${deltaSign}${metrics.heapUsedDeltaMB.toFixed(2)}`;

    return [
      '=================================================================',
      '               归元弈 (Guiyuan) - 万局无头推演基线评测报告               ',
      '=================================================================',
      ` 对局总量 (Matches)     : ${metrics.totalMatches.toLocaleString()}`,
      ` 总耗时 (Total Duration) : ${metrics.totalDurationMs.toFixed(2)} ms`,
      ` 单局平均耗时 (Avg Time) : ${avgMs} ms`,
      ` 吞吐量 (Throughput)     : ${tps.toLocaleString()} TPS`,
      '-----------------------------------------------------------------',
      ' 【胜负分布】',
      ` P1 胜利 (P1 Wins)       : ${metrics.p1Wins.toLocaleString()} (${p1Pct}%)`,
      ` P2 胜利 (P2 Wins)       : ${metrics.p2Wins.toLocaleString()} (${p2Pct}%)`,
      ` 平局 (Draws)            : ${metrics.draws.toLocaleString()} (${drawPct}%)`,
      '-----------------------------------------------------------------',
      ' 【终局形态与回合】',
      ` 五行归元 (Gui Yuan)     : ${metrics.guiYuanCount.toLocaleString()} (${gyPct}%)`,
      `   ├─ 同轮双归元 (Double) : ${metrics.doubleGuiYuanCount.toLocaleString()} (${(metrics.doubleGuiYuanRate * 100).toFixed(2)}%)`,
      `   ├─ 常规秒结 (Sudden)   : ${metrics.suddenDeathCount.toLocaleString()} (${(metrics.suddenDeathRate * 100).toFixed(2)}%)`,
      `   ├─ 追平失败 (Catchup)  : ${metrics.catchupFailCount.toLocaleString()} (${(metrics.catchupFailRate * 100).toFixed(2)}%)`,
      `   └─ 后手直接 (P2 Direct): ${metrics.p2DirectCount.toLocaleString()} (${(metrics.p2DirectRate * 100).toFixed(2)}%)`,
      ` 血量归零 (Hp Zero)     : ${metrics.hpZeroCount.toLocaleString()} (${(metrics.hpZeroRate * 100).toFixed(2)}%)`,
      ` 天命揭牌 (Showdown)     : ${metrics.showdownCount.toLocaleString()} (${(metrics.showdownRate * 100).toFixed(2)}%)`,
      `   ├─ 绝杀反击成功 (Win)  : ${metrics.showdownSuccessCount.toLocaleString()} (${(metrics.showdownSuccessRate * 100).toFixed(2)}%)`,
      `   └─ 追平失败 (Fail)     : ${metrics.showdownFailCount.toLocaleString()} (${(metrics.showdownFailRate * 100).toFixed(2)}%)`,
      ` 平均剩余血量 (Avg Hp)  : P1 ${metrics.avgP1Hp.toFixed(2)} / P2 ${metrics.avgP2Hp.toFixed(2)}`,
      ` 兜底结算 (Round Limit)  : ${metrics.maxRoundsCount.toLocaleString()} (${mrPct}%)`,
      ` 平均大回合数 (Avg Rounds) : ${metrics.avgRounds.toFixed(2)} 回合`,
      ` 场均失血 (Avg Damage)  : ${metrics.avgDamageDealt.toFixed(2)} 血`,
      '-----------------------------------------------------------------',
      ' 【盘面与压制】',
      ` 压制度量 (Suppression)  : ${metrics.suppressionLevels.toFixed(2)} 级`,
      ` 建设度量 (Construction) : ${metrics.constructionLevels.toFixed(2)} 级`,
      '-----------------------------------------------------------------',
      ' 【内存与 GC 指标】',
      ` 起始堆内存 (Heap Start) : ${metrics.heapUsedStartMB.toFixed(2)} MB`,
      ` 结束堆内存 (Heap End)   : ${metrics.heapUsedEndMB.toFixed(2)} MB`,
      ` 堆内存增量 (Heap Delta) : ${deltaMB} MB`,
      '=================================================================',
    ].join('\n');
  }
}

// 支持 CLI 命令行直接执行
if (typeof process !== 'undefined' && process.argv && process.argv[1]) {
  try {
    const isDirectRun =
      import.meta.url === pathToFileURL(process.argv[1]).href ||
      import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
    if (isDirectRun) {
      const benchmark = new HeadlessBenchmark();
      console.log('🚀 开始执行万局无头推演基准测试 (10,000 matches)...');
      const metrics = benchmark.run({ matches: 10000 });
      console.log(benchmark.formatReport(metrics));
    }
  } catch {
    // 忽略静默捕获
  }
}
