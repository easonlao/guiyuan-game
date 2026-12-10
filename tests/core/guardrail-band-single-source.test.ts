import { describe, it, expect } from 'vitest';
import {
  checkGuardrailBand,
  GUARDRAIL_GUIYUAN_MIN,
  GUARDRAIL_GUIYUAN_MAX,
  GUARDRAIL_P1_WIN_MIN,
  GUARDRAIL_P1_WIN_MAX,
  GUARDRAIL_AVG_ROUNDS_MIN,
  GUARDRAIL_AVG_ROUNDS_MAX,
  type GuardrailMetrics,
} from '../../tools/GuardrailBand.js';

/**
 * 护栏带防再漂移守卫（血量版）。
 *
 * 历史缺陷：护栏带在仓库里曾有两份副本、值不同，CLI 用旧带判定候选，下界拦不住任何回退。
 * 两个消费者（live 测试与 CLI）现在都调用同一个谓词，这一漂移形态在结构上不可能再出现。
 *
 * 本文件保证**谓词本身有牙齿**（把界改松即红），用三层行为断言：
 *   1. 契约层：带包含实测锚点，且把两种实测回退挡在带外——这是带存在的理由。
 *   2. 谓词层：`checkGuardrailBand` 对锚点指标零违规。
 *   3. 谓词层：`checkGuardrailBand` 对回退指标报出且只报出对应的那一条违规。
 *
 * 数字来源：2026-12-10 实测，500 局启发式 AI 平衡自对弈、`baseSeed` 10000；
 * 命中修复后配套调整 `hpDamage` 与连动估值。
 */

/** 锚点：`hpDamage` 380（生产值）下实测 归元 50.60% / 先手胜率 45.60% / 平均 14.80 回合。 */
const ANCHOR_GUIYUAN_RATE = 0.506;
const ANCHOR_P1_WIN_RATE = 0.456;
const ANCHOR_AVG_ROUNDS = 14.8;

/** 回退 A：`hpDamage` 120，AI 几乎不攻击 -> 归元率 97.6%（越过上界）。 */
const NO_ATTACK_GUIYUAN_RATE = 0.976;
/** 回退 B：`hpDamage` 1200，AI 不建设、只打人 -> 归元率 42.6%（越过下界）。 */
const NO_BUILD_GUIYUAN_RATE = 0.426;

/** 与断言无关的指标取明确在带内的值。 */
const IN_BAND_P1_WIN_RATE = 0.456;
const IN_BAND_AVG_ROUNDS = 14.8;
const IN_BAND_HEAP_MB = 1;

const ANCHOR_METRICS: GuardrailMetrics = {
  guiYuanRate: ANCHOR_GUIYUAN_RATE,
  p1WinRate: ANCHOR_P1_WIN_RATE,
  avgRounds: ANCHOR_AVG_ROUNDS,
  heapUsedDeltaMB: IN_BAND_HEAP_MB,
};

describe('护栏带唯一定义与防漂移守卫', () => {
  it('带包含实测锚点（归元 50.60% / 先手胜率 45.60% / 平均 14.80 回合）', () => {
    expect(ANCHOR_GUIYUAN_RATE).toBeGreaterThanOrEqual(GUARDRAIL_GUIYUAN_MIN);
    expect(ANCHOR_GUIYUAN_RATE).toBeLessThanOrEqual(GUARDRAIL_GUIYUAN_MAX);
    expect(ANCHOR_P1_WIN_RATE).toBeGreaterThanOrEqual(GUARDRAIL_P1_WIN_MIN);
    expect(ANCHOR_P1_WIN_RATE).toBeLessThanOrEqual(GUARDRAIL_P1_WIN_MAX);
    expect(ANCHOR_AVG_ROUNDS).toBeGreaterThanOrEqual(GUARDRAIL_AVG_ROUNDS_MIN);
    expect(ANCHOR_AVG_ROUNDS).toBeLessThanOrEqual(GUARDRAIL_AVG_ROUNDS_MAX);
  });

  it('带把「AI 几乎不攻击」的回退挡在带外（归元率 97.6%）', () => {
    // 归元率上界必须 < 97.6%，否则回退重新落进带内，带就拦不住它。
    expect(NO_ATTACK_GUIYUAN_RATE).toBeGreaterThan(GUARDRAIL_GUIYUAN_MAX);
  });

  it('带把「AI 不建设、只打人」的回退挡在带外（归元率 42.6%）', () => {
    // 归元率下界必须 > 42.6%，否则回退重新落进带内，带就拦不住它。
    expect(NO_BUILD_GUIYUAN_RATE).toBeLessThan(GUARDRAIL_GUIYUAN_MIN);
  });

  it('checkGuardrailBand 对锚点指标零违规', () => {
    expect(checkGuardrailBand(ANCHOR_METRICS)).toEqual([]);
  });

  it('checkGuardrailBand 对「AI 几乎不攻击」只报归元率上界', () => {
    const violations = checkGuardrailBand({
      ...ANCHOR_METRICS,
      guiYuanRate: NO_ATTACK_GUIYUAN_RATE,
    });

    expect(violations.map((v) => v.bound)).toEqual(['guiYuanRate.max']);
    expect(violations[0]).toMatchObject({
      metric: 'guiYuanRate',
      bound: 'guiYuanRate.max',
      boundValue: GUARDRAIL_GUIYUAN_MAX,
      actual: NO_ATTACK_GUIYUAN_RATE,
    });
  });

  it('checkGuardrailBand 对「AI 不建设、只打人」只报归元率下界', () => {
    const violations = checkGuardrailBand({
      ...ANCHOR_METRICS,
      guiYuanRate: NO_BUILD_GUIYUAN_RATE,
    });

    expect(violations.map((v) => v.bound)).toEqual(['guiYuanRate.min']);
    expect(violations[0]).toMatchObject({
      metric: 'guiYuanRate',
      bound: 'guiYuanRate.min',
      boundValue: GUARDRAIL_GUIYUAN_MIN,
      actual: NO_BUILD_GUIYUAN_RATE,
    });
  });

  it('先手胜率与平均回合数越界时各自报出对应的界', () => {
    expect(
      checkGuardrailBand({ ...ANCHOR_METRICS, p1WinRate: IN_BAND_P1_WIN_RATE - 0.2 }).map(
        (v) => v.bound,
      ),
    ).toEqual(['p1WinRate.min']);
    expect(
      checkGuardrailBand({ ...ANCHOR_METRICS, avgRounds: IN_BAND_AVG_ROUNDS + 20 }).map(
        (v) => v.bound,
      ),
    ).toEqual(['avgRounds.max']);
  });
});
