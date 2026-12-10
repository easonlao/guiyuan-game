/**
 * 归元弈 (Guiyuan) - 合法动作候选生成器 (ActionCandidates)
 * 纯函数核心逻辑：根据当前 GameState 与抽取的 TianGanInfo 生成所有合法动作选项
 * 遵循 GDD 与 GLOSSARY 规范
 */

import {
  ActionPayload,
  ActionType,
  GameState,
  NodeData,
  Polarity,
  TianGanInfo,
  getOppositePolarity,
  GENERATION_CYCLE,
  OVERCOMING_CYCLE,
} from '../types/domain.js';
import { isNodeGuiYi, isNodeKangJi } from './State.js';

/**
 * 获取加法（相生）候选目标极性
 * 遵循阴干优先规则：
 * 若阴侧未满（< 2），优先强化阴侧；若阴侧已满（= 2）且阳侧未满（< 2），强化阳侧；均满则无有效目标。
 */
export function getPlusTargetPolarity(node: NodeData): Polarity | null {
  if (node.yin < 2) {
    return Polarity.YIN;
  }
  if (node.yang < 2) {
    return Polarity.YANG;
  }
  return null;
}

/**
 * 获取减法（相克）候选的目标侧 —— 「阴挡刀」规则（血量版裁决：命中判定只看阴侧）：
 * 对手该节点阴侧 ≥ 1 时，攻击落在阴侧（被挡下，阴侧 -1、不掉血）；
 * 阴侧 = 0 时落在阳侧（对手掉 1 血）。
 * 双侧都为 0 时没有会变盘面的槽位，返回 null——注意这只影响候选门槛与落点解析：
 * 结算（`ActionResolver.applyStrikes`）只看阴侧，阴 = 0 时照样扣血（含双侧全空）。
 */
export function getMinusTargetPolarity(node: NodeData): Polarity | null {
  if (node.yin >= 1) {
    return Polarity.YIN;
  }
  if (node.yang > 0) {
    return Polarity.YANG;
  }
  return null;
}

export interface ActionCandidatesOptions {
  readonly isExtraTurn?: boolean;
}

/**
 * 通用规则开关。默认恒等：所有字段缺省即为关闭，行为与未引入开关前逐字节一致。
 * 本类型是「规则开关」的唯一入口，禁止新增第三处开关接缝。
 */
export interface RuleSwitches {
  /**
   * 关闭计分轴（board-only）：AI 动作估值忽略规则得分（scoreDelta），只按盘面判优。
   * 该开关由 ActionEvaluator 读取；不改变动作合法性、状态转移或终局结算。默认 false。
   */
  readonly isBoardOnly?: boolean;
}

/**
 * 生成当前玩家面对抽取的天干时所有合法的行动候选
 * @param state 当前游戏全局状态
 * @param tianGan 当前抽取的天干
 * @param options 候选动作选项 (如连动限制)
 * @returns 合法动作列表
 */
export function getAvailableActions(
  state: GameState,
  tianGan: TianGanInfo,
  options?: ActionCandidatesOptions,
): ActionPayload[] {
  if (state.isGameOver) {
    return [];
  }

  const playerId = state.currentPlayer;
  const opponentId = playerId === 'P1' ? 'P2' : 'P1';
  const playerBoard = state.players[playerId].board;
  const opponentBoard = state.players[opponentId].board;

  const stemElement = tianGan.element;
  const stemPolarity = tianGan.polarity;
  const stemNode = playerBoard[stemElement];
  const stemLevel = stemNode[stemPolarity];

  // 1. 低位态：若对应节点侧处于虚空 (0)，必须且只能执行自动吸纳 (AUTO)
  if (stemLevel <= 0) {
    return [
      {
        actionType: ActionType.AUTO,
        player: playerId,
        element: stemElement,
        polarity: stemPolarity,
      },
    ];
  }

  // 2. 极位态：若节点已达成“亢极”(2, 2)，天道满溢则亏，无法选择其他动作，强制触发“亢极散气”
  if (isNodeKangJi(stemNode)) {
    return [
      {
        actionType: ActionType.DISSIPATE,
        player: playerId,
        element: stemElement,
        polarity: stemPolarity,
      },
    ];
  }

  const actions: ActionPayload[] = [];

  // 3. 中位态：当对应节点侧已点亮 (1) 或加持 (2) 时，玩家享有完整自主决策权
  if (stemLevel >= 1) {
    // 2.1 调息 (CONVERT): 仅当对侧处于低位态 (== 0) 时转到同一元素的另一极性
    const oppositePolarity = getOppositePolarity(stemPolarity);
    if (stemNode[oppositePolarity] <= 0) {
      actions.push({
        actionType: ActionType.CONVERT,
        player: playerId,
        element: stemElement,
        polarity: oppositePolarity,
      });
    }

    // 2.2 若为阳天干，且相克目标有可攻击的一侧（阴侧护体或阳侧本体），支持相克破 (ATK)。
    // 目标双侧都为 0 时不生成候选（见 getMinusTargetPolarity）——防止开局满盘空节点被刷伤害；
    // 强破 (BURST_ATK) 门槛只看源节点归一，不受目标状态限制，见下方 3.2。
    if (stemPolarity === Polarity.YANG) {
      const keEl = OVERCOMING_CYCLE[stemElement];
      const targetPolarity = getMinusTargetPolarity(opponentBoard[keEl]);
      if (targetPolarity !== null) {
        actions.push({
          actionType: ActionType.ATK,
          player: playerId,
          sourceElement: stemElement,
          polarity: targetPolarity,
        });
      }
    }

    // 2.3 若为阴天干，且目标相生节点未达上限，支持相生化 (TRANS)
    if (stemPolarity === Polarity.YIN) {
      const shengEl = GENERATION_CYCLE[stemElement];
      const targetPolarity = getPlusTargetPolarity(playerBoard[shengEl]);
      if (targetPolarity !== null) {
        actions.push({
          actionType: ActionType.TRANS,
          player: playerId,
          sourceElement: stemElement,
          polarity: targetPolarity,
        });
      }
    }
  }

  // 3. 爆发动作：规则 A（爆发严格绑定当前天干归一）
  // 仅当当前抽取的天干所属节点已经达成归一（阴阳两侧均 >= 1）时，才允许基于该天干节点发起强化 (BURST) 或强破 (BURST_ATK)
  // 连动限制：若当前处于 extraTurn，过滤掉 BURST/BURST_ATK，确保一次大回合内禁止二次爆发
  if (!options?.isExtraTurn && isNodeGuiYi(stemNode)) {
    // 3.1 强化 (BURST): 消耗阴侧，强化相生节点。
    // 门槛只看源节点归一：相生目标即使已是 (2, 2) 亢极也仍可发动（满溢则亏），
    // 目标侧在解析时逐次决定，候选不再预先钉死 polarity。
    actions.push({
      actionType: ActionType.BURST,
      player: playerId,
      sourceElement: stemElement,
      consumePolarity: Polarity.YIN,
    });

    // 3.2 强破 (BURST_ATK): 消耗阳侧，对同一目标连打 2 次。
    // 门槛只看源节点归一：目标状态不参与（阴 = 0 直接扣血，含双侧全空），
    // 目标侧在解析时逐次决定，候选不预先钉死 polarity。
    actions.push({
      actionType: ActionType.BURST_ATK,
      player: playerId,
      sourceElement: stemElement,
      consumePolarity: Polarity.YANG,
    });
  }

  // 兜底：中位态下若所有合法行动（调息、化、破、爆发）皆不可行，生成消散过牌 (PASS) 动作
  if (actions.length === 0) {
    actions.push({
      actionType: ActionType.PASS,
      player: playerId,
      element: stemElement,
      polarity: stemPolarity,
    });
  }

  return actions;
}
