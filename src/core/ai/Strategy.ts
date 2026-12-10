/**
 * 归元弈 (Guiyuan) - 策略构造器与预设策略集
 * 纯 TS 规范，零外部运行时依赖
 */

import { ActionPayload, ActionType, GameState, TianGanInfo } from '../types/domain.js';
import { getAvailableActions, RuleSwitches } from '../logic/ActionCandidates.js';
import { ActionResolver } from '../logic/ActionResolver.js';
import { ScoreCalculator, PointsConfig, POINTS_CONFIG } from '../logic/ScoreCalculator.js';
import { ActionEvaluator, DEFAULT_STRATEGY_WEIGHTS } from './ActionEvaluator.js';
import { ActionScore, DecisionStrategy, StrategyWeights } from './types.js';

/**
 * 平衡策略权重 (对齐 GDD：归一 > 攻击)
 *
 * `hpDamage` = 每打掉 1 点血的价值。阴 = 0 必扣血后，空阴目标不再被当成落空，
 * 攻击机会增加，沿用 600 会让 500 局平衡自对弈变成归元 16.2% / 血胜 83.8%。
 * 2026-12-10 重新实测（500 局、`baseSeed` 10000）后取 380，并把连动收益从 120
 * 调至 60：归元 50.6% / 血胜 49.4% / 先手胜率 45.6%。2000 局复测为归元 51.1% /
 * 血胜 48.9% / 先手胜率 45.6% / 平均 14.665 回合。
 */
export const BALANCED_WEIGHTS: StrategyWeights = {
  reachGuiYi: 240,
  lightVoid: 100,
  reachKangJi: 50,
  guiyuanProgress: 140,
  burstExtraTurn: 60,
  breakOpponentGuiYi: 100,
  hpDamage: 380,
  suppressNode: 30,
  scoreDeltaWeight: 0.8,
  winReward: 10000,
  baseActionBias: {},
};

/**
 * 归元冲刺策略权重 (偏归元冲刺，全力点亮与达成归一)
 */
export const RUSH_GUIYUAN_WEIGHTS: StrategyWeights = {
  reachGuiYi: 280,
  lightVoid: 120,
  reachKangJi: 70,
  guiyuanProgress: 180,
  burstExtraTurn: 110,
  breakOpponentGuiYi: 25,
  hpDamage: 500,
  suppressNode: 10,
  scoreDeltaWeight: 0.8,
  winReward: 12000,
  baseActionBias: {},
};

/**
 * 激进压制策略权重 (偏压制克破，优先破坏敌方归一与打进血量)
 */
export const AGGRESSIVE_WEIGHTS: StrategyWeights = {
  reachGuiYi: 40,
  lightVoid: 25,
  reachKangJi: 20,
  guiyuanProgress: 20,
  burstExtraTurn: 80,
  breakOpponentGuiYi: 220,
  hpDamage: 1600,
  suppressNode: 90,
  scoreDeltaWeight: 0.8,
  winReward: 10000,
  baseActionBias: {},
};

/**
 * 保守防御策略权重 (偏防御自保，稳健建设，稳固阵地)
 */
export const DEFENSIVE_WEIGHTS: StrategyWeights = {
  reachGuiYi: 110,
  lightVoid: 70,
  reachKangJi: 40,
  guiyuanProgress: 40,
  burstExtraTurn: 40,
  breakOpponentGuiYi: 50,
  hpDamage: 500,
  suppressNode: 20,
  scoreDeltaWeight: 0.8,
  winReward: 10000,
  baseActionBias: {},
};

/**
 * 纯推进策略权重 (Ticket 06)：只最大化自身点亮/归一进度，完全关闭压制轴与计分轴。
 * 压制类权重全部为 0、scoreDeltaWeight 为 0，确保计分不会把跨轴价值泄漏进决策。
 */
export const PURE_RUSH_WEIGHTS: StrategyWeights = {
  reachGuiYi: 300,
  lightVoid: 120,
  reachKangJi: 60,
  guiyuanProgress: 200,
  burstExtraTurn: 120,
  breakOpponentGuiYi: 0,
  hpDamage: 0,
  suppressNode: 0,
  scoreDeltaWeight: 0,
  winReward: 10000,
  baseActionBias: {},
};

/**
 * 纯压制策略权重 (Ticket 06)：只最大化对对手的削弱，完全关闭自身建设轴与计分轴。
 * 建设类权重全部为 0、scoreDeltaWeight 为 0，确保计分不会把跨轴价值泄漏进决策。
 */
export const PURE_SUPPRESS_WEIGHTS: StrategyWeights = {
  reachGuiYi: 0,
  lightVoid: 0,
  reachKangJi: 0,
  guiyuanProgress: 0,
  burstExtraTurn: 0,
  breakOpponentGuiYi: 300,
  hpDamage: 2000,
  suppressNode: 100,
  scoreDeltaWeight: 0,
  winReward: 0,
  baseActionBias: {},
};

/**
 * 剥离计分策略权重 (Ticket 06)：保留平衡策略的盘面偏好，但把计分轴权重归零，
 * 使动作估值只按盘面判优、完全不读取规则得分（scoreDelta）。
 */
export const SCORE_STRIPPED_WEIGHTS: StrategyWeights = {
  ...BALANCED_WEIGHTS,
  scoreDeltaWeight: 0,
};

export interface StrategyOptions {
  readonly evaluator?: ActionEvaluator;
  readonly tieBreaker?: (candidates: ActionScore[]) => ActionPayload;
  /** 通用规则开关；默认恒等，不传即全部关闭 */
  readonly rules?: RuleSwitches;
}

/**
 * 工厂函数：基于指定权重生成策略决策函数
 */
export function createStrategy(
  weights?: Partial<StrategyWeights>,
  options: StrategyOptions = {},
): DecisionStrategy {
  const mergedWeights: StrategyWeights = {
    ...DEFAULT_STRATEGY_WEIGHTS,
    ...weights,
  };
  const evaluator = options.evaluator ?? new ActionEvaluator();

  return (
    state: GameState,
    tianGan: TianGanInfo,
    availableActions?: ActionPayload[],
  ): ActionPayload => {
    const actions =
      availableActions && availableActions.length > 0
        ? availableActions
        : getAvailableActions(state, tianGan);

    if (actions.length === 0) {
      // 兜底心跳
      return {
        actionType: ActionType.AUTO,
        player: state.currentPlayer,
        element: tianGan.element,
        polarity: tianGan.polarity,
      };
    }

    if (actions.length === 1) {
      return actions[0];
    }

    const scored = evaluator.evaluateAll(state, tianGan, actions, mergedWeights, options.rules);

    // 稳定排序：得分高者排在前
    scored.sort((a, b) => b.score - a.score);

    if (options.tieBreaker) {
      const bestScore = scored[0].score;
      const topCandidates = scored.filter((s) => s.score === bestScore);
      if (topCandidates.length > 1) {
        return options.tieBreaker(topCandidates);
      }
    }

    return scored[0].action;
  };
}

/**
 * 把同一份计分配置同时绑定到 AI 动作估值器与动作解析器。
 * 这是「计分是 AI 决策输入」这一角色的唯一保证：
 * 若只把配置交给 HeadlessMatch 的解析器，AI 估值器仍读默认 POINTS_CONFIG，
 * 换一套计分数值后 AI 行为会逐字节不变。
 * 默认（POINTS_CONFIG）下与 createStrategy(weights) 等价。
 */
export function createScoreBoundStrategy(
  weights: StrategyWeights,
  config: PointsConfig,
  rules?: RuleSwitches,
): DecisionStrategy {
  return createStrategy(weights, {
    evaluator: new ActionEvaluator(new ActionResolver(new ScoreCalculator(config))),
    rules,
  });
}

/** 预设策略：平衡策略 (对齐 GDD) */
export const balancedStrategy: DecisionStrategy = createStrategy(BALANCED_WEIGHTS);

/** 预设策略：归元冲刺 */
export const rushGuiyuanStrategy: DecisionStrategy = createStrategy(RUSH_GUIYUAN_WEIGHTS);

/** 预设策略：激进压制 */
export const aggressiveStrategy: DecisionStrategy = createStrategy(AGGRESSIVE_WEIGHTS);

/** 预设策略：保守自保 */
export const defensiveStrategy: DecisionStrategy = createStrategy(DEFENSIVE_WEIGHTS);

/** 预设策略：纯推进（只最大化自身点亮/归一进度，压制轴与计分轴归零） */
export const pureRushStrategy: DecisionStrategy = createScoreBoundStrategy(
  PURE_RUSH_WEIGHTS,
  POINTS_CONFIG,
);

/** 预设策略：纯压制（只最大化对对手的削弱，建设轴与计分轴归零） */
export const pureSuppressStrategy: DecisionStrategy = createScoreBoundStrategy(
  PURE_SUPPRESS_WEIGHTS,
  POINTS_CONFIG,
);

/** 预设策略：剥离计分（盘面偏好同平衡策略，计分轴权重归零，只按盘面判优） */
export const scoreStrippedStrategy: DecisionStrategy = createScoreBoundStrategy(
  SCORE_STRIPPED_WEIGHTS,
  POINTS_CONFIG,
);
