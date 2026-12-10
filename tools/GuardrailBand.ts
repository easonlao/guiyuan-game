/**
 * 归元弈 (Guiyuan) - 护栏带的唯一定义 (Guardrail Band)
 *
 * 这是仓库里「护栏带」的**唯一**定义。两个消费者都从这里 import，任何一处都不得再
 * 硬编码这几个数：
 *   - `tools/CandidateValidation.ts`（`npm run benchmark:candidate-validation`
 *     的四条验收标准之「标准 3 护栏全绿」）；
 *   - `tests/core/ai-evaluator-benchmark-guardrails.test.ts`（`npm test` 的 live 红线）。
 *
 * 历史上这两个消费者各持一份副本、且值不同（测试是 [0.89, 0.95]/[0.47, 0.51]，
 * CLI 却停留在采纳前的 [0.75, 0.95]/[0.45, 0.55]），导致 CLI 用旧带判定候选——
 * 下界 0.75 拦不住任何回退。把定义收敛到本模块后，漂移在结构上不可能再发生：
 * 两个消费者不再各自与数字比较，而是调用本模块的 `checkGuardrailBand` 谓词。
 * `tests/core/guardrail-band-single-source.test.ts` 是防再漂移的守卫（行为层，不是源码文本 grep）。
 *
 * 锚点（唯一口径，血量版）：2026-12-09 的 MCTS 推演，四个数如下——
 *   先手胜率 **49.1%** / 归元率 **48.1%** / 血胜率 **51.9%** / 平均 **16.3** 回合。
 *   （血胜率 = 血量归零终局的占比；归元率 + 血胜率 + 兜底结算率 ≈ 100%。）
 *   旧带（归元率 89% ~ 95%、先手胜率 47% ~ 51%）的锚点是 30 回合计分版自对弈，
 *   随分数系统一并作废；它所拦的回退（关闭攻击进度定价 → 归元率 75.80% / 先手胜率 58.60%）
 *   属于计分版，不再适用。原报告已删，见 git 历史。
 *
 * 区间的定法：锚点来自 MCTS 推演，但本带的消费者（`ai-evaluator-benchmark-guardrails`
 *   测试与候选验证 CLI）跑的是**启发式 AI 自对弈**，两者对手模型不同。因此各界的中心取
 *   启发式 AI 的实测值（500 局平衡自对弈、`baseSeed` 10000、平衡策略 `hpDamage` 380）：
 *     归元率 **50.60%** / 血胜率 **49.40%** / 先手胜率 **45.60%** / 平均 **14.80** 回合，
 *   两侧各留约 5 个百分点（回合数 ±6）的容差。阴 = 0 必扣血后仍与 MCTS 推演参照
 *   （先手胜率 49.1% / 归元率 48.1% / 血胜率 51.9% / 平均 16.3 回合）同一量级。
 *
 * 各界要拦的回退（血量版）：
 *   - 归元率过高 = AI 不攻击（`hpDamage` 120 时实测 97.6%）；
 *   - 归元率过低 = AI 不建设、只打人；
 *   - 先手胜率偏离 = 先后手失衡；
 *   - 平均回合过长/过短 = 对局节奏异常。
 */

/** 护栏：归元率下界。启发式 AI 实测 50.60% − 1.6pp；低于它说明 AI 不建设、只打人。 */
export const GUARDRAIL_GUIYUAN_MIN = 0.49;
/**
 * 护栏：归元率上界。启发式 AI 实测 50.60% + 11.4pp（上侧留得更宽，因为建设型策略本身合法）。
 * 要拦住的回退是「AI 不攻击」：`hpDamage` 取 120 时实测 97.6%。
 */
export const GUARDRAIL_GUIYUAN_MAX = 0.62;
/** 护栏：先手胜率下界。启发式 AI 实测 45.60% − 3.6pp。 */
export const GUARDRAIL_P1_WIN_MIN = 0.42;
/** 护栏：先手胜率上界。启发式 AI 实测 45.60% + 6.4pp。 */
export const GUARDRAIL_P1_WIN_MAX = 0.52;
/** 护栏：平均大回合数下界。实测 14.80 − 5.30。 */
export const GUARDRAIL_AVG_ROUNDS_MIN = 9.5;
/** 护栏：平均大回合数上界。实测 14.80 + 6.70。 */
export const GUARDRAIL_AVG_ROUNDS_MAX = 21.5;
/** 护栏：500 局堆内存增量上界（MB）。工程护栏，非平衡护栏。 */
export const GUARDRAIL_HEAP_MAX_MB = 15;

// ---------------------------------------------------------------------------
// 共享谓词：让「与带比较」只有一个实现
// ---------------------------------------------------------------------------

/** 谓词只需要这四个指标；`HeadlessBenchmark` 的指标对象结构上满足它。 */
export interface GuardrailMetrics {
  readonly guiYuanRate: number;
  readonly p1WinRate: number;
  readonly avgRounds: number;
  readonly heapUsedDeltaMB: number;
}

/** 被违反的界：`<指标>.<min|max>`。 */
export type GuardrailBound =
  | 'guiYuanRate.min'
  | 'guiYuanRate.max'
  | 'p1WinRate.min'
  | 'p1WinRate.max'
  | 'avgRounds.min'
  | 'avgRounds.max'
  | 'heapUsedDeltaMB.max';

/** 一条护栏违规：自述指标、被违反的界、界值与实际值。 */
export interface GuardrailViolation {
  readonly metric: keyof GuardrailMetrics;
  readonly bound: GuardrailBound;
  readonly boundValue: number;
  readonly actual: number;
  /** 人类可读描述，供报告与失败信息使用。 */
  readonly message: string;
}

/**
 * 校验一组指标是否全部落在护栏带内，返回违规列表（空 = 全绿）。
 *
 * 这是「与带比较」的**唯一**实现：live 测试与 CLI 都调用它，任何一处都不再直接与数字比较，
 * 因此没有可硬编码的副本可漂移。
 */
export function checkGuardrailBand(metrics: GuardrailMetrics): GuardrailViolation[] {
  const violations: GuardrailViolation[] = [];

  if (metrics.guiYuanRate < GUARDRAIL_GUIYUAN_MIN) {
    violations.push({
      metric: 'guiYuanRate',
      bound: 'guiYuanRate.min',
      boundValue: GUARDRAIL_GUIYUAN_MIN,
      actual: metrics.guiYuanRate,
      message: `归元率 ${metrics.guiYuanRate} 低于下界 ${GUARDRAIL_GUIYUAN_MIN}`,
    });
  }
  if (metrics.guiYuanRate > GUARDRAIL_GUIYUAN_MAX) {
    violations.push({
      metric: 'guiYuanRate',
      bound: 'guiYuanRate.max',
      boundValue: GUARDRAIL_GUIYUAN_MAX,
      actual: metrics.guiYuanRate,
      message: `归元率 ${metrics.guiYuanRate} 高于上界 ${GUARDRAIL_GUIYUAN_MAX}`,
    });
  }
  if (metrics.p1WinRate < GUARDRAIL_P1_WIN_MIN) {
    violations.push({
      metric: 'p1WinRate',
      bound: 'p1WinRate.min',
      boundValue: GUARDRAIL_P1_WIN_MIN,
      actual: metrics.p1WinRate,
      message: `先手胜率 ${metrics.p1WinRate} 低于下界 ${GUARDRAIL_P1_WIN_MIN}`,
    });
  }
  if (metrics.p1WinRate > GUARDRAIL_P1_WIN_MAX) {
    violations.push({
      metric: 'p1WinRate',
      bound: 'p1WinRate.max',
      boundValue: GUARDRAIL_P1_WIN_MAX,
      actual: metrics.p1WinRate,
      message: `先手胜率 ${metrics.p1WinRate} 高于上界 ${GUARDRAIL_P1_WIN_MAX}`,
    });
  }
  if (metrics.avgRounds < GUARDRAIL_AVG_ROUNDS_MIN) {
    violations.push({
      metric: 'avgRounds',
      bound: 'avgRounds.min',
      boundValue: GUARDRAIL_AVG_ROUNDS_MIN,
      actual: metrics.avgRounds,
      message: `平均回合数 ${metrics.avgRounds} 低于下界 ${GUARDRAIL_AVG_ROUNDS_MIN}`,
    });
  }
  if (metrics.avgRounds > GUARDRAIL_AVG_ROUNDS_MAX) {
    violations.push({
      metric: 'avgRounds',
      bound: 'avgRounds.max',
      boundValue: GUARDRAIL_AVG_ROUNDS_MAX,
      actual: metrics.avgRounds,
      message: `平均回合数 ${metrics.avgRounds} 高于上界 ${GUARDRAIL_AVG_ROUNDS_MAX}`,
    });
  }
  if (metrics.heapUsedDeltaMB >= GUARDRAIL_HEAP_MAX_MB) {
    violations.push({
      metric: 'heapUsedDeltaMB',
      bound: 'heapUsedDeltaMB.max',
      boundValue: GUARDRAIL_HEAP_MAX_MB,
      actual: metrics.heapUsedDeltaMB,
      message: `堆内存增量 ${metrics.heapUsedDeltaMB}MB 不低于上界 ${GUARDRAIL_HEAP_MAX_MB}MB`,
    });
  }

  return violations;
}
