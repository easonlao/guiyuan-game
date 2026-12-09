/**
 * 归元弈 (Guiyuan) - 动作启发式估值表 (ScoreCalculator)
 *
 * 2026-12 起游戏**取消分数系统**：这里算出的数不再是游戏分数，不进 `GameState`、不参与胜负。
 * 它只剩一个用途——给 AI 动作估值器 (`ActionEvaluator`) 提供「行为分 + 状态分」这一路启发式，
 * 与盘面权重相加后决定电脑对手选哪一招。胜负只由血量与归元决定（见 `ActionResolver`）。
 *
 * 道损档 (-1) 已取消，原「修复道损 / 致道损 / 终局道损惩罚」三项永远为 0，已删除。
 * 文件名与类名沿用历史，避免为改名牵动大量引用。
 */

import { ActionType, NodeLevel, Polarity } from '../types/domain.js';

export interface ActionPointsConfig {
  readonly AUTO: number;
  readonly CONVERT: number;
  readonly TRANS: number;
  readonly ATK: number;
  readonly BURST: number;
  readonly BURST_ATK: number;
}

export interface StateChangePointsConfig {
  readonly LIGHT_UP: number;
  readonly BLESSING: number;
  readonly BREAK_LIGHT: { readonly yang: number; readonly yin: number };
  readonly WEAKEN: number;
}

/**
 * 攻击进度定价：攻击状态分乘以 `floor + span × (行动前对手盘面归一节点数 / 5)`。
 * 未配置时恒等（factor = 1），供测试与对照配置使用。
 */
export interface AttackProgressScale {
  readonly floor: number;
  readonly span: number;
}

export interface PointsConfig {
  readonly ACTION: ActionPointsConfig;
  readonly STATE_CHANGE: StateChangePointsConfig;
  readonly GUI_YI_MILESTONE?: number;
  /** 攻击进度定价；缺省不配置（恒等）。见 `AttackProgressScale`。 */
  readonly ATTACK_PROGRESS_SCALE?: AttackProgressScale;
}

/** 节点归一里程碑常量 (+60) */
export const GUI_YI_MILESTONE = 60;

/**
 * AI 启发式估值配置表
 */
export const POINTS_CONFIG: PointsConfig = {
  // 【行为分】执行动作的基础分
  ACTION: {
    AUTO: 0,
    CONVERT: 50,
    // burst-plus-two 后【强化】单次作用两级并给连动，【化】成了唯一安全的单级相生建设路径。
    TRANS: 160,
    ATK: 40,
    BURST: 100,
    BURST_ATK: 80,
  },

  // 【状态分】节点状态变化的分值
  STATE_CHANGE: {
    // 己方建设提升
    LIGHT_UP: 100, // 0 -> 1 点亮虚空
    BLESSING: 200, // 1 -> 2 加持（归一）

    // 敌方状态破坏
    BREAK_LIGHT: { yang: 200, yin: 150 }, // 1 -> 0 破点亮
    WEAKEN: 200, // 2 -> 1 削弱加持
  },

  // 节点归一里程碑奖励
  GUI_YI_MILESTONE: 60,

  // 攻击进度定价：攻击状态分乘以 floor + span × (行动前对手归一节点数 / 5)。
  ATTACK_PROGRESS_SCALE: { floor: 0.3, span: 0.9 },
};

export class ScoreCalculator {
  static readonly GUI_YI_MILESTONE = 60;

  constructor(public readonly config: PointsConfig = POINTS_CONFIG) {}

  get guiYiMilestone(): number {
    return this.config.GUI_YI_MILESTONE ?? GUI_YI_MILESTONE;
  }

  /**
   * 计算节点归一里程碑奖励
   * @param count 达成归一的节点数量（增量）
   */
  calculateGuiYiMilestonePoints(count: number): number {
    return count * this.guiYiMilestone;
  }

  /**
   * 计算指定动作的行为基础分
   */
  calculateActionPoints(actionType: ActionType): number {
    // `ACTION` 只声明有基础分的动作；消散 (DISSIPATE) 与过牌 (PASS) 由规则
    // 强制计 0，不在配置内，查不到即回退 0。
    const actionPoints: Partial<Record<ActionType, number>> = this.config.ACTION;
    return actionPoints[actionType] ?? 0;
  }

  /**
   * 攻击进度定价系数。
   *
   * 以行动前对手盘面已归一节点数（0–5）线性插值：`floor + span × (count / 5)`。
   * 未配置 `ATTACK_PROGRESS_SCALE` 时返回恒等 1。调用方负责四舍五入与只作用于攻击状态分。
   */
  attackProgressScale(opponentGuiYiCount: number): number {
    const scale = this.config.ATTACK_PROGRESS_SCALE;
    if (!scale) {
      return 1;
    }
    return scale.floor + scale.span * (opponentGuiYiCount / 5);
  }

  /**
   * 根据节点等级跃迁与极性计算状态变化分
   * @param prevLevel 变化前等级
   * @param newLevel 变化后等级
   * @param polarity 极性 (YANG / YIN)
   * @param isAttack 是否为对敌方的攻击破坏
   */
  calculateTransitionPoints(
    prevLevel: NodeLevel,
    newLevel: NodeLevel,
    polarity: Polarity = Polarity.YANG,
    isAttack: boolean = false,
  ): number {
    if (prevLevel === newLevel) {
      return 0;
    }

    if (isAttack) {
      // 敌方状态破坏
      if (prevLevel === 1 && newLevel === 0) {
        return polarity === Polarity.YANG
          ? this.config.STATE_CHANGE.BREAK_LIGHT.yang
          : this.config.STATE_CHANGE.BREAK_LIGHT.yin;
      }
      if (prevLevel === 2 && newLevel === 1) {
        return this.config.STATE_CHANGE.WEAKEN;
      }
      return 0;
    }

    // 己方建设提升
    if (prevLevel === 0 && newLevel === 1) {
      return this.config.STATE_CHANGE.LIGHT_UP;
    }
    if (prevLevel === 1 && newLevel === 2) {
      return this.config.STATE_CHANGE.BLESSING;
    }

    return 0;
  }
}
