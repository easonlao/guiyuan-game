import { describe, it, expect } from 'vitest';
import { HeadlessMatch } from '../../tools/HeadlessMatch.js';
import { HeadlessBenchmark } from '../../tools/HeadlessBenchmark.js';
import {
  createScoreBoundStrategy,
  balancedStrategy,
  BALANCED_WEIGHTS,
} from '../../src/core/ai/Strategy.js';
import {
  PointsConfig,
  POINTS_CONFIG,
  ScoreCalculator,
} from '../../src/core/logic/ScoreCalculator.js';

const SEED = 4242;

/**
 * 刻意不同的估值配置：把攻击削掉对方阴侧的状态分放大到默认值的 10 倍。
 * 与默认配置差异足够大，只要 AI 估值器真的读到了它，动作轨迹就会改变。
 */
const ATTACK_HEAVY_POINTS_CONFIG: PointsConfig = {
  ...POINTS_CONFIG,
  STATE_CHANGE: {
    ...POINTS_CONFIG.STATE_CHANGE,
    BREAK_LIGHT: { yang: 2000, yin: 1500 },
    WEAKEN: 2000,
  },
};

/** 全部估值来源归零：等价于对 AI 关闭这一路启发式（盘面权重仍然生效）。 */
const ZERO_POINTS_CONFIG: PointsConfig = {
  ...POINTS_CONFIG,
  ACTION: {
    AUTO: 0,
    CONVERT: 0,
    TRANS: 0,
    ATK: 0,
    BURST: 0,
    BURST_ATK: 0,
  },
  STATE_CHANGE: {
    LIGHT_UP: 0,
    BLESSING: 0,
    BREAK_LIGHT: { yang: 0, yin: 0 },
    WEAKEN: 0,
  },
  GUI_YI_MILESTONE: 0,
};

/** 对局轨迹的可观察摘要：动作序列、终局方式、胜者与回合数。 */
function trajectoryOf(result: ReturnType<HeadlessMatch['run']>): string {
  return JSON.stringify([
    result.record.actions,
    result.endReason,
    result.winner,
    result.roundsPlayed,
  ]);
}

describe('headless valuation-config injection', () => {
  describe('HeadlessMatch default path is byte-identical', () => {
    it('constructor default injection reproduces the plain run exactly', () => {
      const plain = new HeadlessMatch().run(balancedStrategy, balancedStrategy, { seed: SEED });
      const injected = new HeadlessMatch({
        scoreCalculator: new ScoreCalculator(POINTS_CONFIG),
        rules: {},
      }).run(balancedStrategy, balancedStrategy, { seed: SEED });

      expect(injected.record).toEqual(plain.record);
      expect(injected.finalP1Hp).toBe(plain.finalP1Hp);
      expect(injected.finalP2Hp).toBe(plain.finalP2Hp);
      expect(injected.winner).toBe(plain.winner);
      expect(injected.closureType).toBe(plain.closureType);
    });

    it('per-run default scoreConfig reproduces the plain run exactly', () => {
      const match = new HeadlessMatch();
      const plain = match.run(balancedStrategy, balancedStrategy, { seed: SEED });
      const injected = match.run(balancedStrategy, balancedStrategy, {
        seed: SEED,
        scoreConfig: POINTS_CONFIG,
        rules: { isBoardOnly: false },
      });

      expect(injected.record).toEqual(plain.record);
      expect(injected.finalP1Hp).toBe(plain.finalP1Hp);
      expect(injected.finalP2Hp).toBe(plain.finalP2Hp);
    });
  });

  describe('valuation config reaches the AI decision path from a single injection', () => {
    it('a single scoreConfig passed to HeadlessMatch.run changes the AI action trajectory (weights spec)', () => {
      // 核心接缝：入口同时收到 scoreConfig 与权重模板，
      // 同一份配置到达 AI 估值器，而不只是到达解析器。
      const match = new HeadlessMatch();
      const baseline = match.run(BALANCED_WEIGHTS, BALANCED_WEIGHTS, {
        seed: SEED,
        scoreConfig: POINTS_CONFIG,
      });
      const heavy = match.run(BALANCED_WEIGHTS, BALANCED_WEIGHTS, {
        seed: SEED,
        scoreConfig: ATTACK_HEAVY_POINTS_CONFIG,
      });

      expect(trajectoryOf(heavy)).not.toBe(trajectoryOf(baseline));
      expect(heavy.record).not.toEqual(baseline.record);
    });

    it('a single scoreConfig passed to HeadlessBenchmark.run changes match outcomes (default weights)', () => {
      const benchmark = new HeadlessBenchmark();
      const base = { matches: 40, baseSeed: 10000 };
      const baseline = benchmark.run({ ...base, scoreConfig: POINTS_CONFIG });
      const heavy = benchmark.run({ ...base, scoreConfig: ATTACK_HEAVY_POINTS_CONFIG });

      expect([heavy.guiYuanCount, heavy.hpZeroCount, heavy.p1Wins, heavy.avgRounds]).not.toEqual([
        baseline.guiYuanCount,
        baseline.hpZeroCount,
        baseline.p1Wins,
        baseline.avgRounds,
      ]);
    });

    it('an explicit pre-built DecisionStrategy keeps its own evaluator (explicit wins)', () => {
      // 已构造的函数策略按自身估值器运行，入口配置不改写它（向后兼容）。
      // 要让它读到注入配置，须传权重模板（上一用例）或自行用 createScoreBoundStrategy 绑定。
      const match = new HeadlessMatch();
      const baseline = match.run(balancedStrategy, balancedStrategy, {
        seed: SEED,
        scoreConfig: POINTS_CONFIG,
      });
      const resolverOnly = match.run(balancedStrategy, balancedStrategy, {
        seed: SEED,
        scoreConfig: ATTACK_HEAVY_POINTS_CONFIG,
      });

      expect(resolverOnly.record).toEqual(baseline.record);
      expect(trajectoryOf(resolverOnly)).toBe(trajectoryOf(baseline));
    });
  });

  describe('rule-switch seam', () => {
    it('board-only switch changes the AI action trajectory (observable, not silently ignored)', () => {
      const match = new HeadlessMatch();
      const defaultStrategy = createScoreBoundStrategy(BALANCED_WEIGHTS, POINTS_CONFIG);
      const boardOnlyStrategy = createScoreBoundStrategy(BALANCED_WEIGHTS, POINTS_CONFIG, {
        isBoardOnly: true,
      });

      const defaultResult = match.run(defaultStrategy, defaultStrategy, { seed: SEED });
      const boardOnlyResult = match.run(boardOnlyStrategy, boardOnlyStrategy, {
        seed: SEED,
        rules: { isBoardOnly: true },
      });

      expect(boardOnlyResult.record).not.toEqual(defaultResult.record);
    });

    it('omitted rules and explicitly-false rules are byte-identical', () => {
      const match = new HeadlessMatch();
      const omitted = match.run(balancedStrategy, balancedStrategy, { seed: SEED });
      const explicitFalse = match.run(balancedStrategy, balancedStrategy, {
        seed: SEED,
        rules: { isBoardOnly: false },
      });

      expect(explicitFalse.record).toEqual(omitted.record);
      expect(explicitFalse.finalP1Hp).toBe(omitted.finalP1Hp);
    });
  });

  describe('HeadlessBenchmark batch entry', () => {
    it('forwards scoreConfig to every match: batch result equals a single match with the same config', () => {
      // 批量入口给第 i 局的种子是 baseSeed + i。只跑 1 局时种子就是 baseSeed，
      // 因此可以直接和「单局入口显式注入同一配置、同一种子」的结果逐字对账。
      const baseSeed = 10000;
      const benchmark = new HeadlessBenchmark();
      const base = {
        matches: 1,
        baseSeed,
        strategyP1: balancedStrategy,
        strategyP2: balancedStrategy,
      };

      const heavyBatch = benchmark.run({ ...base, scoreConfig: ATTACK_HEAVY_POINTS_CONFIG });
      const heavySingle = new HeadlessMatch().run(balancedStrategy, balancedStrategy, {
        seed: baseSeed,
        scoreConfig: ATTACK_HEAVY_POINTS_CONFIG,
      });
      // 批量入口报告的终局血量 = 该局终局血量，说明配置确实随批量入口传到了这一局。
      expect(heavyBatch.avgP1Hp).toBe(heavySingle.finalP1Hp);
      expect(heavyBatch.avgP2Hp).toBe(heavySingle.finalP2Hp);
      expect(heavyBatch.avgRounds).toBe(heavySingle.roundsPlayed);

      // 不注入配置时走默认配置，同样与单局入口一致。
      const plainBatch = benchmark.run(base);
      const plainSingle = new HeadlessMatch().run(balancedStrategy, balancedStrategy, {
        seed: baseSeed,
        scoreConfig: POINTS_CONFIG,
      });
      expect(plainBatch.avgRounds).toBe(plainSingle.roundsPlayed);
    });

    it('终局剩余血量始终在初始血量以内（先手 6、后手 7）', () => {
      const benchmark = new HeadlessBenchmark();
      const metrics = benchmark.run({
        matches: 20,
        baseSeed: 10000,
        strategyP1: balancedStrategy,
        strategyP2: balancedStrategy,
        scoreConfig: ZERO_POINTS_CONFIG,
      });

      expect(metrics.avgP1Hp).toBeGreaterThanOrEqual(0);
      expect(metrics.avgP1Hp).toBeLessThanOrEqual(6);
      expect(metrics.avgP2Hp).toBeGreaterThanOrEqual(0);
      expect(metrics.avgP2Hp).toBeLessThanOrEqual(7);
    });

    it('accepts rules and keeps the default path unchanged', () => {
      const benchmark = new HeadlessBenchmark();
      const base = {
        matches: 20,
        baseSeed: 10000,
        strategyP1: balancedStrategy,
        strategyP2: balancedStrategy,
      };
      const defaultMetrics = benchmark.run(base);
      const withEmptyRules = benchmark.run({ ...base, rules: {} });

      expect(withEmptyRules.guiYuanCount).toBe(defaultMetrics.guiYuanCount);
      expect(withEmptyRules.hpZeroCount).toBe(defaultMetrics.hpZeroCount);
      expect(withEmptyRules.avgP1Hp).toBe(defaultMetrics.avgP1Hp);
    });
  });
});
