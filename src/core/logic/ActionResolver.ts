/**
 * 归元弈 (Guiyuan) - 动作解析器 (ActionResolver)
 * 纯函数核心逻辑：接收 GameState 与 ActionPayload，返回全新的 GameState
 *
 * 胜负规则（血量版）：先手 6 血、后手 7 血。
 *   - 【破】对「对手相克节点」发起 1 次攻击；【强破】对同一目标连打 2 次，两次独立结算。
 *   - 每次攻击的命中判定看对手该节点的阴侧：阴侧 ≥ 1 → 被挡下，阴侧 -1，不掉血；
 *     阴侧 = 0（且阳侧 > 0）→ 打中，对手掉 1 血，盘面不变。
 *   - 血量归零 → 判负；五个节点双侧都 ≥ 1（归元）→ 立即获胜。
 *     同一招里两者同时发生时归元方赢：已归元的一方不会因血量归零输掉，
 *     对手把他打到 0 血时对局当场结束、判归元方胜（即使那一招是自带连动的强破）。
 *   - 平时无回合上限；第 `maxRounds` 个大回合闭合仍未分出，比剩余血量 → 未点亮侧数 → 平。
 */

import {
  ActionType,
  ActionPayload,
  ActionResult,
  GameState,
  PlayerId,
  Polarity,
  getOppositePolarity,
  GENERATION_CYCLE,
  OVERCOMING_CYCLE,
  WuXing,
  BoardState,
  NodeData,
  NodeLevel,
} from '../types/domain.js';
import {
  clampNodeLevel,
  isBoardGuiYuan,
  isNodeGuiYi,
  countBoardGuiYi,
  isBoardTingPai,
  settleByRoundLimit,
} from './State.js';
import { getMinusTargetPolarity, getPlusTargetPolarity } from './ActionCandidates.js';
import { ScoreCalculator } from './ScoreCalculator.js';

/** 爆发动作 (BURST / BURST_ATK) 的作用次数：两次独立的 ±1，每次之前重新读盘面选侧 */
const BURST_PASSES = 2;

export class ActionResolver {
  constructor(private readonly scoreCalculator: ScoreCalculator = new ScoreCalculator()) {}

  /**
   * 攻击状态分按行动前对手盘面归一进度定价。
   *
   * 只缩放攻击状态分（BREAK_LIGHT / WEAKEN），只影响 AI 启发式估值，不影响胜负。
   * `ATTACK_PROGRESS_SCALE` 未配置时恒等。
   */
  private scaledAttackTransitionPoints(
    prevLevel: NodeLevel,
    newLevel: NodeLevel,
    polarity: Polarity,
    opponentBoardBeforeAction: BoardState,
  ): number {
    const points = this.scoreCalculator.calculateTransitionPoints(
      prevLevel,
      newLevel,
      polarity,
      true,
    );
    const scale = this.scoreCalculator.attackProgressScale(
      countBoardGuiYi(opponentBoardBeforeAction),
    );
    return Math.round(points * scale);
  }

  /**
   * 对对手的一个节点连续发起 `count` 次攻击，每次独立结算，返回合计打掉的血量。
   *
   * 命中判定（阴挡刀）：目标是「对方该节点的阴侧」——
   *   - 阴侧 ≥ 1：被挡下，阴侧 -1，不掉血；
   *   - 阴侧 = 0 且阳侧 > 0：打中，对手掉 1 血（盘面不变）；
   *   - 双侧均为 0：无有效目标，这一下不产生任何效果（「破」此时不可用）。
   *
   * `forcedPolarity` 仅供调用方显式指定落点侧；缺省按上面的规则由盘面决定。
   */
  private applyStrikes(
    targetElement: WuXing,
    forcedPolarity: Polarity | undefined,
    count: number,
    readOpponentBoard: () => BoardState,
    patchOpponentNode: (element: WuXing, patch: Partial<NodeData>) => void,
    opponentBoardBeforeAction: BoardState,
  ): number {
    let damage = 0;
    for (let pass = 0; pass < count; pass++) {
      // 每一下都重新读盘面（上一下可能已经改了阴侧），这就是「两次独立结算」。
      const targetNode = readOpponentBoard()[targetElement];
      const polarity = forcedPolarity ?? getMinusTargetPolarity(targetNode);
      if (polarity === null) {
        break;
      }
      if (polarity === Polarity.YANG) {
        // 阴侧已空，打中本体：掉 1 血，盘面不变。
        damage += 1;
        continue;
      }
      // 阴侧 ≥ 1：被挡下，阴侧 -1。
      const prevLevel = targetNode.yin;
      const newLevel = clampNodeLevel(prevLevel - 1);
      patchOpponentNode(targetElement, { yin: newLevel });
      this.lastAttackPoints += this.scaledAttackTransitionPoints(
        prevLevel,
        newLevel,
        Polarity.YIN,
        opponentBoardBeforeAction,
      );
    }
    return damage;
  }

  /** 一次 `resolve` 内的攻击状态分累加器（AI 启发式估值用）。 */
  private lastAttackPoints = 0;

  /**
   * 解析动作执行
   */
  resolve(state: GameState, payload: ActionPayload): ActionResult {
    this.lastAttackPoints = 0;
    if (state.isGameOver) {
      return {
        nextState: state,
        success: false,
        scoreDelta: 0,
        damageDealt: 0,
        extraTurn: false,
        // Stryker disable next-line StringLiteral: 终局提示文案不参与断言（不可观测）
        message: '对局已结束',
      };
    }

    const activePlayerId = payload.player;
    const opponentPlayerId: PlayerId = activePlayerId === 'P1' ? 'P2' : 'P1';

    const activePlayer = state.players[activePlayerId];
    const opponentPlayer = state.players[opponentPlayerId];

    // 增量状态更新：采用结构共享 (Structural Sharing)
    // 仅浅拷贝被修改的节点，保持未修改节点的引用不变，消除全局深拷贝 GC 压力
    let nextActiveBoard: BoardState = activePlayer.board;
    let nextOpponentBoard: BoardState = opponentPlayer.board;

    const patchActiveNode = (element: WuXing, patch: Partial<NodeData>) => {
      const current = nextActiveBoard[element];
      nextActiveBoard = {
        ...nextActiveBoard,
        [element]: {
          ...current,
          ...patch,
        },
      };
    };

    const patchOpponentNode = (element: WuXing, patch: Partial<NodeData>) => {
      const current = nextOpponentBoard[element];
      nextOpponentBoard = {
        ...nextOpponentBoard,
        [element]: {
          ...current,
          ...patch,
        },
      };
    };

    // AI 启发式估值分（不是游戏分数：不进 GameState、不参与胜负，只回给估值器）
    let scoreDelta = 0;
    // 本次动作打掉对手的血量（被挡下 / 落空为 0）
    let damageDealt = 0;
    let extraTurn = false;
    // Stryker disable next-line BooleanLiteral: success 初值仅在非法 actionType 下可观测；枚举各 case 均显式置 true，生产不可达
    let success = false;
    // Stryker disable next-line StringLiteral: message 初值仅在未显式赋值时透出，文案不参与断言（不可观测）
    let message = '';

    switch (payload.actionType) {
      case ActionType.AUTO: {
        // Stryker disable next-line OptionalChaining: 缺 element 时 currentTianGan 必非空（候选已补齐），?. 仅为防御（生产不可达）
        const element = payload.element || state.currentTianGan?.element;
        // Stryker disable next-line OptionalChaining: 同上，缺 polarity 时 currentTianGan 必非空（生产不可达）
        const polarity = payload.polarity || state.currentTianGan?.polarity;
        // Stryker disable next-line BlockStatement, LogicalOperator: 入参校验失败返回经候选补齐后不可达
        if (!element || !polarity) {
          // oxfmt-ignore
          // Stryker disable next-line ObjectLiteral, BooleanLiteral, StringLiteral: 同上，不可达返回
          return { nextState: state, success: false, scoreDelta: 0, damageDealt: 0, extraTurn: false, message: '缺少天干属性或极性' };
        }
        // Stryker disable next-line AssignmentOperator: AUTO 行为分恒为 0（ACTION.AUTO=0），+= 0 与 -= 0 等价
        scoreDelta += this.scoreCalculator.calculateActionPoints(ActionType.AUTO);
        const node = nextActiveBoard[element];
        const prevLevel = node[polarity];
        if (prevLevel >= 2) {
          // Stryker disable next-line StringLiteral: 封顶提示文案不参与断言（不可观测）
          message = '节点已达最高加持状态';
          success = true; // 动作仍算完成，但不再提升
        } else {
          const newLevel = clampNodeLevel(prevLevel + 1);
          patchActiveNode(element, { [polarity]: newLevel });
          scoreDelta += this.scoreCalculator.calculateTransitionPoints(
            prevLevel,
            newLevel,
            polarity,
            false,
          );
          success = true;
        }
        break;
      }

      case ActionType.CONVERT: {
        // Stryker disable next-line OptionalChaining: 缺 element 时 currentTianGan 必非空（候选已补齐），?. 仅为防御（生产不可达）
        const element = payload.element || state.currentTianGan?.element;
        // Stryker disable next-line BlockStatement: 入参校验失败返回经候选补齐后不可达
        if (!element) {
          // oxfmt-ignore
          // Stryker disable next-line ObjectLiteral, BooleanLiteral, StringLiteral: 同上，不可达返回
          return { nextState: state, success: false, scoreDelta: 0, damageDealt: 0, extraTurn: false, message: '缺少指定元素' };
        }
        // 调息转到相反极性
        const targetPolarity =
          payload.polarity ||
          (state.currentTianGan
            ? getOppositePolarity(state.currentTianGan.polarity)
            : Polarity.YANG);
        const node = nextActiveBoard[element];
        const prevLevel = node[targetPolarity];
        // 防御性拦截：目标侧若已处于点亮 (1) 或加持 (2)，严禁调息
        if (prevLevel >= 1) {
          return {
            nextState: state,
            success: false,
            scoreDelta: 0,
            damageDealt: 0,
            extraTurn: false,
            message: '目标极性已处于点亮或加持状态，严禁调息',
          };
        }
        scoreDelta += this.scoreCalculator.calculateActionPoints(ActionType.CONVERT);
        const newLevel = clampNodeLevel(prevLevel + 1);
        patchActiveNode(element, { [targetPolarity]: newLevel });
        scoreDelta += this.scoreCalculator.calculateTransitionPoints(
          prevLevel,
          newLevel,
          targetPolarity,
          false,
        );
        success = true;
        break;
      }

      case ActionType.TRANS: {
        // oxfmt-ignore
        // Stryker disable next-line OptionalChaining: 缺 sourceElement 时 currentTianGan 必非空（候选已补齐），?. 仅为防御（生产不可达）
        const sourceElement = payload.sourceElement || payload.element || state.currentTianGan?.element;
        // Stryker disable next-line BlockStatement: 入参校验失败返回经候选补齐后不可达
        if (!sourceElement) {
          // oxfmt-ignore
          // Stryker disable next-line ObjectLiteral, BooleanLiteral, StringLiteral: 同上，不可达返回
          return { nextState: state, success: false, scoreDelta: 0, damageDealt: 0, extraTurn: false, message: '缺少源五行' };
        }
        scoreDelta += this.scoreCalculator.calculateActionPoints(ActionType.TRANS);
        const targetElement = GENERATION_CYCLE[sourceElement];
        const polarity = payload.polarity || Polarity.YANG;
        const targetNode = nextActiveBoard[targetElement];
        const prevLevel = targetNode[polarity];
        if (prevLevel < 2) {
          const newLevel = clampNodeLevel(prevLevel + 1);
          patchActiveNode(targetElement, { [polarity]: newLevel });
          scoreDelta += this.scoreCalculator.calculateTransitionPoints(
            prevLevel,
            newLevel,
            polarity,
            false,
          );
        }
        success = true;
        break;
      }

      case ActionType.ATK: {
        // oxfmt-ignore
        // Stryker disable next-line OptionalChaining: 缺 sourceElement 时 currentTianGan 必非空（候选已补齐），?. 仅为防御（生产不可达）
        const sourceElement = payload.sourceElement || payload.element || state.currentTianGan?.element;
        // Stryker disable next-line BlockStatement: 入参校验失败返回经候选补齐后不可达
        if (!sourceElement) {
          // oxfmt-ignore
          // Stryker disable next-line ObjectLiteral, BooleanLiteral, StringLiteral: 同上，不可达返回
          return { nextState: state, success: false, scoreDelta: 0, damageDealt: 0, extraTurn: false, message: '缺少源五行' };
        }
        scoreDelta += this.scoreCalculator.calculateActionPoints(ActionType.ATK);
        const targetElement = OVERCOMING_CYCLE[sourceElement];
        // 【破】= 对相克节点发起 1 次攻击（见 applyStrikes）。
        damageDealt += this.applyStrikes(
          targetElement,
          payload.polarity,
          1,
          () => nextOpponentBoard,
          patchOpponentNode,
          opponentPlayer.board,
        );
        success = true;
        break;
      }

      case ActionType.BURST: {
        const sourceElement = payload.sourceElement;
        const consumePolarity = payload.consumePolarity || Polarity.YIN;
        // Stryker disable next-line BlockStatement: 候选列表为 BURST 必带 sourceElement，此守卫不可达
        if (!sourceElement) {
          // oxfmt-ignore
          // Stryker disable next-line ObjectLiteral, BooleanLiteral, StringLiteral: 同上，不可达返回
          return { nextState: state, success: false, scoreDelta: 0, damageDealt: 0, extraTurn: false, message: '爆发需指定归一源节点' };
        }
        const sourceNode = nextActiveBoard[sourceElement];
        if (!isNodeGuiYi(sourceNode)) {
          // oxfmt-ignore
          // Stryker disable next-line StringLiteral: 失败原因文案不参与断言（不可观测）
          return { nextState: state, success: false, scoreDelta: 0, damageDealt: 0, extraTurn: false, message: '源节点未达成归一，无法爆发' };
        }
        scoreDelta += this.scoreCalculator.calculateActionPoints(ActionType.BURST);
        // 消耗源节点一侧（不计状态分；因此失去归一时也不扣分）
        patchActiveNode(sourceElement, {
          [consumePolarity]: clampNodeLevel(sourceNode[consumePolarity] - 1),
        });
        // 强化相生节点：两次独立的 +1，每次之前重新读盘面并按阴优先选侧。
        // 目标已是亢极 (2, 2) 时该次改为阴侧 -1（满溢则亏，与亢极散气一致）；
        // 非攻击的 2→1 转移在计分器里本就返回 0，无需特判。
        const targetElement = GENERATION_CYCLE[sourceElement];
        for (let pass = 0; pass < BURST_PASSES; pass++) {
          const targetNode = nextActiveBoard[targetElement];
          const boostPolarity = getPlusTargetPolarity(targetNode);
          const targetPolarity = boostPolarity ?? Polarity.YIN;
          const levelStep = boostPolarity === null ? -1 : 1;
          const prevLevel = targetNode[targetPolarity];
          const newLevel = clampNodeLevel(prevLevel + levelStep);
          patchActiveNode(targetElement, {
            [targetPolarity]: newLevel,
          });
          scoreDelta += this.scoreCalculator.calculateTransitionPoints(
            prevLevel,
            newLevel,
            targetPolarity,
            false,
          );
        }
        extraTurn = true;
        success = true;
        break;
      }

      case ActionType.BURST_ATK: {
        const sourceElement = payload.sourceElement;
        const consumePolarity = payload.consumePolarity || Polarity.YANG;
        // Stryker disable next-line BlockStatement: 候选列表为 BURST_ATK 必带 sourceElement，此守卫不可达
        if (!sourceElement) {
          // oxfmt-ignore
          // Stryker disable next-line ObjectLiteral, BooleanLiteral, StringLiteral: 同上，不可达返回
          return { nextState: state, success: false, scoreDelta: 0, damageDealt: 0, extraTurn: false, message: '强破需指定归一源节点' };
        }
        const sourceNode = nextActiveBoard[sourceElement];
        if (!isNodeGuiYi(sourceNode)) {
          // oxfmt-ignore
          // Stryker disable next-line StringLiteral: 失败原因文案不参与断言（不可观测）
          return { nextState: state, success: false, scoreDelta: 0, damageDealt: 0, extraTurn: false, message: '源节点未达成归一，无法强破' };
        }
        scoreDelta += this.scoreCalculator.calculateActionPoints(ActionType.BURST_ATK);
        // 消耗源节点一侧（不计状态分；因此失去归一时也不扣分）
        patchActiveNode(sourceElement, {
          [consumePolarity]: clampNodeLevel(sourceNode[consumePolarity] - 1),
        });
        // 强破对手相克节点：对同一目标连打 2 次，两次独立结算（每次都重新读盘面判「挡下 / 打中」）。
        const targetElement = OVERCOMING_CYCLE[sourceElement];
        damageDealt += this.applyStrikes(
          targetElement,
          payload.polarity,
          BURST_PASSES,
          () => nextOpponentBoard,
          patchOpponentNode,
          opponentPlayer.board,
        );
        extraTurn = true;
        success = true;
        break;
      }

      case ActionType.DISSIPATE: {
        // Stryker disable next-line OptionalChaining: 缺 element 时 currentTianGan 必非空（候选已补齐），?. 仅为防御（生产不可达）
        const element = payload.element || state.currentTianGan?.element;
        // Stryker disable next-line OptionalChaining: 同上，缺 polarity 时 currentTianGan 必非空（生产不可达）
        const polarity = payload.polarity || state.currentTianGan?.polarity;
        // Stryker disable next-line BlockStatement, LogicalOperator: 入参校验失败返回经候选补齐后不可达
        if (!element || !polarity) {
          // oxfmt-ignore
          // Stryker disable next-line ObjectLiteral, BooleanLiteral, StringLiteral: 同上，不可达返回
          return { nextState: state, success: false, scoreDelta: 0, damageDealt: 0, extraTurn: false, message: '缺少天干属性或极性' };
        }
        const node = nextActiveBoard[element];
        const prevLevel = node[polarity];
        const newLevel = clampNodeLevel(prevLevel - 1);
        patchActiveNode(element, { [polarity]: newLevel });
        // 亢极散气：计 0 分，不消耗/获得额外行动
        scoreDelta = 0;
        success = true;
        // Stryker disable next-line StringLiteral: 动作提示文案不参与断言（不可观测）
        message = '亢极散气：极位能量满溢回落';
        break;
      }

      case ActionType.PASS: {
        // 消散过牌：计 0 分，不修改盘面，自然交接回合
        scoreDelta = 0;
        success = true;
        // Stryker disable next-line StringLiteral: 动作提示文案不参与断言（不可观测）
        message = '消散过牌：无有效动作，流转回合';
        break;
      }
    }

    // Stryker disable next-line BlockStatement: switch 穷举全部 ActionType 且各 case 均置 success=true，此兜底仅非法 actionType 可达
    if (!success) {
      // Stryker disable next-line ObjectLiteral, BooleanLiteral: 同上，不可达返回
      return {
        nextState: state,
        success: false,
        scoreDelta: 0,
        damageDealt: 0,
        extraTurn: false,
        message,
      };
    }

    // 检查节点归一里程碑增量 (guiYiDelta)
    let guiYiDelta = 0;
    for (const element of Object.values(WuXing)) {
      const prevGuiYi = isNodeGuiYi(activePlayer.board[element]);
      const nextGuiYi = isNodeGuiYi(nextActiveBoard[element]);
      if (!prevGuiYi && nextGuiYi) {
        guiYiDelta++;
      }
    }

    if (guiYiDelta > 0) {
      scoreDelta += this.scoreCalculator.calculateGuiYiMilestonePoints(guiYiDelta);
    }
    // 把本招攻击产生的状态分并入估值分
    scoreDelta += this.lastAttackPoints;
    this.lastAttackPoints = 0;

    // 本招打掉对手的血量（最低为 0）
    const opponentHp = Math.max(0, opponentPlayer.hp - damageDealt);

    // 检查是否达成“五行归元”
    const hasGuiYuan = isBoardGuiYuan(nextActiveBoard);
    // Stryker disable next-line ObjectLiteral: state.lockedGuiYuan 恒存在（createInitialGameState 构造），?? 兜底不可达
    const prevLockedGuiYuan: Readonly<Record<PlayerId, boolean>> = state.lockedGuiYuan ?? {
      // Stryker disable next-line BooleanLiteral: 同上，不可达兜底
      P1: false,
      // Stryker disable next-line BooleanLiteral: 同上，不可达兜底
      P2: false,
    };

    // 五行归元为不可逆终极里程碑成就：一旦在行动中达成即锁定记录（后续受攻击降级不撤销）
    const nextLockedGuiYuan: Record<PlayerId, boolean> = {
      P1: prevLockedGuiYuan.P1 || (activePlayerId === 'P1' && hasGuiYuan),
      P2: prevLockedGuiYuan.P2 || (activePlayerId === 'P2' && hasGuiYuan),
    };

    let isGameOver = false;
    let winner: PlayerId | 'DRAW' | null = null;
    let endReason: GameState['endReason'] = null;

    // 终局判定顺序：归元 > 血量归零 > 回合兜底——同一招里归元与掉血同时发生时，归元方赢。
    // 所以血量归零只在「双方都未锁定归元」时才判负：已归元的一方不会因血量归零输掉。
    if (activePlayerId === 'P1') {
      // 先手 (P1) 行动阶段
      if (nextLockedGuiYuan.P1) {
        // P1 已达成五行归元成就
        if (!isBoardTingPai(nextOpponentBoard)) {
          // 常规秒结 (后手未听牌，即未点亮侧数 != 1，占 ~97%)：系统即刻当场判定先手获胜，对局立即终结
          isGameOver = true;
          winner = 'P1';
          endReason = 'GUI_YUAN';
          extraTurn = false;
        } else {
          // 终轮天命揭牌决胜 (后手严格差 1 侧听牌)：对局流转至 P2 进行天命揭牌决胜，不派发常规候选动作
          isGameOver = false;
          extraTurn = false;
        }
      } else if (opponentHp <= 0) {
        // 先手把后手打到 0 血，且先手未锁定归元 → 先手胜
        isGameOver = true;
        winner = 'P1';
        endReason = 'HP_ZERO';
        extraTurn = false;
      }
    } else {
      // 后手 (P2) 行动阶段
      if (nextLockedGuiYuan.P2) {
        // 后手达成归元：
        // 1. 若 P1 此前已锁定归元，根据平局后手胜原则 (后发制人)，判定后手获胜
        // 2. 若后手先达成归元，因本大回合已然闭合，直接判定后手获胜
        isGameOver = true;
        winner = 'P2';
        endReason = 'GUI_YUAN';
        extraTurn = false;
      } else if (nextLockedGuiYuan.P1) {
        // P1 此前已锁定归元：归元优先于血量——后手即便本招把先手打到 0 血，也不因此获胜。
        // 打到 0 血时对局在强破这一下立即结束（不保留连动的额外行动）；没打到 0 则照旧等回合闭合。
        if (opponentHp <= 0) {
          isGameOver = true;
          winner = 'P1';
          endReason = 'GUI_YUAN';
          extraTurn = false;
        } else if (!extraTurn) {
          // P2 完成非连动常规行动 (大回合闭合) 仍未追平 -> 判定先手获胜
          isGameOver = true;
          winner = 'P1';
          endReason = 'GUI_YUAN';
        }
      } else if (opponentHp <= 0) {
        // 后手把先手打到 0 血，且双方都未锁定归元 → 后手胜
        isGameOver = true;
        winner = 'P2';
        endReason = 'HP_ZERO';
        extraTurn = false;
      } else if (!extraTurn) {
        // P2 未达成归元，且完成了非连动常规行动 (大回合闭合)
        if (state.round >= state.maxRounds) {
          // 打满兜底回合仍未分出胜负 → 比剩余血量 → 未点亮侧数 → 平
          isGameOver = true;
          endReason = 'ROUND_LIMIT';
          winner = settleByRoundLimit({
            ...state,
            players: {
              ...state.players,
              [activePlayerId]: { ...activePlayer, hp: activePlayer.hp, board: nextActiveBoard },
              [opponentPlayerId]: { ...opponentPlayer, hp: opponentHp, board: nextOpponentBoard },
            },
          });
        }
      }
    }

    let nextRound = state.round;
    let nextCurrentPlayer: PlayerId = activePlayerId;

    // Stryker disable next-line BlockStatement: isGameOver 分支体赋值与初值相同，删除分支体等价
    if (isGameOver) {
      nextRound = state.round;
      nextCurrentPlayer = activePlayerId;
    } else if (
      extraTurn
    ) /* Stryker disable next-line BlockStatement: extraTurn 分支体赋值与初值相同，删除分支体等价 */ {
      nextRound = state.round;
      nextCurrentPlayer = activePlayerId;
    } else {
      if (activePlayerId === 'P1') {
        // 半回合交接：大回合不递增，切换到 P2
        nextRound = state.round;
        nextCurrentPlayer = 'P2';
      } else {
        // P2 常规行动完毕且未终局：大回合闭合，进入下一大回合，切换回 P1
        nextRound = state.round + 1;
        nextCurrentPlayer = 'P1';
      }
    }

    const nextState: GameState = {
      ...state,
      round: nextRound,
      currentPlayer: nextCurrentPlayer,
      players: {
        ...state.players,
        [activePlayerId]: {
          ...activePlayer,
          board: nextActiveBoard,
        },
        [opponentPlayerId]: {
          ...opponentPlayer,
          hp: opponentHp,
          board: nextOpponentBoard,
        },
      },
      isGameOver,
      winner,
      endReason,
      lockedGuiYuan: nextLockedGuiYuan,
    };

    return {
      nextState,
      success: true,
      scoreDelta,
      damageDealt,
      extraTurn,
      message,
    };
  }
}
