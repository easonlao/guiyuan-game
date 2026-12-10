/**
 * AI 估值器与双级爆发的对账（血量版，真实行为断言）
 *
 * 接缝：`ActionEvaluator.evaluate(...)` 的 `breakdown`——本文件全部用真实调用取证。
 *
 * 估值器读的是**动作前后的盘面差分**（`src/core/ai/ActionEvaluator.ts`），不是解析器内部那两次
 * `±1`。所以「一次跳跃两级」在估值器里表现为三类：
 *
 *   - 形状类（逐侧 / 逐节点判定，跳两级也只记**一次**）：达成归一、点亮虚空、达成加持、
 *     达成亢极、破坏对方归一；
 *   - 差分类（随级数缩放）：普通降级压制 `suppressNode`，两级就是 **2×**；
 *   - 每动作类（每动作记一次）：`burstExtraTurn`，以及打进血量 `hpScore`——强破两下各自结算，
 *     打中几下就记几滴血。
 *
 * 断言手法：把除被测信号外的权重全部清零（`signalOnly`），`breakdown` 的对应字段就直接等于
 * 「该信号命中几次」，于是「只记一次」写成 `toBe(1)`、「按级缩放」写成 `toBe(2)`，不必从一串
 * 加权和里反推。
 *
 * 血量版的变化：「道损修复」「致道损」两项随道损档取消，攻击的价值改由 `hpScore` 承担
 * （被阴侧挡下的一下记 0 血）。
 */
import { describe, expect, it } from 'vitest';
import { ActionEvaluator, DEFAULT_STRATEGY_WEIGHTS } from '../../src/core/ai/ActionEvaluator.js';
import type { StrategyWeights } from '../../src/core/ai/types.js';
import { ActionType, Polarity, TIAN_GAN_LIST, WuXing } from '../../src/core/types/index.js';
import { gameStateWith } from '../../tools/BoardFixture.js';

const evaluator = new ActionEvaluator();
/** 甲木（阳）。爆发的作用侧由解析器逐次决定，与抽到的天干极性无关，这里只用于凑齐调用签名。 */
const jiaWoodYang = TIAN_GAN_LIST[0];
const W = DEFAULT_STRATEGY_WEIGHTS;

/** 全零权重：让 breakdown 的每一项只由显式打开的那个信号贡献。 */
const SIGNAL_OFF: StrategyWeights = {
  hpDamage: 0,
  reachGuiYi: 0,
  lightVoid: 0,
  reachKangJi: 0,
  guiyuanProgress: 0,
  breakOpponentGuiYi: 0,
  suppressNode: 0,
  burstExtraTurn: 0,
  scoreDeltaWeight: 0,
  winReward: 0,
  baseActionBias: {},
};

/** 只打开一个信号：字段值 = 该信号命中次数 × weight。 */
function signalOnly(overrides: Partial<StrategyWeights>): StrategyWeights {
  return { ...SIGNAL_OFF, ...overrides };
}

/** 强化：源节点木归一，消耗阴侧，两次 `+1` 都落在相生节点火（己方盘面）。 */
const burst = {
  actionType: ActionType.BURST,
  player: 'P1' as const,
  sourceElement: WuXing.WOOD,
  consumePolarity: Polarity.YIN,
};

/** 强破：源节点木归一，消耗阳侧，两次攻击都落在相克节点土（对手盘面）。 */
const burstAtk = {
  actionType: ActionType.BURST_ATK,
  player: 'P1' as const,
  sourceElement: WuXing.WOOD,
  consumePolarity: Polarity.YANG,
};

/** `unityScore` / `suppressionScore` 在只打开一个信号时的取值。 */
function probedScore(
  state: ReturnType<typeof gameStateWith>,
  action: typeof burst | typeof burstAtk,
  overrides: Partial<StrategyWeights>,
  field: 'unityScore' | 'suppressionScore' | 'hpScore',
): number {
  return evaluator.evaluate(state, jiaWoodYang, action, signalOnly(overrides)).breakdown[field];
}

describe('AI 估值器对账：形状类信号——一次跳跃两级只记一次', () => {
  it('达成归一：目标 (0,1) 一跳到 (2,1)，归一只记一次', () => {
    // 源节点取 (2,1)：消耗阴侧后仍是 (1,1)，不产生「失去归一」的干扰项。
    const state = gameStateWith({
      P1: { [WuXing.WOOD]: { yin: 2, yang: 1 }, [WuXing.FIRE]: { yin: 0, yang: 1 } },
    });

    expect(probedScore(state, burst, { reachGuiYi: 1 }, 'unityScore')).toBe(1);

    // 加权口径逐项展开：达成归一 1 次、点亮虚空 1 次、达成加持 1 次（阴侧 0 → 2 一次跳两级）、
    // 归一节点 1 → 2 的里程碑，以及稳态项 nextGuiYiCount × guiyuanProgress × 0.2。
    const weighted = evaluator.evaluate(state, jiaWoodYang, burst);
    expect(weighted.breakdown.unityScore).toBe(
      W.reachGuiYi +
        W.lightVoid +
        W.reachKangJi * 0.5 +
        W.guiyuanProgress +
        2 * W.guiyuanProgress * 0.2,
    );
  });

  it('点亮虚空：目标 (0,0) 一跳到 (2,0)，只记一次（不是两级两次）', () => {
    const state = gameStateWith({
      P1: { [WuXing.WOOD]: { yin: 1, yang: 1 }, [WuXing.FIRE]: { yin: 0, yang: 0 } },
    });

    // 阴侧 0 → 2：按级缩放这里会是 2。
    expect(probedScore(state, burst, { lightVoid: 1 }, 'unityScore')).toBe(1);
  });

  it('达成加持：目标 (0,0) 一跳到 (2,0)，1→2 半档只记一次', () => {
    const state = gameStateWith({
      P1: { [WuXing.WOOD]: { yin: 1, yang: 1 }, [WuXing.FIRE]: { yin: 0, yang: 0 } },
    });

    // 阴侧 0 → 2 一次跨过 1→2；`reachKangJi: 2` 下每命中一次记 1。
    expect(probedScore(state, burst, { reachKangJi: 2 }, 'unityScore')).toBe(1);
  });

  it('点亮虚空 + 达成加持：目标 (0,0) 一跳到 (2,0) 的加权口径只含各一项', () => {
    const state = gameStateWith({
      P1: { [WuXing.WOOD]: { yin: 1, yang: 1 }, [WuXing.FIRE]: { yin: 0, yang: 0 } },
    });

    // 源节点木 (1,1) 被消耗掉归一：-0.5 × reachGuiYi。
    const weighted = evaluator.evaluate(state, jiaWoodYang, burst);
    expect(weighted.breakdown.unityScore).toBe(
      -(W.reachGuiYi * 0.5) + W.lightVoid + W.reachKangJi * 0.5,
    );
    expect(weighted.breakdown.hpScore).toBe(0);
    expect(weighted.breakdown.suppressionScore).toBe(0);
  });

  it('达成亢极：目标 (1,1) 一跳到 (2,2)，两侧加持 + 亢极各记一次', () => {
    const state = gameStateWith({
      P1: { [WuXing.WOOD]: { yin: 1, yang: 1 }, [WuXing.FIRE]: { yin: 1, yang: 1 } },
    });

    // 3 = 阴侧加持 1 + 阳侧加持 1 + 节点达成亢极 1；按级或按侧重复计数都会偏离 3。
    expect(probedScore(state, burst, { reachKangJi: 2 }, 'unityScore')).toBe(3);
  });

  it('破坏对方归一：对手 (1,1) 被强破压到 (0,1)，破归一只记一次，同时打进 1 滴血', () => {
    // 源节点取 (1,2)：消耗阳侧后仍是 (1,1)，己方盘面不产生干扰项。
    // 第一下被阴侧挡下（阴 1 → 0），第二下阴侧已空、打中本体。
    const state = gameStateWith({
      P1: { [WuXing.WOOD]: { yin: 1, yang: 2 } },
      P2: { [WuXing.EARTH]: { yin: 1, yang: 1 } },
    });

    expect(probedScore(state, burstAtk, { breakOpponentGuiYi: 1 }, 'suppressionScore')).toBe(1);
    expect(probedScore(state, burstAtk, { hpDamage: 1 }, 'hpScore')).toBe(1);

    // 加权口径：破归一 1 次 + 压制 1 级（阴 1 → 0），血量价值单独记在 hpScore。
    const weighted = evaluator.evaluate(state, jiaWoodYang, burstAtk);
    expect(weighted.breakdown.suppressionScore).toBe(W.breakOpponentGuiYi + W.suppressNode);
    expect(weighted.breakdown.hpScore).toBe(W.hpDamage);
  });
});

describe('AI 估值器对账：差分类信号——随级数缩放', () => {
  it('suppressNode：对手 (2,1) 被强破压到 (0,1)，记 2×，不掉血', () => {
    const state = gameStateWith({
      P1: { [WuXing.WOOD]: { yin: 1, yang: 1 } },
      P2: { [WuXing.EARTH]: { yin: 2, yang: 1 } },
    });

    // 阴侧 2 → 1 → 0：diff = 2，故 suppressNode 记两次。
    expect(probedScore(state, burstAtk, { suppressNode: 1 }, 'suppressionScore')).toBe(2);
    // 同一次动作里破归一是形状类，仍然只记一次——两者在同一字段里并存。
    expect(probedScore(state, burstAtk, { breakOpponentGuiYi: 1 }, 'suppressionScore')).toBe(1);
    // 两下都被阴侧挡下：一滴血都没打进去。
    expect(probedScore(state, burstAtk, { hpDamage: 1 }, 'hpScore')).toBe(0);

    const weighted = evaluator.evaluate(state, jiaWoodYang, burstAtk);
    expect(weighted.breakdown.suppressionScore).toBe(W.breakOpponentGuiYi + 2 * W.suppressNode);
    expect(weighted.breakdown.hpScore).toBe(0);
  });

  it('压制两级但停在挡下：差分类仍记 2×，打进血量记 0', () => {
    // 与上一例同形，但目标从 (2,2) 起压：两下都被挡，(2,2) → (0,2)。
    // 证明 2× 来自级数本身，而不是「打中了」才触发。
    const state = gameStateWith({
      P1: { [WuXing.WOOD]: { yin: 1, yang: 1 } },
      P2: { [WuXing.EARTH]: { yin: 2, yang: 2 } },
    });

    expect(probedScore(state, burstAtk, { suppressNode: 1 }, 'suppressionScore')).toBe(2);
    expect(probedScore(state, burstAtk, { hpDamage: 1 }, 'hpScore')).toBe(0);
  });
});

describe('AI 估值器对账：每动作信号', () => {
  it('burstExtraTurn：爆发与强破各记一次，非爆发动作不记', () => {
    const active = gameStateWith({ P1: { [WuXing.WOOD]: { yin: 1, yang: 1 } } });
    const withTarget = gameStateWith({
      P1: { [WuXing.WOOD]: { yin: 1, yang: 1 }, [WuXing.FIRE]: { yin: 0, yang: 0 } },
    });
    const withOpponentTarget = gameStateWith({
      P1: { [WuXing.WOOD]: { yin: 1, yang: 1 } },
      P2: { [WuXing.EARTH]: { yin: 1, yang: 1 } },
    });
    const auto = {
      actionType: ActionType.AUTO,
      player: 'P1' as const,
      element: WuXing.WOOD,
      polarity: Polarity.YIN,
    };

    const one = signalOnly({ burstExtraTurn: 1 });
    expect(evaluator.evaluate(withTarget, jiaWoodYang, burst, one).breakdown.burstScore).toBe(1);
    expect(
      evaluator.evaluate(withOpponentTarget, jiaWoodYang, burstAtk, one).breakdown.burstScore,
    ).toBe(1);
    expect(evaluator.evaluate(active, jiaWoodYang, auto, one).breakdown.burstScore).toBe(0);

    // 加权口径 = 一次 burstExtraTurn。
    expect(evaluator.evaluate(withTarget, jiaWoodYang, burst).breakdown.burstScore).toBe(
      W.burstExtraTurn,
    );
  });

  it('hpScore：强破打中几下就记几滴血，挡下的一下记 0', () => {
    // 对手土 (0,1)：阴侧为空，两下都打中。
    const unshielded = gameStateWith({
      P1: { [WuXing.WOOD]: { yin: 1, yang: 1 } },
      P2: { [WuXing.EARTH]: { yin: 0, yang: 1 } },
    });
    expect(probedScore(unshielded, burstAtk, { hpDamage: 1 }, 'hpScore')).toBe(2);
    expect(evaluator.evaluate(unshielded, jiaWoodYang, burstAtk).breakdown.hpScore).toBe(
      2 * W.hpDamage,
    );

    // 对手土 (1,1)：第一下被挡，第二下打中。
    const shieldedOnce = gameStateWith({
      P1: { [WuXing.WOOD]: { yin: 1, yang: 2 } },
      P2: { [WuXing.EARTH]: { yin: 1, yang: 1 } },
    });
    expect(probedScore(shieldedOnce, burstAtk, { hpDamage: 1 }, 'hpScore')).toBe(1);

    // 对手土 (2,1)：两下都被挡。
    const shieldedTwice = gameStateWith({
      P1: { [WuXing.WOOD]: { yin: 1, yang: 1 } },
      P2: { [WuXing.EARTH]: { yin: 2, yang: 1 } },
    });
    expect(probedScore(shieldedTwice, burstAtk, { hpDamage: 1 }, 'hpScore')).toBe(0);
  });
});

describe('AI 估值器对账：已知差异——净零爆发在差分模型下不可见（记录，不修）', () => {
  /**
   * 断言的是「估值器看不到盘面变化」这件事本身，而不是「这样合理」。
   * 本节只负责把它钉住、不让它悄悄漂移。
   */
  const perSideSignals = [
    { name: 'reachGuiYi', probe: { reachGuiYi: 1 } },
    { name: 'lightVoid', probe: { lightVoid: 1 } },
    { name: 'reachKangJi', probe: { reachKangJi: 2 } },
    { name: 'breakOpponentGuiYi', probe: { breakOpponentGuiYi: 1 } },
    { name: 'hpDamage', probe: { hpDamage: 1 } },
    { name: 'suppressNode', probe: { suppressNode: 1 } },
  ] as const;

  it('强化目标 (2,2)：逐侧信号全为 0，仍然记一次连动', () => {
    // 源节点 (2,1) 消耗阴侧后仍是 (1,1)，把「源节点被消耗」的干扰项也排除掉。
    const state = gameStateWith({
      P1: { [WuXing.WOOD]: { yin: 2, yang: 1 }, [WuXing.FIRE]: { yin: 2, yang: 2 } },
    });

    const hits: Record<string, number> = {};
    for (const { name, probe } of perSideSignals) {
      const score = evaluator.evaluate(state, jiaWoodYang, burst, signalOnly(probe));
      hits[name] =
        score.breakdown.hpScore + score.breakdown.unityScore + score.breakdown.suppressionScore;
    }
    expect(hits).toEqual({
      reachGuiYi: 0,
      lightVoid: 0,
      reachKangJi: 0,
      breakOpponentGuiYi: 0,
      hpDamage: 0,
      suppressNode: 0,
    });

    // 实际观察到的 breakdown：唯一的非零盘面项是稳态项 nextGuiYiCount(2) × 0.2 × guiyuanProgress。
    const weighted = evaluator.evaluate(state, jiaWoodYang, burst);
    expect(weighted.breakdown.hpScore).toBe(0);
    expect(weighted.breakdown.unityScore).toBe(2 * W.guiyuanProgress * 0.2);
    expect(weighted.breakdown.suppressionScore).toBe(0);
    expect(weighted.breakdown.burstScore).toBe(W.burstExtraTurn);
  });

  it('强破目标 (0,0)：结算只看阴侧，两下都扣血；盘面差分仍为零、只有 hpDamage 记 2', () => {
    // 源节点 (1,2) 消耗阳侧后仍是 (1,1)；对手目标双侧为空，命中判定只看阴侧：
    // 阴 = 0 两下都打中，对手 -2 血；盘面完全不变（净零），逐侧信号全为 0。
    const state = gameStateWith({
      P1: { [WuXing.WOOD]: { yin: 1, yang: 2 } },
      P2: { [WuXing.EARTH]: { yin: 0, yang: 0 } },
    });

    const hits: Record<string, number> = {};
    for (const { name, probe } of perSideSignals) {
      const score = evaluator.evaluate(state, jiaWoodYang, burstAtk, signalOnly(probe));
      hits[name] =
        score.breakdown.hpScore + score.breakdown.unityScore + score.breakdown.suppressionScore;
    }
    // 只有 hpDamage 通过 signalOnly 记到 2（两次各扣 1 血）；其余逐侧信号全为 0。
    expect(hits).toEqual({
      reachGuiYi: 0,
      lightVoid: 0,
      reachKangJi: 0,
      breakOpponentGuiYi: 0,
      hpDamage: 2,
      suppressNode: 0,
    });

    const weighted = evaluator.evaluate(state, jiaWoodYang, burstAtk);
    expect(weighted.breakdown.hpScore).toBe(2 * W.hpDamage);
    expect(weighted.breakdown.unityScore).toBe(1 * W.guiyuanProgress * 0.2);
    expect(weighted.breakdown.suppressionScore).toBe(0);
    expect(weighted.breakdown.burstScore).toBe(W.burstExtraTurn);
  });
});
