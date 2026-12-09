var GuiyuanMiniGame = (function(exports) {
  "use strict";var __defProp = Object.defineProperty;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);

  var WuXing = /* @__PURE__ */ ((WuXing2) => {
    WuXing2["WOOD"] = "WOOD";
    WuXing2["FIRE"] = "FIRE";
    WuXing2["EARTH"] = "EARTH";
    WuXing2["METAL"] = "METAL";
    WuXing2["WATER"] = "WATER";
    return WuXing2;
  })(WuXing || {});
  var Polarity = /* @__PURE__ */ ((Polarity2) => {
    Polarity2["YIN"] = "yin";
    Polarity2["YANG"] = "yang";
    return Polarity2;
  })(Polarity || {});
  function getOppositePolarity(polarity) {
    return polarity === "yang" ? "yin" : "yang";
  }
  var ActionType = /* @__PURE__ */ ((ActionType2) => {
    ActionType2["AUTO"] = "AUTO";
    ActionType2["CONVERT"] = "CONVERT";
    ActionType2["TRANS"] = "TRANS";
    ActionType2["ATK"] = "ATK";
    ActionType2["BURST"] = "BURST";
    ActionType2["BURST_ATK"] = "BURST_ATK";
    ActionType2["DISSIPATE"] = "DISSIPATE";
    ActionType2["PASS"] = "PASS";
    return ActionType2;
  })(ActionType || {});
  const TIAN_GAN_LIST = [
    {
      name: "甲",
      element: "WOOD",
      polarity: "yang"
      /* YANG */
    },
    {
      name: "乙",
      element: "WOOD",
      polarity: "yin"
      /* YIN */
    },
    {
      name: "丙",
      element: "FIRE",
      polarity: "yang"
      /* YANG */
    },
    {
      name: "丁",
      element: "FIRE",
      polarity: "yin"
      /* YIN */
    },
    {
      name: "戊",
      element: "EARTH",
      polarity: "yang"
      /* YANG */
    },
    {
      name: "己",
      element: "EARTH",
      polarity: "yin"
      /* YIN */
    },
    {
      name: "庚",
      element: "METAL",
      polarity: "yang"
      /* YANG */
    },
    {
      name: "辛",
      element: "METAL",
      polarity: "yin"
      /* YIN */
    },
    {
      name: "壬",
      element: "WATER",
      polarity: "yang"
      /* YANG */
    },
    {
      name: "癸",
      element: "WATER",
      polarity: "yin"
      /* YIN */
    }
  ];
  const GENERATION_CYCLE = {
    [
      "WOOD"
      /* WOOD */
    ]: "FIRE",
    [
      "FIRE"
      /* FIRE */
    ]: "EARTH",
    [
      "EARTH"
      /* EARTH */
    ]: "METAL",
    [
      "METAL"
      /* METAL */
    ]: "WATER",
    [
      "WATER"
      /* WATER */
    ]: "WOOD"
    /* WOOD */
  };
  const OVERCOMING_CYCLE = {
    [
      "WOOD"
      /* WOOD */
    ]: "EARTH",
    [
      "EARTH"
      /* EARTH */
    ]: "WATER",
    [
      "WATER"
      /* WATER */
    ]: "FIRE",
    [
      "FIRE"
      /* FIRE */
    ]: "METAL",
    [
      "METAL"
      /* METAL */
    ]: "WOOD"
    /* WOOD */
  };
  function createEmptyBoard() {
    return {
      [WuXing.WOOD]: { yin: 0, yang: 0 },
      [WuXing.FIRE]: { yin: 0, yang: 0 },
      [WuXing.EARTH]: { yin: 0, yang: 0 },
      [WuXing.METAL]: { yin: 0, yang: 0 },
      [WuXing.WATER]: { yin: 0, yang: 0 }
    };
  }
  function createInitialPlayer() {
    return {
      score: 0,
      board: createEmptyBoard()
    };
  }
  function createInitialGameState(maxRounds = 30) {
    return {
      round: 1,
      maxRounds,
      currentPlayer: "P1",
      players: {
        P1: createInitialPlayer(),
        P2: createInitialPlayer()
      },
      currentTianGan: null,
      isGameOver: false,
      winner: null,
      endReason: null,
      lockedGuiYuan: {
        P1: false,
        P2: false
      }
    };
  }
  function isNodeGuiYi(node) {
    return node.yin >= 1 && node.yang >= 1;
  }
  function isNodeKangJi(node) {
    return node.yin === 2 && node.yang === 2;
  }
  function isBoardGuiYuan(board) {
    const elements = Object.values(WuXing);
    return elements.every((element) => isNodeGuiYi(board[element]));
  }
  function countLightedSides(board) {
    let count = 0;
    for (const element of Object.values(WuXing)) {
      if (board[element].yin >= 1) count++;
      if (board[element].yang >= 1) count++;
    }
    return count;
  }
  function countUnlightedSides(board) {
    return 10 - countLightedSides(board);
  }
  function isBoardTingPai(board) {
    return countUnlightedSides(board) === 1;
  }
  function getUnlightedSide(board) {
    let unlighted = null;
    let count = 0;
    for (const element of Object.values(WuXing)) {
      if (board[element].yin < 1) {
        unlighted = { element, polarity: Polarity.YIN };
        count++;
      }
      if (board[element].yang < 1) {
        unlighted = { element, polarity: Polarity.YANG };
        count++;
      }
    }
    return count === 1 ? unlighted : null;
  }
  function canTianGanLightUnlightedSide(board, tianGan) {
    const unlighted = getUnlightedSide(board);
    if (!unlighted) {
      return false;
    }
    const { element: targetElement, polarity: targetPolarity } = unlighted;
    const targetCurrentLevel = board[targetElement][targetPolarity];
    if (targetCurrentLevel + 1 < 1) {
      return false;
    }
    if (tianGan.element === targetElement && tianGan.polarity === targetPolarity) {
      return true;
    }
    if (tianGan.element === targetElement && // Stryker disable next-line ConditionalExpression: AUTO 未命中时五行相等即蕴含极性相反，第二个操作数恒真（等价）
    tianGan.polarity !== targetPolarity && // Stryker disable next-line ConditionalExpression: 唯一未点亮侧的对侧必定 >= 1，否则未点亮侧数会是 2（等价）
    board[targetElement][tianGan.polarity] >= 1) {
      return true;
    }
    if (tianGan.polarity === Polarity.YIN && GENERATION_CYCLE[tianGan.element] === targetElement) {
      if (targetPolarity === Polarity.YIN) {
        return true;
      }
      if (targetPolarity === Polarity.YANG && board[targetElement].yin === 2) {
        return true;
      }
    }
    return false;
  }
  function clampNodeLevel(level) {
    if (level <= -1) return -1;
    if (level >= 2) return 2;
    return level;
  }
  function countBoardDamage(board) {
    let count = 0;
    for (const element of Object.values(WuXing)) {
      if (board[element].yin === -1) count++;
      if (board[element].yang === -1) count++;
    }
    return count;
  }
  function countBoardGuiYi(board) {
    let count = 0;
    for (const element of Object.values(WuXing)) {
      if (isNodeGuiYi(board[element])) count++;
    }
    return count;
  }
  function getPlusTargetPolarity(node) {
    if (node.yin < 2) {
      return Polarity.YIN;
    }
    if (node.yang < 2) {
      return Polarity.YANG;
    }
    return null;
  }
  function getMinusTargetPolarity(node) {
    if (node.yin > -1) {
      return Polarity.YIN;
    }
    if (node.yang > -1) {
      return Polarity.YANG;
    }
    return null;
  }
  function getAvailableActions(state, tianGan, options) {
    if (state.isGameOver) {
      return [];
    }
    const playerId = state.currentPlayer;
    const opponentId = playerId === "P1" ? "P2" : "P1";
    const playerBoard = state.players[playerId].board;
    const opponentBoard = state.players[opponentId].board;
    const stemElement = tianGan.element;
    const stemPolarity = tianGan.polarity;
    const stemNode = playerBoard[stemElement];
    const stemLevel = stemNode[stemPolarity];
    if (stemLevel <= 0) {
      return [
        {
          actionType: ActionType.AUTO,
          player: playerId,
          element: stemElement,
          polarity: stemPolarity
        }
      ];
    }
    if (isNodeKangJi(stemNode)) {
      return [
        {
          actionType: ActionType.DISSIPATE,
          player: playerId,
          element: stemElement,
          polarity: stemPolarity
        }
      ];
    }
    const actions = [];
    if (stemLevel >= 1) {
      const oppositePolarity = getOppositePolarity(stemPolarity);
      if (stemNode[oppositePolarity] <= 0) {
        actions.push({
          actionType: ActionType.CONVERT,
          player: playerId,
          element: stemElement,
          polarity: oppositePolarity
        });
      }
      if (stemPolarity === Polarity.YANG) {
        const keEl = OVERCOMING_CYCLE[stemElement];
        const targetPolarity = getMinusTargetPolarity(opponentBoard[keEl]);
        if (targetPolarity !== null) {
          actions.push({
            actionType: ActionType.ATK,
            player: playerId,
            sourceElement: stemElement,
            polarity: targetPolarity
          });
        }
      }
      if (stemPolarity === Polarity.YIN) {
        const shengEl = GENERATION_CYCLE[stemElement];
        const targetPolarity = getPlusTargetPolarity(playerBoard[shengEl]);
        if (targetPolarity !== null) {
          actions.push({
            actionType: ActionType.TRANS,
            player: playerId,
            sourceElement: stemElement,
            polarity: targetPolarity
          });
        }
      }
    }
    if (!options?.isExtraTurn && isNodeGuiYi(stemNode)) {
      actions.push({
        actionType: ActionType.BURST,
        player: playerId,
        sourceElement: stemElement,
        consumePolarity: Polarity.YIN
      });
      actions.push({
        actionType: ActionType.BURST_ATK,
        player: playerId,
        sourceElement: stemElement,
        consumePolarity: Polarity.YANG
      });
    }
    if (actions.length === 0) {
      actions.push({
        actionType: ActionType.PASS,
        player: playerId,
        element: stemElement,
        polarity: stemPolarity
      });
    }
    return actions;
  }
  const GUI_YI_MILESTONE = 60;
  const DAMAGE_PENALTY = 50;
  const POINTS_CONFIG = {
    // 【行为分】执行动作的基础分
    ACTION: {
      AUTO: 0,
      CONVERT: 50,
      // burst-plus-two 后【强化】单次作用两级并给连动，【化】成了唯一安全的单级相生建设路径。
      // 平衡重调把【化】的行为分从 30 抬到 160，缓和 AI 对爆发的过度偏好，
      // 并让【平衡】对【激进压制】重新持平（理由见 ADR 0016 / ADR 0017）。
      TRANS: 160,
      ATK: 40,
      BURST: 100,
      BURST_ATK: 80
    },
    // 【状态分】节点状态变化的分数（已硬编码 2.5 倍攻击压制得分）
    STATE_CHANGE: {
      // 己方建设提升
      REPAIR_DMG: { yang: 200, yin: 200 },
      // -1 -> 0 修复道损
      LIGHT_UP: 100,
      // 0 -> 1 点亮虚空
      BLESSING: 200,
      // 1 -> 2 加持（归一）
      // 敌方状态破坏（2.5倍强化）
      CAUSE_DMG: { yang: 300, yin: 250 },
      // 0 -> -1 致道损
      BREAK_LIGHT: { yang: 200, yin: 150 },
      // 1 -> 0 破点亮
      WEAKEN: 200
      // 2 -> 1 削弱加持
    },
    // 节点归一里程碑奖励分
    GUI_YI_MILESTONE: 60,
    // 终局残留道损扣分
    DAMAGE_PENALTY: 50,
    // 攻击进度定价（ticket 06 采纳 ticket 05 候选 A）：
    // 攻击状态分乘以 floor + span × (行动前对手归一节点数 / 5)，
    // 让压制的相对回报随对手归一进度上升、在对手尚未归一时下降。
    // 采纳记录与四标准证据见 docs/adr/0011-balance-route-fix-rules.md 追加节。
    ATTACK_PROGRESS_SCALE: { floor: 0.3, span: 0.9 }
  };
  class ScoreCalculator {
    constructor(config = POINTS_CONFIG) {
      __publicField(this, "config");
      this.config = config;
    }
    get guiYiMilestone() {
      return this.config.GUI_YI_MILESTONE ?? GUI_YI_MILESTONE;
    }
    get damagePenalty() {
      return this.config.DAMAGE_PENALTY ?? DAMAGE_PENALTY;
    }
    /**
     * 计算节点归一里程碑奖励分
     * @param count 达成归一的节点数量（增量）
     */
    calculateGuiYiMilestonePoints(count) {
      return count * this.guiYiMilestone;
    }
    /**
     * 计算终局道损扣分
     * @param damageCount 残留道损总数量（每个阴或阳为 -1 记 1 个道损）
     */
    calculateDamagePenalty(damageCount) {
      return damageCount * this.damagePenalty;
    }
    /**
     * 计算指定动作的行为基础分
     */
    calculateActionPoints(actionType) {
      const actionPoints = this.config.ACTION;
      return actionPoints[actionType] ?? 0;
    }
    /**
     * 攻击进度定价系数（ticket 05 候选 A）。
     *
     * 以行动前对手盘面已归一节点数（0–5）线性插值：`floor + span × (count / 5)`。
     * 未配置 `ATTACK_PROGRESS_SCALE` 时返回恒等 1。调用方负责四舍五入与只作用于攻击状态分。
     */
    attackProgressScale(opponentGuiYiCount) {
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
    calculateTransitionPoints(prevLevel, newLevel, polarity = Polarity.YANG, isAttack = false) {
      if (prevLevel === newLevel) {
        return 0;
      }
      if (isAttack) {
        if (prevLevel === 0 && newLevel === -1) {
          return polarity === Polarity.YANG ? this.config.STATE_CHANGE.CAUSE_DMG.yang : this.config.STATE_CHANGE.CAUSE_DMG.yin;
        }
        if (prevLevel === 1 && newLevel === 0) {
          return polarity === Polarity.YANG ? this.config.STATE_CHANGE.BREAK_LIGHT.yang : this.config.STATE_CHANGE.BREAK_LIGHT.yin;
        }
        if (prevLevel === 2 && newLevel === 1) {
          return this.config.STATE_CHANGE.WEAKEN;
        }
        return 0;
      }
      if (prevLevel === -1 && newLevel === 0) {
        return polarity === Polarity.YANG ? this.config.STATE_CHANGE.REPAIR_DMG.yang : this.config.STATE_CHANGE.REPAIR_DMG.yin;
      }
      if (prevLevel === 0 && newLevel === 1) {
        return this.config.STATE_CHANGE.LIGHT_UP;
      }
      if (prevLevel === 1 && newLevel === 2) {
        return this.config.STATE_CHANGE.BLESSING;
      }
      return 0;
    }
  }
  __publicField(ScoreCalculator, "GUI_YI_MILESTONE", 60);
  __publicField(ScoreCalculator, "DAMAGE_PENALTY", 50);
  const BURST_PASSES = 2;
  class ActionResolver {
    constructor(scoreCalculator = new ScoreCalculator()) {
      __publicField(this, "scoreCalculator");
      this.scoreCalculator = scoreCalculator;
    }
    /**
     * 攻击状态分按行动前对手盘面归一进度定价（ticket 05 候选 A）。
     *
     * 只缩放攻击状态分（CAUSE_DMG / BREAK_LIGHT / WEAKEN）；行为分、里程碑与
     * 己方建设分不受影响。`ATTACK_PROGRESS_SCALE` 未配置时恒等。
     */
    scaledAttackTransitionPoints(prevLevel, newLevel, polarity, opponentBoardBeforeAction) {
      const points = this.scoreCalculator.calculateTransitionPoints(
        prevLevel,
        newLevel,
        polarity,
        true
      );
      const scale = this.scoreCalculator.attackProgressScale(
        countBoardGuiYi(opponentBoardBeforeAction)
      );
      return Math.round(points * scale);
    }
    /**
     * 解析动作执行
     */
    resolve(state, payload) {
      if (state.isGameOver) {
        return {
          nextState: state,
          success: false,
          scoreDelta: 0,
          extraTurn: false,
          // Stryker disable next-line StringLiteral: 终局提示文案不参与断言（不可观测）
          message: "对局已结束"
        };
      }
      const activePlayerId = payload.player;
      const opponentPlayerId = activePlayerId === "P1" ? "P2" : "P1";
      const activePlayer = state.players[activePlayerId];
      const opponentPlayer = state.players[opponentPlayerId];
      let nextActiveBoard = activePlayer.board;
      let nextOpponentBoard = opponentPlayer.board;
      const patchActiveNode = (element, patch) => {
        const current = nextActiveBoard[element];
        nextActiveBoard = {
          ...nextActiveBoard,
          [element]: {
            ...current,
            ...patch
          }
        };
      };
      const patchOpponentNode = (element, patch) => {
        const current = nextOpponentBoard[element];
        nextOpponentBoard = {
          ...nextOpponentBoard,
          [element]: {
            ...current,
            ...patch
          }
        };
      };
      let scoreDelta = 0;
      let extraTurn = false;
      let success = false;
      let message = "";
      switch (payload.actionType) {
        case ActionType.AUTO: {
          const element = payload.element || state.currentTianGan?.element;
          const polarity = payload.polarity || state.currentTianGan?.polarity;
          if (!element || !polarity) {
            return { nextState: state, success: false, scoreDelta: 0, extraTurn: false, message: "缺少天干属性或极性" };
          }
          scoreDelta += this.scoreCalculator.calculateActionPoints(ActionType.AUTO);
          const node = nextActiveBoard[element];
          const prevLevel = node[polarity];
          if (prevLevel >= 2) {
            message = "节点已达最高加持状态";
            success = true;
          } else {
            const newLevel = clampNodeLevel(prevLevel + 1);
            patchActiveNode(element, { [polarity]: newLevel });
            scoreDelta += this.scoreCalculator.calculateTransitionPoints(
              prevLevel,
              newLevel,
              polarity,
              false
            );
            success = true;
          }
          break;
        }
        case ActionType.CONVERT: {
          const element = payload.element || state.currentTianGan?.element;
          if (!element) {
            return { nextState: state, success: false, scoreDelta: 0, extraTurn: false, message: "缺少指定元素" };
          }
          const targetPolarity = payload.polarity || (state.currentTianGan ? getOppositePolarity(state.currentTianGan.polarity) : Polarity.YANG);
          const node = nextActiveBoard[element];
          const prevLevel = node[targetPolarity];
          if (prevLevel >= 1) {
            return {
              nextState: state,
              success: false,
              scoreDelta: 0,
              extraTurn: false,
              message: "目标极性已处于点亮或加持状态，严禁调息"
            };
          }
          scoreDelta += this.scoreCalculator.calculateActionPoints(ActionType.CONVERT);
          const newLevel = clampNodeLevel(prevLevel + 1);
          patchActiveNode(element, { [targetPolarity]: newLevel });
          scoreDelta += this.scoreCalculator.calculateTransitionPoints(
            prevLevel,
            newLevel,
            targetPolarity,
            false
          );
          success = true;
          break;
        }
        case ActionType.TRANS: {
          const sourceElement = payload.sourceElement || payload.element || state.currentTianGan?.element;
          if (!sourceElement) {
            return { nextState: state, success: false, scoreDelta: 0, extraTurn: false, message: "缺少源五行" };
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
              false
            );
          }
          success = true;
          break;
        }
        case ActionType.ATK: {
          const sourceElement = payload.sourceElement || payload.element || state.currentTianGan?.element;
          if (!sourceElement) {
            return { nextState: state, success: false, scoreDelta: 0, extraTurn: false, message: "缺少源五行" };
          }
          scoreDelta += this.scoreCalculator.calculateActionPoints(ActionType.ATK);
          const targetElement = OVERCOMING_CYCLE[sourceElement];
          const polarity = payload.polarity || Polarity.YANG;
          const targetNode = nextOpponentBoard[targetElement];
          const prevLevel = targetNode[polarity];
          const newLevel = clampNodeLevel(prevLevel - 1);
          patchOpponentNode(targetElement, { [polarity]: newLevel });
          scoreDelta += this.scaledAttackTransitionPoints(
            prevLevel,
            newLevel,
            polarity,
            opponentPlayer.board
          );
          success = true;
          break;
        }
        case ActionType.BURST: {
          const sourceElement = payload.sourceElement;
          const consumePolarity = payload.consumePolarity || Polarity.YIN;
          if (!sourceElement) {
            return { nextState: state, success: false, scoreDelta: 0, extraTurn: false, message: "爆发需指定归一源节点" };
          }
          const sourceNode = nextActiveBoard[sourceElement];
          if (!isNodeGuiYi(sourceNode)) {
            return { nextState: state, success: false, scoreDelta: 0, extraTurn: false, message: "源节点未达成归一，无法爆发" };
          }
          scoreDelta += this.scoreCalculator.calculateActionPoints(ActionType.BURST);
          patchActiveNode(sourceElement, {
            [consumePolarity]: clampNodeLevel(sourceNode[consumePolarity] - 1)
          });
          const targetElement = GENERATION_CYCLE[sourceElement];
          for (let pass = 0; pass < BURST_PASSES; pass++) {
            const targetNode = nextActiveBoard[targetElement];
            const boostPolarity = getPlusTargetPolarity(targetNode);
            const targetPolarity = boostPolarity ?? Polarity.YIN;
            const levelStep = boostPolarity === null ? -1 : 1;
            const prevLevel = targetNode[targetPolarity];
            const newLevel = clampNodeLevel(prevLevel + levelStep);
            patchActiveNode(targetElement, {
              [targetPolarity]: newLevel
            });
            scoreDelta += this.scoreCalculator.calculateTransitionPoints(
              prevLevel,
              newLevel,
              targetPolarity,
              false
            );
          }
          extraTurn = true;
          success = true;
          break;
        }
        case ActionType.BURST_ATK: {
          const sourceElement = payload.sourceElement;
          const consumePolarity = payload.consumePolarity || Polarity.YANG;
          if (!sourceElement) {
            return { nextState: state, success: false, scoreDelta: 0, extraTurn: false, message: "强破需指定归一源节点" };
          }
          const sourceNode = nextActiveBoard[sourceElement];
          if (!isNodeGuiYi(sourceNode)) {
            return { nextState: state, success: false, scoreDelta: 0, extraTurn: false, message: "源节点未达成归一，无法强破" };
          }
          scoreDelta += this.scoreCalculator.calculateActionPoints(ActionType.BURST_ATK);
          patchActiveNode(sourceElement, {
            [consumePolarity]: clampNodeLevel(sourceNode[consumePolarity] - 1)
          });
          const targetElement = OVERCOMING_CYCLE[sourceElement];
          for (let pass = 0; pass < BURST_PASSES; pass++) {
            const targetNode = nextOpponentBoard[targetElement];
            const targetPolarity = getMinusTargetPolarity(targetNode);
            if (targetPolarity === null) {
              break;
            }
            const prevLevel = targetNode[targetPolarity];
            const newLevel = clampNodeLevel(prevLevel - 1);
            patchOpponentNode(targetElement, {
              [targetPolarity]: newLevel
            });
            scoreDelta += this.scaledAttackTransitionPoints(
              prevLevel,
              newLevel,
              targetPolarity,
              opponentPlayer.board
            );
          }
          extraTurn = true;
          success = true;
          break;
        }
        case ActionType.DISSIPATE: {
          const element = payload.element || state.currentTianGan?.element;
          const polarity = payload.polarity || state.currentTianGan?.polarity;
          if (!element || !polarity) {
            return { nextState: state, success: false, scoreDelta: 0, extraTurn: false, message: "缺少天干属性或极性" };
          }
          const node = nextActiveBoard[element];
          const prevLevel = node[polarity];
          const newLevel = clampNodeLevel(prevLevel - 1);
          patchActiveNode(element, { [polarity]: newLevel });
          scoreDelta = 0;
          success = true;
          message = "亢极散气：极位能量满溢回落";
          break;
        }
        case ActionType.PASS: {
          scoreDelta = 0;
          success = true;
          message = "消散过牌：无有效动作，流转回合";
          break;
        }
      }
      if (!success) {
        return { nextState: state, success: false, scoreDelta: 0, extraTurn: false, message };
      }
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
      const nextScore = activePlayer.score + scoreDelta;
      const hasGuiYuan = isBoardGuiYuan(nextActiveBoard);
      const prevLockedGuiYuan = state.lockedGuiYuan ?? {
        // Stryker disable next-line BooleanLiteral: 同上，不可达兜底
        P1: false,
        // Stryker disable next-line BooleanLiteral: 同上，不可达兜底
        P2: false
      };
      const nextLockedGuiYuan = {
        P1: prevLockedGuiYuan.P1 || activePlayerId === "P1" && hasGuiYuan,
        P2: prevLockedGuiYuan.P2 || activePlayerId === "P2" && hasGuiYuan
      };
      let isGameOver = false;
      let winner = null;
      let endReason = null;
      let finalActiveScore = nextScore;
      let finalOpponentScore = opponentPlayer.score;
      if (activePlayerId === "P1") {
        if (nextLockedGuiYuan.P1) {
          if (!isBoardTingPai(nextOpponentBoard)) {
            isGameOver = true;
            winner = "P1";
            endReason = "GUI_YUAN";
            extraTurn = false;
          } else {
            isGameOver = false;
            extraTurn = false;
          }
        }
      } else {
        if (nextLockedGuiYuan.P2) {
          isGameOver = true;
          winner = "P2";
          endReason = "GUI_YUAN";
          extraTurn = false;
        } else if (!extraTurn) {
          if (nextLockedGuiYuan.P1) {
            isGameOver = true;
            winner = "P1";
            endReason = "GUI_YUAN";
          } else if (state.round >= state.maxRounds) {
            isGameOver = true;
            endReason = "MAX_ROUNDS";
            const activeDamage = countBoardDamage(nextActiveBoard);
            const opponentDamage = countBoardDamage(nextOpponentBoard);
            finalActiveScore -= this.scoreCalculator.calculateDamagePenalty(activeDamage);
            finalOpponentScore -= this.scoreCalculator.calculateDamagePenalty(opponentDamage);
            if (finalActiveScore > finalOpponentScore) {
              winner = activePlayerId;
            } else if (finalOpponentScore > finalActiveScore) {
              winner = opponentPlayerId;
            } else {
              winner = "P2";
            }
          }
        }
      }
      let nextRound = state.round;
      let nextCurrentPlayer = activePlayerId;
      if (isGameOver) {
        nextRound = state.round;
        nextCurrentPlayer = activePlayerId;
      } else if (extraTurn) {
        nextRound = state.round;
        nextCurrentPlayer = activePlayerId;
      } else {
        if (activePlayerId === "P1") {
          nextRound = state.round;
          nextCurrentPlayer = "P2";
        } else {
          nextRound = state.round + 1;
          nextCurrentPlayer = "P1";
        }
      }
      const nextState = {
        ...state,
        round: nextRound,
        currentPlayer: nextCurrentPlayer,
        players: {
          ...state.players,
          [activePlayerId]: {
            ...activePlayer,
            score: finalActiveScore,
            board: nextActiveBoard
          },
          [opponentPlayerId]: {
            ...opponentPlayer,
            score: finalOpponentScore,
            board: nextOpponentBoard
          }
        },
        isGameOver,
        winner,
        endReason,
        lockedGuiYuan: nextLockedGuiYuan
      };
      return {
        nextState,
        success: true,
        scoreDelta,
        extraTurn,
        message
      };
    }
  }
  class EventBus {
    constructor() {
      __publicField(this, "listeners", /* @__PURE__ */ new Map());
    }
    on(event, handler) {
      if (!this.listeners.has(event)) {
        this.listeners.set(event, /* @__PURE__ */ new Set());
      }
      this.listeners.get(event).add(handler);
      return () => this.off(event, handler);
    }
    off(event, handler) {
      const handlers = this.listeners.get(event);
      if (handlers) {
        handlers.delete(handler);
      }
    }
    emit(event, data) {
      const handlers = this.listeners.get(event);
      if (handlers) {
        handlers.forEach((h) => {
          try {
            h(data);
          } catch (e) {
            console.error(`[EventBus] Error handling event ${String(event)}:`, e);
          }
        });
      }
    }
    /**
     * 对比新旧状态，自动向表现层派发差量事件
     */
    diffAndEmit(prevState, nextState) {
      const players = ["P1", "P2"];
      const elements = Object.values(WuXing);
      for (const player of players) {
        const prevBoard = prevState.players[player].board;
        const nextBoard = nextState.players[player].board;
        for (const el of elements) {
          if (prevBoard[el].yin !== nextBoard[el].yin) {
            this.emit("node:stateChanged", {
              player,
              element: el,
              polarity: Polarity.YIN,
              prevLevel: prevBoard[el].yin,
              newLevel: nextBoard[el].yin
            });
          }
          if (prevBoard[el].yang !== nextBoard[el].yang) {
            this.emit("node:stateChanged", {
              player,
              element: el,
              polarity: Polarity.YANG,
              prevLevel: prevBoard[el].yang,
              newLevel: nextBoard[el].yang
            });
          }
        }
      }
      if (!prevState.isGameOver && nextState.isGameOver) {
        this.emit("game:over", {
          winner: nextState.winner,
          endReason: nextState.endReason
        });
      }
    }
  }
  function createPRNG(initialSeed = Date.now()) {
    let state = Math.floor(initialSeed) >>> 0;
    return {
      next() {
        state = state + 1831565813 | 0;
        let t = Math.imul(state ^ state >>> 15, 1 | state);
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
      },
      nextInt(min, max) {
        const lower = Math.ceil(min);
        const upper = Math.floor(max);
        if (lower > upper) {
          throw new Error(`Invalid range: min (${min}) must be <= max (${max})`);
        }
        const range = upper - lower + 1;
        return lower + Math.floor(this.next() * range);
      },
      getState() {
        return state;
      }
    };
  }
  function drawTianGan(prng) {
    const index = prng.nextInt(0, TIAN_GAN_LIST.length - 1);
    return TIAN_GAN_LIST[index];
  }
  var TurnPhase = /* @__PURE__ */ ((TurnPhase2) => {
    TurnPhase2["START_TURN"] = "START_TURN";
    TurnPhase2["EXECUTE_ACTION"] = "EXECUTE_ACTION";
    TurnPhase2["RESOLVE_BURST"] = "RESOLVE_BURST";
    TurnPhase2["END_TURN"] = "END_TURN";
    TurnPhase2["GAME_OVER"] = "GAME_OVER";
    return TurnPhase2;
  })(TurnPhase || {});
  class TurnManager {
    constructor(options = {}) {
      __publicField(this, "state");
      __publicField(this, "prng");
      __publicField(this, "resolver");
      __publicField(this, "eventBus");
      __publicField(this, "phase");
      __publicField(this, "currentTianGan", null);
      __publicField(this, "isExtraTurn", false);
      __publicField(this, "candidateActions", []);
      this.state = options.initialState ?? createInitialGameState();
      this.prng = options.prng ?? createPRNG();
      this.resolver = options.resolver ?? new ActionResolver();
      this.eventBus = options.eventBus ?? new EventBus();
      this.phase = this.state.isGameOver ? "GAME_OVER" : "START_TURN";
      this.currentTianGan = this.state.currentTianGan ?? null;
    }
    /**
     * 获取当前游戏全局状态
     */
    getState() {
      return this.state;
    }
    /**
     * 获取当前抽取的天干信息
     */
    getCurrentTianGan() {
      return this.currentTianGan;
    }
    /**
     * 当前是否处于爆发连动带来的额外行动中
     */
    isExtraTurnActive() {
      return this.isExtraTurn;
    }
    /**
     * 获取当前回合所处的生命周期阶段
     */
    getCurrentPhase() {
      return this.phase;
    }
    /**
     * 获取当前阶段的合法候选动作列表
     */
    getAvailableActions() {
      return [...this.candidateActions];
    }
    /**
     * 获取当前使用的 EventBus 实例
     */
    getEventBus() {
      return this.eventBus;
    }
    /**
     * 获取当前使用的 PRNG 实例
     */
    getPRNG() {
      return this.prng;
    }
    /**
     * 开始新回合：抽取天干并生成合法候选动作列表
     * 若当前处于连动额外行动 (isExtraTurn=true)，会自动过滤掉 BURST 与 BURST_ATK
     */
    startTurn() {
      if (this.state.isGameOver) {
        this.phase = "GAME_OVER";
        this.candidateActions = [];
        return [];
      }
      if (this.state.lockedGuiYuan?.P1 && this.state.currentPlayer === "P2") {
        this.phase = "START_TURN";
        this.eventBus.emit("turn:start", {
          round: this.state.round,
          player: "P2",
          isExtraTurn: false
        });
        const tianGan = drawTianGan(this.prng);
        this.currentTianGan = tianGan;
        this.state = {
          ...this.state,
          currentTianGan: tianGan
        };
        this.eventBus.emit("tiangan:draw", {
          tianGan
        });
        const p2Board = this.state.players.P2.board;
        const success = canTianGanLightUnlightedSide(p2Board, tianGan);
        let nextP2Board = p2Board;
        let nextLockedGuiYuan = {
          P1: true,
          P2: false
        };
        let winner = "P1";
        if (success) {
          winner = "P2";
          nextLockedGuiYuan = {
            P1: true,
            P2: true
          };
          const unlighted = getUnlightedSide(p2Board);
          if (unlighted) {
            nextP2Board = {
              ...p2Board,
              [unlighted.element]: {
                ...p2Board[unlighted.element],
                [unlighted.polarity]: clampNodeLevel(
                  p2Board[unlighted.element][unlighted.polarity] + 1
                )
              }
            };
          }
        } else {
          winner = "P1";
        }
        this.eventBus.emit("showdown:draw", {
          round: this.state.round,
          player: "P2",
          tianGan,
          success,
          winner
        });
        const prevState = this.state;
        this.state = {
          ...this.state,
          isGameOver: true,
          winner,
          endReason: "GUI_YUAN",
          lockedGuiYuan: nextLockedGuiYuan,
          players: {
            ...this.state.players,
            P2: {
              ...this.state.players.P2,
              board: nextP2Board
            }
          }
        };
        this.phase = "GAME_OVER";
        this.candidateActions = [];
        this.isExtraTurn = false;
        this.eventBus.diffAndEmit(prevState, this.state);
        this.eventBus.emit("turn:end", {
          round: prevState.round,
          player: "P2"
        });
        return [];
      }
      this.phase = "START_TURN";
      this.eventBus.emit("turn:start", {
        round: this.state.round,
        player: this.state.currentPlayer,
        isExtraTurn: this.isExtraTurn
      });
      this.currentTianGan = drawTianGan(this.prng);
      this.state = {
        ...this.state,
        currentTianGan: this.currentTianGan
      };
      this.eventBus.emit("tiangan:draw", {
        tianGan: this.currentTianGan
      });
      this.candidateActions = getAvailableActions(this.state, this.currentTianGan, {
        isExtraTurn: this.isExtraTurn
      });
      this.phase = "EXECUTE_ACTION";
      return [...this.candidateActions];
    }
    /**
     * 执行指定动作
     * 包含合法性校验、爆发连动限制、状态递增与事件广播
     */
    executeAction(action) {
      if (this.state.isGameOver) {
        this.phase = "GAME_OVER";
        return {
          nextState: this.state,
          success: false,
          scoreDelta: 0,
          extraTurn: false,
          message: "对局已结束"
        };
      }
      if (this.phase !== "EXECUTE_ACTION" || !this.currentTianGan) {
        return {
          nextState: this.state,
          success: false,
          scoreDelta: 0,
          extraTurn: false,
          message: "当前不在动作执行阶段，请先调用 startTurn()"
        };
      }
      if (action.player && action.player !== this.state.currentPlayer) {
        return {
          nextState: this.state,
          success: false,
          scoreDelta: 0,
          extraTurn: false,
          message: `当前不是玩家 ${action.player} 的行动回合`
        };
      }
      if (this.isExtraTurn && (action.actionType === ActionType.BURST || action.actionType === ActionType.BURST_ATK)) {
        return {
          nextState: this.state,
          success: false,
          scoreDelta: 0,
          extraTurn: false,
          message: "连动行动中禁止再次使用爆发动作"
        };
      }
      const matchedCandidate = this.candidateActions.find((c) => this.isActionMatch(c, action));
      if (!matchedCandidate) {
        return {
          nextState: this.state,
          success: false,
          scoreDelta: 0,
          extraTurn: false,
          message: "非法动作：不在当前合法候选列表中"
        };
      }
      const fullAction = {
        ...matchedCandidate,
        ...action,
        player: this.state.currentPlayer
      };
      this.eventBus.emit("action:execute", { action: fullAction });
      const prevState = this.state;
      const result = this.resolver.resolve(this.state, fullAction);
      if (!result.success) {
        return result;
      }
      this.phase = "RESOLVE_BURST";
      const wasExtraTurn = this.isExtraTurn;
      if (result.extraTurn && !wasExtraTurn) {
        this.isExtraTurn = true;
        this.eventBus.emit("burst:extra_turn", { player: fullAction.player });
      } else if (wasExtraTurn) {
        this.isExtraTurn = false;
      }
      this.state = result.nextState;
      this.eventBus.emit("action:executed", {
        player: fullAction.player,
        actionType: fullAction.actionType,
        scoreDelta: result.scoreDelta,
        extraTurn: result.extraTurn
      });
      this.eventBus.diffAndEmit(prevState, this.state);
      this.eventBus.emit("turn:end", {
        round: prevState.round,
        player: prevState.currentPlayer
      });
      if (this.state.isGameOver) {
        this.phase = "GAME_OVER";
        this.isExtraTurn = false;
      } else {
        this.phase = "END_TURN";
      }
      return result;
    }
    /**
     * 手动结束当前回合，将状态推进至 START_TURN 准备下一回合
     */
    endTurn() {
      if (this.state.isGameOver) {
        this.phase = "GAME_OVER";
        return;
      }
      this.phase = "START_TURN";
    }
    /**
     * 单步执行驱动方法：自动完成 startTurn 与 executeAction
     * 若未提供 action，则默认选择首个候选动作 (通常为 AUTO)
     */
    step(action) {
      if (this.state.isGameOver) {
        this.phase = "GAME_OVER";
        return {
          nextState: this.state,
          success: false,
          scoreDelta: 0,
          extraTurn: false,
          // Stryker disable next-line StringLiteral: 终局提示文案不参与断言（不可观测）
          message: "对局已结束"
        };
      }
      if (this.phase === "START_TURN" || this.phase === "END_TURN") {
        this.startTurn();
      }
      if (this.state.isGameOver) {
        return {
          nextState: this.state,
          success: true,
          scoreDelta: 0,
          extraTurn: false,
          message: "终轮天命揭牌决胜已完成"
        };
      }
      const actionToExecute = action ?? this.candidateActions[0];
      if (!actionToExecute) {
        return {
          nextState: this.state,
          // Stryker disable next-line BooleanLiteral: 不可达的兜底返回
          success: false,
          scoreDelta: 0,
          // Stryker disable next-line BooleanLiteral: 不可达的兜底返回
          extraTurn: false,
          // Stryker disable next-line StringLiteral: 不可达的兜底返回
          message: "无可用动作"
        };
      }
      return this.executeAction(actionToExecute);
    }
    /**
     * 策略驱动执行：根据传入的决策策略函数完成当前回合
     */
    executeTurn(strategy) {
      if (this.state.isGameOver) {
        this.phase = "GAME_OVER";
        return {
          nextState: this.state,
          success: false,
          scoreDelta: 0,
          extraTurn: false,
          // Stryker disable next-line StringLiteral: 终局提示文案不参与断言（不可观测）
          message: "对局已结束"
        };
      }
      if (this.phase === "START_TURN" || this.phase === "END_TURN") {
        this.startTurn();
      }
      if (this.state.isGameOver) {
        return {
          nextState: this.state,
          success: true,
          scoreDelta: 0,
          extraTurn: false,
          // Stryker disable next-line StringLiteral: 终局提示文案不参与断言（不可观测）
          message: "终轮天命揭牌决胜已完成"
        };
      }
      const chosenAction = strategy(this.state, this.currentTianGan, this.candidateActions);
      return this.executeAction(chosenAction);
    }
    /**
     * 策略驱动执行别名
     */
    executeTurnWithStrategy(strategy) {
      return this.executeTurn(strategy);
    }
    /**
     * 匹配候选动作与传入动作的合法性
     */
    isActionMatch(candidate, action) {
      if (candidate.actionType !== action.actionType) {
        return false;
      }
      const player = action.player ?? this.state.currentPlayer;
      if (candidate.player !== player) {
        return false;
      }
      if (action.element !== void 0 && candidate.element !== action.element) {
        return false;
      }
      if (action.sourceElement !== void 0 && candidate.sourceElement !== action.sourceElement) {
        return false;
      }
      if (action.polarity !== void 0 && candidate.polarity !== action.polarity) {
        return false;
      }
      if (action.consumePolarity !== void 0 && candidate.consumePolarity !== action.consumePolarity) {
        return false;
      }
      if ((candidate.actionType === ActionType.BURST || candidate.actionType === ActionType.BURST_ATK) && action.sourceElement === void 0) {
        return false;
      }
      return true;
    }
  }
  const DEFAULT_STRATEGY_WEIGHTS = {
    repairDamage: 120,
    reachGuiYi: 90,
    lightVoid: 40,
    reachKangJi: 30,
    guiyuanProgress: 35,
    breakOpponentGuiYi: 80,
    causeDamage: 60,
    suppressNode: 30,
    burstExtraTurn: 70,
    scoreDeltaWeight: 1,
    winReward: 1e4,
    baseActionBias: {}
  };
  class ActionEvaluator {
    constructor(resolver = new ActionResolver()) {
      __publicField(this, "resolver");
      this.resolver = resolver;
    }
    /**
     * 评估单个动作的综合价值
     */
    evaluate(state, tianGan, action, weights = DEFAULT_STRATEGY_WEIGHTS, rules) {
      const simulatedState = {
        ...state,
        currentTianGan: tianGan
      };
      const result = this.resolver.resolve(simulatedState, action);
      if (!result.success) {
        return {
          action,
          score: -999999,
          breakdown: {
            repairScore: 0,
            unityScore: 0,
            suppressionScore: 0,
            burstScore: 0,
            scoreDeltaPoints: 0,
            biasScore: 0,
            totalScore: -999999
          }
        };
      }
      const activePlayerId = action.player;
      const opponentPlayerId = activePlayerId === "P1" ? "P2" : "P1";
      const prevActive = state.players[activePlayerId].board;
      const nextActive = result.nextState.players[activePlayerId].board;
      const prevOpponent = state.players[opponentPlayerId].board;
      const nextOpponent = result.nextState.players[opponentPlayerId].board;
      const elements = Object.values(WuXing);
      let repairScore = 0;
      for (const el of elements) {
        if (prevActive[el].yin === -1 && nextActive[el].yin > -1) {
          repairScore += weights.repairDamage;
        }
        if (prevActive[el].yang === -1 && nextActive[el].yang > -1) {
          repairScore += weights.repairDamage;
        }
      }
      let unityScore = 0;
      let prevGuiYiCount = 0;
      let nextGuiYiCount = 0;
      for (const el of elements) {
        const prevNode = prevActive[el];
        const nextNode = nextActive[el];
        const prevIsGuiYi = isNodeGuiYi(prevNode);
        const nextIsGuiYi = isNodeGuiYi(nextNode);
        if (prevIsGuiYi) prevGuiYiCount++;
        if (nextIsGuiYi) nextGuiYiCount++;
        if (!prevIsGuiYi && nextIsGuiYi) {
          unityScore += weights.reachGuiYi;
        } else if (prevIsGuiYi && !nextIsGuiYi) {
          unityScore -= weights.reachGuiYi * 0.5;
        }
        if (prevNode.yin === 0 && nextNode.yin >= 1) {
          unityScore += weights.lightVoid;
        }
        if (prevNode.yang === 0 && nextNode.yang >= 1) {
          unityScore += weights.lightVoid;
        }
        if (prevNode.yin < 2 && nextNode.yin === 2) {
          unityScore += weights.reachKangJi * 0.5;
        }
        if (prevNode.yang < 2 && nextNode.yang === 2) {
          unityScore += weights.reachKangJi * 0.5;
        }
        if (!isNodeKangJi(prevNode) && isNodeKangJi(nextNode)) {
          unityScore += weights.reachKangJi * 0.5;
        }
      }
      const guiYiDelta = nextGuiYiCount - prevGuiYiCount;
      if (guiYiDelta > 0) {
        unityScore += guiYiDelta * weights.guiyuanProgress;
      }
      unityScore += nextGuiYiCount * (weights.guiyuanProgress * 0.2);
      if (isBoardGuiYuan(nextActive)) {
        unityScore += weights.winReward ?? 500;
      }
      let suppressionScore = 0;
      for (const el of elements) {
        const prevOpNode = prevOpponent[el];
        const nextOpNode = nextOpponent[el];
        if (isNodeGuiYi(prevOpNode) && !isNodeGuiYi(nextOpNode)) {
          suppressionScore += weights.breakOpponentGuiYi;
        }
        if (prevOpNode.yin >= 0 && nextOpNode.yin === -1) {
          suppressionScore += weights.causeDamage;
        }
        if (prevOpNode.yang >= 0 && nextOpNode.yang === -1) {
          suppressionScore += weights.causeDamage;
        }
        if (nextOpNode.yin < prevOpNode.yin) {
          const diff = prevOpNode.yin - nextOpNode.yin;
          suppressionScore += diff * weights.suppressNode;
        }
        if (nextOpNode.yang < prevOpNode.yang) {
          const diff = prevOpNode.yang - nextOpNode.yang;
          suppressionScore += diff * weights.suppressNode;
        }
      }
      let burstScore = 0;
      if (result.extraTurn) {
        burstScore += weights.burstExtraTurn;
      }
      const scoreWeight = weights.scoreDeltaWeight ?? 1;
      const scoreDeltaPoints = rules?.isBoardOnly ? 0 : result.scoreDelta * scoreWeight;
      const biasScore = weights.baseActionBias?.[action.actionType] ?? 0;
      const totalScore = repairScore + unityScore + suppressionScore + burstScore + scoreDeltaPoints + biasScore;
      return {
        action,
        score: totalScore,
        breakdown: {
          repairScore,
          unityScore,
          suppressionScore,
          burstScore,
          scoreDeltaPoints,
          biasScore,
          totalScore
        }
      };
    }
    /**
     * 评估一组候选动作并返回打分列表
     */
    evaluateAll(state, tianGan, actions, weights = DEFAULT_STRATEGY_WEIGHTS, rules) {
      return actions.map((action) => this.evaluate(state, tianGan, action, weights, rules));
    }
  }
  const BALANCED_WEIGHTS = {
    repairDamage: 260,
    reachGuiYi: 240,
    lightVoid: 100,
    reachKangJi: 50,
    guiyuanProgress: 140,
    burstExtraTurn: 120,
    breakOpponentGuiYi: 100,
    causeDamage: 60,
    suppressNode: 30,
    scoreDeltaWeight: 0.8,
    winReward: 1e4,
    baseActionBias: {}
  };
  const RUSH_GUIYUAN_WEIGHTS = {
    repairDamage: 60,
    reachGuiYi: 280,
    lightVoid: 120,
    reachKangJi: 70,
    guiyuanProgress: 180,
    burstExtraTurn: 110,
    breakOpponentGuiYi: 25,
    causeDamage: 15,
    suppressNode: 10,
    scoreDeltaWeight: 0.8,
    winReward: 12e3,
    baseActionBias: {}
  };
  const AGGRESSIVE_WEIGHTS = {
    repairDamage: 50,
    reachGuiYi: 40,
    lightVoid: 25,
    reachKangJi: 20,
    guiyuanProgress: 20,
    burstExtraTurn: 80,
    breakOpponentGuiYi: 220,
    causeDamage: 160,
    suppressNode: 90,
    scoreDeltaWeight: 0.8,
    winReward: 1e4,
    baseActionBias: {}
  };
  const DEFENSIVE_WEIGHTS = {
    repairDamage: 320,
    reachGuiYi: 110,
    lightVoid: 70,
    reachKangJi: 40,
    guiyuanProgress: 40,
    burstExtraTurn: 40,
    breakOpponentGuiYi: 50,
    causeDamage: 30,
    suppressNode: 20,
    scoreDeltaWeight: 0.8,
    winReward: 1e4,
    baseActionBias: {}
  };
  const PURE_RUSH_WEIGHTS = {
    repairDamage: 120,
    reachGuiYi: 300,
    lightVoid: 120,
    reachKangJi: 60,
    guiyuanProgress: 200,
    burstExtraTurn: 120,
    breakOpponentGuiYi: 0,
    causeDamage: 0,
    suppressNode: 0,
    scoreDeltaWeight: 0,
    winReward: 1e4,
    baseActionBias: {}
  };
  const PURE_SUPPRESS_WEIGHTS = {
    repairDamage: 0,
    reachGuiYi: 0,
    lightVoid: 0,
    reachKangJi: 0,
    guiyuanProgress: 0,
    burstExtraTurn: 0,
    breakOpponentGuiYi: 300,
    causeDamage: 200,
    suppressNode: 100,
    scoreDeltaWeight: 0,
    winReward: 0,
    baseActionBias: {}
  };
  const SCORE_STRIPPED_WEIGHTS = {
    ...BALANCED_WEIGHTS,
    scoreDeltaWeight: 0
  };
  function createStrategy(weights, options = {}) {
    const mergedWeights = {
      ...DEFAULT_STRATEGY_WEIGHTS,
      ...weights
    };
    const evaluator = options.evaluator ?? new ActionEvaluator();
    return (state, tianGan, availableActions) => {
      const actions = availableActions && availableActions.length > 0 ? availableActions : getAvailableActions(state, tianGan);
      if (actions.length === 0) {
        return {
          actionType: ActionType.AUTO,
          player: state.currentPlayer,
          element: tianGan.element,
          polarity: tianGan.polarity
        };
      }
      if (actions.length === 1) {
        return actions[0];
      }
      const scored = evaluator.evaluateAll(state, tianGan, actions, mergedWeights, options.rules);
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
  function createScoreBoundStrategy(weights, config, rules) {
    return createStrategy(weights, {
      evaluator: new ActionEvaluator(new ActionResolver(new ScoreCalculator(config))),
      rules
    });
  }
  createStrategy(BALANCED_WEIGHTS);
  createStrategy(RUSH_GUIYUAN_WEIGHTS);
  createStrategy(AGGRESSIVE_WEIGHTS);
  createStrategy(DEFENSIVE_WEIGHTS);
  createScoreBoundStrategy(
    PURE_RUSH_WEIGHTS,
    POINTS_CONFIG
  );
  createScoreBoundStrategy(
    PURE_SUPPRESS_WEIGHTS,
    POINTS_CONFIG
  );
  createScoreBoundStrategy(
    SCORE_STRIPPED_WEIGHTS,
    POINTS_CONFIG
  );
  const THEME = {
    deep: "#0c252d",
    panel: "#102e35",
    panelRaised: "#183a40",
    edge: "#36565a",
    ivory: "#f4ead2",
    muted: "#a3b8b3",
    gold: "#d8b876",
    jade: "#80d6ba",
    rival: "#86b8cb",
    /**
     * 候选标记的专属强调色：故意**不取任何五行色、也不取节点级状态的金**。
     * 之前用元素色加亮时，亮底（点亮 / 加持）上趋近白，与「加持」的径向光晕读成同一种东西（金最明显）；
     * 换成一个盘面上不存在的色相，靠**色相**而不是明暗区分，任何底色上都读得出来。
     */
    candidate: "#8d76c9",
    candidateDeep: "#6f5aa8",
    candidateLit: "#cfc2ee",
    font: '"PingFang SC", "Microsoft YaHei", sans-serif'
  };
  function traceRoundedRect(ctx, x, y, width, height, radius) {
    const r = Math.max(0, Math.min(radius, width / 2, height / 2));
    ctx.beginPath();
    if (typeof ctx.roundRect === "function") {
      ctx.roundRect(x, y, width, height, r);
    } else {
      ctx.rect(x, y, width, height);
    }
  }
  function drawPanel(ctx, x, y, width, height, accent = THEME.edge, fill = THEME.panel, radius = 11) {
    const translucentFill = fill === THEME.panel ? "rgba(14, 38, 45, 0.78)" : fill === THEME.deep ? "rgba(10, 28, 36, 0.76)" : fill === THEME.panelRaised ? "rgba(22, 54, 60, 0.84)" : fill;
    ctx.fillStyle = translucentFill;
    traceRoundedRect(ctx, x, y, width, height, radius);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1;
    traceRoundedRect(
      ctx,
      x + 0.5,
      y + 0.5,
      Math.max(0, width - 1),
      Math.max(0, height - 1),
      Math.max(0, radius - 0.5)
    );
    ctx.stroke();
    if (width > 6 && height > 6) {
      ctx.strokeStyle = "rgba(216, 184, 118, 0.16)";
      ctx.lineWidth = 1;
      traceRoundedRect(ctx, x + 1.5, y + 1.5, width - 3, height - 3, Math.max(0, radius - 1.5));
      ctx.stroke();
    }
  }
  function drawLandscape(ctx, width, height) {
    if (typeof ctx.createLinearGradient === "function") {
      const sky = ctx.createLinearGradient(0, 0, 0, height);
      sky.addColorStop(0, "#090e1a");
      sky.addColorStop(0.55, "#111b2e");
      sky.addColorStop(1, "#161420");
      ctx.fillStyle = sky;
    } else {
      ctx.fillStyle = "#090e1a";
    }
    ctx.fillRect(0, 0, width, height);
    const span = Math.min(width, height);
    if (typeof ctx.createRadialGradient === "function") {
      const nebula = ctx.createRadialGradient(
        width * 0.56,
        height * 0.34,
        8,
        width * 0.56,
        height * 0.34,
        span * 0.85
      );
      nebula.addColorStop(0, "rgba(38, 62, 104, 0.2)");
      nebula.addColorStop(0.55, "rgba(20, 32, 58, 0.08)");
      nebula.addColorStop(1, "rgba(9, 14, 26, 0)");
      ctx.fillStyle = nebula;
      ctx.fillRect(0, 0, width, height);
    }
    const upperLimit = Math.max(1, Math.round(height * 0.56));
    for (let index = 0; index < 44; index += 1) {
      const sx = (index * 97 + 29) % Math.max(1, width);
      const sy = (index * 131 + 19) % upperLimit;
      const heightFade = 1 - sy / upperLimit;
      const alpha = (0.08 + index % 5 * 0.045) * (0.45 + 0.55 * heightFade);
      const size = index % 9 === 0 ? 1.6 : 1;
      ctx.fillStyle = index % 3 === 0 ? `rgba(205, 224, 255, ${alpha.toFixed(3)})` : `rgba(244, 234, 210, ${alpha.toFixed(3)})`;
      ctx.fillRect(sx, sy, size, size);
    }
    const mountainColors = [
      "rgba(18, 28, 50, 0.42)",
      "rgba(13, 20, 38, 0.62)",
      "rgba(9, 13, 25, 0.82)"
    ];
    const steps = 40;
    for (let layer = 0; layer < 3; layer += 1) {
      const base = height * (0.76 + layer * 0.065);
      const amp = span * (0.065 - layer * 0.014);
      const points = [];
      for (let step = 0; step <= steps; step += 1) {
        const t = step / steps;
        const x = width * t;
        const wave = Math.sin(t * Math.PI * (1.8 + layer * 0.4) + layer * 1.7) * 0.55 + Math.sin(t * Math.PI * (3.2 + layer * 0.6) + layer * 0.9) * 0.3 + Math.cos(t * Math.PI * 0.9 + layer) * 0.15;
        points.push({ x, y: base - (wave + 0.8) * amp });
      }
      ctx.beginPath();
      ctx.moveTo(0, height);
      ctx.lineTo(points[0].x, points[0].y);
      for (let i = 1; i < points.length - 1; i += 1) {
        const xc = (points[i].x + points[i + 1].x) / 2;
        const yc = (points[i].y + points[i + 1].y) / 2;
        ctx.quadraticCurveTo(points[i].x, points[i].y, xc, yc);
      }
      const last = points[points.length - 1];
      ctx.lineTo(last.x, last.y);
      ctx.lineTo(width, height);
      ctx.closePath();
      ctx.fillStyle = mountainColors[layer];
      ctx.fill();
    }
    if (typeof ctx.createLinearGradient === "function") {
      const mistTop = height * 0.68;
      const mist = ctx.createLinearGradient(0, mistTop, 0, height);
      mist.addColorStop(0, "rgba(22, 30, 52, 0)");
      mist.addColorStop(0.5, "rgba(24, 34, 58, 0.22)");
      mist.addColorStop(1, "rgba(12, 16, 28, 0.52)");
      ctx.fillStyle = mist;
      ctx.fillRect(0, mistTop, width, height - mistTop);
    }
  }
  const WUXING_PALETTE = {
    [WuXing.WOOD]: { name: "木", main: "#63ba8c", light: "#b4e7be", dark: "#294f42" },
    [WuXing.FIRE]: { name: "火", main: "#e38c70", light: "#ffd0aa", dark: "#653e37" },
    [WuXing.EARTH]: { name: "土", main: "#c3a16a", light: "#ecdbab", dark: "#60543a" },
    [WuXing.METAL]: { name: "金", main: "#cbd5cd", light: "#f5f1de", dark: "#5e7378" },
    [WuXing.WATER]: { name: "水", main: "#75b4cb", light: "#bce4eb", dark: "#315363" }
  };
  const ENERGY_ORB_PALETTE = {
    [WuXing.WOOD]: {
      yin: "#147a58",
      yinRim: "#38cc96",
      yang: "#98f5be",
      yangRim: "#d9ffea",
      glow: "#4fd18b"
    },
    [WuXing.FIRE]: {
      yin: "#8c2d19",
      yinRim: "#eb6538",
      yang: "#ffb36b",
      yangRim: "#ffe8c2",
      glow: "#f26d5b"
    },
    [WuXing.EARTH]: {
      yin: "#7a4b12",
      yinRim: "#d99b38",
      yang: "#ffe07a",
      yangRim: "#fff5cc",
      glow: "#d9a74a"
    },
    [WuXing.METAL]: {
      yin: "#394b63",
      yinRim: "#7f9bbd",
      yang: "#fff2c6",
      yangRim: "#ffffff",
      glow: "#e6d8ad"
    },
    [WuXing.WATER]: {
      yin: "#163d73",
      yinRim: "#3e88db",
      yang: "#9ee8ff",
      yangRim: "#e0f8ff",
      glow: "#5ca8e6"
    }
  };
  const CENTER_RUNE_STYLES = {
    [WuXing.WOOD]: { main: "#4fd18b", light: "#b8f7d4", dark: "#143627" },
    [WuXing.FIRE]: { main: "#f26d5b", light: "#ffd4c2", dark: "#3d1514" },
    [WuXing.EARTH]: { main: "#d9a74a", light: "#ffebb3", dark: "#36260f" },
    [WuXing.METAL]: { main: "#e6d8ad", light: "#fff9e6", dark: "#2c2920" },
    [WuXing.WATER]: { main: "#5ca8e6", light: "#c4e7ff", dark: "#112840" }
  };
  function tracePolygon(ctx, sides, r, offsetAngle = 0) {
    ctx.beginPath();
    for (let i = 0; i < sides; i += 1) {
      const a = offsetAngle + i * Math.PI * 2 / sides;
      const vx = Math.cos(a) * r;
      const vy = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(vx, vy);
      else ctx.lineTo(vx, vy);
    }
    ctx.closePath();
  }
  function traceStar(ctx, points, outerR, innerR, offsetAngle = 0) {
    ctx.beginPath();
    const total = points * 2;
    for (let i = 0; i < total; i += 1) {
      const a = offsetAngle + i * Math.PI / points;
      const r = i % 2 === 0 ? outerR : innerR;
      const vx = Math.cos(a) * r;
      const vy = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(vx, vy);
      else ctx.lineTo(vx, vy);
    }
    ctx.closePath();
  }
  function traceWaveCircle(ctx, baseR, amp, waves, phase) {
    const steps = 36;
    ctx.beginPath();
    for (let i = 0; i <= steps; i += 1) {
      const a = i / steps * Math.PI * 2;
      const r = baseR + Math.sin(a * waves + phase) * amp;
      const vx = Math.cos(a) * r;
      const vy = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(vx, vy);
      else ctx.lineTo(vx, vy);
    }
    ctx.closePath();
  }
  function drawElementRuneFrame(ctx, element, outerR, style, isYang, animTick) {
    const orbPal = ENERGY_ORB_PALETTE[element];
    const rimHighlight = isYang ? orbPal.yangRim : orbPal.yinRim;
    const innerStroke = isYang ? "#fff5cc" : orbPal.yinRim;
    const innerR = outerR * 0.76;
    const strokeBackdropAndRim = () => {
      if (typeof ctx.createRadialGradient === "function") {
        const bg = ctx.createRadialGradient(0, -outerR * 0.16, outerR * 0.1, 0, 0, outerR);
        if (isYang) {
          bg.addColorStop(0, orbPal.yangRim);
          bg.addColorStop(0.62, orbPal.yang);
          bg.addColorStop(1, orbPal.glow);
        } else {
          bg.addColorStop(0, orbPal.yin);
          bg.addColorStop(0.75, style.dark);
          bg.addColorStop(1, "#090e1c");
        }
        ctx.fillStyle = bg;
      } else {
        ctx.fillStyle = isYang ? orbPal.yang : orbPal.yin;
      }
      ctx.fill();
      ctx.lineJoin = "round";
      ctx.strokeStyle = isYang ? "rgba(32, 20, 8, 0.85)" : "rgba(8, 12, 24, 0.92)";
      ctx.lineWidth = 2.6;
      ctx.stroke();
      ctx.strokeStyle = isYang ? orbPal.yangRim : orbPal.yinRim;
      ctx.lineWidth = isYang ? 1.8 : 1.5;
      ctx.stroke();
    };
    switch (element) {
      case WuXing.WOOD: {
        tracePolygon(ctx, 6, outerR, -Math.PI / 2);
        strokeBackdropAndRim();
        tracePolygon(ctx, 6, innerR, -Math.PI / 2 + Math.PI / 6);
        ctx.strokeStyle = innerStroke;
        ctx.lineWidth = 1.05;
        ctx.stroke();
        ctx.fillStyle = rimHighlight;
        for (let i = 0; i < 6; i += 1) {
          const a = -Math.PI / 2 + i * Math.PI / 3;
          ctx.beginPath();
          ctx.arc(Math.cos(a) * outerR * 0.88, Math.sin(a) * outerR * 0.88, 1.35, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }
      case WuXing.FIRE: {
        traceStar(ctx, 4, outerR * 1.08, outerR * 0.72, -Math.PI / 2);
        strokeBackdropAndRim();
        tracePolygon(ctx, 4, innerR * 0.92, 0);
        ctx.strokeStyle = innerStroke;
        ctx.lineWidth = 1.1;
        ctx.stroke();
        break;
      }
      case WuXing.EARTH: {
        ctx.beginPath();
        ctx.arc(0, 0, outerR, 0, Math.PI * 2);
        strokeBackdropAndRim();
        const sq = innerR * 0.88;
        ctx.beginPath();
        ctx.rect(-sq, -sq, sq * 2, sq * 2);
        ctx.strokeStyle = innerStroke;
        ctx.lineWidth = 1.15;
        ctx.stroke();
        for (let i = 0; i < 8; i += 1) {
          const a = i * Math.PI / 4;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * (outerR * 0.84), Math.sin(a) * (outerR * 0.84));
          ctx.lineTo(Math.cos(a) * (outerR * 0.96), Math.sin(a) * (outerR * 0.96));
          ctx.strokeStyle = rimHighlight;
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
        break;
      }
      case WuXing.METAL: {
        traceStar(ctx, 4, outerR * 1.12, outerR * 0.56, -Math.PI / 4);
        strokeBackdropAndRim();
        ctx.beginPath();
        ctx.arc(0, 0, innerR * 0.82, 0, Math.PI * 2);
        ctx.strokeStyle = innerStroke;
        ctx.lineWidth = 1.1;
        ctx.stroke();
        break;
      }
      case WuXing.WATER: {
        const phase = animTick * 0.05;
        traceWaveCircle(ctx, outerR * 0.97, outerR * 0.055, 6, phase);
        strokeBackdropAndRim();
        traceWaveCircle(ctx, innerR * 0.94, outerR * 0.04, 6, -phase);
        ctx.strokeStyle = innerStroke;
        ctx.lineWidth = 1.05;
        ctx.stroke();
        break;
      }
    }
    ctx.beginPath();
    ctx.arc(0, 0, outerR * 1.08, 0, Math.PI * 2);
    ctx.strokeStyle = isYang ? "rgba(255, 224, 130, 0.9)" : "rgba(110, 158, 224, 0.58)";
    ctx.lineWidth = isYang ? 1.7 : 1.15;
    ctx.stroke();
  }
  function drawCenterTianGanRune(ctx, centerX, centerY, tg, animTick, radius = 28) {
    const style = CENTER_RUNE_STYLES[tg.element] ?? CENTER_RUNE_STYLES[WuXing.WOOD];
    const orbPal = ENERGY_ORB_PALETTE[tg.element] ?? ENERGY_ORB_PALETTE[WuXing.WOOD];
    const isYang = tg.polarity === Polarity.YANG;
    const pulse = 0.5 + 0.5 * Math.sin(animTick * 0.06);
    const rot = animTick * 4e-3;
    const outerR = radius * 1.12;
    ctx.save();
    if (typeof ctx.createRadialGradient === "function") {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const glowR = outerR * (1.38 + 0.06 * pulse);
      const grad = ctx.createRadialGradient(centerX, centerY, outerR * 0.45, centerX, centerY, glowR);
      grad.addColorStop(0, isYang ? "#fff5cc" : orbPal.yinRim);
      grad.addColorStop(0.55, isYang ? orbPal.yang : "#28457a");
      grad.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.globalAlpha *= isYang ? 0.28 + 0.07 * pulse : 0.16 + 0.04 * pulse;
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(centerX, centerY, glowR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.save();
    ctx.translate(centerX, centerY);
    ctx.rotate(rot);
    drawElementRuneFrame(ctx, tg.element, outerR, style, isYang, animTick);
    ctx.restore();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    const charFontSize = Math.round(Math.max(15, Math.min(26, radius * 0.92)));
    ctx.font = `bold ${charFontSize}px ${THEME.font}`;
    if (typeof ctx.strokeText === "function") {
      ctx.strokeStyle = isYang ? "rgba(24, 16, 8, 0.92)" : "rgba(6, 10, 22, 0.95)";
      ctx.lineWidth = 3.4;
      ctx.strokeText(tg.name, centerX, centerY);
    }
    ctx.fillStyle = isYang ? "#fffdf2" : "#d9ecff";
    ctx.fillText(tg.name, centerX, centerY);
    ctx.restore();
  }
  function isAttackAction(actionType) {
    switch (actionType) {
      case ActionType.ATK:
      case ActionType.BURST_ATK:
        return true;
      case ActionType.AUTO:
      case ActionType.CONVERT:
      case ActionType.TRANS:
      case ActionType.BURST:
      case ActionType.DISSIPATE:
      case ActionType.PASS:
        return false;
      default: {
        const unhandled = actionType;
        throw new Error(`未处理的动作类型：${String(unhandled)}`);
      }
    }
  }
  function getActionTargetElement(act, fallbackElement) {
    const srcElem = act.sourceElement ?? act.element ?? fallbackElement ?? WuXing.WOOD;
    if (act.actionType === ActionType.TRANS || act.actionType === ActionType.BURST) {
      return act.targetElement ?? GENERATION_CYCLE[srcElem];
    }
    if (isAttackAction(act.actionType)) {
      return act.targetElement ?? OVERCOMING_CYCLE[srcElem];
    }
    return act.targetElement ?? act.element ?? srcElem;
  }
  function formatActionButton(act) {
    let label = "";
    let subLabel = "";
    let color = "#63b3ed";
    let isBurst = false;
    const srcElem = act.sourceElement ?? act.element ?? WuXing.WOOD;
    const srcName = WUXING_PALETTE[srcElem]?.name ?? "";
    const polName = act.polarity === Polarity.YANG ? "阳" : "阴";
    switch (act.actionType) {
      case ActionType.AUTO: {
        label = `吸纳 · ${srcName}${polName}`;
        subLabel = "";
        color = "#68d391";
        break;
      }
      case ActionType.CONVERT: {
        label = `调息 · 转${polName}`;
        subLabel = "";
        color = "#63b3ed";
        break;
      }
      case ActionType.TRANS: {
        const targetElem = getActionTargetElement(act);
        const targetName = WUXING_PALETTE[targetElem]?.name ?? "";
        label = `化 · ${srcName}→${targetName}`;
        subLabel = "";
        color = "#4fd1c5";
        break;
      }
      case ActionType.ATK: {
        const targetElem = getActionTargetElement(act);
        const targetName = WUXING_PALETTE[targetElem]?.name ?? "";
        label = `破 · 攻${targetName}`;
        subLabel = "";
        color = "#fc8181";
        break;
      }
      case ActionType.BURST: {
        const targetElem = getActionTargetElement(act);
        const targetName = WUXING_PALETTE[targetElem]?.name ?? "";
        label = `强化 · ${srcName}→${targetName}`;
        subLabel = "";
        color = "#f6e05e";
        isBurst = true;
        break;
      }
      case ActionType.BURST_ATK: {
        const targetElem = getActionTargetElement(act);
        const targetName = WUXING_PALETTE[targetElem]?.name ?? "";
        label = `强破 · 攻${targetName}`;
        subLabel = "";
        color = "#f56565";
        isBurst = true;
        break;
      }
      case ActionType.DISSIPATE: {
        label = `散气 · ${srcName}${polName}`;
        subLabel = "";
        color = "#e2e8f0";
        break;
      }
      case ActionType.PASS: {
        label = "消散 · 过牌";
        subLabel = "";
        color = "#a0aec0";
        break;
      }
    }
    return {
      label,
      subLabel,
      color,
      isBurst
    };
  }
  class Node {
    constructor() {
      __publicField(this, "x", 0);
      __publicField(this, "y", 0);
      __publicField(this, "scaleX", 1);
      __publicField(this, "scaleY", 1);
      /** 局部透明度，最终渲染透明度是整条祖先链的乘积。 */
      __publicField(this, "alpha", 1);
      __publicField(this, "visible", true);
      /** 局部命中矩形；不设置即不参与命中检测（触摸会穿透到下层节点）。 */
      __publicField(this, "hitArea", null);
      __publicField(this, "onTouchStart");
      __publicField(this, "onTouchEnd");
      /** 触摸被系统收回（来电 / 切后台 / 手势取消）时触发：只用来复位按压态，不得当作点击。 */
      __publicField(this, "onTouchCancel");
      __publicField(this, "onTap");
      __publicField(this, "onHoverEnter");
      __publicField(this, "onHoverLeave");
      __publicField(this, "_parent", null);
      __publicField(this, "_children", []);
    }
    get parent() {
      return this._parent;
    }
    get children() {
      return this._children;
    }
    /** 挂载子节点；若子节点已有父节点则先摘除（即「移动」而非「复制」）。 */
    addChild(child) {
      if (isSelfOrAncestorOf(child, this)) {
        throw new Error("场景树不允许成环：不能把自身或祖先挂为自己的子节点。");
      }
      child.removeFromParent();
      child._parent = this;
      this._children.push(child);
      return this;
    }
    /** 摘除子节点；不是自己的孩子时静默忽略。 */
    removeChild(child) {
      const index = this._children.indexOf(child);
      if (index < 0) {
        return;
      }
      this._children.splice(index, 1);
      child._parent = null;
    }
    removeFromParent() {
      this._parent?.removeChild(this);
    }
    /** 递归渲染：应用局部变换与透明度后先画自己，再按挂载顺序画子节点（后者覆盖前者）。 */
    render(ctx) {
      if (!this.visible || this.alpha <= 0) {
        return;
      }
      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.scale(this.scaleX, this.scaleY);
      ctx.globalAlpha *= this.alpha;
      this.renderSelf(ctx);
      for (const child of this._children) {
        child.render(ctx);
      }
      ctx.restore();
    }
    /** 子类在这里画自己；变换与透明度已由 `render` 就位。 */
    renderSelf(_ctx) {
    }
    /**
     * 自顶向下命中检测：`(x, y)` 与 `x` / `y` 同一坐标系（即父节点坐标系，根舞台即屏幕坐标）。
     * 命中时返回该节点，未命中返回 `null`。
     */
    hitTest(x, y) {
      if (!this.visible || this.alpha <= 0 || this.scaleX === 0 || this.scaleY === 0) {
        return null;
      }
      const localX = (x - this.x) / this.scaleX;
      const localY = (y - this.y) / this.scaleY;
      for (let index = this._children.length - 1; index >= 0; index -= 1) {
        const hit = this._children[index].hitTest(localX, localY);
        if (hit !== null) {
          return hit;
        }
      }
      return this.containsPoint(localX, localY) ? this : null;
    }
    /** 局部坐标是否落在命中区（默认取 `hitArea`）；子类可覆盖以实现圆形等异形命中区。 */
    containsPoint(localX, localY) {
      const area = this.hitArea;
      if (area === null) {
        return false;
      }
      return localX >= area.x && localX <= area.x + area.width && localY >= area.y && localY <= area.y + area.height;
    }
  }
  function isSelfOrAncestorOf(candidate, node) {
    for (let current = node; current !== null; current = current.parent) {
      if (current === candidate) {
        return true;
      }
    }
    return false;
  }
  class Container extends Node {
  }
  const FULL_WIDTH_RATIO = 1.2;
  const HALF_WIDTH_RATIO = 0.6;
  function isFullWidth(char) {
    return (char.codePointAt(0) ?? 0) >= 11904;
  }
  function estimateTextWidth(text, fontSize) {
    let fullWidthCount = 0;
    let totalCount = 0;
    for (const char of text) {
      totalCount += 1;
      if (isFullWidth(char)) {
        fullWidthCount += 1;
      }
    }
    const halfWidthCount = totalCount - fullWidthCount;
    return (fullWidthCount * FULL_WIDTH_RATIO + halfWidthCount * HALF_WIDTH_RATIO) * fontSize;
  }
  const PADDING_X = 16;
  const PADDING_Y = 12;
  const LABEL_FONT_SIZE = 15;
  const SUB_LABEL_FONT_SIZE = 11;
  const LABEL_LINE_HEIGHT = 22;
  const SUB_LABEL_LINE_HEIGHT = 16;
  const MIN_WIDTH = 80;
  const DEFAULT_PRESS_SCALE = 0.97;
  const DEFAULT_COLOR = THEME.jade;
  const SUB_LABEL_COLOR = THEME.muted;
  const DISABLED_COLOR = THEME.edge;
  class Button extends Node {
    constructor(options) {
      super();
      __publicField(this, "label");
      __publicField(this, "subLabel");
      __publicField(this, "color");
      /** 按下时的缩放系数。 */
      __publicField(this, "pressScale");
      __publicField(this, "tapHandler");
      __publicField(this, "pressHandler");
      __publicField(this, "releaseHandler");
      __publicField(this, "hoverEnterHandler");
      __publicField(this, "hoverLeaveHandler");
      __publicField(this, "_disabled");
      __publicField(this, "_pressed", false);
      __publicField(this, "_hovered", false);
      __publicField(this, "_width");
      __publicField(this, "_height");
      this.label = options.label;
      this.subLabel = options.subLabel ?? "";
      this.color = options.color ?? DEFAULT_COLOR;
      this.tapHandler = options.onTap;
      this.pressHandler = options.onPress;
      this.releaseHandler = options.onRelease;
      this.hoverEnterHandler = options.onHoverEnter;
      this.hoverLeaveHandler = options.onHoverLeave;
      this.pressScale = options.pressScale ?? DEFAULT_PRESS_SCALE;
      this._disabled = options.disabled ?? false;
      this._width = options.width ?? autoWidth(this.label, this.subLabel);
      this._height = options.height ?? autoHeight(this.subLabel);
      this.applySize();
      this.onTouchStart = () => this.press();
      this.onTouchEnd = () => this.release();
      this.onTouchCancel = () => this.release();
      this.onHoverEnter = () => this.enterHover();
      this.onHoverLeave = () => this.leaveHover();
      this.onTap = () => {
        if (!this._disabled) {
          this.tapHandler?.(this);
        }
      };
    }
    /** 禁用态：置灰、不响应按压、不派发 `onTap`。 */
    get disabled() {
      return this._disabled;
    }
    set disabled(value) {
      this._disabled = value;
      if (value) {
        this.leaveHover();
        this.release();
      }
    }
    get isPressed() {
      return this._pressed;
    }
    get isHovered() {
      return this._hovered;
    }
    get width() {
      return this._width;
    }
    /** 改尺寸时同步把命中区重新居中到原点。 */
    set width(value) {
      this._width = value;
      this.applySize();
    }
    get height() {
      return this._height;
    }
    set height(value) {
      this._height = value;
      this.applySize();
    }
    getSize() {
      return { width: this._width, height: this._height };
    }
    /** 保持按下微缩（0.97×）期间命中矩形不随视觉缩水，避免边缘点击失灵。 */
    containsPoint(localX, localY) {
      const area = this.hitArea;
      if (area === null) {
        return false;
      }
      const unscaledX = localX * this.scaleX;
      const unscaledY = localY * this.scaleY;
      return unscaledX >= area.x && unscaledX <= area.x + area.width && unscaledY >= area.y && unscaledY <= area.y + area.height;
    }
    /** 悬停进入（禁用时忽略，已悬停时不重复触发）。 */
    enterHover() {
      if (this._disabled || this._hovered) {
        return;
      }
      this._hovered = true;
      this.hoverEnterHandler?.(this);
    }
    /** 悬停离开。 */
    leaveHover() {
      if (!this._hovered) {
        return;
      }
      this._hovered = false;
      this.hoverLeaveHandler?.(this);
    }
    /** 按下：进入 0.97× 缩放反馈态（禁用时忽略，幂等保稳不闪烁）。 */
    press() {
      if (this._disabled) {
        return;
      }
      this.scaleX = this.pressScale;
      this.scaleY = this.pressScale;
      if (this._pressed) {
        return;
      }
      this._pressed = true;
      this.pressHandler?.(this);
    }
    /** 抬起（或取消）：恢复常态缩放。 */
    release() {
      this.scaleX = 1;
      this.scaleY = 1;
      if (!this._pressed) {
        return;
      }
      this._pressed = false;
      this.releaseHandler?.(this);
    }
    /** 面板收起/切换时静默清理全部残留按压与悬停态。 */
    resetInteractionState() {
      this._pressed = false;
      this._hovered = false;
      this.scaleX = 1;
      this.scaleY = 1;
    }
    /** 画一个底色方块 + 描边 + 标题/副标题；变换与透明度已由 `Node.render` 就位。 */
    renderSelf(ctx) {
      const left = -this._width / 2;
      const top = -this._height / 2;
      const accent = this._disabled ? DISABLED_COLOR : this.color;
      const active = !this._disabled && (this._pressed || this._hovered || this.scaleX < 1);
      drawPanel(
        ctx,
        left,
        top,
        this._width,
        this._height,
        accent,
        this._disabled ? THEME.deep : active ? THEME.panelRaised : THEME.panel
      );
      ctx.save();
      ctx.globalAlpha *= active ? 0.96 : 0.78;
      ctx.fillStyle = accent;
      const barHeight = Math.max(4, this._height - 22);
      ctx.beginPath();
      if (typeof ctx.roundRect === "function") {
        ctx.roundRect(left + 10, top + 11, 3, barHeight, 1.5);
        ctx.fill();
      } else {
        ctx.fillRect(left + 10, top + 11, 3, barHeight);
      }
      ctx.restore();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = this._disabled ? DISABLED_COLOR : THEME.ivory;
      ctx.font = `bold ${LABEL_FONT_SIZE}px ${THEME.font}`;
      if (this.subLabel === "") {
        ctx.fillText(this.label, 0, 0);
      } else {
        ctx.fillText(this.label, 0, top + PADDING_Y + LABEL_LINE_HEIGHT / 2);
        ctx.fillStyle = this._disabled ? DISABLED_COLOR : SUB_LABEL_COLOR;
        ctx.font = `${SUB_LABEL_FONT_SIZE}px ${THEME.font}`;
        ctx.fillText(
          this.subLabel,
          0,
          top + PADDING_Y + LABEL_LINE_HEIGHT + SUB_LABEL_LINE_HEIGHT / 2
        );
      }
    }
    /** 把命中区重新居中到原点。 */
    applySize() {
      this.hitArea = {
        x: -this._width / 2,
        y: -this._height / 2,
        width: this._width,
        height: this._height
      };
    }
  }
  function autoWidth(label, subLabel) {
    const contentWidth = Math.ceil(
      Math.max(
        estimateTextWidth(label, LABEL_FONT_SIZE),
        estimateTextWidth(subLabel, SUB_LABEL_FONT_SIZE)
      )
    );
    return Math.max(MIN_WIDTH, PADDING_X * 2 + contentWidth);
  }
  function autoHeight(subLabel) {
    const lines = subLabel === "" ? LABEL_LINE_HEIGHT : LABEL_LINE_HEIGHT + SUB_LABEL_LINE_HEIGHT;
    return PADDING_Y * 2 + lines;
  }
  const DEFAULT_MAX_COLUMNS = 2;
  const DEFAULT_GAP_X = 12;
  const DEFAULT_GAP_Y = 12;
  const DISMISS_DURATION = 0.09;
  const DISMISS_SLIDE_Y = 14;
  class ActionBarView extends Container {
    constructor(options) {
      super();
      /** 面板是否允许玩家操作；改完需调用 `refresh()` 重新投影。 */
      __publicField(this, "interactive");
      /**
       * 按住 / 松开按钮的预览回调（票 04）：按下时传出该候选动作，松开或取消时传 `null`。
       * 面板只负责「哪一个候选被按住」，预览的落点与幽灵态归 `GameScene` 处理。
       */
      __publicField(this, "onPreview");
      __publicField(this, "turnManager");
      __publicField(this, "availableWidth");
      __publicField(this, "maxColumns");
      __publicField(this, "gapX");
      __publicField(this, "gapY");
      /** 按动作键复用按钮，避免每次重排都重建节点（保住按压反馈与节点身份）。 */
      __publicField(this, "buttonsByKey", /* @__PURE__ */ new Map());
      /** 当前排版顺序的按钮（与 `getAvailableActions()` 顺序一致）。 */
      __publicField(this, "buttons", []);
      /** 最近一次排版的实测内容高度（按钮总高 + 行间距）；无按钮时为 0。 */
      __publicField(this, "_contentHeight", 0);
      __publicField(this, "hoveredKey", null);
      __publicField(this, "pressedKey", null);
      __publicField(this, "activePreviewKey", null);
      __publicField(this, "actionsByKey", /* @__PURE__ */ new Map());
      __publicField(this, "_dismissing", false);
      __publicField(this, "_dismissElapsed", 0);
      __publicField(this, "_dismissDuration", DISMISS_DURATION);
      __publicField(this, "_baseY", 0);
      __publicField(this, "unsubscribes", []);
      this.turnManager = options.turnManager;
      this.availableWidth = options.width;
      this.maxColumns = options.maxColumns ?? DEFAULT_MAX_COLUMNS;
      this.gapX = options.gapX ?? DEFAULT_GAP_X;
      this.gapY = options.gapY ?? DEFAULT_GAP_Y;
      this.interactive = options.interactive ?? true;
      this.y = options.y ?? 0;
      this._baseY = this.y;
      this.unsubscribes.push(
        this.turnManager.getEventBus().on("action:executed", () => this.refresh())
      );
    }
    get isDismissing() {
      return this._dismissing;
    }
    hitTest(x, y) {
      if (!this.interactive || this._dismissing) {
        return null;
      }
      return super.hitTest(x, y);
    }
    /** 展示面板并复位任意残留收起动效与按压态。 */
    showAt(y) {
      this._dismissing = false;
      this._dismissElapsed = 0;
      this._baseY = y;
      this.y = y;
      this.alpha = 1;
      this.visible = true;
      this.interactive = true;
    }
    /** 点击触发后立即禁止交互、清理残留按压态并平滑收起。 */
    dismiss(duration = DISMISS_DURATION) {
      this.interactive = false;
      this.clearInteractionState();
      if (!this.visible) {
        this._dismissing = false;
        return;
      }
      if (duration <= 0) {
        this.hideImmediate();
        return;
      }
      this._baseY = this.y;
      this._dismissElapsed = 0;
      this._dismissDuration = duration;
      this._dismissing = true;
    }
    /** 立即隐藏面板并清理所有交互态（回合切换 / 重开 / 终局用）。 */
    hideImmediate() {
      this._dismissing = false;
      this._dismissElapsed = 0;
      this.clearInteractionState();
      this.visible = false;
      this.interactive = false;
      this.alpha = 1;
    }
    /** 推进收起动效时钟（秒）。 */
    update(dt) {
      if (!this._dismissing) {
        return;
      }
      this._dismissElapsed += dt;
      const progress = Math.min(1, this._dismissElapsed / Math.max(1e-3, this._dismissDuration));
      const eased = 1 - (1 - progress) * (1 - progress);
      this.alpha = 1 - eased;
      this.y = this._baseY + DISMISS_SLIDE_Y * eased;
      if (progress >= 1) {
        this._dismissing = false;
        this.visible = false;
        this.alpha = 1;
        this.y = this._baseY;
      }
    }
    /** 清理按钮按压/悬停残留态与当前预览。 */
    clearInteractionState() {
      this.hoveredKey = null;
      this.pressedKey = null;
      for (const button of this.buttonsByKey.values()) {
        button.resetInteractionState();
      }
      if (this.activePreviewKey !== null) {
        this.activePreviewKey = null;
        this.onPreview?.(null);
      }
    }
    /** 当前排版的按钮，顺序与候选动作一致。 */
    getButtons() {
      return this.buttons;
    }
    /** 最近一次排版的实测内容高度：调用方据此把面板底对齐到安全区，不预留空高。 */
    get contentHeight() {
      return this._contentHeight;
    }
    /** Reflow existing buttons and their hit regions when the viewport changes. */
    resize(width) {
      this.availableWidth = width;
      this.layout();
    }
    /**
     * 按 `TurnManager` 的最新候选动作重新投影：
     * 新候选补按钮、消失的候选摘按钮、当前不可执行的候选一律置灰。
     */
    refresh() {
      const actions = this.turnManager.getAvailableActions();
      const enabled = this.canExecuteNow();
      const liveKeys = new Set(actions.map(actionKey));
      for (const [key, button] of this.buttonsByKey) {
        if (!liveKeys.has(key)) {
          this.removeChild(button);
          this.buttonsByKey.delete(key);
          this.actionsByKey.delete(key);
          if (this.hoveredKey === key) this.hoveredKey = null;
          if (this.pressedKey === key) this.pressedKey = null;
        }
      }
      this.buttons.length = 0;
      for (const action of actions) {
        const key = actionKey(action);
        this.actionsByKey.set(key, action);
        let button = this.buttonsByKey.get(key);
        if (button === void 0) {
          button = this.createButton(key, action);
          this.buttonsByKey.set(key, button);
          this.addChild(button);
        }
        button.disabled = !enabled;
        this.buttons.push(button);
      }
      if (!enabled) {
        this.clearInteractionState();
      } else {
        this.syncPreview();
      }
      this.layout();
    }
    /** 退订核心事件（场景销毁时调用）。 */
    dispose() {
      this.clearInteractionState();
      for (const unsubscribe of this.unsubscribes) {
        unsubscribe();
      }
      this.unsubscribes.length = 0;
    }
    createButton(key, action) {
      const formatted = formatActionButton(action);
      return new Button({
        label: formatted.label,
        subLabel: formatted.subLabel,
        color: formatted.color,
        onHoverEnter: () => {
          this.hoveredKey = key;
          this.syncPreview();
        },
        onHoverLeave: () => {
          if (this.hoveredKey === key) {
            this.hoveredKey = null;
            this.syncPreview();
          }
        },
        onPress: () => {
          this.pressedKey = key;
          this.syncPreview();
        },
        onRelease: () => {
          if (this.pressedKey === key) {
            this.pressedKey = null;
            this.syncPreview();
          }
        },
        onTap: () => this.dispatch(action)
      });
    }
    syncPreview() {
      const desiredKey = this.pressedKey ?? this.hoveredKey;
      if (desiredKey === this.activePreviewKey) {
        return;
      }
      this.activePreviewKey = desiredKey;
      const action = desiredKey === null ? null : this.actionsByKey.get(desiredKey) ?? null;
      this.onPreview?.(action);
    }
    /** 派发前再校验一次：只有仍处于可执行阶段、且仍是候选的动作才会提交给核心。 */
    dispatch(action) {
      if (!this.canExecuteNow()) {
        return;
      }
      if (!this.turnManager.getAvailableActions().some((c) => actionKey(c) === actionKey(action))) {
        return;
      }
      this.clearInteractionState();
      this.turnManager.executeAction(action);
    }
    /** 核心当前是否接受动作提交：面板可交互、非终局，且处于动作执行阶段。 */
    canExecuteNow() {
      if (!this.interactive) {
        return false;
      }
      if (this.turnManager.getState().isGameOver) {
        return false;
      }
      return this.turnManager.getCurrentPhase() === TurnPhase.EXECUTE_ACTION;
    }
    /** 等宽网格排版：`columns` 列、行内垂直居中，行高取该行最高的按钮。 */
    layout() {
      const count = this.buttons.length;
      if (count === 0) {
        this._contentHeight = 0;
        return;
      }
      const columns = Math.max(1, Math.min(this.maxColumns, count));
      const cellWidth = Math.floor((this.availableWidth - (columns - 1) * this.gapX) / columns);
      const rowHeights = [];
      for (let index = 0; index < count; index += 1) {
        const row = Math.floor(index / columns);
        rowHeights[row] = Math.max(rowHeights[row] ?? 0, this.buttons[index].height);
      }
      let cursor = 0;
      for (let row = 0; row < rowHeights.length; row += 1) {
        const rowHeight = rowHeights[row];
        for (let column = 0; column < columns; column += 1) {
          const index = row * columns + column;
          if (index >= count) {
            break;
          }
          const button = this.buttons[index];
          button.width = cellWidth;
          button.x = column * (cellWidth + this.gapX) + cellWidth / 2;
          button.y = cursor + rowHeight / 2;
        }
        cursor += rowHeight + this.gapY;
      }
      this._contentHeight = cursor - this.gapY;
    }
  }
  function actionKey(action) {
    return [
      action.actionType,
      action.player,
      action.element ?? "",
      action.sourceElement ?? "",
      action.polarity ?? "",
      action.consumePolarity ?? ""
    ].join("|");
  }
  const WUXING_COUNT = 5;
  const RING_STEP = Math.PI * 2 / WUXING_COUNT;
  const OWN_PLAYER = "P1";
  const OPPONENT_PLAYER = "P2";
  const BOARD_PLAYERS = [OWN_PLAYER, OPPONENT_PLAYER];
  const OUTER_RING_OFFSET = 2;
  const P1_ORBIT_SPEED = 0.38;
  const P2_ORBIT_SPEED = -0.32;
  const ELLIPSE_Y_SCALE = 0.42;
  const FRONT_ORB_SIN_THRESHOLD = 0.1;
  const BACK_ORB_DEPTH_SCALE = 0.85;
  const FRONT_ORB_DEPTH_SCALE = 1.08;
  const P2_TOP_BREATHING_SHIFT_RATIO = 0.055;
  function isFrontOrbAngle(angle) {
    return Math.sin(angle) > FRONT_ORB_SIN_THRESHOLD;
  }
  function orbDepthScale(angle) {
    const t = Math.min(1, Math.max(0, (Math.sin(angle) + 1) / 2));
    return BACK_ORB_DEPTH_SCALE + (FRONT_ORB_DEPTH_SCALE - BACK_ORB_DEPTH_SCALE) * t;
  }
  const INNER_RADIUS_RATIO = 0.29;
  const MAX_INNER_RADIUS = 120;
  const SEAL_SIZE_RATIO = 0.044;
  const MIN_SEAL_READABLE = 14;
  const MIN_SEAL_COMPACT = 4;
  const SEAL_READABILITY_FLOOR = 0.6;
  const OPPONENT_SEAL_SCALE = 0.92;
  const GUIYI_RING_INK = { main: "#d8b876", light: "#ffe4a0" };
  const NODE_RING_SCALE = 1.13;
  const NODE_RING_WIDTH_RATIO = 0.048;
  const GUIYI_FLOW_PERIOD = 4.5;
  const KANGJI_OVERFLOW_SCALE = 1.6;
  const AURA_FALLOFF = 0.25;
  const KANGJI_RIPPLE_SPEED = 1 / 7.5;
  const KANGJI_RIPPLE_THICKNESS = 0.16;
  const KANGJI_RIPPLE_INNER = 1.05;
  const NODE_AURA_OUTSET_RATIO = KANGJI_OVERFLOW_SCALE + AURA_FALLOFF;
  const KANGJI_RIPPLE_OUTER = NODE_AURA_OUTSET_RATIO - KANGJI_RIPPLE_THICKNESS;
  const NODE_RING_OUTSET_RATIO = NODE_RING_SCALE + NODE_RING_WIDTH_RATIO / 2;
  const SLOT_SIDE_RATIO = 0.7;
  const BOARD_RING_CLEARANCE = 3;
  const LEGEND_BASELINE_RATIO = 2;
  const BOARD_EDGE_PADDING = 14;
  const CANDIDATE_GLOW_MIN_RATIO = 0.92;
  const CANDIDATE_GLOW_MAX_RATIO = 1.24;
  const CANDIDATE_SWELL_MIN_RATIO = 1;
  const CANDIDATE_SWELL_MAX_RATIO = 1.08;
  const CANDIDATE_BREATH_PERIOD = 2.6;
  const CANDIDATE_BREATH_MIN = 0.6;
  const CANDIDATE_BREATH_MAX = 1;
  const PREVIEW_BREATH_SPEED = 3;
  const GHOST_ALPHA = 0.88;
  const GHOST_REPLACED_HALF_ALPHA = 0.25;
  const CANDIDATE_YIN_GLEAM = "#9fd4ff";
  const CANDIDATE_YANG_GLEAM = "#ffe08a";
  const PREVIEW_ARROW_INK = THEME.candidateLit;
  const PREVIEW_ARROW_ALPHA = 0.95;
  const PREVIEW_ARROW_WIDTH_RATIO = 0.11;
  const PREVIEW_ARROW_WIDTH_MIN = 2;
  const PREVIEW_ARROW_RING_OFFSET = 0.9;
  const PREVIEW_ARROW_HEAD_RATIO = 0.4;
  const PREVIEW_ARROW_HEAD_MIN = 6;
  const PREVIEW_ARROW_BARB_RATIO = 0.7;
  const PREVIEW_ARROW_SEAL_ANGLE_MAX = 0.85;
  const PREVIEW_ARROW_PAD_RATIO = 0.35;
  const PREVIEW_ATTACK_HEAD_RATIO = 0.34;
  const PREVIEW_CONVERT_VORTEX_OUTER_RATIO = 1.4;
  const PREVIEW_CONVERT_VORTEX_INNER_RATIO = 0.95;
  const PREVIEW_CONVERT_VORTEX_TURNS = 1;
  const PREVIEW_CONVERT_FLOW_PERIOD = 1.6;
  const PREVIEW_CONVERT_TAIL_RATIO = 0.55;
  const PREVIEW_CONVERT_WIDTH_RATIO = 0.11;
  const PREVIEW_CONVERT_SAMPLES = 90;
  const DEFAULT_BOARD_LAYOUT = {
    centerX: 0,
    centerY: 0,
    p1CenterX: -60,
    p1CenterY: 100,
    p2CenterX: 60,
    p2CenterY: -100,
    innerRadius: 106,
    outerRadius: 97.52,
    ellipseYScale: ELLIPSE_Y_SCALE,
    sealSize: 17,
    startAngle: -Math.PI / 2
  };
  const VOID_LEVEL = 0;
  const VOID_NODE = { yin: VOID_LEVEL, yang: VOID_LEVEL };
  class BoardView extends Container {
    constructor(layout = {}) {
      super();
      __publicField(this, "_layout");
      __publicField(this, "_elements", []);
      __publicField(this, "_slots", []);
      __publicField(this, "_connections", []);
      __publicField(this, "_boards", { P1: null, P2: null });
      /** 当前动作会走的连线（键为 `kind:from`）；高亮与盘面等级无关（票 02）。 */
      __publicField(this, "_activePaths", /* @__PURE__ */ new Set());
      /** 决策期的候选落点（键为 `player:element:polarity`）；弧与盘面等级、连线高亮都无关（票 03）。 */
      __publicField(this, "_candidates", []);
      /** 按住按钮的预览（票 04）：按下时收窄连线高亮并叠加箭头 / 幽灵态，松开回到决策期。 */
      __publicField(this, "_preview", null);
      /** 候选弧的呼吸相位（0..1）：所有候选共用一个节拍，做不到逐节点独立闪动（票 03）。 */
      __publicField(this, "_breathPhase", 0);
      /** 表现层时钟（秒），由 `tick` 推进；只驱动归一 / 亢极柔光，不参与任何投影。 */
      __publicField(this, "_clock", 0);
      /** 各节点达成归一的形成时刻（秒，键为 `${player}:${element}`），驱动光环独立起转时间。 */
      __publicField(this, "_guiYiFormedAt", /* @__PURE__ */ new Map());
      /** 刚达成归一时在太极球自身位置触发的翠金谐振光环 + 星芒涟漪计时器。 */
      __publicField(this, "_guiYiBursts", /* @__PURE__ */ new Map());
      /** 穿插绘制在后半圈与前半圈之间的角色立绘层回调（由 GameScene 注入）。 */
      __publicField(this, "_characterLayerRenderer", null);
      const base = { ...DEFAULT_BOARD_LAYOUT, ...layout };
      const hasExplicitCenters = layout.p1CenterX !== void 0 || layout.p1CenterY !== void 0 || layout.p2CenterX !== void 0 || layout.p2CenterY !== void 0;
      if (!hasExplicitCenters && Object.keys(layout).length > 0) {
        const dx = Math.round(Math.max(42, base.innerRadius * 0.72));
        const dy = Math.round(Math.max(52, (base.innerRadius + base.outerRadius) * 0.58));
        base.p1CenterX = base.centerX - dx;
        base.p1CenterY = base.centerY + dy;
        base.p2CenterX = base.centerX + dx;
        base.p2CenterY = base.centerY - dy;
      }
      this._layout = base;
      this._rebuild();
    }
    /** 注册角色立绘穿插回调（渲染顺序：后半圈能量球 -> 角色立绘 -> 前半圈能量球）。 */
    setCharacterLayerRenderer(renderer) {
      this._characterLayerRenderer = renderer;
    }
    /** 返回指定阵盘在当前表现层时钟下的公转角度偏移（P1 顺时针 +0.38·t，P2 逆时针 -0.32·t）。 */
    getOrbitOffset(player) {
      return player === OWN_PLAYER ? this._clock * P1_ORBIT_SPEED : this._clock * P2_ORBIT_SPEED;
    }
    /** 返回指定玩家五行阵的 2.5D 椭圆中心坐标。 */
    getFormationCenter(player) {
      return player === OWN_PLAYER ? { x: this._layout.p1CenterX, y: this._layout.p1CenterY } : { x: this._layout.p2CenterX, y: this._layout.p2CenterY };
    }
    /** 返回施法者入体/出体锚点坐标（P1 对齐胸前合印双手，P2 对齐胸口青蓝道核中心）。 */
    getCasterPalm(player) {
      const center = this.getFormationCenter(player);
      const rx = player === OWN_PLAYER ? this._layout.innerRadius : this._layout.outerRadius;
      const heightScale = player === OWN_PLAYER ? 2.02 : 2.3;
      const height = Math.max(150, Math.round(rx * heightScale));
      const frameY = center.y - height * 0.66;
      if (player === OWN_PLAYER) {
        const drawW2 = height * (292 / 256);
        return { x: center.x + drawW2 * 0.04, y: frameY + height * 0.322 - 2 };
      }
      const drawW = height * (249 / 256);
      return { x: center.x - drawW * 0.084, y: frameY + height * 0.325 - 2 };
    }
    /** 归元进度图例基线 y 坐标（P1 阵底外沿，供 GameScene 决策图例共用）。 */
    get legendY() {
      return this._layout.p1CenterY + this._layout.innerRadius * this._layout.ellipseYScale + this._layout.sealSize * LEGEND_BASELINE_RATIO;
    }
    /** 当前生效的极坐标布局参数（快照副本）。 */
    get layout() {
      return { ...this._layout };
    }
    /**
     * 推进表现层时钟（秒）：驱动双阵缓慢公转、归一 / 亢极的流动与候选弧的同相位慢呼吸，
     * 并实时重建主印、槽位与连线的 2.5D 投影坐标。
     * 命名不叫 `update`——那个名字已被双盘快照投影占用（LLD §4.1）。
     */
    tick(dt) {
      this._clock += dt;
      for (const [key, burst] of this._guiYiBursts) {
        burst.elapsed += dt;
        if (burst.elapsed >= burst.duration) {
          this._guiYiBursts.delete(key);
        }
      }
      const speed = this._preview === null ? 1 : PREVIEW_BREATH_SPEED;
      this._breathPhase = (this._breathPhase + dt * speed / CANDIDATE_BREATH_PERIOD) % 1;
      this._rebuild();
    }
    /**
     * 按视口自适应：左下角己方阵（P1）与右上角天道阵（P2）呈 2.5D 斜向对峙布局。
     * 椭圆半径与主印半径按视口短边等比缩放，纵向阵心距随可用高度伸缩，
     * 确保同阵与跨阵金环不相交、且双阵外溢与归元图例均落在内容边界内。
     */
    resize(width, height, bounds) {
      const span = Math.min(width, height);
      const available = bounds === void 0 ? height : Math.max(100, bounds.bottom - bounds.top);
      const top = bounds?.top ?? 0;
      const minInner = available < 244 ? Math.min(40, Math.max(22, (available - 60) / 4.2)) : 40;
      const floor = available < 244 ? MIN_SEAL_COMPACT : MIN_SEAL_READABLE;
      const sealFloor = floor * SEAL_READABILITY_FLOOR;
      const markOut = this._elements.some(
        (entry) => entry.player === OPPONENT_PLAYER && (entry.isGuiYi || entry.isKangJi)
      ) ? NODE_AURA_OUTSET_RATIO : NODE_RING_OUTSET_RATIO;
      const dimensions = (size) => {
        const widthSize = Math.min(size, span);
        const seal = Math.max(sealFloor, widthSize * SEAL_SIZE_RATIO);
        const edgeClearance = seal * NODE_AURA_OUTSET_RATIO + 8;
        const maxInnerByWidth = Math.max(minInner, width / 2 - 18 - edgeClearance);
        const inner = Math.max(
          minInner,
          Math.min(MAX_INNER_RADIUS, maxInnerByWidth, widthSize * INNER_RADIUS_RATIO),
          seal * 3.28
        );
        const outer = Math.max(inner * OPPONENT_SEAL_SCALE, seal * OPPONENT_SEAL_SCALE * 3.28);
        const maxDx = Math.max(0, width / 2 - inner - edgeClearance);
        const dx = Math.min(maxDx, Math.max(18, widthSize * 0.18));
        const dy = Math.max(inner * 0.78 + seal * 0.62 + BOARD_RING_CLEARANCE, size * 0.305);
        const topEdge = dy + outer * ELLIPSE_Y_SCALE + seal * OPPONENT_SEAL_SCALE * markOut;
        const bottomEdge = dy + inner * ELLIPSE_Y_SCALE + seal * NODE_AURA_OUTSET_RATIO;
        return {
          seal,
          inner,
          outer,
          dx,
          dy,
          height: topEdge + bottomEdge + BOARD_EDGE_PADDING * 2
        };
      };
      let low = 0;
      let high = Math.max(span, available);
      for (let i = 0; i < 24; i++) {
        const mid = (low + high) / 2;
        if (dimensions(mid).height <= available) low = mid;
        else high = mid;
      }
      const fitted = dimensions(low);
      const centerX = width / 2;
      const centerY = bounds === void 0 ? height / 2 : top + Math.max(fitted.height, available) / 2;
      const p2ShiftY = Math.round(height * P2_TOP_BREATHING_SHIFT_RATIO);
      const maxP2Shift = Math.max(0, fitted.dy - Math.max(12, fitted.outer * ELLIPSE_Y_SCALE * 0.5));
      const clampedP2ShiftY = Math.min(p2ShiftY, maxP2Shift);
      this._layout = {
        ...this._layout,
        centerX,
        centerY,
        p1CenterX: centerX - fitted.dx,
        p1CenterY: centerY + fitted.dy,
        p2CenterX: centerX + fitted.dx,
        p2CenterY: centerY - fitted.dy + clampedP2ShiftY,
        innerRadius: fitted.inner,
        outerRadius: fitted.outer,
        ellipseYScale: ELLIPSE_Y_SCALE,
        sealSize: fitted.seal
      };
      this._rebuild();
    }
    /** 十个五行主印：内环（己方）五个在前、外环（对方）五个在后，各按相生环顺序。 */
    get elements() {
      return this._elements;
    }
    /** 二十个阴阳槽位：十个主印各带阴/阳两个，按主印顺序排列（内环在前）。 */
    get slots() {
      return this._slots;
    }
    /** 十条连线：五条内环相生边 + 五条跨环径向线。 */
    get connections() {
      return this._connections;
    }
    /** 按玩家与五行取主印实时投影视图（含实时公转角与 2.5D 坐标）；未知玩家 / 元素抛错。 */
    getElementPos(player, element) {
      return this._elementView(player, element);
    }
    /** 按玩家、主印与极性取一个槽位的投影视图；未知玩家 / 元素 / 极性抛错。 */
    getSlot(player, element, polarity) {
      const slot = this._slots.find(
        (entry) => entry.player === player && entry.element === element && entry.polarity === polarity
      );
      if (slot === void 0) {
        throw new Error(`法盘上不存在 ${player} 的五行 ${element} 的 ${polarity} 槽位。`);
      }
      return slot;
    }
    /**
     * 点亮「当前动作会走」的连线路径（其余连线静默）；传空数组清空高亮。
     * 高亮只由这个入口驱动，不再从盘面等级推导（票 02）。
     */
    setActivePaths(paths) {
      this._activePaths = new Set(paths.map((path) => connectionKey(path.kind, path.from)));
      this._rebuild();
    }
    /**
     * 设置决策期的候选落点（票 03）：每个候选在「会变的那一侧」外侧画一段元素色弧。
     * 同一侧被多个候选共享时只画一段（按 `player:element:polarity` 去重）；
     * 传空数组清空（非抉择阶段、唯一候选的自动流转、PASS 都不画弧）。
     */
    setCandidates(candidates) {
      const seen = /* @__PURE__ */ new Set();
      this._candidates = candidates.filter((candidate) => {
        const key = candidateKey(candidate);
        if (seen.has(key)) {
          return false;
        }
        seen.add(key);
        return true;
      });
    }
    /** 当前候选落点（副本）：决策期才有内容，供行为测试断言「候选 → 弧的落点」映射。 */
    get candidates() {
      return [...this._candidates];
    }
    /** 候选弧呼吸相位（0..1）：由 `tick` 推进，与归一 / 亢极的流动共用同一个时钟。 */
    get breathPhase() {
      return this._breathPhase;
    }
    /**
     * 设置 / 清除按住预览（票 04）：设置后连线高亮收窄到该动作的路径，并叠加路径箭头与目标侧幽灵态；
     * 传 `null` 回到决策期口径（高亮恢复为 `setActivePaths` 给的全部候选）。
     */
    setPreview(preview) {
      this._preview = preview;
      this._rebuild();
    }
    /** 当前预览（`null` 表示未按住任何按钮）；返回内部引用，调用方只读。 */
    get preview() {
      return this._preview;
    }
    /** 一次投影双方只读棋盘快照；只读不写回（LLD §4.1）。 */
    update(p1Board, p2Board) {
      this._boards[OWN_PLAYER] = p1Board;
      this._boards[OPPONENT_PLAYER] = p2Board;
      this._syncGuiYiTimes();
      this._rebuild();
    }
    /**
     * 同步各节点归一形成时刻：
     * - 首次由未归一变为归一时，记录当下的表现层时钟；
     * - 失去归一时移除记录（后续重获归一将重新从零起转）；
     * - 进阶亢极或降级但仍归一时，保留既有时钟平滑延续。
     */
    _syncGuiYiTimes() {
      const ring = buildGenerationRing();
      for (const player of BOARD_PLAYERS) {
        const board = this._boards[player];
        for (const element of ring) {
          const node = board?.[element];
          const isGuiYi = node !== void 0 && isNodeGuiYi(node);
          const key = `${player}:${element}`;
          if (isGuiYi) {
            if (!this._guiYiFormedAt.has(key)) {
              this._guiYiFormedAt.set(key, this._clock);
            }
          } else {
            this._guiYiFormedAt.delete(key);
          }
        }
      }
    }
    /** 清空各节点归一形成时刻（重开对局或全盘重置时调用）。 */
    resetGuiYiTimes() {
      this._guiYiFormedAt.clear();
      this._guiYiBursts.clear();
    }
    /** 在刚达成归一的太极球自身位置触发翠金谐振光环 + 微弱星芒涟漪。 */
    triggerGuiYiCelebration(player, element, duration = 0.85) {
      this._guiYiBursts.set(`${player}:${element}`, {
        elapsed: 0,
        duration: Math.max(0.1, duration)
      });
    }
    /** 查询指定节点归一谐振光环的剩余强度（0..1）；未激活时返回 0。 */
    getGuiYiCelebration(player, element) {
      const burst = this._guiYiBursts.get(`${player}:${element}`);
      if (burst === void 0 || burst.duration <= 0) return 0;
      return Math.max(0, Math.min(1, 1 - burst.elapsed / burst.duration));
    }
    /** 查询指定节点达成归一的形成时刻（秒）；未达成归一返回 undefined。 */
    getGuiYiFormedAt(player, element) {
      return this._guiYiFormedAt.get(`${player}:${element}`);
    }
    /** 查询指定节点自达成归一以来的独立历时（秒）；未达成归一返回 0。 */
    getGuiYiNodeTime(player, element) {
      const formedAt = this.getGuiYiFormedAt(player, element);
      if (formedAt === void 0) return 0;
      return Math.max(0, this._clock - formedAt);
    }
    _rebuild() {
      this._elements.length = 0;
      this._slots.length = 0;
      this._connections.length = 0;
      const ring = buildGenerationRing();
      const yScale = this._layout.ellipseYScale;
      for (const player of BOARD_PLAYERS) {
        const center = this.getFormationCenter(player);
        const radius = player === OWN_PLAYER ? this._layout.innerRadius : this._layout.outerRadius;
        const sealSize = player === OWN_PLAYER ? this._layout.sealSize : this._layout.sealSize * OPPONENT_SEAL_SCALE;
        ring.forEach((element, index) => {
          const rayIndex = player === OWN_PLAYER ? index : (index - OUTER_RING_OFFSET + WUXING_COUNT) % WUXING_COUNT;
          const angle = this._layout.startAngle + rayIndex * RING_STEP + this.getOrbitOffset(player);
          const node = this._boards[player]?.[element] ?? VOID_NODE;
          const x = center.x + radius * Math.cos(angle);
          const y = center.y + radius * yScale * Math.sin(angle);
          const view = {
            player,
            element,
            angle,
            x,
            y,
            sealSize,
            yin: node.yin,
            yang: node.yang,
            // 归一 / 亢极的真源在核心层（`src/core/logic/State.ts`），这里不再各推一份。
            isGuiYi: isNodeGuiYi(node),
            isKangJi: isNodeKangJi(node)
          };
          this._elements.push(view);
          this._slots.push(
            this._projectSlot(view, Polarity.YIN),
            this._projectSlot(view, Polarity.YANG)
          );
        });
      }
      for (const element of ring) {
        this._connections.push(
          this._projectConnection(
            "generation",
            OWN_PLAYER,
            element,
            OWN_PLAYER,
            GENERATION_CYCLE[element]
          ),
          this._projectConnection(
            "attack",
            OWN_PLAYER,
            element,
            OPPONENT_PLAYER,
            OVERCOMING_CYCLE[element]
          )
        );
      }
    }
    _projectConnection(kind, fromPlayer, from, toPlayer, to) {
      const source = this._elementView(fromPlayer, from);
      const target = this._elementView(toPlayer, to);
      return {
        kind,
        from,
        to,
        x1: source.x,
        y1: source.y,
        x2: target.x,
        y2: target.y,
        isActive: this._isActivePath(kind, from)
      };
    }
    /**
     * 一条连线当前是否被强调：按住预览时只强调被按住那一下的路径（`BoardPreview.path`），
     * 其余候选静默；未预览时回到 `setActivePaths` 给的全部候选路径。
     */
    _isActivePath(kind, from) {
      const preview = this._preview;
      if (preview !== null) {
        return preview.path !== null && preview.path.kind === kind && preview.path.from === from;
      }
      return this._activePaths.has(connectionKey(kind, from));
    }
    _elementView(player, element) {
      const view = this._elements.find(
        (entry) => entry.player === player && entry.element === element
      );
      if (view === void 0) {
        throw new Error(`法盘上不存在 ${player} 的五行 ${element}。`);
      }
      return view;
    }
    /** 槽位投影：只收主印视图与极性，落点由主印中心向阴 / 阳一侧偏移推出。 */
    _projectSlot(element, polarity) {
      const isYin = polarity === Polarity.YIN;
      const sideOffset = element.sealSize * SLOT_SIDE_RATIO;
      return {
        player: element.player,
        element: element.element,
        polarity,
        level: isYin ? element.yin : element.yang,
        angle: element.angle,
        x: element.x + (isYin ? -sideOffset : sideOffset),
        y: element.y,
        isGuiYi: element.isGuiYi,
        isKangJi: element.isKangJi
      };
    }
    /** 按前后半圈拆分主印：后半圈（`sin(angle) <= 0.1`）垫在角色立绘后方。 */
    getBackElements(player) {
      return this._elements.filter(
        (entry) => (player === void 0 || entry.player === player) && !isFrontOrbAngle(entry.angle)
      );
    }
    /** 按前后半圈拆分主印：前半圈（`sin(angle) > 0.1`）压在角色立绘前方。 */
    getFrontElements(player) {
      return this._elements.filter(
        (entry) => (player === void 0 || entry.player === player) && isFrontOrbAngle(entry.angle)
      );
    }
    /** 绘制后半圈（径向气场底晕 + `sin(angle) <= 0.1` 太极能量球与节点层）。 */
    renderBackHalf(ctx, player) {
      this._drawEngraving(ctx, player);
      const back = this.getBackElements(player);
      this._drawSealsFor(ctx, back);
      this._drawNodeMarksFor(ctx, back);
      this._drawCandidateMarksFor(ctx, back);
      this._drawGhostFor(ctx, back);
      this._drawConvertVortexFor(ctx, back);
    }
    /** 绘制前半圈（`sin(angle) > 0.1` 太极能量球与节点层 + 预览路径与结果浮标）。 */
    renderFrontHalf(ctx, player) {
      const front = this.getFrontElements(player);
      this._drawSealsFor(ctx, front);
      this._drawNodeMarksFor(ctx, front);
      this._drawCandidateMarksFor(ctx, front);
      this._drawGhostFor(ctx, front);
      this._drawConvertVortexFor(ctx, front);
      if (player === void 0 || player === OWN_PLAYER) {
        this._drawPreviewArrow(ctx);
        this._drawPreviewResultOverlays(ctx);
      }
    }
    /** 2.5D 穿插顺序：后半圈能量球 -> 角色立绘 -> 前半圈能量球。 */
    renderSelf(ctx) {
      this.renderBackHalf(ctx);
      this._characterLayerRenderer?.(ctx);
      this.renderFrontHalf(ctx);
    }
    /** 极淡无边径向气场底晕托底：去除硬边圆圈与中线，做视觉减法。 */
    _drawEngraving(ctx, player) {
      const targets = player === void 0 ? BOARD_PLAYERS : [player];
      for (const owner of targets) {
        const center = this.getFormationCenter(owner);
        const rx = owner === OWN_PLAYER ? this._layout.innerRadius : this._layout.outerRadius;
        const seal = owner === OWN_PLAYER ? this._layout.sealSize : this._layout.sealSize * OPPONENT_SEAL_SCALE;
        const radius = rx + seal * NODE_AURA_OUTSET_RATIO;
        const auraColor = owner === OWN_PLAYER ? THEME.jade : THEME.rival;
        ctx.save();
        if (typeof ctx.createRadialGradient === "function") {
          const grad = ctx.createRadialGradient(center.x, center.y, 0, center.x, center.y, radius);
          grad.addColorStop(0, withAlpha$1(auraColor, 0.14));
          grad.addColorStop(0.52, withAlpha$1(auraColor, 0.055));
          grad.addColorStop(0.84, withAlpha$1(THEME.deep, 0.025));
          grad.addColorStop(1, withAlpha$1(THEME.deep, 0));
          ctx.fillStyle = grad;
        } else {
          ctx.fillStyle = withAlpha$1(auraColor, 0.08);
        }
        ctx.beginPath();
        ctx.arc(center.x, center.y, radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
    /**
     * 归一 = 主印外一圈金环 + 沿环流动的金色高光；亢极 = 再叠元素色外溢（ADR 0018，票 02 修订）：
     * 中性、双阵一视同仁；环半径与外溢尺度按各自主印半径等比缩放。
     */
    _drawNodeMarksFor(ctx, elements) {
      for (const entry of elements) {
        const key = `${entry.player}:${entry.element}`;
        const formedAt = this._guiYiFormedAt.get(key) ?? this._clock;
        const nodeTime = Math.max(0, this._clock - formedAt);
        drawNodeMark(
          ctx,
          entry.x,
          entry.y,
          entry.sealSize,
          entry.element,
          nodeMarkLayers(entry),
          nodeTime
        );
        const burst = this._guiYiBursts.get(key);
        if (burst !== void 0) {
          drawGuiYiCelebrationBurst(
            ctx,
            entry.x,
            entry.y,
            entry.sealSize,
            Math.min(1, burst.elapsed / Math.max(0.01, burst.duration))
          );
        }
      }
    }
    _orbScaleFor(entry) {
      const depthScale = orbDepthScale(entry.angle);
      const isCandidate = this._candidates.some(
        (candidate) => candidate.player === entry.player && candidate.element === entry.element
      );
      const candidateScale = isCandidate ? CANDIDATE_SWELL_MIN_RATIO + (CANDIDATE_SWELL_MAX_RATIO - CANDIDATE_SWELL_MIN_RATIO) * breathWave(this._breathPhase) : 1;
      return depthScale * candidateScale;
    }
    _orbTransformFor(entry, ring) {
      return getOrbVisualTransform(entry.yin, entry.yang, this._clock, ring.indexOf(entry.element));
    }
    /**
     * 决策期的候选落点标记（票 03，rev）：沿会变的那半身轮廓绘制随节拍呼吸的通透描边流光与轻微柔光，
     * 与太极能量球共用同一套局部实时变换（浮沉 / 呼吸 / 旋转 / 深度缩放）。
     */
    _drawCandidateMarksFor(ctx, elements) {
      const ring = buildGenerationRing();
      const visibleKeys = new Set(elements.map((entry) => `${entry.player}:${entry.element}`));
      for (const candidate of this._candidates) {
        if (!visibleKeys.has(`${candidate.player}:${candidate.element}`)) continue;
        const seal = this._elementView(candidate.player, candidate.element);
        drawCandidateMark(
          ctx,
          seal.x,
          seal.y,
          seal.sealSize,
          candidate.polarity,
          this._breathPhase,
          seal.element,
          {
            transform: this._orbTransformFor(seal, ring),
            scale: this._orbScaleFor(seal),
            clock: this._clock
          }
        );
      }
    }
    /**
     * 按住预览的目标侧幽灵态（票 04）：只画**真的会变**的那几侧结算后的形态，
     * 与太极能量球共用同一套局部实时变换。
     */
    _drawGhostFor(ctx, elements) {
      const ghost = this._preview?.ghost;
      if (ghost === null || ghost === void 0) return;
      const match = elements.find(
        (entry) => entry.player === ghost.player && entry.element === ghost.element
      );
      if (match === void 0) return;
      const ring = buildGenerationRing();
      const transform = this._orbTransformFor(match, ring);
      const orbScale = this._orbScaleFor(match);
      const before = this._boards[ghost.player]?.[ghost.element] ?? VOID_NODE;
      for (const polarity of [Polarity.YIN, Polarity.YANG]) {
        const after = polarity === Polarity.YIN ? ghost.yin : ghost.yang;
        const prev = polarity === Polarity.YIN ? before.yin : before.yang;
        if (after === prev) continue;
        drawGhostHalf(
          ctx,
          match.x,
          match.y,
          match.sealSize,
          match.element,
          polarity,
          after,
          this._clock,
          transform,
          orbScale,
          this._breathPhase
        );
      }
    }
    /** 按住预览的路径箭头（票 04）：化 / 强化 = 己阵顺时针椭圆弧箭，破 / 强破 = 跨阵贯穿突刺。 */
    _drawPreviewArrow(ctx) {
      if (this._preview === null) return;
      const width = Math.max(
        PREVIEW_ARROW_WIDTH_MIN,
        this._layout.sealSize * PREVIEW_ARROW_WIDTH_RATIO
      );
      const head = Math.max(PREVIEW_ARROW_HEAD_MIN, this._layout.sealSize * PREVIEW_ARROW_HEAD_RATIO);
      for (const line of this._connections) {
        if (!line.isActive) continue;
        if (line.kind === "generation") {
          this._drawGenerationArrow(ctx, line, width, head);
        } else {
          this._drawAttackThrust(ctx, line);
        }
      }
    }
    /** 己阵相生椭圆弧箭：沿 P1 2.5D 椭圆顺时针扫到相生目标，箭尖指向环序的下一个节点。 */
    _drawGenerationArrow(ctx, line, width, head) {
      const p1Center = this.getFormationCenter(OWN_PLAYER);
      const rx = this._layout.innerRadius + this._layout.sealSize * PREVIEW_ARROW_RING_OFFSET;
      const yScale = this._layout.ellipseYScale;
      const ry = rx * yScale;
      const startAngle = Math.atan2((line.y1 - p1Center.y) / yScale, line.x1 - p1Center.x);
      const endAngle = Math.atan2((line.y2 - p1Center.y) / yScale, line.x2 - p1Center.x);
      const sweep = ((endAngle - startAngle) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
      const halfSealAngle = Math.asin(
        Math.min(
          PREVIEW_ARROW_SEAL_ANGLE_MAX,
          this._layout.sealSize / Math.max(1, this._layout.innerRadius)
        )
      );
      const pad = Math.min(halfSealAngle, sweep * PREVIEW_ARROW_PAD_RATIO);
      const from = startAngle + pad;
      const to = startAngle + sweep - pad;
      if (to <= from) return;
      const steps = 24;
      ctx.save();
      ctx.strokeStyle = withAlpha$1(PREVIEW_ARROW_INK, PREVIEW_ARROW_ALPHA);
      ctx.lineWidth = width;
      ctx.lineCap = "round";
      ctx.beginPath();
      for (let index = 0; index <= steps; index += 1) {
        const angle = from + (to - from) * index / steps;
        const px = p1Center.x + rx * Math.cos(angle);
        const py = p1Center.y + ry * Math.sin(angle);
        if (index === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      const tipX = p1Center.x + rx * Math.cos(to);
      const tipY = p1Center.y + ry * Math.sin(to);
      const tx = -rx * Math.sin(to);
      const ty = ry * Math.cos(to);
      const tLen = Math.hypot(tx, ty) || 1;
      drawArrowHead(ctx, tipX, tipY, tx / tLen, ty / tLen, head);
      ctx.restore();
    }
    /**
     * 攻击预览目标光晕：取消跨阵紫色直线激光，仅在敌方目标节点保留柔和呼吸外晕。
     */
    _drawAttackThrust(ctx, line) {
      const ring = buildGenerationRing();
      const targetEntry = this._elements.find(
        (entry) => entry.player === OPPONENT_PLAYER && entry.element === line.to
      );
      const transform = targetEntry === void 0 ? IDENTITY_ORB_TRANSFORM : this._orbTransformFor(targetEntry, ring);
      const depthScale = targetEntry === void 0 ? 1 : orbDepthScale(targetEntry.angle);
      const targetSeal = (targetEntry?.sealSize ?? this._layout.sealSize * OPPONENT_SEAL_SCALE) * depthScale * transform.breath;
      const cx = (targetEntry?.x ?? line.x2) + transform.dx;
      const cy = (targetEntry?.y ?? line.y2) + transform.dy;
      const wave = breathWave(this._breathPhase);
      const haloRadius = targetSeal * (CANDIDATE_GLOW_MIN_RATIO + (CANDIDATE_GLOW_MAX_RATIO - CANDIDATE_GLOW_MIN_RATIO) * wave);
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      if (typeof ctx.createRadialGradient === "function") {
        const glow = ctx.createRadialGradient(cx, cy, targetSeal * 0.45, cx, cy, haloRadius);
        glow.addColorStop(0, withAlpha$1(THEME.candidateLit, 0.36 * (0.65 + 0.35 * wave)));
        glow.addColorStop(0.55, withAlpha$1(THEME.candidate, 0.2 * (0.65 + 0.35 * wave)));
        glow.addColorStop(1, withAlpha$1(THEME.candidate, 0));
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(cx, cy, haloRadius, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = withAlpha$1(THEME.candidateLit, 0.45 + 0.25 * wave);
      ctx.lineWidth = Math.max(1.1, targetSeal * 0.06);
      ctx.beginPath();
      ctx.arc(cx, cy, targetSeal * (1.06 + 0.1 * wave), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    /** 在对应的源消耗节点与最终目标节点上方绘制「-1 消耗」微缩光效及「+1/+2/-1/-2」浮动圆角角标。 */
    _drawPreviewResultOverlays(ctx) {
      const preview = this._preview;
      if (preview === null) return;
      const ring = buildGenerationRing();
      const steadyWave = 0.65 + 0.35 * breathWave(this._breathPhase);
      const sourceConsume = preview.sourceConsume;
      if (sourceConsume !== void 0 && sourceConsume !== null) {
        const seal = this._elements.find(
          (entry) => entry.player === sourceConsume.player && entry.element === sourceConsume.element
        );
        if (seal !== void 0) {
          const transform = this._orbTransformFor(seal, ring);
          const orbScale = this._orbScaleFor(seal);
          const depthScale = orbDepthScale(seal.angle);
          const depthRadius = seal.sealSize * depthScale;
          const cx = seal.x + transform.dx;
          const cy = seal.y + transform.dy;
          const isYin = sourceConsume.polarity === Polarity.YIN;
          ctx.save();
          enterOrbLocalSpace(ctx, seal.x, seal.y, transform, orbScale);
          if (!isYin) ctx.rotate(Math.PI);
          ctx.globalAlpha *= steadyWave;
          if (typeof ctx.createRadialGradient === "function") {
            ctx.save();
            traceYinFishLocal(ctx, seal.sealSize);
            ctx.clip();
            const sideX = -seal.sealSize * 0.32;
            const glow = ctx.createRadialGradient(
              sideX,
              0,
              seal.sealSize * 0.1,
              sideX,
              0,
              seal.sealSize
            );
            glow.addColorStop(0, "rgba(246, 173, 85, 0.34)");
            glow.addColorStop(1, "rgba(246, 173, 85, 0)");
            ctx.fillStyle = glow;
            ctx.beginPath();
            ctx.arc(0, 0, seal.sealSize, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
          traceYinFishLocal(ctx, seal.sealSize);
          ctx.strokeStyle = "#f6ad55";
          ctx.lineWidth = Math.max(1.8, seal.sealSize * 0.09);
          ctx.lineJoin = "round";
          ctx.stroke();
          ctx.restore();
          drawOrbPreviewPill(
            ctx,
            cx,
            cy - depthRadius - Math.round(14 * depthScale),
            "-1 消耗",
            "consume"
          );
        }
      }
      const targetBadge = preview.targetBadge;
      if (targetBadge !== void 0 && targetBadge !== null && targetBadge.delta !== 0) {
        const seal = this._elements.find(
          (entry) => entry.player === targetBadge.player && entry.element === targetBadge.element
        );
        if (seal !== void 0) {
          const transform = this._orbTransformFor(seal, ring);
          const orbScale = this._orbScaleFor(seal);
          const depthScale = orbDepthScale(seal.angle);
          const depthRadius = seal.sealSize * depthScale;
          const ringRadius = seal.sealSize * orbScale * transform.breath;
          const cx = seal.x + transform.dx;
          const cy = seal.y + transform.dy;
          const isGain = targetBadge.delta > 0;
          const ringColor = isGain ? targetBadge.delta >= 2 ? "#ffd875" : "#80d6ba" : "#ff6b6b";
          ctx.save();
          ctx.globalAlpha *= steadyWave;
          ctx.strokeStyle = ringColor;
          ctx.lineWidth = Math.max(1.8, ringRadius * 0.11);
          ctx.beginPath();
          ctx.arc(cx, cy, ringRadius * (1.14 + 0.04 * steadyWave), 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
          const label = isGain ? `+${targetBadge.delta}` : String(targetBadge.delta);
          drawOrbPreviewPill(
            ctx,
            cx,
            cy - depthRadius - Math.round(15 * depthScale),
            label,
            isGain ? "gain" : "damage"
          );
        }
      }
    }
    /**
     * 调息的内部流转（票 04 rev3，用户选定 B 方案漩涡）：一股能量从当前点亮侧（大半径）
     * 螺旋一卷卷到对侧（小半径），拖一条渐隐的尾——「转化」是卷进节点里，不是横线也不是半环。
     */
    _drawConvertVortexFor(ctx, elements) {
      const convert = this._preview?.convert;
      if (convert === null || convert === void 0) return;
      const seal = elements.find(
        (entry) => entry.player === convert.player && entry.element === convert.element
      );
      if (seal === void 0) return;
      const ring = buildGenerationRing();
      const transform = this._orbTransformFor(seal, ring);
      const cx = seal.x + transform.dx;
      const cy = seal.y + transform.dy;
      const fromRight = convert.from === Polarity.YANG;
      const sourceAngle = (fromRight ? 0 : Math.PI) + transform.rotation;
      const targetAngle = (fromRight ? Math.PI : Math.PI * 2) + transform.rotation;
      const sweep = targetAngle - sourceAngle + Math.PI * 2 * PREVIEW_CONVERT_VORTEX_TURNS;
      const outer = seal.sealSize * transform.breath * PREVIEW_CONVERT_VORTEX_OUTER_RATIO;
      const inner = seal.sealSize * transform.breath * PREVIEW_CONVERT_VORTEX_INNER_RATIO;
      const width = Math.max(PREVIEW_ARROW_WIDTH_MIN, seal.sealSize * PREVIEW_CONVERT_WIDTH_RATIO);
      const progress = this._clock / PREVIEW_CONVERT_FLOW_PERIOD % 1;
      const samples = PREVIEW_CONVERT_SAMPLES;
      const pointAt = (s) => {
        const angle = sourceAngle + sweep * s;
        const radius = outer + (inner - outer) * s;
        return { x: cx + radius * Math.cos(angle), y: cy + radius * Math.sin(angle) };
      };
      ctx.save();
      ctx.lineCap = "round";
      ctx.strokeStyle = withAlpha$1(THEME.candidateDeep, 0.4);
      ctx.lineWidth = width;
      for (let index = 0; index < samples; index += 1) {
        const a = pointAt(index / samples);
        const b = pointAt((index + 1) / samples);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      for (let index = 0; index < samples; index += 1) {
        const s0 = index / samples;
        const behind = progress - s0;
        if (behind < 0 || behind >= PREVIEW_CONVERT_TAIL_RATIO) continue;
        const a = pointAt(s0);
        const b = pointAt((index + 1) / samples);
        const falloff = 1 - behind / PREVIEW_CONVERT_TAIL_RATIO;
        ctx.strokeStyle = withAlpha$1(THEME.candidateLit, falloff ** 1.5 * 0.95);
        ctx.lineWidth = width * (0.6 + falloff);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      const headPoint = pointAt(progress);
      const headRadius = seal.sealSize * PREVIEW_ATTACK_HEAD_RATIO;
      const glow = ctx.createRadialGradient(
        headPoint.x,
        headPoint.y,
        0,
        headPoint.x,
        headPoint.y,
        headRadius
      );
      glow.addColorStop(0, withAlpha$1("#ffffff", 0.95));
      glow.addColorStop(0.5, withAlpha$1(THEME.candidateLit, 0.55));
      glow.addColorStop(1, withAlpha$1(THEME.candidate, 0));
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(headPoint.x, headPoint.y, headRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    /** Each node draws a pure 12-state Taiji energy orb without floating element labels. */
    _drawSealsFor(ctx, elements) {
      const ring = buildGenerationRing();
      const ghost = this._preview?.ghost;
      for (const entry of elements) {
        const radius = entry.sealSize;
        const orbScale = this._orbScaleFor(entry);
        const halfAlphas = ghost !== null && ghost !== void 0 && ghost.player === entry.player && ghost.element === entry.element ? {
          yin: ghost.yin !== entry.yin ? GHOST_REPLACED_HALF_ALPHA : 1,
          yang: ghost.yang !== entry.yang ? GHOST_REPLACED_HALF_ALPHA : 1
        } : void 0;
        ctx.save();
        drawTaijiEnergyOrb(
          ctx,
          entry.x,
          entry.y,
          radius,
          entry.yin,
          entry.yang,
          entry.element,
          this._clock,
          ring.indexOf(entry.element),
          orbScale,
          halfAlphas
        );
        ctx.restore();
      }
    }
  }
  function nodeMarkLayers(element) {
    if (element.isKangJi) return 2;
    if (element.isGuiYi) return 1;
    return 0;
  }
  function drawNodeMark(ctx, x, y, sealSize, element, layers, time) {
    if (layers === 0) return;
    if (layers === 2) {
      const ink = WUXING_PALETTE[element];
      drawSoftAura(ctx, x, y, sealSize, ink, 0.85, KANGJI_OVERFLOW_SCALE, time);
      drawOverflowRipples(ctx, x, y, sealSize, ink, time);
    }
    drawGuiYiGlow(ctx, x, y, sealSize, time);
  }
  function drawGuiYiGlow(ctx, x, y, sealSize, time) {
    const phase = time / GUIYI_FLOW_PERIOD % 1 * Math.PI * 2;
    const focusX = x + Math.cos(phase) * sealSize * 0.18;
    const focusY = y + Math.sin(phase) * sealSize * 0.18;
    const outer = sealSize * NODE_RING_OUTSET_RATIO;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    if (typeof ctx.createRadialGradient === "function") {
      const grad = ctx.createRadialGradient(focusX, focusY, sealSize * 0.35, x, y, outer);
      grad.addColorStop(0, withAlpha$1(GUIYI_RING_INK.light, 0.44));
      grad.addColorStop(0.58, withAlpha$1(GUIYI_RING_INK.main, 0.24));
      grad.addColorStop(1, withAlpha$1(GUIYI_RING_INK.main, 0));
      ctx.fillStyle = grad;
    } else {
      ctx.fillStyle = withAlpha$1(GUIYI_RING_INK.main, 0.24);
    }
    ctx.beginPath();
    ctx.arc(x, y, outer, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  function drawSoftAura(ctx, x, y, sealSize, ink, strength, scale, time) {
    const offsetX = Math.cos(time * 0.23) * sealSize * 0.3;
    const offsetY = Math.sin(time * 0.17) * sealSize * 0.3;
    const outer = sealSize * (scale + AURA_FALLOFF);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const grad = ctx.createRadialGradient(x + offsetX, y + offsetY, sealSize * 0.78, x, y, outer);
    grad.addColorStop(0, withAlpha$1(ink.light, 0));
    grad.addColorStop(0.4, withAlpha$1(ink.light, 0.5 * strength));
    grad.addColorStop(0.75, withAlpha$1(ink.main, 0.22 * strength));
    grad.addColorStop(1, withAlpha$1(ink.main, 0));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, outer, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  function drawOverflowRipples(ctx, x, y, sealSize, ink, time) {
    const count = 1;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let index = 0; index < count; index += 1) {
      const progress = (time * KANGJI_RIPPLE_SPEED + index / count) % 1;
      const eased = 1 - (1 - progress) ** 2;
      const radius = sealSize * (KANGJI_RIPPLE_INNER + eased * (KANGJI_RIPPLE_OUTER - KANGJI_RIPPLE_INNER));
      const alpha = 0.3 * Math.sin(Math.PI * progress) ** 1.2;
      const thickness = sealSize * KANGJI_RIPPLE_THICKNESS * (1 - progress * 0.3);
      const outer = radius + thickness;
      const grad = ctx.createRadialGradient(x, y, Math.max(0.1, radius - thickness), x, y, outer);
      grad.addColorStop(0, withAlpha$1(ink.main, 0));
      grad.addColorStop(0.5, withAlpha$1(ink.light, alpha));
      grad.addColorStop(1, withAlpha$1(ink.main, 0));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, outer, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  function withAlpha$1(hex, alpha) {
    const value = Number.parseInt(hex.slice(1), 16);
    const red = value >> 16 & 255;
    const green = value >> 8 & 255;
    const blue = value & 255;
    return `rgba(${String(red)}, ${String(green)}, ${String(blue)}, ${String(alpha)})`;
  }
  function drawGuiYiCelebrationBurst(ctx, x, y, sealSize, progress) {
    const p = Math.min(1, Math.max(0, progress));
    const ease = 1 - (1 - p) * (1 - p);
    const fade = Math.sin(p * Math.PI);
    if (fade <= 0.01) return;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const ringR = sealSize * (0.95 + ease * 1.15);
    ctx.globalAlpha = fade * 0.72;
    ctx.strokeStyle = "#5ce6b8";
    ctx.lineWidth = Math.max(2, sealSize * 0.14 * (1 - p * 0.45));
    ctx.beginPath();
    ctx.arc(x, y, ringR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = fade * 0.9;
    ctx.strokeStyle = "#ffe99e";
    ctx.lineWidth = Math.max(1.1, sealSize * 0.06 * (1 - p * 0.35));
    ctx.beginPath();
    ctx.arc(x, y, ringR * 0.96, 0, Math.PI * 2);
    ctx.stroke();
    const rippleR = sealSize * (0.8 + ease * 1.55);
    ctx.globalAlpha = fade * 0.42;
    ctx.strokeStyle = "#b9ffdf";
    ctx.lineWidth = Math.max(0.85, sealSize * 0.032);
    ctx.beginPath();
    ctx.arc(x, y, rippleR, 0, Math.PI * 2);
    ctx.stroke();
    const starArm = sealSize * 0.16 * (1 - p * 0.45);
    ctx.globalAlpha = fade * 0.65;
    ctx.strokeStyle = "#fff7d1";
    ctx.lineWidth = Math.max(1, sealSize * 0.04);
    for (let k = 0; k < 6; k += 1) {
      const ang = k * (Math.PI / 3) + p * 0.55;
      const sx = x + Math.cos(ang) * rippleR;
      const sy = y + Math.sin(ang) * rippleR;
      ctx.beginPath();
      ctx.moveTo(sx - starArm, sy);
      ctx.lineTo(sx + starArm, sy);
      ctx.moveTo(sx, sy - starArm);
      ctx.lineTo(sx, sy + starArm);
      ctx.stroke();
    }
    ctx.restore();
  }
  function drawRadialOrbGlow(ctx, x, y, radius, color) {
    if (typeof ctx.createRadialGradient !== "function") return;
    const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
    g.addColorStop(0, "#ffffff");
    g.addColorStop(0.24, color);
    g.addColorStop(0.58, withAlpha$1(color, 0.27));
    g.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  function traceYinFishLocal(ctx, radius) {
    ctx.beginPath();
    ctx.arc(0, 0, radius, -Math.PI / 2, Math.PI / 2, true);
    ctx.arc(0, radius / 2, radius / 2, Math.PI / 2, -Math.PI / 2, false);
    ctx.arc(0, -radius / 2, radius / 2, Math.PI / 2, -Math.PI / 2, true);
    ctx.closePath();
  }
  function drawEnergyFishHalf(ctx, radius, isYin, lv, element, clock, pulse) {
    const pal = ENERGY_ORB_PALETTE[element];
    const baseColor = isYin ? pal.yin : pal.yang;
    const rimColor = isYin ? pal.yinRim : pal.yangRim;
    const eyeY = -radius / 2;
    ctx.save();
    if (!isYin) ctx.rotate(Math.PI);
    traceYinFishLocal(ctx, radius);
    if (lv === 0) {
      ctx.save();
      ctx.clip();
      if (typeof ctx.createRadialGradient === "function") {
        const vg = ctx.createRadialGradient(0, eyeY, radius * 0.15, 0, 0, radius);
        vg.addColorStop(0, "rgba(0, 0, 0, 0)");
        vg.addColorStop(0.8, "rgba(165, 185, 215, 0.05)");
        vg.addColorStop(1, "rgba(175, 195, 225, 0.14)");
        ctx.fillStyle = vg;
        ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
      }
      ctx.restore();
      traceYinFishLocal(ctx, radius);
      ctx.strokeStyle = "rgba(180, 202, 232, 0.42)";
      ctx.globalAlpha = 0.85 + 0.15 * pulse;
      ctx.lineWidth = Math.max(1, radius * 0.04);
      ctx.stroke();
      ctx.restore();
      return;
    }
    if (lv === -1) {
      const pieces = [
        {
          dx: -radius * 0.05,
          dy: -radius * 0.05,
          rot: -0.05,
          poly: [
            [-1.2, -1.2],
            [1.2, -1.2],
            [1.2, -0.18],
            [-1.2, -0.04]
          ]
        },
        {
          dx: radius * 0.04,
          dy: radius * 0.03,
          rot: 0.04,
          poly: [
            [-1.2, 0.02],
            [1.2, -0.12],
            [1.2, 0.42],
            [-1.2, 0.28]
          ]
        },
        {
          dx: -radius * 0.03,
          dy: radius * 0.11,
          rot: -0.08,
          poly: [
            [-1.2, 0.35],
            [1.2, 0.49],
            [1.2, 1.2],
            [-1.2, 1.2]
          ]
        }
      ];
      for (let idx = 0; idx < pieces.length; idx += 1) {
        const pc = pieces[idx];
        const bob = Math.sin(clock * 2.1 + idx * 1.9) * radius * 0.02;
        ctx.save();
        ctx.translate(pc.dx, pc.dy + bob);
        ctx.rotate(pc.rot);
        ctx.beginPath();
        for (let i = 0; i < pc.poly.length; i += 1) {
          const [px, py] = pc.poly[i];
          if (i === 0) ctx.moveTo(px * radius, py * radius);
          else ctx.lineTo(px * radius, py * radius);
        }
        ctx.closePath();
        ctx.clip();
        traceYinFishLocal(ctx, radius);
        ctx.save();
        ctx.clip();
        if (typeof ctx.createRadialGradient === "function") {
          const fg = ctx.createRadialGradient(0, eyeY, radius * 0.05, 0, 0, radius * 1.15);
          if (isYin) {
            fg.addColorStop(0, "rgba(14, 17, 26, 0.94)");
            fg.addColorStop(0.55, "rgba(42, 48, 66, 0.78)");
            fg.addColorStop(1, "rgba(82, 92, 118, 0.35)");
          } else {
            fg.addColorStop(0, "rgba(30, 34, 40, 0.90)");
            fg.addColorStop(0.55, "rgba(78, 86, 96, 0.72)");
            fg.addColorStop(1, "rgba(148, 156, 168, 0.35)");
          }
          ctx.fillStyle = fg;
        } else {
          ctx.fillStyle = isYin ? "#2a3042" : "#4e5660";
        }
        ctx.fillRect(-radius * 1.2, -radius * 1.2, radius * 2.4, radius * 2.4);
        if (idx === 0) {
          ctx.fillStyle = "rgba(5, 7, 12, 0.92)";
          ctx.beginPath();
          ctx.arc(0, eyeY, radius * 0.16, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
        traceYinFishLocal(ctx, radius);
        ctx.strokeStyle = isYin ? "rgba(162, 178, 212, 0.86)" : "rgba(212, 222, 236, 0.88)";
        ctx.lineWidth = Math.max(1.1, radius * 0.05);
        ctx.stroke();
        ctx.save();
        traceYinFishLocal(ctx, radius);
        ctx.clip();
        ctx.beginPath();
        for (let i = 0; i < pc.poly.length; i += 1) {
          const [px, py] = pc.poly[i];
          if (i === 0) ctx.moveTo(px * radius, py * radius);
          else ctx.lineTo(px * radius, py * radius);
        }
        ctx.closePath();
        ctx.strokeStyle = isYin ? "rgba(176, 192, 224, 0.82)" : "rgba(220, 230, 242, 0.86)";
        ctx.lineWidth = Math.max(1, radius * 0.045);
        ctx.stroke();
        ctx.restore();
        ctx.restore();
      }
      for (let k = 0; k < 3; k += 1) {
        const ph = (clock * 0.65 + k * 0.333) % 1;
        const fade = Math.sin(ph * Math.PI);
        if (fade <= 0.01) continue;
        const px = -radius * (0.22 + k * 0.22);
        const py = (k === 0 ? -radius * 0.05 : radius * 0.35) + ph * radius * 0.75;
        const sz = Math.max(1.8, radius * 0.14 * (1 - ph * 0.4));
        const moteColor = isYin ? "#6c7794" : "#a8b0bc";
        ctx.save();
        ctx.globalAlpha = fade * 0.72;
        if (typeof ctx.createRadialGradient === "function") {
          const mg = ctx.createRadialGradient(px, py, 0, px, py, sz * 1.4);
          mg.addColorStop(0, moteColor);
          mg.addColorStop(1, "rgba(0, 0, 0, 0)");
          ctx.fillStyle = mg;
          ctx.beginPath();
          ctx.arc(px, py, sz * 1.4, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = moteColor;
          ctx.beginPath();
          ctx.arc(px, py, sz * 0.7, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
      ctx.restore();
      return;
    }
    ctx.save();
    ctx.clip();
    if (typeof ctx.createRadialGradient === "function") {
      const g = ctx.createRadialGradient(0, eyeY, radius * 0.06, 0, 0, radius * 1.15);
      if (lv === 1) {
        g.addColorStop(0, withAlpha$1(baseColor, isYin ? 0.88 : 0.47));
        g.addColorStop(0.65, isYin ? withAlpha$1(rimColor, 0.38) : withAlpha$1(baseColor, 0.18));
        g.addColorStop(1, "rgba(0,0,0,0)");
      } else {
        g.addColorStop(0, withAlpha$1(isYin ? rimColor : baseColor, isYin ? 0.67 : 0.62));
        g.addColorStop(0.55, withAlpha$1(baseColor, isYin ? 0.47 : 0.38));
        g.addColorStop(1, withAlpha$1(rimColor, 0.13));
      }
      ctx.fillStyle = g;
    } else {
      ctx.fillStyle = baseColor;
    }
    ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
    if (lv === 2) {
      const eyeR = radius * 0.16;
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.34;
      drawRadialOrbGlow(ctx, 0, eyeY, eyeR * 1.7, rimColor);
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 0.92;
      ctx.fillStyle = isYin ? "#cfefff" : "#ffefc4";
      ctx.beginPath();
      ctx.arc(0, eyeY, eyeR * 0.86, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(16, 22, 38, 0.75)";
      ctx.lineWidth = Math.max(0.75, radius * 0.028);
      ctx.stroke();
    }
    ctx.restore();
    ctx.save();
    traceYinFishLocal(ctx, radius);
    ctx.strokeStyle = "rgba(16, 22, 38, 0.78)";
    ctx.lineWidth = Math.max(1.15, radius * 0.055);
    ctx.lineJoin = "round";
    ctx.stroke();
    ctx.strokeStyle = rimColor;
    ctx.globalAlpha = lv === 2 ? 0.55 : 0.42;
    ctx.lineWidth = Math.max(0.8, radius * 0.032);
    ctx.stroke();
    ctx.restore();
    ctx.restore();
  }
  const IDENTITY_ORB_TRANSFORM = {
    dx: 0,
    dy: 0,
    breath: 1,
    rotation: 0,
    pulse: 0.5
  };
  function getOrbVisualTransform(yin, yang, clock, indexOffset) {
    const maxLv = Math.max(yin, yang);
    const pulse = 0.5 + 0.5 * Math.sin(clock * 2.6 + indexOffset * 1.4);
    if (maxLv < 1) {
      return {
        dx: 0,
        dy: 0,
        breath: 1,
        rotation: 0,
        pulse
      };
    }
    const tremor = yin === 2 && yang === 2 ? Math.sin(clock * 28) * 0.45 : 0;
    const hoverY = Math.sin(clock * 2 + indexOffset * 1.7) * 1.3;
    const breath = 1 + Math.sin(clock * 2.6 + indexOffset * 1.4) * (maxLv === 2 ? 0.065 : 0.04);
    const spinSpeed = yin === 2 && yang === 2 ? 1.65 : maxLv === 2 ? 1.15 : 0.65;
    return {
      dx: tremor,
      dy: hoverY - tremor * 0.6,
      breath,
      rotation: clock * spinSpeed + indexOffset * 1.25,
      pulse
    };
  }
  function enterOrbLocalSpace(ctx, x, y, transform, orbScale, includeBreathAndRotation = true) {
    ctx.translate(x + transform.dx, y + transform.dy);
    if (orbScale !== 1) ctx.scale(orbScale, orbScale);
    if (includeBreathAndRotation) {
      if (transform.breath !== 1) ctx.scale(transform.breath, transform.breath);
      if (transform.rotation !== 0) ctx.rotate(transform.rotation);
    }
  }
  function drawTaijiEnergyOrb(ctx, x, y, radius, yin, yang, element, clock, indexOffset, orbScale = 1, halfAlphas) {
    const pal = ENERGY_ORB_PALETTE[element];
    const maxLv = Math.max(yin, yang);
    const transform = getOrbVisualTransform(yin, yang, clock, indexOffset);
    ctx.beginPath();
    ctx.arc(x, y, radius, -Math.PI / 2, Math.PI / 2, true);
    ctx.arc(x, y, radius, -Math.PI / 2, Math.PI / 2, false);
    ctx.beginPath();
    ctx.save();
    enterOrbLocalSpace(ctx, x, y, transform, orbScale, false);
    if (maxLv >= 1) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = maxLv === 2 ? 0.13 + 0.07 * transform.pulse : 0.07 + 0.04 * transform.pulse;
      const gr = radius * (maxLv === 2 ? 1.34 + 0.1 * transform.pulse : 1.18 + 0.06 * transform.pulse);
      drawRadialOrbGlow(ctx, 0, 0, gr, pal.glow);
      ctx.restore();
      if (transform.breath !== 1) ctx.scale(transform.breath, transform.breath);
      if (transform.rotation !== 0) ctx.rotate(transform.rotation);
    }
    const drawHalf = (isYin, lv, alpha) => {
      if (alpha < 1) {
        ctx.save();
        ctx.globalAlpha *= alpha;
        drawEnergyFishHalf(ctx, radius, isYin, lv, element, clock, transform.pulse);
        ctx.restore();
      } else {
        drawEnergyFishHalf(ctx, radius, isYin, lv, element, clock, transform.pulse);
      }
    };
    drawHalf(true, yin, halfAlphas?.yin ?? 1);
    drawHalf(false, yang, halfAlphas?.yang ?? 1);
    if (maxLv >= 1) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(14, 20, 36, 0.82)";
      ctx.lineWidth = Math.max(1.3, radius * 0.065);
      ctx.stroke();
      ctx.strokeStyle = withAlpha$1(pal.glow, 0.52);
      ctx.lineWidth = Math.max(0.8, radius * 0.03);
      ctx.stroke();
      ctx.restore();
    }
    if (yin === 2 && yang === 2) {
      const warnPulse = 0.5 + 0.5 * Math.sin(clock * 5.2);
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.14 + 0.1 * warnPulse;
      const wr = radius * (1.32 + 0.1 * warnPulse);
      drawRadialOrbGlow(ctx, 0, 0, wr, "#ff6842");
      for (let k = 0; k < 8; k += 1) {
        const phase = (clock * 0.85 + k * 0.125) % 1;
        const ang = k * (Math.PI * 2 / 8) + Math.sin(clock * 1.5 + k) * 0.25;
        const dist = radius * (0.85 + phase * 0.36);
        const px = Math.cos(ang) * dist;
        const py = Math.sin(ang) * dist - phase * radius * 0.14;
        const ms = radius * (0.18 * (1 - phase * 0.6));
        ctx.globalAlpha = Math.sin(phase * Math.PI) * 0.68;
        drawRadialOrbGlow(ctx, px, py, ms, "#ff6842");
      }
      ctx.restore();
    }
    ctx.restore();
  }
  function buildGenerationRing() {
    const ring = [];
    let current = WuXing.WOOD;
    for (let index = 0; index < WUXING_COUNT; index += 1) {
      ring.push(current);
      current = GENERATION_CYCLE[current];
    }
    return ring;
  }
  function connectionKey(kind, from) {
    return `${kind}:${from}`;
  }
  function drawCandidateMark(ctx, x, y, sealSize, polarity, phase, element = WuXing.WOOD, options) {
    const wave = breathWave(phase);
    const alpha = candidateBreathAlpha(phase);
    const palette = WUXING_PALETTE[element];
    const yin = polarity === Polarity.YIN;
    const polarityGlow = yin ? CANDIDATE_YIN_GLEAM : CANDIDATE_YANG_GLEAM;
    const transform = options?.transform ?? IDENTITY_ORB_TRANSFORM;
    const orbScale = options?.scale ?? 1;
    const clock = options?.clock ?? 0;
    ctx.save();
    enterOrbLocalSpace(ctx, x, y, transform, orbScale);
    if (!yin) ctx.rotate(Math.PI);
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = alpha;
    if (typeof ctx.createRadialGradient === "function") {
      const glowOuter = sealSize * (CANDIDATE_GLOW_MIN_RATIO + (CANDIDATE_GLOW_MAX_RATIO - CANDIDATE_GLOW_MIN_RATIO) * wave);
      ctx.save();
      traceYinFishLocal(ctx, sealSize);
      ctx.clip();
      const glow = ctx.createRadialGradient(
        -sealSize * 0.25,
        -sealSize * 0.25,
        sealSize * 0.08,
        0,
        0,
        glowOuter
      );
      glow.addColorStop(0, withAlpha$1(polarityGlow, 0.2 + 0.12 * wave));
      glow.addColorStop(0.55, withAlpha$1(palette.light, 0.12 + 0.08 * wave));
      glow.addColorStop(1, withAlpha$1(palette.main, 0));
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, glowOuter, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    traceYinFishLocal(ctx, sealSize);
    ctx.lineJoin = "round";
    ctx.strokeStyle = withAlpha$1(palette.light, 0.34 + 0.18 * wave);
    ctx.lineWidth = Math.max(2, sealSize * 0.11);
    ctx.stroke();
    ctx.strokeStyle = withAlpha$1(polarityGlow, 0.62 + 0.3 * wave);
    ctx.lineWidth = Math.max(1.1, sealSize * 0.048);
    ctx.stroke();
    const flowProgress = (clock * 0.75 + (yin ? 0 : 0.5)) % 1;
    const flowSpan = Math.PI * 0.32;
    const flowCenter = -Math.PI / 2 - Math.PI * (0.16 + 0.68 * flowProgress);
    ctx.beginPath();
    ctx.arc(0, 0, sealSize, flowCenter + flowSpan * 0.5, flowCenter - flowSpan * 0.5, true);
    ctx.strokeStyle = withAlpha$1("#ffffff", 0.45 + 0.35 * wave);
    ctx.lineWidth = Math.max(1.2, sealSize * 0.055);
    ctx.lineCap = "round";
    ctx.stroke();
    ctx.restore();
  }
  function drawGhostHalf(ctx, x, y, radius, element, polarity, level, clock = 0, transform = IDENTITY_ORB_TRANSFORM, orbScale = 1, breathPhase = 0) {
    const isYin = polarity === Polarity.YIN;
    const wave = breathWave(breathPhase);
    const ghostAlpha = GHOST_ALPHA * (0.72 + 0.28 * wave);
    const pal = ENERGY_ORB_PALETTE[element];
    const rimColor = level === -1 ? "#ff9494" : isYin ? pal.yinRim : pal.yangRim;
    ctx.save();
    enterOrbLocalSpace(ctx, x, y, transform, orbScale);
    ctx.save();
    ctx.globalAlpha *= ghostAlpha;
    drawEnergyFishHalf(ctx, radius, isYin, level, element, clock, transform.pulse);
    ctx.restore();
    ctx.save();
    if (!isYin) ctx.rotate(Math.PI);
    traceYinFishLocal(ctx, radius);
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha *= 0.42 + 0.38 * wave;
    ctx.strokeStyle = rimColor;
    ctx.lineWidth = Math.max(1.2, radius * 0.065);
    ctx.lineJoin = "round";
    ctx.stroke();
    ctx.restore();
    ctx.restore();
  }
  function drawArrowHead(ctx, tipX, tipY, dirX, dirY, size) {
    const barbs = size * PREVIEW_ARROW_BARB_RATIO;
    const normalX = -dirY;
    const normalY = dirX;
    ctx.beginPath();
    ctx.moveTo(tipX - dirX * size + normalX * barbs, tipY - dirY * size + normalY * barbs);
    ctx.lineTo(tipX, tipY);
    ctx.lineTo(tipX - dirX * size - normalX * barbs, tipY - dirY * size - normalY * barbs);
    ctx.stroke();
  }
  function drawOrbPreviewPill(ctx, centerX, centerY, label, tone) {
    const fontSize = tone === "consume" ? 11 : 12;
    const textW = estimateTextWidth(label, fontSize);
    const width = Math.max(tone === "consume" ? 50 : 28, Math.ceil(textW + 14));
    const height = 19;
    const x = Math.round(centerX - width / 2);
    const y = Math.round(centerY - height / 2);
    const fill = tone === "gain" ? "rgba(10, 34, 30, 0.92)" : tone === "consume" ? "rgba(42, 22, 12, 0.92)" : "rgba(44, 14, 18, 0.92)";
    const stroke = tone === "gain" ? "#80d6ba" : tone === "consume" ? "#f6ad55" : "#ff6b6b";
    const textColor = tone === "gain" ? "#b8ffe6" : tone === "consume" ? "#fbd38d" : "#ff9e9e";
    ctx.save();
    ctx.beginPath();
    if (typeof ctx.roundRect === "function") {
      ctx.roundRect(x, y, width, height, height / 2);
    } else {
      ctx.rect(x, y, width, height);
    }
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.25;
    ctx.stroke();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `bold ${fontSize}px ${THEME.font}`;
    ctx.fillStyle = textColor;
    ctx.fillText(label, centerX, y + height / 2 + 0.5);
    ctx.restore();
  }
  function breathWave(phase) {
    return (1 - Math.cos(phase * Math.PI * 2)) / 2;
  }
  function candidateBreathAlpha(phase) {
    return CANDIDATE_BREATH_MIN + (CANDIDATE_BREATH_MAX - CANDIDATE_BREATH_MIN) * breathWave(phase);
  }
  function candidateKey(candidate) {
    return `${candidate.player}:${candidate.element}:${candidate.polarity}`;
  }
  function resolveActionPath(actionType, element) {
    if (isAttackAction(actionType)) {
      return { kind: "attack", from: element };
    }
    switch (actionType) {
      case ActionType.TRANS:
      case ActionType.BURST:
        return { kind: "generation", from: element };
      case ActionType.AUTO:
      case ActionType.CONVERT:
      case ActionType.DISSIPATE:
      case ActionType.PASS:
        return null;
      default: {
        const unhandled = actionType;
        throw new Error(`未处理的动作类型：${String(unhandled)}`);
      }
    }
  }
  function resolveCandidateTarget(action, context) {
    switch (action.actionType) {
      case ActionType.PASS:
        return null;
      case ActionType.AUTO:
      case ActionType.CONVERT:
      case ActionType.DISSIPATE:
      case ActionType.TRANS:
      case ActionType.BURST:
        return onOwnBoard(action, context);
      case ActionType.ATK:
      case ActionType.BURST_ATK:
        return onOpponentBoard(action, context);
      default: {
        const unhandled = action.actionType;
        throw new Error(`未处理的动作类型：${String(unhandled)}`);
      }
    }
  }
  function onOwnBoard(action, context) {
    const element = getActionTargetElement(action, context.tianGan?.element);
    const node = context.boards[action.player][element];
    return {
      player: action.player,
      element,
      polarity: action.polarity ?? ownSide(action, node, context)
    };
  }
  function onOpponentBoard(action, context) {
    const player = opponentOf$1(action.player);
    const element = getActionTargetElement(action, context.tianGan?.element);
    const node = context.boards[player][element];
    const polarity = action.polarity ?? opponentSide(action, node);
    if (polarity === null) {
      return null;
    }
    return { player, element, polarity };
  }
  function ownSide(action, node, context) {
    if (action.actionType === ActionType.BURST) {
      return getPlusTargetPolarity(node) ?? Polarity.YIN;
    }
    return context.tianGan?.polarity ?? Polarity.YIN;
  }
  function opponentSide(action, node) {
    if (action.actionType === ActionType.BURST_ATK) {
      return getMinusTargetPolarity(node);
    }
    return action.polarity ?? Polarity.YIN;
  }
  function opponentOf$1(player) {
    return player === "P1" ? "P2" : "P1";
  }
  const PREVIEW_RESOLVER = new ActionResolver();
  function resolvePreviewOutcome(action, state) {
    const nextState = PREVIEW_RESOLVER.resolve(state, action).nextState;
    const target = resolveCandidateTarget(action, {
      tianGan: state.currentTianGan,
      boards: {
        P1: state.players.P1.board,
        P2: state.players.P2.board
      }
    });
    if (target === null) {
      return { ghost: null, nextState };
    }
    const before = state.players[target.player].board[target.element];
    const after = nextState.players[target.player].board[target.element];
    if (after.yin === before.yin && after.yang === before.yang) {
      return { ghost: null, nextState };
    }
    return {
      ghost: { player: target.player, element: target.element, before, after },
      nextState
    };
  }
  const CHARACTER_ATLAS_SIZE = { width: 1254, height: 1254 };
  const P1_HD_ATLAS_PATH = "assets/p1_hd_atlas.png";
  const P2_HD_ATLAS_PATH = "assets/p2_hd_atlas.png";
  const P1_HD_ATLAS_SIZE = {
    width: 1752,
    height: 1280
  };
  const P2_HD_ATLAS_SIZE = {
    width: 1494,
    height: 1280
  };
  const HD_ATLAS_COLUMNS = 6;
  const HD_ATLAS_ROWS = 5;
  const HD_ANIM_TIMINGS = {
    P1: {
      idle: { row: 0, durationsMs: [150, 150, 150, 150, 150, 150], loop: true },
      cast: {
        row: 1,
        frames: [0, 1, 2, 3, 4, 5, 4, 2, 0],
        durationsMs: [130, 130, 140, 140, 160, 480, 130, 110, 100],
        loop: false
      },
      attack: { row: 2, durationsMs: [70, 65, 55, 50, 50, 190], loop: false },
      hurt: { row: 3, durationsMs: [65, 65, 65, 70, 75, 100], loop: false },
      burst: { row: 4, durationsMs: [65, 130, 85, 95, 75, 260], loop: false }
    },
    P2: {
      idle: { row: 0, durationsMs: [170, 170, 170, 170, 170, 170], loop: true },
      cast: {
        row: 1,
        frames: [0, 1, 2, 3, 4, 5, 4, 2, 0],
        durationsMs: [140, 140, 140, 140, 160, 480, 130, 110, 100],
        loop: false
      },
      attack: { row: 2, durationsMs: [75, 70, 65, 65, 80, 210], loop: false },
      hurt: { row: 3, durationsMs: [65, 70, 75, 85, 90, 110], loop: false },
      burst: { row: 4, durationsMs: [70, 140, 85, 105, 80, 240], loop: false }
    }
  };
  function resolveHdAnimRow(state) {
    if (state === "cast" || state === "win") return "cast";
    if (state === "attack") return "attack";
    if (state === "burst") return "burst";
    if (state === "hurt" || state === "lose") return "hurt";
    return "idle";
  }
  function drawAnimatedCharacterSprite(ctx, atlas, player, state, frameIndex, tick, frameX, frameY, frameWidth, frameHeight, motion) {
    const rowKey = resolveHdAnimRow(state);
    const timing = HD_ANIM_TIMINGS[player][rowKey];
    const row = timing.row;
    const rawCol = timing.frames ? timing.frames[Math.max(0, Math.min(timing.frames.length - 1, Math.floor(frameIndex)))] ?? 0 : Math.floor(frameIndex);
    const col = Math.max(0, Math.min(HD_ATLAS_COLUMNS - 1, rawCol));
    const sx = col * atlas.cellWidth;
    const sy = row * atlas.cellHeight;
    const scale = Math.min(frameWidth / atlas.cellWidth, frameHeight / atlas.cellHeight);
    const width = atlas.cellWidth * scale;
    const height = atlas.cellHeight * scale;
    const hoverY = player === "P2" && state === "idle" ? Math.sin(tick * 0.05) * 2.5 : 0;
    ctx.drawImage(
      atlas.image,
      sx,
      sy,
      atlas.cellWidth,
      atlas.cellHeight,
      frameX + (frameWidth - width) / 2 + (motion?.x ?? 0),
      frameY + frameHeight - 2 - height + (motion?.y ?? hoverY),
      width,
      height
    );
  }
  const POSE_COLUMN = {
    idle: 0,
    attack: 1,
    burst: 1,
    hurt: 2,
    cast: 3,
    celebrate: 4,
    win: 5,
    lose: 6
  };
  const CHARACTER_ATLAS_COLUMNS = 4;
  const CHARACTER_ATLAS_ROWS = 4;
  function drawCharacterSprite(ctx, atlas, player, state, tick, frameX, frameY, frameWidth, frameHeight, motion) {
    const cellWidth = atlas.width / CHARACTER_ATLAS_COLUMNS;
    const cellHeight = atlas.height / CHARACTER_ATLAS_ROWS;
    const sourceFrame = (pose) => {
      const index = POSE_COLUMN[pose] + (player === "P1" ? 0 : 7);
      return atlas.frames?.[player]?.[pose] ?? {
        x: index % CHARACTER_ATLAS_COLUMNS * cellWidth,
        y: Math.floor(index / CHARACTER_ATLAS_COLUMNS) * cellHeight,
        width: cellWidth,
        height: cellHeight
      };
    };
    const crop = sourceFrame(state);
    const sourceWidth = crop.width;
    const sourceHeight = crop.height;
    const frames = Object.keys(POSE_COLUMN).map(sourceFrame);
    const maxWidth = Math.max(...frames.map((frame) => frame.width));
    const maxHeight = Math.max(...frames.map((frame) => frame.height));
    const scale = Math.min((frameWidth - 6) / maxWidth, (frameHeight - 12) / maxHeight);
    const width = sourceWidth * scale;
    const height = sourceHeight * scale;
    const offsets = {
      idle: Math.sin(tick * 0.08) * 2,
      attack: -2,
      burst: -3,
      hurt: 2,
      cast: Math.sin(tick * 0.06) * 1.5,
      celebrate: -Math.abs(Math.sin(tick * 0.12)) * 3,
      win: Math.sin(tick * 0.08) * 1.5,
      lose: 2
    };
    ctx.drawImage(
      atlas.image,
      crop.x,
      crop.y,
      sourceWidth,
      sourceHeight,
      frameX + (frameWidth - width) / 2 + (motion?.x ?? 0),
      frameY + frameHeight - 8 - ((crop.footY ?? crop.y + sourceHeight) - crop.y) * scale + (motion?.y ?? offsets[state]),
      width,
      height
    );
  }
  function drawSoftGlow(ctx, x, y, radius, color, alpha, whiteCore = true) {
    if (typeof ctx.createRadialGradient !== "function" || radius <= 0) return;
    const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
    g.addColorStop(0, whiteCore ? "#ffffff" : color);
    g.addColorStop(0.28, color);
    g.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  function lerpHexColor(hexA, hexB, t) {
    const clamped = Math.max(0, Math.min(1, t));
    const parse = (hex) => {
      const clean = hex.startsWith("#") ? hex.slice(1) : hex;
      if (clean.length !== 6) return [255, 255, 255];
      return [
        Number.parseInt(clean.slice(0, 2), 16) || 0,
        Number.parseInt(clean.slice(2, 4), 16) || 0,
        Number.parseInt(clean.slice(4, 6), 16) || 0
      ];
    };
    const [r1, g1, b1] = parse(hexA);
    const [r2, g2, b2] = parse(hexB);
    const r = Math.round(r1 + (r2 - r1) * clamped);
    const g = Math.round(g1 + (g2 - g1) * clamped);
    const b = Math.round(b1 + (b2 - b1) * clamped);
    return `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${b.toString(16).padStart(2, "0")}`;
  }
  function drawDissipateOverload(ctx, progress, radius, tremorOnly = false) {
    const p = Math.max(0, Math.min(1, progress));
    const inv = 1 - p;
    if (radius <= 0) return;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    if (tremorOnly) {
      const pulse = 0.45 + 0.55 * Math.sin(p * Math.PI * 5);
      drawSoftGlow(ctx, 0, 0, radius * (0.95 + p * 0.35), "#ff6b35", 0.38 + 0.35 * pulse, false);
      drawSoftGlow(ctx, 0, 0, radius * 0.55, "#ffaa44", 0.45 * pulse, true);
      ctx.globalAlpha *= 0.45 + 0.45 * pulse;
      ctx.strokeStyle = "#ff7a3d";
      ctx.lineWidth = 1.6;
      for (let i = 0; i < 3; i += 1) {
        const start = p * Math.PI * 3 + i * Math.PI * 2 / 3;
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(2, radius * (0.68 + i % 2 * 0.16)), start, start + Math.PI * 0.45);
        ctx.stroke();
      }
      ctx.restore();
      return;
    }
    drawSoftGlow(ctx, 0, 0, radius * (0.75 + p * 0.65), "#ff6b35", inv * 0.72, false);
    ctx.globalAlpha *= inv;
    ctx.strokeStyle = "#ff7a3d";
    ctx.lineWidth = Math.max(1.1, 2.2 * inv);
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(1, radius * (0.3 + p * 0.95)), 0, Math.PI * 2);
    ctx.stroke();
    const moteCount = 10;
    const moteFade = Math.sin(p * Math.PI);
    for (let i = 0; i < moteCount; i += 1) {
      const angle = i * Math.PI * 2 / moteCount + 0.18 * (i % 2);
      const dist = radius * (0.28 + p * (0.92 + i % 3 * 0.18));
      const mx = Math.cos(angle) * dist;
      const my = Math.sin(angle) * dist;
      const moteR = Math.max(2.2, radius * 0.18 * (1 - p * 0.45));
      drawSoftGlow(
        ctx,
        mx,
        my,
        moteR,
        i % 2 === 0 ? "#ff6b35" : "#ffaa44",
        moteFade * 0.85,
        i % 3 === 0
      );
    }
    ctx.restore();
  }
  function drawCharacterSoftAura(ctx, cx, cy, radiusX, radiusY, color, alpha) {
    if (alpha <= 0 || radiusX <= 0 || radiusY <= 0) return;
    if (typeof ctx.createRadialGradient !== "function") return;
    const baseR = Math.max(radiusX, radiusY);
    const scaleX = radiusX / baseR;
    const scaleY = radiusY / baseR;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scaleX, scaleY);
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha *= alpha;
    const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, baseR);
    grad.addColorStop(0, color);
    grad.addColorStop(0.45, color);
    grad.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, baseR, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  function drawFourPointStar(ctx, size, color, alpha) {
    drawSoftGlow(ctx, 0, 0, size * 0.72, color, alpha * 0.32, false);
    const inner = size * 0.14;
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, -size);
    ctx.lineTo(inner, -inner);
    ctx.lineTo(size, 0);
    ctx.lineTo(inner, inner);
    ctx.lineTo(0, size);
    ctx.lineTo(-inner, inner);
    ctx.lineTo(-size, 0);
    ctx.lineTo(-inner, -inner);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(0.1, size * 0.16), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  function drawRefinementImpact(ctx, p, radius, color) {
    const inv = 1 - p;
    drawSoftGlow(ctx, 0, 0, radius * (0.52 + p * 0.24), color, inv * 0.24, false);
    ctx.save();
    ctx.globalAlpha *= inv * 0.78;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.25 * (1 - p * 0.35);
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(1, radius * (0.28 + p * 0.88)), 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha *= 0.72;
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 0.9 * (1 - p * 0.35);
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(1, radius * (0.16 + p * 0.58)), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    const emberCount = 5;
    const emberFade = Math.sin(p * Math.PI);
    for (let i = 0; i < emberCount; i += 1) {
      const a = i * Math.PI * 2 / emberCount + 0.35;
      const dist = radius * (0.32 + p * (0.62 + i % 2 * 0.16));
      drawSoftGlow(
        ctx,
        Math.cos(a) * dist,
        Math.sin(a) * dist,
        Math.max(1.8, radius * 0.14 * (1 - p * 0.4)),
        color,
        emberFade * 0.58,
        false
      );
    }
  }
  function drawPalmBurstRing(ctx, x, y, progress, maxRadius, color, isHeavy = false) {
    const p = Math.max(0, Math.min(1, progress));
    if (p <= 0 || p >= 1) return;
    const inv = 1 - p;
    ctx.save();
    ctx.translate(x, y);
    ctx.globalCompositeOperation = "lighter";
    drawSoftGlow(ctx, 0, 0, maxRadius * (0.45 + p * 0.65), color, inv * (isHeavy ? 0.85 : 0.65));
    ctx.globalAlpha *= inv;
    ctx.strokeStyle = color;
    ctx.lineWidth = (isHeavy ? 2.6 : 1.8) * (1 - p * 0.45);
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(1, maxRadius * (0.2 + p * 0.8)), 0, Math.PI * 2);
    ctx.stroke();
    if (isHeavy) {
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.4 * (1 - p * 0.5);
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(1, maxRadius * (0.1 + p * 0.52)), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }
  function drawCrescentWave(ctx, x, y, angle, radius, color, coreColor = "#ffffff", isHeavy = false, alpha = 1) {
    if (alpha <= 0 || radius <= 0) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha *= Math.max(0, Math.min(1, alpha));
    drawSoftGlow(ctx, 0, 0, radius * (isHeavy ? 1.25 : 0.95), color, isHeavy ? 0.65 : 0.45);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.88, -Math.PI * 0.46, Math.PI * 0.46, false);
    ctx.quadraticCurveTo(
      radius * 0.2,
      0,
      Math.cos(-Math.PI * 0.46) * radius * 0.88,
      Math.sin(-Math.PI * 0.46) * radius * 0.88
    );
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = coreColor;
    ctx.lineCap = "round";
    ctx.lineWidth = isHeavy ? 2.4 : 1.7;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.98, -Math.PI * 0.38, Math.PI * 0.38, false);
    ctx.stroke();
    ctx.restore();
  }
  function drawShieldShatter(ctx, progress, radius, color, coreColor = "#ffffff") {
    const p = Math.max(0, Math.min(1, progress));
    const inv = 1 - p;
    if (inv <= 0 || radius <= 0) return;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    drawSoftGlow(ctx, 0, 0, radius * (0.7 + p * 0.55), color, inv * 0.72);
    ctx.globalAlpha *= inv;
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1.2, 2.2 * inv);
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(1, radius * (0.25 + p * 0.85)), 0, Math.PI * 2);
    ctx.stroke();
    const shardCount = 8;
    const shardFade = Math.sin(p * Math.PI);
    for (let i = 0; i < shardCount; i += 1) {
      const angle = i * Math.PI * 2 / shardCount + 0.28;
      const dist = radius * (0.28 + p * 0.95 * (0.8 + i % 3 * 0.14));
      const sx = Math.cos(angle) * dist;
      const sy = Math.sin(angle) * dist;
      const sz = Math.max(1.8, radius * 0.16 * (1 - p * 0.55));
      drawSoftGlow(
        ctx,
        sx,
        sy,
        sz * 1.4,
        i % 2 === 0 ? coreColor : color,
        shardFade * 0.85,
        i % 2 === 0
      );
    }
    ctx.restore();
  }
  function drawActionAura(ctx, action, progress, radius, color, impact = false) {
    const p = Math.max(0, Math.min(1, progress));
    const inv = 1 - p;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineCap = "round";
    ctx.lineWidth = action === ActionType.BURST_ATK ? 2.6 : 1.8;
    const turn = p * Math.PI * 2;
    const ring = (r, start = 0, sweep = Math.PI * 2) => {
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(0.1, r), start, start + sweep);
      ctx.stroke();
    };
    switch (action) {
      case ActionType.AUTO:
      case ActionType.CONVERT: {
        if (impact) {
          drawRefinementImpact(ctx, p, radius, color);
        } else {
          drawSoftGlow(ctx, 0, 0, radius * 0.78, color, 0.34, false);
          ring(radius * 0.78, turn, Math.PI * 0.85);
          ring(radius * 0.78, turn + Math.PI, Math.PI * 0.85);
        }
        break;
      }
      case ActionType.TRANS: {
        if (impact) {
          drawRefinementImpact(ctx, p, radius, color);
        } else {
          drawSoftGlow(ctx, 0, 0, radius * 0.82, color, 0.36, false);
          for (let i = 0; i < 5; i++) {
            const a = turn * 0.4 + i * Math.PI * 2 / 5;
            const endX = Math.cos(a) * radius;
            const endY = Math.sin(a) * radius;
            if (typeof ctx.createLinearGradient === "function") {
              const ribbon = ctx.createLinearGradient(0, 0, endX, endY);
              ribbon.addColorStop(0, "#ffffff");
              ribbon.addColorStop(0.45, color);
              ribbon.addColorStop(1, "rgba(0, 0, 0, 0)");
              ctx.strokeStyle = ribbon;
            }
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.quadraticCurveTo(
              Math.cos(a + 0.55) * radius * 0.75,
              Math.sin(a + 0.55) * radius * 0.75,
              endX,
              endY
            );
            ctx.stroke();
          }
        }
        break;
      }
      case ActionType.BURST: {
        drawSoftGlow(
          ctx,
          0,
          0,
          radius * (impact ? 0.95 : 0.9),
          color,
          impact ? inv * 0.42 : 0.42,
          false
        );
        if (impact) {
          ctx.globalAlpha *= inv;
          ctx.lineWidth = 1.5;
          ring(radius * (0.28 + p * 0.88));
          ctx.lineWidth = 1.1;
          ring(radius * (0.16 + p * 0.56));
          drawFourPointStar(ctx, radius * 0.74 * (1 - p * 0.42), "#ffe999", inv * 0.88);
        } else {
          ring(radius);
          ring(radius * 0.62, turn, Math.PI * 1.75);
        }
        break;
      }
      case ActionType.ATK:
      case ActionType.BURST_ATK: {
        const isHeavy = action === ActionType.BURST_ATK;
        drawSoftGlow(
          ctx,
          0,
          0,
          radius * (impact ? isHeavy ? 0.95 : 0.8 : 1),
          color,
          impact ? inv * 0.42 : 0.5,
          !impact
        );
        if (impact) {
          ctx.globalAlpha *= inv;
          ring(radius * (0.28 + p * 0.85));
          if (isHeavy && p > 0.25) {
            ring(radius * ((p - 0.25) / 0.75));
          }
          drawFourPointStar(ctx, radius * (isHeavy ? 1.15 : 0.85) * (1 - p * 0.4), "#ffffff", inv);
        } else {
          ctx.save();
          ctx.globalAlpha *= 0.85;
          ctx.beginPath();
          ctx.arc(0, 0, radius * 0.85, -Math.PI * 0.45, Math.PI * 0.45, false);
          ctx.quadraticCurveTo(
            radius * 0.22,
            0,
            Math.cos(-Math.PI * 0.45) * radius * 0.85,
            Math.sin(-Math.PI * 0.45) * radius * 0.85
          );
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = isHeavy ? 2.2 : 1.6;
          ctx.beginPath();
          ctx.arc(0, 0, radius * 0.96, -Math.PI * 0.36, Math.PI * 0.36, false);
          ctx.stroke();
          ctx.restore();
        }
        break;
      }
      case ActionType.DISSIPATE: {
        drawDissipateOverload(ctx, p, radius, !impact);
        break;
      }
      case ActionType.PASS: {
        const moteFade = Math.sin(p * Math.PI);
        drawSoftGlow(ctx, 0, 0, radius * (0.65 + p * 0.25), color, inv * 0.28, false);
        ctx.globalAlpha *= 0.65;
        for (let i = 0; i < 6; i++) {
          const a = i * Math.PI / 3 + turn * 0.1;
          const r = radius * (0.22 + p * 0.52);
          drawSoftGlow(
            ctx,
            Math.cos(a) * r,
            Math.sin(a) * r,
            radius * 0.14,
            color,
            moteFade * 0.75,
            false
          );
        }
        break;
      }
    }
    ctx.restore();
  }
  const SIDE_MARGIN = 10;
  const HUD_PILL_HEIGHT = 40;
  const HURT_FLASH_DURATION = 0.24;
  const EXTRA_TURN_COLOR = THEME.jade;
  const TEXT_COLOR = THEME.ivory;
  const MUTED_COLOR = THEME.muted;
  const P1_COLOR = THEME.jade;
  const P2_COLOR = THEME.rival;
  function defaultFormations(width) {
    const centerX = width / 2;
    const dx = Math.round(Math.min(84, Math.max(44, width * 0.18)));
    const rxP1 = Math.max(54, Math.min(108, width * 0.26));
    return {
      P1: { x: centerX - dx, y: 410, rx: rxP1 },
      P2: { x: centerX + dx, y: 266, rx: rxP1 * 0.92 }
    };
  }
  class CharacterView extends Container {
    constructor(options) {
      super();
      __publicField(this, "_width");
      __publicField(this, "_spriteAtlas", null);
      __publicField(this, "_hdAtlases", {});
      __publicField(this, "_hdFrames", { P1: 0, P2: 0 });
      __publicField(this, "_hdElapsedMs", { P1: 0, P2: 0 });
      __publicField(this, "_safeTop");
      __publicField(this, "_compact");
      __publicField(this, "_formations");
      __publicField(this, "_interleavedWithBoard", false);
      /** 已上报图集加载失败的阵营：只有真失败才告警，解码中的正常空窗期不算失败。 */
      __publicField(this, "_hdAtlasFailed", /* @__PURE__ */ new Set());
      /** 已为哪些阵营打过占位告警：这个分支每帧都跑，逐帧告警会直接刷爆小游戏日志。 */
      __publicField(this, "_placeholderWarned", /* @__PURE__ */ new Set());
      __publicField(this, "_round", 0);
      __publicField(this, "_maxRounds", 0);
      __publicField(this, "_currentPlayer", null);
      __publicField(this, "_isExtraTurn", false);
      __publicField(this, "_scores", { P1: 0, P2: 0 });
      __publicField(this, "_guiYiCounts", { P1: 0, P2: 0 });
      __publicField(this, "_boards", { P1: null, P2: null });
      __publicField(this, "_wuxingPreviews", []);
      __publicField(this, "_wuxingPulses", []);
      __publicField(this, "_expressions", { P1: "idle", P2: "idle" });
      __publicField(this, "_expressionTimers", { P1: 0, P2: 0 });
      __publicField(this, "_hurtFlashTimers", { P1: 0, P2: 0 });
      __publicField(this, "_bubbles", {
        P1: null,
        P2: null
      });
      __publicField(this, "_bannerText", "");
      __publicField(this, "_bannerSubText", "");
      /** 角色呼吸与悬空微浮动画的累积时间（秒）。 */
      __publicField(this, "_tick", 0);
      __publicField(this, "motions", {});
      __publicField(this, "transitions", {});
      this._width = options.width;
      this._safeTop = options.safeTop ?? 24;
      this._compact = options.compact ?? false;
      this._formations = defaultFormations(this._width);
    }
    changePose(player, pose, duration = 0) {
      const previous = this._expressions[player];
      if (previous === pose) {
        if (pose === "hurt") {
          this._hdFrames[player] = 0;
          this._hdElapsedMs[player] = 0;
          return true;
        }
        return false;
      }
      if (duration > 0) {
        this.transitions[player] = {
          from: previous,
          fromFrame: this._hdFrames[player],
          elapsed: 0,
          duration
        };
      } else {
        delete this.transitions[player];
      }
      this._expressions[player] = pose;
      this._hdFrames[player] = 0;
      this._hdElapsedMs[player] = 0;
      return true;
    }
    /** Anticipation, release and recovery share the rune clock, including custom playback durations. */
    playAction(player, action, flight, impact, element) {
      const initialPose = action === ActionType.BURST_ATK ? "burst" : action === ActionType.ATK ? "attack" : "cast";
      const wasSamePose = this._expressions[player] === initialPose;
      this.setExpression(
        player,
        initialPose,
        0,
        action === ActionType.BURST_ATK || action === ActionType.ATK ? Math.min(0.05, flight * 0.1) : Math.min(0.08, flight * 0.18)
      );
      if (wasSamePose) {
        this._hdFrames[player] = 0;
        this._hdElapsedMs[player] = 0;
      }
      this.motions[player] = { action, elapsed: 0, flight, total: flight + impact, element };
    }
    motionOffset(player) {
      const motion = this.motions[player];
      if (motion === void 0) return void 0;
      const t = motion.elapsed / motion.flight;
      const direction = player === "P1" ? 1 : -1;
      if (t < 0.18)
        return {
          x: -direction * 1.5 * Math.sin(t / 0.18 * Math.PI),
          y: Math.sin(t / 0.18 * Math.PI)
        };
      const attack = motion.action === ActionType.ATK || motion.action === ActionType.BURST_ATK;
      const release = Math.sin(Math.min(1, (t - 0.18) / 0.82) * Math.PI);
      const recovery = Math.max(
        0,
        1 - (motion.elapsed - motion.flight) / (motion.total - motion.flight)
      );
      return {
        x: attack ? direction * 2.5 * release : 0,
        y: t < 1 ? -release * 1.5 : -Math.sin(recovery * Math.PI)
      };
    }
    /** 是否由 `BoardView` 穿插渲染角色（场景层开启，避免与独立 HUD 重复绘制立绘）。 */
    setInterleavedWithBoard(interleaved) {
      this._interleavedWithBoard = interleaved;
    }
    /** 同步双阵中心与半径，使双方高清立绘直接立于各自五行阵中心。 */
    syncWithBoard(board) {
      const layout = board.layout;
      this._formations = {
        P1: { x: layout.p1CenterX, y: layout.p1CenterY, rx: layout.innerRadius },
        P2: { x: layout.p2CenterX, y: layout.p2CenterY, rx: layout.outerRadius }
      };
    }
    /** 获取指定玩家立绘绘制框与中心坐标（阵心落点置于角色腰胯与小腿之间，让 5 颗太极球干净环绕身周）。 */
    getCharacterFrame(player) {
      const anchor = this._formations[player];
      const heightScale = player === "P2" ? 2.3 : 2.02;
      const height = Math.max(150, Math.round(anchor.rx * heightScale));
      const width = Math.max(170, Math.round(height * 1.16));
      return {
        x: anchor.x - width / 2,
        y: anchor.y - height * 0.66,
        width,
        height,
        centerX: anchor.x,
        centerY: anchor.y
      };
    }
    /** 获取施法者入体/出体锚点坐标（P1 对齐胸前合印双手，P2 对齐胸口青蓝道核中心）。 */
    getPalmPosition(player) {
      const frame = this.getCharacterFrame(player);
      if (player === "P1") {
        const drawW2 = frame.height * (292 / 256);
        return {
          x: frame.centerX + drawW2 * 0.04,
          y: frame.y + frame.height * 0.322 - 2
        };
      }
      const drawW = frame.height * (249 / 256);
      return {
        x: frame.centerX - drawW * 0.084,
        y: frame.y + frame.height * 0.325 - 2
      };
    }
    /** 获取角色胸口/道核中心坐标：致道损（0→-1）贯体冲击波与受击反馈落点。 */
    getChestPosition(player) {
      const frame = this.getCharacterFrame(player);
      if (player === "P2") {
        const drawW = frame.height * (249 / 256);
        return {
          x: frame.centerX - drawW * 0.084,
          y: frame.y + frame.height * 0.325 - 2
        };
      }
      return {
        x: frame.centerX,
        y: frame.y + frame.height * 0.325 - 2
      };
    }
    /** 获取受击白闪剩余强度（0..1）。 */
    getHurtFlash(player) {
      return Math.min(1, Math.max(0, this._hurtFlashTimers[player] / HURT_FLASH_DURATION));
    }
    /** Hosts inject per-player 5×6 HD animated atlases once decoded. */
    setHdAtlas(player, atlas) {
      if (atlas !== null && Number.isFinite(atlas.width) && Number.isFinite(atlas.height) && atlas.width > 0 && atlas.height > 0) {
        this._hdAtlases[player] = atlas;
        this._hdAtlasFailed.delete(player);
      } else {
        delete this._hdAtlases[player];
        this._hdAtlasFailed.add(player);
      }
    }
    /** Hosts inject the decoded image only after loading has completed. */
    setSpriteAtlas(atlas) {
      this._spriteAtlas = atlas !== null && Number.isFinite(atlas.width) && Number.isFinite(atlas.height) && atlas.width > 0 && atlas.height > 0 ? atlas : null;
    }
    /** 回合数（未投影时为 0）。 */
    get round() {
      return this._round;
    }
    /** 回合上限（未投影时为 0）。 */
    get maxRounds() {
      return this._maxRounds;
    }
    /** 当前行动方（未投影时为 null）。 */
    get currentPlayer() {
      return this._currentPlayer;
    }
    /** 当前是否处于连动额外行动。 */
    get isExtraTurn() {
      return this._isExtraTurn;
    }
    /** 指定玩家的比分。 */
    scoreOf(player) {
      return this._scores[player];
    }
    /** 指定玩家的归元节点数（0..5）。 */
    guiYiCountOf(player) {
      return this._guiYiCounts[player];
    }
    /** 当前横幅主文案。 */
    get bannerText() {
      return this._bannerText;
    }
    /** 当前横幅副文案。 */
    get bannerSubText() {
      return this._bannerSubText;
    }
    /** 按只读快照投影回合、比分、归元进度与当前行动方。 */
    update(state, options = {}) {
      this._round = state.round;
      this._maxRounds = state.maxRounds;
      this._currentPlayer = options.actingPlayer ?? state.currentPlayer;
      this._isExtraTurn = options.isExtraTurn ?? false;
      this._scores = { P1: state.players.P1.score, P2: state.players.P2.score };
      this._boards = { P1: state.players.P1.board, P2: state.players.P2.board };
      this._guiYiCounts = {
        P1: Object.values(state.players.P1.board).filter((node) => isNodeGuiYi(node)).length,
        P2: Object.values(state.players.P2.board).filter((node) => isNodeGuiYi(node)).length
      };
    }
    /** 视口自适应（安全区与宽度变化时调用）。 */
    resize(width, safeTop, compact) {
      this._width = width;
      this._safeTop = safeTop ?? this._safeTop;
      this._compact = compact ?? this._compact;
      this._formations = defaultFormations(this._width);
    }
    /**
     * 表情反馈：`holdSeconds` 秒后自动回落待机；`holdSeconds <= 0` 表示**持续**到下一次表情
     * 覆盖或 `resetFeedback()`（终局胜 / 负用）。重复触发会重新计时。
     */
    setExpression(player, expression, holdSeconds = 0.6, transitionSeconds = 0) {
      delete this.motions[player];
      this.changePose(player, expression, transitionSeconds);
      this._expressionTimers[player] = expression === "idle" ? 0 : Math.max(0, holdSeconds);
      if (expression === "hurt") {
        this._hurtFlashTimers[player] = HURT_FLASH_DURATION;
      }
    }
    /** 指定玩家当前的表情。 */
    getExpression(player) {
      return this._expressions[player];
    }
    /** 清空双方表情与气泡（重开一局时调用）：终局胜 / 负的持续姿势不跨局残留。 */
    resetFeedback() {
      for (const player of PLAYER_IDS) {
        delete this.motions[player];
        delete this.transitions[player];
        this._expressions[player] = "idle";
        this._expressionTimers[player] = 0;
        this._hurtFlashTimers[player] = 0;
        this._bubbles[player] = null;
      }
    }
    /** 气泡播报：`holdSeconds` 秒后消散。 */
    announce(player, text, holdSeconds = 1.6) {
      this._bubbles[player] = { text, timer: Math.max(0, holdSeconds) };
    }
    /** 指定玩家当前的气泡文案（无气泡时为 null）。 */
    getBubble(player) {
      return this._bubbles[player]?.text ?? null;
    }
    /** 横幅播报：主文案 + 可选副文案，常驻直到下一次播报。 */
    showBanner(mainText, subText = "") {
      this._bannerText = mainText;
      this._bannerSubText = subText;
    }
    /** 设置按钮悬停/按住时顶部五行状态栏的高亮呼吸预览。 */
    setWuxingPreview(highlights) {
      this._wuxingPreviews = highlights ?? [];
    }
    /** 触发结算瞬间顶部五行状态栏对应极性槽的脉冲闪烁（+1 暖金/本色脉冲，-1 赤红碎裂脉冲）。 */
    triggerWuxingPulse(player, element, polarity, delta, duration = 0.45) {
      this._wuxingPulses.push({ player, element, polarity, delta, elapsed: 0, duration });
    }
    /** 由调用方每帧驱动（秒）：推进呼吸动画与表情/气泡的衰减。 */
    updateTimers(dt) {
      this._tick += dt;
      if (this._wuxingPulses.length > 0) {
        this._wuxingPulses = this._wuxingPulses.filter((pulse) => {
          pulse.elapsed += dt;
          return pulse.elapsed < pulse.duration;
        });
      }
      for (const player of PLAYER_IDS) {
        const hasHdAtlas = this._hdAtlases[player] !== void 0;
        let hdOneShotActive = false;
        if (hasHdAtlas) {
          const pose = this._expressions[player];
          const rowKey = resolveHdAnimRow(pose);
          const timing = HD_ANIM_TIMINGS[player][rowKey];
          hdOneShotActive = !timing.loop && pose !== "win" && pose !== "lose" && pose !== "idle";
          this._hdElapsedMs[player] += dt * 1e3;
          const maxStep = (timing.frames ? timing.frames.length : HD_ATLAS_COLUMNS) - 1;
          while (true) {
            const dur = timing.durationsMs[this._hdFrames[player]] ?? 150;
            if (this._hdElapsedMs[player] < dur) break;
            this._hdElapsedMs[player] -= dur;
            if (this._hdFrames[player] < maxStep) {
              this._hdFrames[player] += 1;
            } else if (timing.loop) {
              this._hdFrames[player] = 0;
            } else {
              this._hdElapsedMs[player] = 0;
              if (hdOneShotActive) {
                hdOneShotActive = false;
                this._expressionTimers[player] = 0;
                delete this.motions[player];
                this.changePose(player, "idle", 0.08);
              }
              break;
            }
          }
        }
        const transition = this.transitions[player];
        if (transition !== void 0) {
          transition.elapsed += dt;
          if (transition.elapsed >= transition.duration) delete this.transitions[player];
        }
        const motion = this.motions[player];
        if (motion !== void 0) {
          motion.elapsed += dt;
          if (!hasHdAtlas) {
            const releaseAt = motion.flight * 0.18;
            const recoverAt = motion.flight + (motion.total - motion.flight) * 0.75;
            const recovering = motion.elapsed >= recoverAt;
            const isBurstAtk = motion.action === ActionType.BURST_ATK;
            const isAtk = motion.action === ActionType.ATK;
            const pose = recovering ? "idle" : isBurstAtk ? "burst" : isAtk ? "attack" : "cast";
            const duration = recovering ? Math.min(0.08, (motion.total - motion.flight) * 0.25) : Math.min(0.08, motion.flight * 0.18);
            if (this.changePose(player, pose, duration)) {
              const next = this.transitions[player];
              if (next !== void 0) {
                next.elapsed = Math.max(0, motion.elapsed - (recovering ? recoverAt : releaseAt));
                if (next.elapsed >= next.duration) delete this.transitions[player];
              }
            }
          }
          if (motion.elapsed >= motion.total) delete this.motions[player];
        }
        if (this._expressionTimers[player] > 0) {
          this._expressionTimers[player] -= dt;
          if (this._expressionTimers[player] <= 0) {
            this._expressionTimers[player] = 0;
            if (!hdOneShotActive) {
              this.changePose(player, "idle", 0.08);
            }
          }
        }
        if (this._hurtFlashTimers[player] > 0) {
          this._hurtFlashTimers[player] = Math.max(0, this._hurtFlashTimers[player] - dt);
        }
        const bubble = this._bubbles[player];
        if (bubble !== null) {
          bubble.timer -= dt;
          if (bubble.timer <= 0) {
            this._bubbles[player] = null;
          }
        }
      }
    }
    /**
     * 渲染层：穿插模式（挂入 `BoardView` 前后半圈之间时）仅画顶部简洁信息栏；
     * 独立渲染时先画双阵中心立绘，再画顶部信息栏。
     */
    renderSelf(ctx) {
      if (!this._interleavedWithBoard) {
        this.renderCharacters(ctx);
      }
      this.renderHud(ctx);
    }
    /** 绘制双方阵心放大动态立绘（由 `BoardView` 在后半圈与前半圈之间穿插调用）。 */
    renderCharacters(ctx) {
      for (const player of PLAYER_IDS) {
        this.drawCharacterAtFormation(ctx, player);
      }
    }
    /** 绘制顶部「左-中-右」轻量悬浮 HUD（左右双侧紧凑微光胶囊，中间悬浮回合与行动提示字）。 */
    renderHud(ctx) {
      this.drawTopFloatingHud(ctx);
    }
    drawHudCapsule(ctx, x, y, width, height, fillColor, strokeColor) {
      const radius = Math.min(height / 2, width / 2);
      ctx.beginPath();
      if (typeof ctx.roundRect === "function") {
        ctx.roundRect(x, y, width, height, radius);
      } else {
        ctx.rect(x, y, width, height);
      }
      ctx.fillStyle = fillColor;
      ctx.fill();
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    drawTopFloatingHud(ctx) {
      const topY = this._safeTop + 6;
      const pillWidth = Math.min(112, Math.max(84, Math.round(this._width * 0.275)));
      const p1Active = this._currentPlayer === "P1";
      const p2Active = this._currentPlayer === "P2";
      ctx.save();
      const p1X = SIDE_MARGIN;
      this.drawHudCapsule(
        ctx,
        p1X,
        topY,
        pillWidth,
        HUD_PILL_HEIGHT,
        "rgba(14, 34, 40, 0.52)",
        p1Active ? "rgba(216, 184, 118, 0.78)" : "rgba(216, 184, 118, 0.34)"
      );
      ctx.textBaseline = "middle";
      ctx.textAlign = "left";
      ctx.font = `bold 12px ${THEME.font}`;
      ctx.fillStyle = THEME.gold;
      ctx.fillText(`你 · ${this._scores.P1}分`, p1X + 12, topY + 13);
      ctx.font = `11px ${THEME.font}`;
      ctx.fillStyle = P1_COLOR;
      ctx.fillText(`归元 ${this._guiYiCounts.P1}/5`, p1X + 12, topY + 28);
      const p2X = this._width - SIDE_MARGIN - pillWidth;
      this.drawHudCapsule(
        ctx,
        p2X,
        topY,
        pillWidth,
        HUD_PILL_HEIGHT,
        "rgba(12, 30, 38, 0.52)",
        p2Active ? "rgba(134, 184, 203, 0.78)" : "rgba(134, 184, 203, 0.34)"
      );
      ctx.textAlign = "right";
      ctx.font = `bold 12px ${THEME.font}`;
      ctx.fillStyle = P2_COLOR;
      ctx.fillText(`天道 · ${this._scores.P2}分`, p2X + pillWidth - 12, topY + 13);
      ctx.font = `11px ${THEME.font}`;
      ctx.fillStyle = MUTED_COLOR;
      ctx.fillText(`归元 ${this._guiYiCounts.P2}/5`, p2X + pillWidth - 12, topY + 28);
      const statusBarY = topY + HUD_PILL_HEIGHT + 8;
      const statusCellGap = 4;
      const maxBarBudget = Math.floor((this._width - SIDE_MARGIN * 2 - 48) / 2);
      const statusCellW = Math.max(
        22,
        Math.min(26, Math.floor((maxBarBudget - statusCellGap * 4) / 5))
      );
      const statusBarWidth = statusCellW * 5 + statusCellGap * 4;
      if (this._boards.P1 !== null) {
        this.drawWuxingStatusBar(ctx, p1X, statusBarY, statusBarWidth, this._boards.P1, "P1");
      }
      if (this._boards.P2 !== null) {
        this.drawWuxingStatusBar(
          ctx,
          this._width - SIDE_MARGIN - statusBarWidth,
          statusBarY,
          statusBarWidth,
          this._boards.P2,
          "P2"
        );
      }
      const centerX = this._width / 2;
      const centerGap = Math.max(40, this._width - (SIDE_MARGIN + pillWidth) * 2 - 10);
      const fullTextWidth = Math.max(80, this._width - SIDE_MARGIN * 2 - 16);
      const roundFontSize = this._width < 350 ? 12 : 13;
      const turnFontSize = this._width < 350 ? 13 : 14;
      ctx.textAlign = "center";
      ctx.font = `bold ${roundFontSize}px ${THEME.font}`;
      ctx.fillStyle = this._isExtraTurn ? EXTRA_TURN_COLOR : MUTED_COLOR;
      ctx.fillText(
        `回合 ${this._round}/${this._maxRounds}${this._isExtraTurn ? " · 连动" : ""}`,
        centerX,
        topY + 11
      );
      const hasBanner = this._bannerText !== "" || this._bannerSubText !== "";
      const turnLabel = this._currentPlayer === "P1" ? "你的回合" : this._currentPlayer === "P2" ? "天道回合" : "等待开局";
      const turnColor = this._currentPlayer === "P1" ? P1_COLOR : this._currentPlayer === "P2" ? P2_COLOR : TEXT_COLOR;
      if (!hasBanner) {
        ctx.font = `bold ${turnFontSize}px ${THEME.font}`;
        ctx.fillStyle = turnColor;
        ctx.fillText(turnLabel, centerX, topY + 32);
        ctx.restore();
        return;
      }
      const fitsInCenter = this._bannerText !== "" && estimateTextWidth(this._bannerText, turnFontSize) <= centerGap;
      if (fitsInCenter) {
        ctx.font = `bold ${turnFontSize}px ${THEME.font}`;
        ctx.fillStyle = this._bannerSubText === "" ? turnColor : TEXT_COLOR;
        ctx.fillText(this._bannerText, centerX, topY + 32);
        if (this._bannerSubText !== "") {
          const subLines = wrapText(this._bannerSubText, fullTextWidth, 12, this._compact ? 2 : 3);
          let cursor = this._compact ? topY + 49 : statusBarY + 46;
          ctx.font = `12px ${THEME.font}`;
          ctx.fillStyle = MUTED_COLOR;
          for (const line of subLines) {
            ctx.fillText(line, centerX, cursor);
            cursor += 15;
          }
        }
      } else {
        ctx.font = `bold ${turnFontSize}px ${THEME.font}`;
        ctx.fillStyle = turnColor;
        ctx.fillText(turnLabel, centerX, topY + 32);
        const mainLines = wrapText(this._bannerText, fullTextWidth, 13, this._compact ? 1 : 2);
        const subLines = wrapText(this._bannerSubText, fullTextWidth, 12, this._compact ? 2 : 3);
        let cursor = statusBarY + 46;
        ctx.font = `bold 13px ${THEME.font}`;
        ctx.fillStyle = TEXT_COLOR;
        for (const line of mainLines) {
          ctx.fillText(line, centerX, cursor);
          cursor += 16;
        }
        ctx.font = `12px ${THEME.font}`;
        ctx.fillStyle = MUTED_COLOR;
        for (const line of subLines) {
          ctx.fillText(line, centerX, cursor);
          cursor += 15;
        }
      }
      ctx.restore();
    }
    /**
     * 顶部「五行状态栏」：按 木 火 土 金 水 固定顺序横向排列 5 格，
     * 每格顶部标元素单字、底部左右分瓣清晰显示 阴/阳 4 档状态（0 空心 / 1 半亮 / 2 满亮高光 / -1 暗灰×号，2+2 亢极带赤橙外框），
     * 并支持按钮预览高亮呼吸与结算瞬间脉冲闪烁。
     */
    drawWuxingStatusBar(ctx, x, y, width, board, player) {
      const gap = 4;
      const cellW = (width - gap * (WUXING_ORDER.length - 1)) / WUXING_ORDER.length;
      const cellH = 34;
      const breath = 0.65 + 0.35 * (0.5 + 0.5 * Math.sin(this._tick * 4));
      const floatingBadges = [];
      ctx.save();
      for (let i = 0; i < WUXING_ORDER.length; i += 1) {
        const element = WUXING_ORDER[i];
        const node = board[element];
        const elemPal = WUXING_PALETTE[element];
        const orbPal = ENERGY_ORB_PALETTE[element];
        const guiYi = isNodeGuiYi(node);
        const kangJi = isNodeKangJi(node);
        const cellPreviews = this._wuxingPreviews.filter(
          (h) => h.player === player && h.element === element
        );
        const yinPreview = cellPreviews.find((h) => h.polarity === Polarity.YIN);
        const yangPreview = cellPreviews.find((h) => h.polarity === Polarity.YANG);
        const yinPulse = this._wuxingPulses.find(
          (p) => p.player === player && p.element === element && p.polarity === Polarity.YIN
        );
        const yangPulse = this._wuxingPulses.find(
          (p) => p.player === player && p.element === element && p.polarity === Polarity.YANG
        );
        const activePreview = yinPreview ?? yangPreview;
        const activePulse = yinPulse ?? yangPulse;
        const pulseP = activePulse !== void 0 ? Math.min(1, activePulse.elapsed / Math.max(0.01, activePulse.duration)) : 0;
        const pulseScale = activePulse !== void 0 ? 1 + 0.22 * Math.sin(pulseP * Math.PI) : 1;
        const cx = x + i * (cellW + gap);
        const cy = y;
        ctx.save();
        if (pulseScale !== 1) {
          const midX = cx + cellW / 2;
          const midY = cy + cellH / 2;
          ctx.translate(midX, midY);
          ctx.scale(pulseScale, pulseScale);
          ctx.translate(-midX, -midY);
        }
        ctx.beginPath();
        if (typeof ctx.roundRect === "function") {
          ctx.roundRect(cx, cy, cellW, cellH, 5);
        } else {
          ctx.rect(cx, cy, cellW, cellH);
        }
        ctx.fillStyle = kangJi ? "rgba(72, 26, 14, 0.88)" : guiYi ? "rgba(26, 46, 36, 0.86)" : "rgba(14, 22, 38, 0.82)";
        ctx.fill();
        let borderStroke = kangJi ? "rgba(255, 118, 56, 0.98)" : guiYi ? "rgba(236, 204, 132, 0.94)" : "rgba(205, 222, 248, 0.38)";
        let borderWidth = kangJi ? 1.8 : guiYi ? 1.35 : 0.95;
        if (activePreview !== void 0) {
          borderStroke = activePreview.kind === "consume" ? "#f6ad55" : activePreview.delta < 0 ? "#ff5c5c" : "#ffd875";
          borderWidth = 1.6;
        }
        if (activePulse !== void 0) {
          borderStroke = activePulse.delta < 0 ? "#ff4d4d" : "#ffe388";
          borderWidth = 2;
        }
        ctx.strokeStyle = borderStroke;
        ctx.lineWidth = borderWidth;
        ctx.stroke();
        if (activePreview !== void 0) {
          ctx.save();
          ctx.globalAlpha *= breath;
          ctx.strokeStyle = activePreview.kind === "consume" ? "#fbd38d" : activePreview.delta < 0 ? "#ff7070" : "#ffe494";
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          if (typeof ctx.roundRect === "function") {
            ctx.roundRect(cx - 1.5, cy - 1.5, cellW + 3, cellH + 3, 6);
          } else {
            ctx.rect(cx - 1.5, cy - 1.5, cellW + 3, cellH + 3);
          }
          ctx.stroke();
          ctx.restore();
        }
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.font = `bold 10px ${THEME.font}`;
        ctx.fillStyle = elemPal.light;
        ctx.fillText(elemPal.name, cx + cellW / 2, cy + 8.5);
        const slotW = Math.max(7, Math.floor((cellW - 7) / 2));
        const slotH = 14;
        const slotY = cy + 16;
        const yinX = cx + cellW / 2 - slotW - 1.25;
        const yangX = cx + cellW / 2 + 1.25;
        this.drawPolarityMiniSlot(
          ctx,
          yinX,
          slotY,
          slotW,
          slotH,
          node.yin,
          orbPal.yin,
          orbPal.yinRim,
          false,
          yinPreview,
          yinPulse,
          breath,
          elemPal.light
        );
        this.drawPolarityMiniSlot(
          ctx,
          yangX,
          slotY,
          slotW,
          slotH,
          node.yang,
          orbPal.yang,
          orbPal.yangRim,
          true,
          yangPreview,
          yangPulse,
          breath,
          elemPal.light
        );
        const consumeHighlight = cellPreviews.find((h) => h.kind === "consume");
        if (consumeHighlight !== void 0) {
          const slotCenterX = consumeHighlight.polarity === Polarity.YIN ? yinX + slotW / 2 : yangX + slotW / 2;
          floatingBadges.push({
            x: slotCenterX,
            y: cy + cellH + 11,
            text: "-1 消耗",
            tone: "consume"
          });
        }
        const targetHighlights = cellPreviews.filter((h) => h.kind !== "consume");
        if (targetHighlights.length > 0) {
          const totalDelta = targetHighlights.reduce((sum, item) => sum + item.delta, 0);
          if (totalDelta !== 0) {
            floatingBadges.push({
              x: cx + cellW / 2,
              y: cy - 6,
              text: totalDelta > 0 ? `+${totalDelta}` : String(totalDelta),
              tone: totalDelta > 0 ? "gain" : "damage"
            });
          }
        }
        ctx.restore();
      }
      for (const badge of floatingBadges) {
        this.drawStatusPreviewBadge(ctx, badge.x, badge.y, badge.text, badge.tone);
      }
      ctx.restore();
    }
    drawStatusPreviewBadge(ctx, centerX, centerY, text, tone) {
      const fontSize = tone === "consume" ? 9.5 : 10.5;
      const width = Math.max(
        tone === "consume" ? 42 : 24,
        Math.ceil(estimateTextWidth(text, fontSize) + 10)
      );
      const height = 15;
      const clampedX = Math.max(
        SIDE_MARGIN + width / 2,
        Math.min(this._width - SIDE_MARGIN - width / 2, centerX)
      );
      const x = Math.round(clampedX - width / 2);
      const y = Math.round(centerY - height / 2);
      const fill = tone === "gain" ? "rgba(10, 34, 30, 0.94)" : tone === "consume" ? "rgba(42, 22, 12, 0.94)" : "rgba(44, 14, 18, 0.94)";
      const stroke = tone === "gain" ? "#80d6ba" : tone === "consume" ? "#f6ad55" : "#ff6b6b";
      const textColor = tone === "gain" ? "#b8ffe6" : tone === "consume" ? "#fbd38d" : "#ff9e9e";
      ctx.save();
      ctx.beginPath();
      if (typeof ctx.roundRect === "function") {
        ctx.roundRect(x, y, width, height, height / 2);
      } else {
        ctx.rect(x, y, width, height);
      }
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = `bold ${fontSize}px ${THEME.font}`;
      ctx.fillStyle = textColor;
      ctx.fillText(text, clampedX, y + height / 2 + 0.5);
      ctx.restore();
    }
    drawPolarityMiniSlot(ctx, x, y, w, h, level, fillColor, rimColor, isYang, preview, pulse, breath = 1, elemLightColor = "#ffd875") {
      const jitterX = pulse !== void 0 && pulse.delta < 0 ? Math.sin(pulse.elapsed / pulse.duration * Math.PI * 6) * 1.4 : 0;
      const sx = x + jitterX;
      if (level === -1) {
        ctx.fillStyle = "rgba(44, 48, 56, 0.88)";
        ctx.fillRect(sx, y, w, h);
        ctx.strokeStyle = "rgba(130, 140, 154, 0.55)";
        ctx.lineWidth = 0.85;
        ctx.strokeRect(sx, y, w, h);
        ctx.strokeStyle = "#9aa4b4";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(sx + 1.6, y + 2);
        ctx.lineTo(sx + w - 1.6, y + h - 2);
        ctx.moveTo(sx + w - 1.6, y + 2);
        ctx.lineTo(sx + 1.6, y + h - 2);
        ctx.stroke();
      } else if (level === 0) {
        ctx.fillStyle = "rgba(12, 18, 32, 0.65)";
        ctx.fillRect(sx, y, w, h);
        ctx.strokeStyle = "rgba(182, 202, 232, 0.48)";
        ctx.lineWidth = 0.95;
        ctx.strokeRect(sx, y, w, h);
      } else if (level === 1) {
        ctx.fillStyle = "rgba(12, 18, 32, 0.55)";
        ctx.fillRect(sx, y, w, h);
        ctx.strokeStyle = isYang ? "rgba(255, 224, 165, 0.68)" : "rgba(165, 212, 245, 0.65)";
        ctx.lineWidth = 0.85;
        ctx.strokeRect(sx, y, w, h);
        const halfH = Math.ceil(h * 0.56);
        ctx.fillStyle = isYang ? fillColor : rimColor;
        ctx.fillRect(sx, y + h - halfH, w, halfH);
        ctx.fillStyle = isYang ? "rgba(255, 248, 220, 0.62)" : "rgba(200, 236, 255, 0.52)";
        ctx.fillRect(sx, y + h - halfH, w, 1.3);
      } else {
        ctx.fillStyle = isYang ? fillColor : rimColor;
        ctx.fillRect(sx, y, w, h);
        ctx.strokeStyle = isYang ? "rgba(255, 245, 205, 0.86)" : "rgba(210, 242, 255, 0.84)";
        ctx.lineWidth = 0.9;
        ctx.strokeRect(sx, y, w, h);
        ctx.fillStyle = "#fff8dc";
        ctx.beginPath();
        ctx.arc(sx + w / 2, y + 3.4, Math.min(2.1, w * 0.28), 0, Math.PI * 2);
        ctx.fill();
      }
      if (preview !== void 0) {
        ctx.save();
        ctx.globalAlpha *= breath;
        ctx.strokeStyle = preview.kind === "consume" ? "#f6ad55" : preview.delta < 0 ? "#ff5252" : "#ffd875";
        ctx.lineWidth = 1.65;
        ctx.strokeRect(sx - 1, y - 1, w + 2, h + 2);
        ctx.restore();
      }
      if (pulse !== void 0) {
        const p = Math.min(1, pulse.elapsed / pulse.duration);
        const fade = Math.sin(p * Math.PI);
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha *= fade;
        const pulseColor = pulse.delta < 0 ? "#ff4d4d" : elemLightColor;
        ctx.strokeStyle = pulse.delta < 0 ? "#ff6b35" : "#ffd875";
        ctx.lineWidth = 1.8 * (1 - p * 0.4) + 0.6;
        const expand = 1 + p * 3.2;
        ctx.strokeRect(sx - expand, y - expand, w + expand * 2, h + expand * 2);
        ctx.fillStyle = pulseColor;
        ctx.globalAlpha *= 0.5;
        ctx.fillRect(sx, y, w, h);
        ctx.restore();
      }
    }
    drawCharacterAtFormation(ctx, player) {
      const hdAtlas = this._hdAtlases[player];
      const frame = this.getCharacterFrame(player);
      const expression = this._expressions[player];
      const hurtFlash = this.getHurtFlash(player);
      const baseMotion = this.motionOffset(player);
      const hurtShake = hurtFlash > 0 ? {
        x: Math.sin(this._tick * 58) * 4 * hurtFlash,
        y: Math.cos(this._tick * 47) * 2 * hurtFlash
      } : void 0;
      const combinedMotion = baseMotion !== void 0 || hurtShake !== void 0 ? {
        x: (baseMotion?.x ?? 0) + (hurtShake?.x ?? 0),
        y: (baseMotion?.y ?? 0) + (hurtShake?.y ?? 0)
      } : void 0;
      ctx.save();
      const activeMotion = this.motions[player];
      let castGlowAlpha = 0;
      let castGlowColor = null;
      if (activeMotion !== void 0 && activeMotion.element !== void 0 && (activeMotion.action === ActionType.CONVERT || activeMotion.action === ActionType.TRANS || activeMotion.action === ActionType.AUTO || activeMotion.action === ActionType.BURST)) {
        const elemPalette = WUXING_PALETTE[activeMotion.element];
        const progress = Math.min(1, activeMotion.elapsed / Math.max(0.01, activeMotion.flight));
        const isOverload = activeMotion.action === ActionType.BURST;
        const isTrans = activeMotion.action === ActionType.TRANS;
        const winStart = isOverload ? 0.22 : isTrans ? 0.5 : 0.24;
        const winEnd = isOverload ? 0.6 : isTrans ? 0.86 : 0.72;
        const localP = progress >= winStart && progress <= winEnd ? (progress - winStart) / (winEnd - winStart) : -1;
        castGlowAlpha = localP >= 0 ? Math.sin(localP * Math.PI) * (isOverload ? 0.22 : 0.16) : 0;
        castGlowColor = elemPalette.main;
      }
      const chestPos = this.getChestPosition(player);
      const auraCenterX = chestPos.x + (combinedMotion?.x ?? 0);
      const auraCenterY = chestPos.y + (combinedMotion?.y ?? 0);
      if (castGlowAlpha > 0.01 && castGlowColor !== null) {
        drawCharacterSoftAura(
          ctx,
          auraCenterX,
          auraCenterY,
          frame.width * 0.28,
          frame.height * 0.3,
          castGlowColor,
          castGlowAlpha
        );
      }
      const silhouetteGlow = castGlowAlpha > 0.01 && castGlowColor !== null ? { color: castGlowColor, intensity: Math.min(1, castGlowAlpha / 0.22) } : void 0;
      const transition = this.transitions[player];
      const drawPose = (pose, alpha) => {
        if (alpha <= 0) return;
        ctx.save();
        ctx.globalAlpha *= alpha;
        if (silhouetteGlow !== void 0) {
          if (typeof ctx.filter === "string") {
            ctx.filter = `brightness(${(1 + silhouetteGlow.intensity * 0.06).toFixed(2)}) drop-shadow(0 0 ${Math.round(2 + silhouetteGlow.intensity * 3)}px ${silhouetteGlow.color})`;
          }
          ctx.shadowColor = silhouetteGlow.color;
          ctx.shadowBlur = 2 + silhouetteGlow.intensity * 3;
        }
        if (hdAtlas !== void 0) {
          const frameIdx = transition !== void 0 && pose === transition.from && transition.fromFrame !== void 0 ? transition.fromFrame : this._hdFrames[player];
          drawAnimatedCharacterSprite(
            ctx,
            hdAtlas,
            player,
            pose,
            frameIdx,
            this._tick * 60,
            frame.x,
            frame.y,
            frame.width,
            frame.height,
            combinedMotion
          );
        } else if (this._spriteAtlas !== null) {
          drawCharacterSprite(
            ctx,
            this._spriteAtlas,
            player,
            pose,
            this._tick * 60,
            frame.x,
            frame.y,
            frame.width,
            frame.height,
            combinedMotion
          );
        } else {
          this.drawCharacterPlaceholder(ctx, player, frame, pose, combinedMotion);
        }
        ctx.restore();
      };
      if (transition === void 0) drawPose(expression, 1);
      else {
        const t = Math.min(1, transition.elapsed / transition.duration);
        const weight = t * t * (3 - 2 * t);
        drawPose(transition.from, 1 - weight);
        drawPose(expression, weight);
      }
      if (castGlowAlpha > 0.01 && castGlowColor !== null) {
        const palm = this.getPalmPosition(player);
        drawCharacterSoftAura(
          ctx,
          palm.x + (combinedMotion?.x ?? 0),
          palm.y + (combinedMotion?.y ?? 0),
          frame.width * 0.16,
          frame.width * 0.16,
          castGlowColor,
          castGlowAlpha * 0.9
        );
      }
      if (hurtFlash > 0) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha *= Math.min(0.28, hurtFlash * 0.28);
        const flashX = chestPos.x + (combinedMotion?.x ?? 0);
        const flashY = chestPos.y + (combinedMotion?.y ?? 0);
        const flashR = frame.width * 0.24;
        if (typeof ctx.createRadialGradient === "function") {
          const flash = ctx.createRadialGradient(flashX, flashY, 0, flashX, flashY, flashR);
          flash.addColorStop(0, "rgba(255, 255, 255, 0.58)");
          flash.addColorStop(0.5, "rgba(255, 210, 196, 0.22)");
          flash.addColorStop(1, "rgba(255, 255, 255, 0)");
          ctx.fillStyle = flash;
        } else {
          ctx.fillStyle = "rgba(255, 232, 224, 0.35)";
        }
        ctx.beginPath();
        ctx.arc(flashX, flashY, flashR, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      const bubble = this._bubbles[player];
      if (bubble !== null) {
        this.drawBubble(ctx, frame, bubble.text);
      }
      ctx.restore();
    }
    /**
     * 图集不可用时的占位剪影（头 + 身体轮廓 + 阵营配色）：站位锚点与正常立绘共用
     * 同一个 `CharacterFrameRect`，让人能看出「这里有一个角色，只是资源没加载出来」。
     * 不允许新增图片资源，全部走 Canvas 绘图 API。
     */
    drawCharacterPlaceholder(ctx, player, frame, pose, motion) {
      if (this._hdAtlasFailed.has(player) && !this._placeholderWarned.has(player)) {
        this._placeholderWarned.add(player);
        console.warn("[Guiyuan] 人物图集不可用，改用占位剪影", { player });
      }
      const accent = player === "P1" ? P1_COLOR : P2_COLOR;
      const fill = withAlpha(accent, 0.3);
      const rim = withAlpha(accent, 0.82);
      const breathe = 1 + Math.sin(this._tick * 2.1) * 0.012;
      const lean = pose === "attack" || pose === "burst" || pose === "cast" ? 0.03 : 0;
      const height = frame.height * breathe;
      const centerX = frame.centerX + (motion?.x ?? 0) + frame.width * lean;
      const top = frame.y + frame.height - height + (motion?.y ?? 0);
      const footY = top + height;
      const headRadius = height * 0.085;
      const headCenterY = top + headRadius * 1.25;
      const shoulderY = headCenterY + headRadius * 1.2;
      const hipY = top + height * 0.6;
      const shoulderHalf = height * 0.125;
      const hipHalf = height * 0.095;
      ctx.strokeStyle = rim;
      ctx.fillStyle = fill;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(centerX, headCenterY, headRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(centerX - shoulderHalf, shoulderY);
      ctx.lineTo(centerX + shoulderHalf, shoulderY);
      ctx.lineTo(centerX + hipHalf, hipY);
      ctx.lineTo(centerX - hipHalf, hipY);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      const legWidth = height * 0.06;
      const legGap = height * 0.018;
      ctx.fillRect(centerX - legGap - legWidth, hipY, legWidth, footY - hipY);
      ctx.fillRect(centerX + legGap, hipY, legWidth, footY - hipY);
    }
    /** 气泡：挂在阵心角色头顶上方，限宽在视口内。 */
    drawBubble(ctx, frame, text) {
      const maxWidth = Math.max(96, this._width * 0.46);
      const fontSize = 10;
      const label = truncateToWidth(text, maxWidth - 12, fontSize);
      const width = estimateTextWidth(label, fontSize) + 12;
      const height = 20;
      const x = Math.max(
        SIDE_MARGIN,
        Math.min(this._width - SIDE_MARGIN - width, frame.centerX - width / 2)
      );
      const minY = this._safeTop + 56;
      const y = Math.max(minY, frame.y - height - 2);
      drawPanel(ctx, x, y, width, height, EXTRA_TURN_COLOR);
      ctx.fillStyle = TEXT_COLOR;
      ctx.font = `${fontSize}px ${THEME.font}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(label, x + width / 2, y + height / 2 + 1);
    }
  }
  const PLAYER_IDS = ["P1", "P2"];
  const WUXING_ORDER = [
    WuXing.WOOD,
    WuXing.FIRE,
    WuXing.EARTH,
    WuXing.METAL,
    WuXing.WATER
  ];
  function wrapText(text, maxWidth, fontSize, maxLines) {
    if (text === "") {
      return [];
    }
    const lines = [];
    let current = "";
    for (const unit of textUnits(text)) {
      if (unit === "\n") {
        lines.push(current);
        current = "";
        if (lines.length === maxLines) break;
        continue;
      }
      const next = current + unit;
      if (current !== "" && estimateTextWidth(next, fontSize) > maxWidth) {
        lines.push(current);
        current = unit;
        if (lines.length === maxLines) {
          break;
        }
      } else {
        current = next;
      }
    }
    if (lines.length < maxLines && current !== "") {
      lines.push(current);
    }
    if ([...lines.join("")].length < [...text.replace(/\n/g, "")].length) {
      const last = lines[lines.length - 1] ?? "";
      lines[lines.length - 1] = `${truncateToWidth(last, maxWidth, fontSize)}…`;
    }
    return lines;
  }
  function textUnits(text) {
    const units = [];
    let bracket = "";
    for (const char of text) {
      if (bracket !== "") {
        bracket += char;
        if (char === "】") {
          units.push(bracket);
          bracket = "";
        }
        continue;
      }
      if (char === "【") {
        bracket = char;
        continue;
      }
      units.push(char);
    }
    if (bracket !== "") {
      units.push(bracket);
    }
    return units;
  }
  function truncateToWidth(text, maxWidth, fontSize) {
    if (estimateTextWidth(text, fontSize) <= maxWidth) {
      return text;
    }
    const chars = [...text];
    while (chars.length > 1 && estimateTextWidth(`${chars.join("")}…`, fontSize) > maxWidth) {
      chars.pop();
    }
    return `${chars.join("")}…`;
  }
  function withAlpha(color, alpha) {
    const hex = /^#([0-9a-f]{6})$/i.exec(color);
    if (hex === null) {
      return color;
    }
    const value = Number.parseInt(hex[1], 16);
    return `rgba(${value >> 16 & 255}, ${value >> 8 & 255}, ${value & 255}, ${alpha})`;
  }
  const ACTION_RESULT_COLLAPSED_HEIGHT = 32;
  const RESULT_FONT_SIZE = 12;
  const RESULT_LINE_HEIGHT = 20;
  const LEVEL_LABEL = {
    [-1]: "道损",
    0: "虚空",
    1: "点亮",
    2: "加持"
  };
  const ACTION_LABEL = {
    [ActionType.AUTO]: "吸纳",
    [ActionType.CONVERT]: "调息",
    [ActionType.TRANS]: "化",
    [ActionType.ATK]: "破",
    [ActionType.BURST]: "强化",
    [ActionType.BURST_ATK]: "强破",
    [ActionType.DISSIPATE]: "散气",
    [ActionType.PASS]: "消散"
  };
  function changedNodes(before, after) {
    if (before === null) return [];
    const changes = [];
    for (const player of ["P1", "P2"])
      for (const element of Object.values(WuXing)) {
        for (const polarity of [Polarity.YIN, Polarity.YANG]) {
          const key = polarity === Polarity.YIN ? "yin" : "yang";
          const previous = before.players[player].board[element][key];
          const next = after.players[player].board[element][key];
          if (previous !== next)
            changes.push({ player, element, polarity, before: previous, after: next });
        }
      }
    return changes;
  }
  function describeNodeChange(change) {
    return `${change.player === "P1" ? "你" : "天道"}·${WUXING_PALETTE[change.element].name}${change.polarity === Polarity.YIN ? "阴" : "阳"} ${LEVEL_LABEL[change.before]}→${LEVEL_LABEL[change.after]}`;
  }
  function describeCompactNodeChange(change) {
    const delta = change.after - change.before;
    const deltaLabel = delta >= 0 ? `+${delta}` : String(delta);
    const side = change.polarity === Polarity.YIN ? "阴" : "阳";
    const who = change.player === "P1" ? "己" : "敌";
    return `${who}${WUXING_PALETTE[change.element].name}${side} ${deltaLabel}`;
  }
  function formatPolarityDeltaList(changes) {
    if (changes.length === 0) return "";
    const elemName = WUXING_PALETTE[changes[0].element].name;
    if (changes.length === 1) {
      const c = changes[0];
      const delta = c.after - c.before;
      const deltaStr = delta >= 0 ? `+${delta}` : String(delta);
      return `${elemName}${c.polarity === Polarity.YIN ? "阴" : "阳"}${deltaStr}`;
    }
    const parts = changes.map((c) => {
      const delta = c.after - c.before;
      const deltaStr = delta >= 0 ? `+${delta}` : String(delta);
      return `${c.polarity === Polarity.YIN ? "阴" : "阳"}${deltaStr}`;
    });
    return `${elemName}${parts.join("、")}`;
  }
  function describeActionPreview(action, before, after) {
    const changes = changedNodes(before, after);
    const tianGan = before.currentTianGan;
    const label = ACTION_LABEL[action.actionType];
    switch (action.actionType) {
      case ActionType.PASS:
        return `${label}：无有效落点，过牌流转`;
      case ActionType.AUTO:
      case ActionType.CONVERT:
      case ActionType.TRANS:
      case ActionType.DISSIPATE: {
        const c = changes[0];
        if (c === void 0) return `${label}：目标阴阳未变`;
        const delta = c.after - c.before;
        const deltaStr = delta >= 0 ? `+${delta}` : String(delta);
        const side = c.polarity === Polarity.YIN ? "阴" : "阳";
        return `${label}：己方${WUXING_PALETTE[c.element].name}${side} ${deltaStr}`;
      }
      case ActionType.ATK: {
        const c = changes[0];
        if (c === void 0) return `${label}：敌方已双损无变化`;
        const delta = c.after - c.before;
        const deltaStr = delta >= 0 ? `+${delta}` : String(delta);
        const side = c.polarity === Polarity.YIN ? "阴" : "阳";
        return `${label}：攻敌${WUXING_PALETTE[c.element].name}${side} ${deltaStr}`;
      }
      case ActionType.BURST: {
        const srcElem = action.sourceElement ?? tianGan?.element ?? WuXing.WOOD;
        const consumePol = action.consumePolarity ?? Polarity.YIN;
        const srcSide = consumePol === Polarity.YIN ? "阴" : "阳";
        const targetElem = getActionTargetElement(action, tianGan?.element);
        const targetChanges = changes.filter(
          (c) => c.player === action.player && c.element === targetElem
        );
        const consumeText = `先耗${WUXING_PALETTE[srcElem].name}${srcSide}-1`;
        if (targetChanges.length === 0) return `${label}：${consumeText}，目标阴阳未变`;
        const hasNegative = targetChanges.some((c) => c.after < c.before);
        const verb = hasNegative ? "再使己方" : "再增己方";
        return `${label}：${consumeText}，${verb}${formatPolarityDeltaList(targetChanges)}`;
      }
      case ActionType.BURST_ATK: {
        const srcElem = action.sourceElement ?? tianGan?.element ?? WuXing.WOOD;
        const consumePol = action.consumePolarity ?? Polarity.YANG;
        const srcSide = consumePol === Polarity.YIN ? "阴" : "阳";
        const targetElem = getActionTargetElement(action, tianGan?.element);
        const opp = action.player === "P1" ? "P2" : "P1";
        const targetChanges = changes.filter((c) => c.player === opp && c.element === targetElem);
        const consumeText = `先耗${WUXING_PALETTE[srcElem].name}${srcSide}-1`;
        if (targetChanges.length === 0) return `${label}：${consumeText}，敌方已双损无变化`;
        return `${label}：${consumeText}，再攻敌${formatPolarityDeltaList(targetChanges)}`;
      }
    }
  }
  class ActionResultView extends Container {
    constructor(width) {
      super();
      __publicField(this, "changes", []);
      __publicField(this, "title", "");
      __publicField(this, "note");
      __publicField(this, "width");
      __publicField(this, "expanded", false);
      __publicField(this, "_mode", "idle");
      __publicField(this, "previewText", "");
      __publicField(this, "fadeTimer", 0);
      __publicField(this, "fadeDuration", 0);
      this.width = width;
      this.visible = false;
      this.onTap = () => {
        if (this._mode !== "result" || this.isFading) {
          return false;
        }
        this.expanded = !this.expanded;
        this.reflow();
        return true;
      };
    }
    get mode() {
      return this._mode;
    }
    get isFading() {
      return this.fadeDuration > 0;
    }
    get isPreview() {
      return this._mode === "preview";
    }
    get currentText() {
      return this.summaryText();
    }
    setResult(actor, action, stem, changes, note) {
      this._mode = "result";
      this.previewText = "";
      this.fadeTimer = 0;
      this.fadeDuration = 0;
      this.alpha = 1;
      this.title = `上一招 · ${actor === "P1" ? "你" : "天道"}用${stem} · ${action === "showdown" ? "天命抽牌" : ACTION_LABEL[action]}`;
      this.changes = [...changes];
      this.note = note;
      this.expanded = false;
      this.visible = true;
      this.reflow();
    }
    /** 悬停/按住操作按钮时在底部栏同步显示当前预览动作说明。 */
    setPreview(text) {
      this._mode = "preview";
      this.previewText = text;
      this.title = "";
      this.changes = [];
      this.note = void 0;
      this.expanded = false;
      this.fadeTimer = 0;
      this.fadeDuration = 0;
      this.alpha = 1;
      this.visible = true;
      this.reflow();
    }
    /** 仅在处于预览态时清空底部栏，避免误清已结算战报。 */
    clearPreview() {
      if (this._mode === "preview") {
        this.reset();
      }
    }
    /** 回合进入新天干阶段时平滑淡出旧战报；duration <= 0 时立即清空。 */
    fadeOut(duration = 0.18) {
      if (this._mode !== "result" || !this.visible) {
        return;
      }
      if (duration <= 0) {
        this.reset();
        return;
      }
      this.expanded = false;
      this.fadeTimer = 0;
      this.fadeDuration = duration;
      this.reflow();
    }
    /** 立即清空仍在展示或淡出中的旧战报（保留预览态不被误清）。 */
    clearResult() {
      if (this._mode === "result") {
        this.reset();
      }
    }
    update(dt) {
      if (this.fadeDuration <= 0) {
        return;
      }
      this.fadeTimer += dt;
      const progress = Math.min(1, this.fadeTimer / this.fadeDuration);
      this.alpha = 1 - progress;
      if (progress >= 1) {
        this.reset();
      }
    }
    reset() {
      this._mode = "idle";
      this.previewText = "";
      this.fadeTimer = 0;
      this.fadeDuration = 0;
      this.alpha = 1;
      this.visible = false;
      this.title = "";
      this.changes = [];
      this.note = void 0;
      this.expanded = false;
    }
    resize(width) {
      this.width = width;
      this.reflow();
    }
    summaryText() {
      if (this._mode === "preview") {
        return this.previewText;
      }
      if (this._mode === "idle") {
        return "";
      }
      const shortTitle = this.title.replace(/^上一招\s*·\s*/, "");
      let detail;
      if (this.changes.length === 0) {
        detail = this.note ?? "无节点变化";
      } else {
        const changesText = this.changes.map(describeCompactNodeChange).join("、");
        detail = this.note ? `${changesText}（${this.note}）` : changesText;
      }
      return `${shortTitle} ｜ ${detail}`;
    }
    expandedLines() {
      const lines = this.changes.length === 0 ? ["未改变任何阴阳状态"] : this.changes.map(describeNodeChange);
      if (this.note) lines.unshift(this.note);
      return lines;
    }
    reflow() {
      if (this.expanded) {
        const lines = this.expandedLines();
        const maxLineW = Math.max(
          estimateTextWidth(`${this.title}  收起`, RESULT_FONT_SIZE),
          ...lines.map((line) => estimateTextWidth(line, RESULT_FONT_SIZE))
        );
        const pillWidth2 = Math.min(this.width, Math.max(228, Math.round(maxLineW + 40)));
        const pillX2 = Math.round((this.width - pillWidth2) / 2);
        const height = 36 + Math.max(1, lines.length) * RESULT_LINE_HEIGHT;
        this.hitArea = {
          x: pillX2,
          y: ACTION_RESULT_COLLAPSED_HEIGHT - height,
          width: pillWidth2,
          height
        };
        return;
      }
      const summary = this.summaryText();
      const pillWidth = Math.min(
        this.width,
        Math.max(180, Math.round(estimateTextWidth(summary, RESULT_FONT_SIZE) + 36))
      );
      const pillX = Math.round((this.width - pillWidth) / 2);
      this.hitArea = {
        x: pillX,
        y: 0,
        width: pillWidth,
        height: ACTION_RESULT_COLLAPSED_HEIGHT
      };
    }
    drawCapsuleRect(ctx, x, y, width, height, radius, fillColor, strokeColor) {
      const r = Math.max(0, Math.min(radius, width / 2, height / 2));
      ctx.beginPath();
      if (typeof ctx.roundRect === "function") {
        ctx.roundRect(x, y, width, height, r);
      } else {
        ctx.rect(x, y, width, height);
      }
      ctx.fillStyle = fillColor;
      ctx.fill();
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    renderSelf(ctx) {
      const area = this.hitArea;
      ctx.save();
      if (this.expanded) {
        this.drawCapsuleRect(
          ctx,
          area.x,
          area.y,
          area.width,
          area.height,
          14,
          "rgba(10, 26, 33, 0.78)",
          "rgba(216, 184, 118, 0.36)"
        );
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.font = `${RESULT_FONT_SIZE}px ${THEME.font}`;
        ctx.fillStyle = THEME.muted;
        ctx.fillText(this.title, area.x + 16, area.y + 14);
        ctx.textAlign = "right";
        ctx.fillStyle = THEME.jade;
        ctx.fillText("收起", area.x + area.width - 16, area.y + 14);
        ctx.textAlign = "left";
        ctx.fillStyle = THEME.ivory;
        const lines = this.expandedLines();
        lines.forEach(
          (line, index) => ctx.fillText(line, area.x + 16, area.y + 36 + index * RESULT_LINE_HEIGHT)
        );
      } else {
        const isPreview = this._mode === "preview";
        this.drawCapsuleRect(
          ctx,
          area.x,
          area.y,
          area.width,
          area.height,
          area.height / 2,
          isPreview ? "rgba(10, 28, 34, 0.72)" : "rgba(10, 26, 33, 0.54)",
          isPreview ? "rgba(128, 214, 186, 0.52)" : "rgba(216, 184, 118, 0.32)"
        );
        const summary = this.summaryText();
        const maxTextWidth = Math.max(80, area.width - 24);
        const fontSize = estimateTextWidth(summary, RESULT_FONT_SIZE) > maxTextWidth ? 11 : RESULT_FONT_SIZE;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.font = `${fontSize}px ${THEME.font}`;
        ctx.fillStyle = isPreview ? "#d6fff0" : THEME.ivory;
        ctx.fillText(summary, area.x + area.width / 2, area.y + area.height / 2);
      }
      ctx.restore();
    }
  }
  const EASINGS = {
    /** 线性：进度即比例。 */
    linear: (t) => t,
    /** 先快后慢（二次）。 */
    outQuad: (t) => 1 - (1 - t) * (1 - t),
    /** 先快后慢（三次）：入场与飞行的默认手感。 */
    outCubic: (t) => 1 - (1 - t) ** 3,
    /** 两头慢、中间快（二次）。 */
    inOutQuad: (t) => t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2
  };
  class Tween {
    constructor(target, to, options) {
      __publicField(this, "target");
      /** 补间开始（构造）时的起点值：插值始终相对它计算，多次步进不会累积漂移。 */
      __publicField(this, "from", /* @__PURE__ */ new Map());
      __publicField(this, "to");
      __publicField(this, "duration");
      __publicField(this, "easing");
      __publicField(this, "onUpdate");
      __publicField(this, "onComplete");
      __publicField(this, "elapsed", 0);
      __publicField(this, "done", false);
      this.target = target;
      this.to = to;
      if (!(options.duration > 0)) {
        throw new Error(`补间时长必须是正数（秒），收到 ${options.duration}。`);
      }
      this.duration = options.duration;
      this.easing = options.easing ?? EASINGS.linear;
      this.onUpdate = options.onUpdate;
      this.onComplete = options.onComplete;
      const bag = target;
      for (const key of Object.keys(to)) {
        const start = bag[key];
        if (typeof start !== "number") {
          throw new Error(`补间目标上没有数值属性 ${key}。`);
        }
        this.from.set(key, start);
      }
    }
    /** 补间是否还在推进（未完成）。 */
    get isRunning() {
      return !this.done;
    }
    /** 补间是否已抵达终值。 */
    get isComplete() {
      return this.done;
    }
    /** 距终值还差多少秒（已完成为 0）。序列据此把多余的 dt 结转给下一条。 */
    get remaining() {
      return this.done ? 0 : this.duration - this.elapsed;
    }
    /** 用 `dt` 秒推进补间；超出时长的部分会被丢弃（不越过终值）。 */
    update(dt) {
      if (this.done) {
        return;
      }
      this.elapsed = Math.min(this.duration, this.elapsed + dt);
      const progress = this.easing(this.elapsed / this.duration);
      this.apply(progress);
      this.onUpdate?.(progress);
      if (this.elapsed >= this.duration) {
        this.done = true;
        this.onComplete?.();
      }
    }
    apply(progress) {
      const bag = this.target;
      for (const [key, start] of this.from) {
        const end = this.to[key];
        if (end === void 0) {
          continue;
        }
        bag[key] = start + (end - start) * progress;
      }
    }
  }
  class TweenSequence {
    constructor(tweens, onComplete) {
      __publicField(this, "tweens");
      __publicField(this, "onComplete");
      __publicField(this, "index", 0);
      __publicField(this, "done", false);
      this.tweens = tweens;
      this.onComplete = onComplete;
    }
    /** 序列是否已跑完（空序列在第一次 `update` 时即算完成）。 */
    get isComplete() {
      return this.done;
    }
    get isRunning() {
      return !this.done;
    }
    /** 用 `dt` 秒推进：时间依次流过序列里的各条补间，多余的 dt 不会丢弃。 */
    update(dt) {
      let remaining = dt;
      while (!this.done) {
        const current = this.tweens[this.index];
        if (current === void 0) {
          this.done = true;
          this.onComplete?.();
          return;
        }
        if (current.isComplete) {
          this.index += 1;
          continue;
        }
        if (remaining <= 0) {
          return;
        }
        const step = Math.min(remaining, current.remaining);
        current.update(step);
        remaining -= step;
      }
    }
  }
  const DEFAULT_ENTRANCE_DURATION = 0.8;
  const DEFAULT_FLIGHT_DURATION = 0.55;
  const DEFAULT_IMPACT_DURATION = 0.44;
  const TICK_RATE = 60;
  const METEOR_ARC = 34;
  const SERPENTINE_AMPLITUDE = 16;
  const SERPENTINE_WAVES = 3;
  const IMPACT_MAX_RADIUS = 46;
  class RuneFlightView extends Container {
    constructor(options) {
      super();
      __publicField(this, "board");
      __publicField(this, "centerX");
      __publicField(this, "centerY");
      __publicField(this, "entranceDuration");
      __publicField(this, "flightDuration");
      __publicField(this, "impactDuration");
      __publicField(this, "vortex");
      __publicField(this, "centerRune");
      __publicField(this, "rune");
      __publicField(this, "ripple");
      /** 入场补间写入的进度（0~1），符文透明度与缩放是它的纯投影。 */
      __publicField(this, "entranceState", { progress: 0 });
      /** 飞行补间写入的进度（0~1），符文位置是它的纯投影。 */
      __publicField(this, "flightState", { progress: 0 });
      /** 波纹补间写入的进度（0~1），扩散半径与符文吸收是它的纯投影。 */
      __publicField(this, "impactState", { progress: 0 });
      __publicField(this, "_phase", "hidden");
      __publicField(this, "_tianGan", null);
      __publicField(this, "_haloStyle", "corona");
      __publicField(this, "tick", 0);
      __publicField(this, "entrance", null);
      __publicField(this, "entranceOnComplete");
      __publicField(this, "flight", null);
      __publicField(this, "flightOnComplete");
      __publicField(this, "actionType", null);
      __publicField(this, "caster", null);
      __publicField(this, "customFrom", null);
      __publicField(this, "targetSlot", null);
      __publicField(this, "secondaryTarget", null);
      __publicField(this, "sourceElement", null);
      __publicField(this, "palmOrigin", { x: 0, y: 0 });
      __publicField(this, "targetPos", { x: 0, y: 0 });
      __publicField(this, "bodyTarget", null);
      __publicField(this, "hitBall", false);
      __publicField(this, "hitBody", false);
      __publicField(this, "stage1HitsBall", false);
      __publicField(this, "releaseRatio", 0.4);
      __publicField(this, "burstDrainFired", false);
      __publicField(this, "burstFirstHitFired", false);
      __publicField(this, "pass1Overload", false);
      __publicField(this, "pass2Overload", false);
      this.board = options.board;
      this.centerX = options.centerX ?? 0;
      this.centerY = options.centerY ?? 0;
      this.entranceDuration = options.entranceDuration ?? DEFAULT_ENTRANCE_DURATION;
      this.flightDuration = options.flightDuration ?? DEFAULT_FLIGHT_DURATION;
      this.impactDuration = options.impactDuration ?? DEFAULT_IMPACT_DURATION;
      this.vortex = new QiVortexNode();
      this.vortex.visible = false;
      this.addChild(this.vortex);
      const initialRadius = Math.max(
        8,
        Math.min(25, this.board.layout.innerRadius - this.board.layout.sealSize - 3)
      );
      this.centerRune = new CenterRuneNode();
      this.centerRune.radius = initialRadius;
      this.centerRune.x = this.centerX;
      this.centerRune.y = this.centerY;
      this.centerRune.visible = false;
      this.addChild(this.centerRune);
      this.rune = new RuneNode();
      this.rune.radius = initialRadius;
      this.rune.x = this.centerX;
      this.rune.y = this.centerY;
      this.rune.visible = false;
      this.addChild(this.rune);
      this.ripple = new ImpactNode();
      this.ripple.visible = false;
      this.addChild(this.ripple);
    }
    /** Reproject through BoardView on resize; waiting glyphs and in-flight targets share its geometry. */
    syncCenter() {
      const r = Math.max(
        8,
        Math.min(28, this.board.layout.innerRadius - this.board.layout.sealSize - 12)
      );
      this.rune.radius = r;
      this.centerRune.radius = r;
      this.centerX = this.board.layout.centerX;
      this.centerY = this.board.layout.centerY;
      this.centerRune.x = this.centerX;
      this.centerRune.y = this.centerY;
      if (this._phase === "entering" || this._phase === "ready") {
        this.rune.x = this.centerX;
        this.rune.y = this.centerY;
      }
      if (this.secondaryTarget !== null)
        this.secondaryTarget = this.board.getSlot(
          this.secondaryTarget.player,
          this.secondaryTarget.element,
          this.secondaryTarget.polarity
        );
      if (this._phase === "impact" && this.targetSlot !== null) {
        const target = this.board.getSlot(
          this.targetSlot.player,
          this.targetSlot.element,
          this.targetSlot.polarity
        );
        this.ripple.x = target.x;
        this.ripple.y = target.y;
        this.rune.x = target.x;
        this.rune.y = target.y;
      }
    }
    get actionDuration() {
      return this.flightDuration + this.impactDuration;
    }
    cancel() {
      this.entrance = null;
      this.flight = null;
      this.entranceOnComplete = void 0;
      this.flightOnComplete = void 0;
      this.caster = null;
      this.customFrom = null;
      this.sourceElement = null;
      this.bodyTarget = null;
      this.hitBall = false;
      this.hitBody = false;
      this.stage1HitsBall = false;
      this.burstDrainFired = false;
      this.burstFirstHitFired = false;
      this.pass1Overload = false;
      this.pass2Overload = false;
      this.rune.isFlying = false;
      this.rune.visible = false;
      this.centerRune.visible = false;
      this.centerRune.alpha = 0;
      this.ripple.visible = false;
      this._phase = "hidden";
    }
    renderSelf(ctx) {
      if (this._phase === "flying") {
        const t = this.flightState.progress;
        if (this.actionType === ActionType.DISSIPATE) {
          const tremorX = Math.sin(t * 95) * 2.5 * t;
          const tremorY = Math.cos(t * 78) * 2.5 * t;
          ctx.save();
          ctx.translate(this.targetPos.x + tremorX, this.targetPos.y + tremorY);
          drawDissipateOverload(ctx, t, 26, true);
          ctx.restore();
        } else if (this.actionType === ActionType.ATK || this.actionType === ActionType.BURST_ATK) {
          const isBurstAtk = this.actionType === ActionType.BURST_ATK;
          const release = this.releaseRatio;
          if (isBurstAtk && this.sourceElement !== null && this.caster !== null) {
            const srcSlot = this.board.getSlot(this.caster, this.sourceElement, Polarity.YANG);
            const srcColor = WUXING_PALETTE[this.sourceElement].light;
            const drainEnd = Math.min(0.32, release * 0.86);
            if (t < drainEnd) {
              const pIn = EASINGS.inOutQuad(Math.max(0, Math.min(1, t / drainEnd)));
              this.drawCurvedStream(
                ctx,
                srcSlot.x,
                srcSlot.y,
                this.palmOrigin.x,
                this.palmOrigin.y,
                pIn,
                srcColor,
                -24,
                0.95,
                "intoBody"
              );
            }
            if (t >= drainEnd * 0.65 && t < Math.min(1, release + 0.08)) {
              const span = Math.max(0.05, Math.min(1, release + 0.08) - drainEnd * 0.65);
              const gatherP = (t - drainEnd * 0.65) / span;
              drawCharacterSoftAura(
                ctx,
                this.palmOrigin.x,
                this.palmOrigin.y,
                24,
                24,
                "#ffd875",
                0.44 * Math.sin(gatherP * Math.PI)
              );
            }
          }
          if (t >= release && t < Math.min(1, release + 0.35)) {
            const ringP = EASINGS.outQuad((t - release) / Math.min(0.35, 1 - release));
            drawPalmBurstRing(
              ctx,
              this.palmOrigin.x,
              this.palmOrigin.y,
              ringP,
              isBurstAtk ? 34 : 26,
              isBurstAtk ? "#ff7b3a" : "#ffd875",
              isBurstAtk
            );
          }
          if (isBurstAtk && t >= release) {
            const launch2 = burstSecondWaveRatio(release);
            if (t >= launch2 && t < Math.min(1, launch2 + 0.3)) {
              const ring2P = EASINGS.outQuad((t - launch2) / Math.min(0.3, 1 - launch2));
              drawPalmBurstRing(
                ctx,
                this.palmOrigin.x,
                this.palmOrigin.y,
                ring2P,
                36,
                "#ff6338",
                true
              );
            }
            const wave1End = !this.stage1HitsBall && this.bodyTarget !== null ? this.bodyTarget : this.targetPos;
            const dx = wave1End.x - this.palmOrigin.x;
            const dy = wave1End.y - this.palmOrigin.y;
            const angle = Math.atan2(dy, dx);
            const span = 1 - release;
            const hit1 = release + span * 0.48;
            const shatterEnd = Math.min(1, hit1 + 0.24);
            if (t < hit1) {
              const p1 = EASINGS.outQuad((t - release) / (hit1 - release));
              const w1x = this.palmOrigin.x + dx * p1;
              const w1y = this.palmOrigin.y + dy * p1;
              drawCrescentWave(
                ctx,
                w1x,
                w1y,
                angle,
                Math.max(16, this.rune.radius * 1.1),
                "#ffd875",
                "#fff8d6",
                false,
                1 - 0.2 * p1
              );
            } else if (t < shatterEnd) {
              const shatterP = EASINGS.outQuad((t - hit1) / (shatterEnd - hit1));
              if (this.stage1HitsBall) {
                const elemColor = this.targetSlot !== null ? WUXING_PALETTE[this.targetSlot.element].light : "#ffd875";
                ctx.save();
                ctx.translate(this.targetPos.x, this.targetPos.y);
                drawShieldShatter(ctx, shatterP, 34, elemColor, "#fff8d6");
                ctx.restore();
              } else if (this.bodyTarget !== null) {
                drawPalmBurstRing(ctx, wave1End.x, wave1End.y, shatterP, 28, "#ffd875", false);
              }
            }
          }
        } else if (isRefinementAction(this.actionType) && this.caster !== null) {
          const targetColor = this.targetSlot !== null ? WUXING_PALETTE[this.targetSlot.element].light : "#b8f7d4";
          const stemColor = this._tianGan !== null ? WUXING_PALETTE[this._tianGan.element].light : targetColor;
          if (this.actionType === ActionType.AUTO) {
            if (t < 0.44) {
              const pIn = EASINGS.inOutQuad(Math.max(0, Math.min(1, t / 0.44)));
              this.drawCurvedStream(
                ctx,
                this.centerX,
                this.centerY,
                this.palmOrigin.x,
                this.palmOrigin.y,
                pIn,
                stemColor,
                -22,
                1,
                "intoBody"
              );
            }
            if (t >= 0.24 && t < 0.72) {
              const glowP = (t - 0.24) / 0.48;
              drawCharacterSoftAura(
                ctx,
                this.palmOrigin.x,
                this.palmOrigin.y,
                24,
                24,
                stemColor,
                0.48 * Math.sin(glowP * Math.PI)
              );
            }
            if (t >= 0.48) {
              const pOut = EASINGS.inOutQuad(Math.max(0, Math.min(1, (t - 0.48) / 0.52)));
              this.drawCurvedStream(
                ctx,
                this.palmOrigin.x,
                this.palmOrigin.y,
                this.targetPos.x,
                this.targetPos.y,
                pOut,
                targetColor,
                24,
                1,
                "fromBody"
              );
            }
          } else if (this.actionType === ActionType.CONVERT) {
            const origPolarity = this._tianGan?.polarity ?? Polarity.YANG;
            const origColor = origPolarity === Polarity.YANG ? "#ffd875" : "#7ce8ff";
            const oppColor = origPolarity === Polarity.YANG ? "#7ce8ff" : "#ffd875";
            if (t < 0.44) {
              const pIn = EASINGS.inOutQuad(Math.max(0, Math.min(1, t / 0.44)));
              this.drawCurvedStream(
                ctx,
                this.centerX,
                this.centerY,
                this.palmOrigin.x,
                this.palmOrigin.y,
                pIn,
                origColor,
                -22,
                1,
                "intoBody"
              );
            }
            if (t >= 0.24 && t < 0.72) {
              const glowP = (t - 0.24) / 0.48;
              const flipP = EASINGS.inOutQuad(Math.max(0, Math.min(1, (t - 0.26) / 0.44)));
              const blendedColor = lerpHexColor(origColor, oppColor, flipP);
              const auraAlpha = 0.54 * Math.sin(glowP * Math.PI);
              drawCharacterSoftAura(
                ctx,
                this.palmOrigin.x,
                this.palmOrigin.y,
                26,
                26,
                blendedColor,
                auraAlpha
              );
              ctx.save();
              ctx.globalCompositeOperation = "lighter";
              ctx.globalAlpha *= auraAlpha * 0.85;
              ctx.strokeStyle = blendedColor;
              ctx.lineWidth = 1.6;
              const spin = flipP * Math.PI * 1.5;
              ctx.beginPath();
              ctx.arc(this.palmOrigin.x, this.palmOrigin.y, 13, spin, spin + Math.PI * 0.85);
              ctx.stroke();
              ctx.beginPath();
              ctx.arc(
                this.palmOrigin.x,
                this.palmOrigin.y,
                13,
                spin + Math.PI,
                spin + Math.PI * 1.85
              );
              ctx.stroke();
              ctx.restore();
            }
            if (t >= 0.48) {
              const pOut = EASINGS.inOutQuad(Math.max(0, Math.min(1, (t - 0.48) / 0.52)));
              this.drawCurvedStream(
                ctx,
                this.palmOrigin.x,
                this.palmOrigin.y,
                this.targetPos.x,
                this.targetPos.y,
                pOut,
                oppColor,
                24,
                1,
                "fromBody"
              );
            }
          } else {
            const srcElem = this.sourceElement ?? this._tianGan?.element ?? WuXing.WOOD;
            const srcColor = WUXING_PALETTE[srcElem].light;
            const srcSlot = this.board.getSlot(
              this.caster,
              srcElem,
              this._tianGan?.polarity ?? Polarity.YANG
            );
            if (t < 0.3) {
              const pTouch = EASINGS.inOutQuad(Math.max(0, Math.min(1, t / 0.295)));
              this.drawCurvedStream(
                ctx,
                this.centerX,
                this.centerY,
                srcSlot.x,
                srcSlot.y,
                pTouch,
                srcColor,
                -18,
                0.9,
                "through"
              );
            }
            if (t >= 0.24 && t < 0.56) {
              const resP = (t - 0.24) / 0.32;
              const resAlpha = 0.55 * Math.sin(resP * Math.PI);
              drawCharacterSoftAura(ctx, srcSlot.x, srcSlot.y, 20, 20, srcColor, resAlpha);
              ctx.save();
              ctx.globalCompositeOperation = "lighter";
              ctx.globalAlpha *= (1 - resP) * 0.72;
              ctx.strokeStyle = srcColor;
              ctx.lineWidth = 1.4;
              ctx.beginPath();
              ctx.arc(srcSlot.x, srcSlot.y, 8 + resP * 16, 0, Math.PI * 2);
              ctx.stroke();
              ctx.restore();
            }
            if (t >= 0.34 && t < 0.66) {
              const pGather = EASINGS.inOutQuad(Math.max(0, Math.min(1, (t - 0.34) / 0.32)));
              this.drawCurvedStream(
                ctx,
                srcSlot.x,
                srcSlot.y,
                this.palmOrigin.x,
                this.palmOrigin.y,
                pGather,
                srcColor,
                18,
                0.92,
                "intoBody"
              );
            }
            if (t >= 0.5 && t < 0.86) {
              const castP = (t - 0.5) / 0.36;
              drawCharacterSoftAura(
                ctx,
                this.palmOrigin.x,
                this.palmOrigin.y,
                24,
                24,
                targetColor,
                0.5 * Math.sin(castP * Math.PI)
              );
            }
            if (t >= 0.68) {
              const pOut = EASINGS.inOutQuad(Math.max(0, Math.min(1, (t - 0.68) / 0.32)));
              this.drawCurvedStream(
                ctx,
                this.palmOrigin.x,
                this.palmOrigin.y,
                this.targetPos.x,
                this.targetPos.y,
                pOut,
                targetColor,
                24,
                1,
                "fromBody"
              );
            }
          }
        } else if (this.actionType === ActionType.BURST && this.sourceElement !== null && this.caster !== null) {
          const srcSlot = this.board.getSlot(this.caster, this.sourceElement, Polarity.YIN);
          const srcColor = WUXING_PALETTE[this.sourceElement].light;
          const targetColor = this.targetSlot !== null ? WUXING_PALETTE[this.targetSlot.element].light : "#ffd875";
          if (t < 0.36) {
            const pIn = EASINGS.inOutQuad(Math.max(0, Math.min(1, t / 0.36)));
            this.drawCurvedStream(
              ctx,
              srcSlot.x,
              srcSlot.y,
              this.palmOrigin.x,
              this.palmOrigin.y,
              pIn,
              srcColor,
              26,
              0.95,
              "intoBody"
            );
          }
          if (t >= 0.22 && t < 0.6) {
            const gatherP = (t - 0.22) / 0.38;
            const auraAlpha = 0.56 * Math.sin(gatherP * Math.PI);
            drawCharacterSoftAura(
              ctx,
              this.palmOrigin.x,
              this.palmOrigin.y,
              26,
              28,
              "#7ef5c4",
              auraAlpha
            );
            drawPalmBurstRing(
              ctx,
              this.palmOrigin.x,
              this.palmOrigin.y,
              gatherP,
              24,
              "#ffd875",
              false
            );
          }
          if (t >= 0.41) {
            const pOut1 = EASINGS.inOutQuad(Math.max(0, Math.min(1, (t - 0.41) / 0.35)));
            this.drawCurvedStream(
              ctx,
              this.palmOrigin.x,
              this.palmOrigin.y,
              this.targetPos.x,
              this.targetPos.y,
              pOut1,
              "#ffd875",
              -24,
              1,
              "fromBody"
            );
          }
          if (t >= 0.76 && t < 0.94) {
            const hit1P = EASINGS.outQuad((t - 0.76) / 0.18);
            if (this.pass1Overload) {
              ctx.save();
              ctx.translate(this.targetPos.x, this.targetPos.y);
              drawDissipateOverload(ctx, hit1P, 22, false);
              ctx.restore();
            } else {
              ctx.save();
              ctx.globalCompositeOperation = "lighter";
              ctx.globalAlpha *= (1 - hit1P) * 0.72;
              ctx.strokeStyle = targetColor;
              ctx.lineWidth = 1.4 * (1 - hit1P * 0.35);
              ctx.beginPath();
              ctx.arc(this.targetPos.x, this.targetPos.y, 10 + hit1P * 16, 0, Math.PI * 2);
              ctx.stroke();
              ctx.restore();
            }
          }
          if (t >= 0.58) {
            const pOut2 = EASINGS.inOutQuad(Math.max(0, Math.min(1, (t - 0.58) / 0.42)));
            const second = this.secondaryTarget ?? this.targetPos;
            this.drawCurvedStream(
              ctx,
              this.palmOrigin.x,
              this.palmOrigin.y,
              second.x,
              second.y,
              pOut2,
              "#ffe999",
              24,
              1.3,
              "fromBody"
            );
          }
        }
      }
      if (this._phase === "impact" && this.ripple.showImpact && this.secondaryTarget !== null) {
        const target = this.secondaryTarget;
        const progress = this.impactState.progress;
        const inv = 1 - progress;
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        if (typeof ctx.createRadialGradient === "function") {
          const glowR = 10 + progress * 10;
          const grad = ctx.createRadialGradient(target.x, target.y, 0, target.x, target.y, glowR);
          grad.addColorStop(0, this.ripple.lightColor);
          grad.addColorStop(0.45, this.ripple.lightColor);
          grad.addColorStop(1, "rgba(0, 0, 0, 0)");
          ctx.save();
          ctx.globalAlpha *= inv * 0.25;
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(target.x, target.y, glowR, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        ctx.globalAlpha *= inv * 0.78;
        ctx.strokeStyle = this.ripple.lightColor;
        ctx.lineWidth = this.actionType === ActionType.BURST_ATK ? 2 : 1.3;
        ctx.beginPath();
        ctx.arc(target.x, target.y, 6 + progress * 14, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }
    get owner() {
      return this.rune.owner;
    }
    /** 获取当前灵气光旋节点。 */
    get vortexNode() {
      return this.vortex;
    }
    /** 当前动效阶段。 */
    get phase() {
      return this._phase;
    }
    /** 入场 / 飞行 / 波纹是否仍在播放；为 false 时调用方可交回回合控制权。 */
    get isAnimating() {
      return this._phase === "entering" || this._phase === "flying" || this._phase === "impact";
    }
    /** 当前天干（未入场时为 null）。 */
    get tianGan() {
      return this._tianGan;
    }
    /** 入场光晕样式（阳：金乌日冕，阴：玄阴幽光）。 */
    get haloStyle() {
      return this._haloStyle;
    }
    /** 符文锚点在父坐标系里的位置（浮空摆动是绘制内部的视觉偏移，不体现在这里）。 */
    get position() {
      return { x: this.rune.x, y: this.rune.y };
    }
    /**
     * 回合启动：设定本回合天干并从屏幕中央浮空降临。
     * 入场结束后回调 `onComplete`，此时阶段回到 `ready`（可以接受 `flyTo`）。
     */
    playEntrance(tianGan, options = {}) {
      this.flight = null;
      this.flightOnComplete = void 0;
      this.actionType = null;
      this.caster = null;
      this.customFrom = null;
      this.sourceElement = null;
      this.rune.actionType = null;
      this.rune.isFlying = false;
      this.secondaryTarget = null;
      this._tianGan = tianGan;
      this._haloStyle = tianGan.polarity === Polarity.YANG ? "corona" : "moonlight";
      this.rune.tianGan = tianGan;
      const owner = options.owner ?? "P1";
      this.rune.owner = owner;
      this.rune.haloStyle = this._haloStyle;
      this.rune.x = this.centerX;
      this.rune.y = this.centerY;
      this.rune.alpha = 1;
      this.rune.scaleX = 1;
      this.rune.scaleY = 1;
      this.rune.visible = false;
      this.centerRune.tianGan = tianGan;
      this.centerRune.x = this.centerX;
      this.centerRune.y = this.centerY;
      this.centerRune.alpha = 0;
      this.centerRune.scaleX = 0.2;
      this.centerRune.scaleY = 0.2;
      this.centerRune.visible = true;
      this.ripple.visible = false;
      this.entranceState.progress = 0;
      this.entranceOnComplete = options.onComplete;
      this._phase = "entering";
      this.vortex.setup(this.board, owner, tianGan.element, this.centerX, this.centerY);
      const duration = options.duration ?? this.entranceDuration;
      this.entrance = new Tween(
        this.entranceState,
        { progress: 1 },
        {
          duration,
          easing: EASINGS.linear,
          onUpdate: (progress) => this.applyEntrance(progress),
          onComplete: () => {
            this.finishEntrance();
            const onComplete = this.entranceOnComplete;
            this.entranceOnComplete = void 0;
            onComplete?.();
          }
        }
      );
    }
    /** 由调用方每帧驱动；`dt` 单位为秒。 */
    update(dt) {
      this.tick += dt * TICK_RATE;
      this.rune.tick = this.tick;
      this.centerRune.tick = this.tick;
      this.entrance?.update(dt);
      this.flight?.update(dt);
    }
    /**
     * 动作选定：符文从当前位置飞向目标槽位（坐标取自 `BoardView.getSlot(player, …)`），
     * 命中后触发波纹并让符文被吸收。**波纹也跑完**才回调 `onComplete`，
     * 此时 `isAnimating` 为 false，调用方可以交回回合控制权。
     *
     * `player` 是被作用方的盘：攻击类（破 / 强破）传对方、其余传己方，落点随之落在对应环上。
     * 入场还没跑完就调用时，先把入场收尾再起飞（玩家点得比动画快也不会丢飞行）；
     * 从未 `playEntrance()` 或已在飞行中则直接报错。
     */
    flyTo(player, element, polarity, options = {}) {
      if (this._phase === "entering") {
        this.finishEntrance();
        this.entranceOnComplete = void 0;
      }
      const tianGan = this._tianGan;
      if (this._phase !== "ready" || tianGan === null) {
        throw new Error("符文不在待机态，无法起飞；请先 playEntrance() 并等它落地。");
      }
      const effectiveFlightDuration = Math.max(0.01, options.duration ?? this.flightDuration);
      const effectiveImpactDuration = Math.max(0.01, options.impactDuration ?? this.impactDuration);
      this.actionType = options.actionType ?? null;
      this.sourceElement = options.sourceElement ?? null;
      this.releaseRatio = this.actionType === ActionType.BURST_ATK && this.sourceElement !== null ? 0.38 : this.actionType === ActionType.ATK || this.actionType === ActionType.BURST_ATK ? Math.min(0.45, 0.22 / Math.max(0.05, effectiveFlightDuration)) : 0.18;
      this.bodyTarget = options.bodyTarget ?? null;
      this.hitBall = options.hitBall ?? false;
      this.hitBody = options.hitBody ?? false;
      this.stage1HitsBall = options.stage1HitsBall ?? true;
      this.pass1Overload = options.pass1Overload ?? false;
      this.pass2Overload = options.pass2Overload ?? false;
      this.rune.actionType = this.actionType;
      this.rune.releaseRatio = this.releaseRatio;
      this.rune.isFlying = true;
      this.rune.alpha = 1;
      this.rune.scaleX = 1;
      this.rune.scaleY = 1;
      this.rune.visible = true;
      this.centerRune.visible = true;
      this.centerRune.x = this.centerX;
      this.centerRune.y = this.centerY;
      this.centerRune.alpha = 1;
      this.centerRune.scaleX = 1;
      this.centerRune.scaleY = 1;
      this.ripple.actionType = this.actionType;
      this.ripple.showImpact = options.showImpact ?? true;
      this.ripple.hitBall = this.hitBall;
      this.ripple.hitBody = this.hitBody;
      this.ripple.pass2Overload = this.pass2Overload;
      const isPass = this.actionType === ActionType.PASS;
      const isAttack = this.actionType !== null && isAttackAction(this.actionType);
      const slotTarget = isPass ? { x: this.centerX, y: this.centerY } : this.board.getSlot(player, element, polarity);
      const finalTarget = !isPass && isAttack && this.hitBody && this.bodyTarget !== null ? this.bodyTarget : slotTarget;
      this.targetSlot = isPass ? null : this.board.getSlot(player, element, polarity);
      this.secondaryTarget = options.secondaryPolarity === void 0 ? null : this.board.getSlot(player, element, options.secondaryPolarity);
      const palmCast = isPalmCastAction(this.actionType);
      const refinement = isRefinementAction(this.actionType);
      const usesCaster = palmCast || refinement || this.actionType === ActionType.BURST;
      this.caster = usesCaster ? options.actor ?? this.rune.owner ?? (this.actionType !== null && isAttackAction(this.actionType) ? player === "P1" ? "P2" : "P1" : player) : null;
      this.customFrom = usesCaster ? options.from ?? null : null;
      this.sourceElement = options.sourceElement ?? null;
      if (palmCast && this.caster !== null) {
        const palm = this.customFrom ?? this.board.getCasterPalm(this.caster);
        this.rune.x = palm.x;
        this.rune.y = palm.y;
        this.palmOrigin = { x: palm.x, y: palm.y };
      } else if (usesCaster && this.caster !== null) {
        this.palmOrigin = this.customFrom ?? this.board.getCasterPalm(this.caster);
      } else {
        this.palmOrigin = { x: this.rune.x, y: this.rune.y };
      }
      const startX = this.rune.x;
      const startY = this.rune.y;
      this.targetPos = { x: slotTarget.x, y: slotTarget.y };
      const centerAtStartX = this.centerX;
      const centerAtStartY = this.centerY;
      const isYang = tianGan.polarity === Polarity.YANG;
      this.rune.flightAngle = Math.atan2(
        finalTarget.y - this.palmOrigin.y,
        finalTarget.x - this.palmOrigin.x
      );
      this.flightState.progress = 0;
      this.burstDrainFired = false;
      this.burstFirstHitFired = false;
      this._phase = "flying";
      this.flightOnComplete = options.onComplete;
      const flightTween = new Tween(
        this.flightState,
        { progress: 1 },
        {
          duration: effectiveFlightDuration,
          easing: EASINGS.linear,
          onUpdate: (time) => {
            const projectedSlot = isPass ? { x: this.centerX, y: this.centerY } : this.board.getSlot(player, element, polarity);
            const projected = !isPass && isAttack && this.hitBody && this.bodyTarget !== null ? this.bodyTarget : projectedSlot;
            const palm = usesCaster && this.caster !== null ? this.customFrom ?? this.board.getCasterPalm(this.caster) : {
              x: startX + this.centerX - centerAtStartX,
              y: startY + this.centerY - centerAtStartY
            };
            this.palmOrigin = { x: palm.x, y: palm.y };
            this.targetPos = { x: projectedSlot.x, y: projectedSlot.y };
            this.rune.progress = time;
            const centerFadeSpan = isPass ? 0.95 : 0.22;
            const centerFadeP = Math.min(1, time / centerFadeSpan);
            this.centerRune.x = this.centerX;
            this.centerRune.y = this.centerY;
            this.centerRune.alpha = Math.max(0, 1 - EASINGS.outQuad(centerFadeP));
            const centerScale = 1 - 0.24 * centerFadeP;
            this.centerRune.scaleX = centerScale;
            this.centerRune.scaleY = centerScale;
            this.centerRune.visible = this.centerRune.alpha > 0.01;
            if (refinement && this.caster !== null) {
              const gatherP = EASINGS.inOutQuad(Math.min(1, time / 0.34));
              this.rune.x = this.centerX + (palm.x - this.centerX) * gatherP;
              this.rune.y = this.centerY + (palm.y - this.centerY) * gatherP;
              const fadeP = Math.min(1, time / 0.14);
              this.rune.scaleX = 1 - 0.35 * fadeP;
              this.rune.scaleY = 1 - 0.35 * fadeP;
              this.rune.alpha = 1 - fadeP;
              return;
            }
            if (this.actionType === ActionType.BURST && this.caster !== null) {
              if (time >= 0.12 && !this.burstDrainFired) {
                this.burstDrainFired = true;
                options.onBurstDrain?.();
              }
              if (time >= 0.76 && !this.burstFirstHitFired) {
                this.burstFirstHitFired = true;
                options.onBurstFirstHit?.();
              }
              this.rune.x = this.centerX;
              this.rune.y = this.centerY;
              const fadeP = Math.min(1, time / 0.14);
              this.rune.scaleX = 1 - 0.35 * fadeP;
              this.rune.scaleY = 1 - 0.35 * fadeP;
              this.rune.alpha = 1 - fadeP;
              return;
            }
            if (this.actionType === ActionType.DISSIPATE) {
              this.rune.x = this.centerX;
              this.rune.y = this.centerY;
              const fadeP = Math.min(1, time / 0.22);
              this.rune.scaleX = 1 - 0.3 * fadeP;
              this.rune.scaleY = 1 - 0.3 * fadeP;
              this.rune.alpha = 1 - fadeP;
              return;
            }
            if (isPass) {
              this.rune.x = this.centerX;
              this.rune.y = this.centerY;
              this.rune.scaleX = 1 - 0.18 * time;
              this.rune.scaleY = 1 - 0.18 * time;
              this.rune.alpha = Math.max(0, 1 - time);
              return;
            }
            if (this.actionType === ActionType.BURST_ATK && this.caster !== null) {
              if (this.sourceElement !== null && time >= 0.1 && !this.burstDrainFired) {
                this.burstDrainFired = true;
                options.onBurstDrain?.();
              }
              const hit1Time = this.releaseRatio + (1 - this.releaseRatio) * 0.48;
              if (time >= hit1Time && !this.burstFirstHitFired) {
                this.burstFirstHitFired = true;
                options.onBurstFirstHit?.();
              }
            }
            const fromX = palm.x;
            const fromY = palm.y;
            const deltaX = projected.x - fromX;
            const deltaY = projected.y - fromY;
            const length = Math.hypot(deltaX, deltaY) || 1;
            const normalX = -deltaY / length;
            const normalY = deltaX / length;
            this.rune.flightAngle = Math.atan2(deltaY, deltaX);
            const isBurstAtk = this.actionType === ActionType.BURST_ATK;
            const launchAt = isBurstAtk ? burstSecondWaveRatio(this.releaseRatio) : this.actionType === ActionType.ATK ? this.releaseRatio : 0.18;
            const progress = this.actionType === null ? EASINGS.outCubic(time) : EASINGS.inOutQuad(Math.max(0, (time - launchAt) / Math.max(0.01, 1 - launchAt)));
            let curve = isYang ? -Math.sin(progress * Math.PI) * METEOR_ARC : Math.sin(progress * Math.PI * SERPENTINE_WAVES) * SERPENTINE_AMPLITUDE;
            if (this.actionType === ActionType.ATK || this.actionType === ActionType.BURST_ATK)
              curve *= 0.12;
            if (this.actionType !== null) {
              const release = EASINGS.inOutQuad(Math.min(1, Math.max(0, (time - launchAt) / 0.2)));
              const scale = time < launchAt ? 1 + Math.sin(time / Math.max(0.01, launchAt) * Math.PI) * 0.12 : 1 - 0.38 * release;
              this.rune.scaleX = scale;
              this.rune.scaleY = scale;
              if (isPass) this.rune.alpha = 1 - progress;
            }
            this.rune.x = fromX + deltaX * progress + normalX * curve;
            this.rune.y = fromY + deltaY * progress + normalY * curve;
          },
          onComplete: () => {
            const slotArrival = isPass ? { x: this.centerX, y: this.centerY } : this.board.getSlot(player, element, polarity);
            const arrival = !isPass && isAttack && this.hitBody && this.bodyTarget !== null ? this.bodyTarget : slotArrival;
            this.rune.isFlying = false;
            this.rune.visible = false;
            this.rune.alpha = 0;
            this.rune.x = arrival.x;
            this.rune.y = arrival.y;
            this.centerRune.visible = false;
            this.centerRune.alpha = 0;
            this.ripple.x = arrival.x;
            this.ripple.y = arrival.y;
            this._phase = "impact";
            if (!isPass) options.onImpact?.();
          }
        }
      );
      this.flight = new TweenSequence(
        [
          flightTween,
          this.buildImpactTween(finalTarget.x, finalTarget.y, element, effectiveImpactDuration)
        ],
        () => {
          this.flight = null;
          this.ripple.visible = false;
          this._phase = "absorbed";
          const onComplete = this.flightOnComplete;
          this.flightOnComplete = void 0;
          onComplete?.();
        }
      );
    }
    /** 命中波纹：以目标槽位为圆心扩散，同时符文被吸收（缩小 + 淡出）。 */
    buildImpactTween(targetX, targetY, element, duration = this.impactDuration) {
      const palette = WUXING_PALETTE[element];
      this.impactState.progress = 0;
      this.ripple.x = targetX;
      this.ripple.y = targetY;
      this.ripple.maxRadius = IMPACT_MAX_RADIUS;
      this.ripple.lightColor = palette.light;
      this.ripple.visible = false;
      return new Tween(
        this.impactState,
        { progress: 1 },
        {
          duration,
          easing: EASINGS.outQuad,
          onUpdate: (progress) => this.applyImpact(progress)
        }
      );
    }
    /** 结束入场：符文落到待机态（补间正常跑完与被动作抢跑两条路径共用）。 */
    finishEntrance() {
      this.entrance = null;
      this.vortex.reset();
      this.applyEntrance(1);
      this._phase = "ready";
    }
    /** 入场进度的投影：灵气光旋粒子推进 + 天元符文展开。 */
    applyEntrance(progress) {
      this.vortex.progress = progress;
      const runeP = Math.max(0, (progress - 0.45) / 0.55);
      this.centerRune.alpha = Math.min(1, runeP * 1.8);
      const scale = 0.2 + 0.8 * easeOutBack(runeP);
      this.centerRune.scaleX = scale;
      this.centerRune.scaleY = scale;
    }
    /** 命中进度的投影：随公转同步目标槽位坐标 + 波纹半径（符文已在中央淡出，不覆盖目标球）。 */
    applyImpact(progress) {
      if (this.targetSlot !== null && this.actionType !== ActionType.PASS) {
        const target = this.actionType !== null && isAttackAction(this.actionType) && this.hitBody && this.bodyTarget !== null ? this.bodyTarget : this.board.getSlot(
          this.targetSlot.player,
          this.targetSlot.element,
          this.targetSlot.polarity
        );
        this.rune.x = target.x;
        this.rune.y = target.y;
        this.ripple.x = target.x;
        this.ripple.y = target.y;
      }
      if (this.secondaryTarget !== null) {
        this.secondaryTarget = this.board.getSlot(
          this.secondaryTarget.player,
          this.secondaryTarget.element,
          this.secondaryTarget.polarity
        );
      }
      this.ripple.visible = true;
      this.ripple.progress = progress;
      this.ripple.radius = IMPACT_MAX_RADIUS * progress;
      this.ripple.alpha = 1 - progress;
      this.rune.alpha = 0;
      this.rune.visible = false;
      this.centerRune.visible = false;
    }
    /** 绘制沿二次贝塞尔弧线推进的柔和渐变丝带（带平滑淡入淡出与 lighter 柔光头，避免硬截断）。 */
    drawCurvedStream(ctx, x0, y0, x1, y1, progress, color, arcOffset, widthScale = 1, flowMode = "through") {
      const p = Math.max(0, Math.min(1, progress));
      if (p <= 0) return;
      const dx = x1 - x0;
      const dy = y1 - y0;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      const cx = (x0 + x1) * 0.5 + nx * arcOffset;
      const cy = (y0 + y1) * 0.5 + ny * arcOffset;
      const pointAt = (t) => {
        const inv = 1 - t;
        return {
          x: inv * inv * x0 + 2 * inv * t * cx + t * t * x1,
          y: inv * inv * y0 + 2 * inv * t * cy + t * t * y1
        };
      };
      const headP = flowMode === "intoBody" ? Math.min(1, p / 0.85) : p;
      const tailP = flowMode === "intoBody" ? Math.max(0, Math.min(headP, p * 1.18 - 0.32)) : Math.max(0, headP - 0.32);
      const head = pointAt(headP);
      const tail = pointAt(tailP);
      const fadeIn = Math.min(1, p / 0.14);
      const fadeOut = flowMode === "intoBody" ? Math.min(1, (1 - p) / 0.28) : flowMode === "fromBody" ? 1 : Math.min(1, (1 - p) / 0.2);
      const envelope = fadeIn * fadeOut;
      if (envelope <= 0.01) return;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const pulse = Math.sin(p * Math.PI);
      const ribbonAlpha = Math.min(0.85, (0.35 + 0.5 * pulse) * envelope);
      if (headP - tailP > 5e-3) {
        const steps = 8;
        ctx.save();
        ctx.globalAlpha *= ribbonAlpha;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.lineWidth = (2.6 + 1.4 * pulse) * widthScale;
        if (typeof ctx.createLinearGradient === "function") {
          const ribbonGrad = ctx.createLinearGradient(tail.x, tail.y, head.x, head.y);
          ribbonGrad.addColorStop(0, "rgba(0, 0, 0, 0)");
          ribbonGrad.addColorStop(0.55, color);
          ribbonGrad.addColorStop(1, "rgba(255, 255, 255, 0.78)");
          ctx.strokeStyle = ribbonGrad;
        } else {
          ctx.strokeStyle = color;
        }
        ctx.beginPath();
        ctx.moveTo(tail.x, tail.y);
        for (let i = 1; i <= steps; i += 1) {
          const tp = tailP + (headP - tailP) * i / steps;
          const pt = pointAt(tp);
          ctx.lineTo(pt.x, pt.y);
        }
        ctx.stroke();
        ctx.restore();
      }
      const headR = 8.5 * widthScale;
      const headAlpha = Math.max(0, Math.min(1, 0.7 * (0.4 + 0.6 * pulse) * envelope));
      if (typeof ctx.createRadialGradient === "function") {
        const headG = ctx.createRadialGradient(head.x, head.y, 0, head.x, head.y, headR);
        headG.addColorStop(0, "rgba(255, 255, 255, 0.68)");
        headG.addColorStop(0.38, color);
        headG.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.globalAlpha = headAlpha;
        ctx.fillStyle = headG;
        ctx.beginPath();
        ctx.arc(head.x, head.y, headR, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.globalAlpha = headAlpha;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(head.x, head.y, headR * 0.55, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }
  function burstSecondWaveRatio(releaseRatio) {
    return Math.min(0.7, releaseRatio + 0.21);
  }
  function isPalmCastAction(actionType) {
    return actionType === ActionType.ATK || actionType === ActionType.BURST_ATK;
  }
  function isRefinementAction(actionType) {
    return actionType === ActionType.AUTO || actionType === ActionType.CONVERT || actionType === ActionType.TRANS;
  }
  class CenterRuneNode extends Node {
    constructor() {
      super(...arguments);
      __publicField(this, "tianGan", null);
      __publicField(this, "tick", 0);
      __publicField(this, "radius", 25);
    }
    renderSelf(ctx) {
      if (this.tianGan === null || this.alpha <= 0.01) return;
      drawCenterTianGanRune(ctx, 0, 0, this.tianGan, this.tick, this.radius);
    }
  }
  class RuneNode extends Node {
    constructor() {
      super(...arguments);
      __publicField(this, "tianGan", null);
      __publicField(this, "haloStyle", "corona");
      __publicField(this, "tick", 0);
      __publicField(this, "actionType", null);
      __publicField(this, "progress", 0);
      __publicField(this, "releaseRatio", 0.4);
      __publicField(this, "flightAngle", 0);
      __publicField(this, "isFlying", false);
      __publicField(this, "owner", null);
      __publicField(this, "radius", 25);
    }
    renderSelf(ctx) {
      if (this.tianGan === null || !this.isFlying) return;
      const action = this.actionType ?? ActionType.AUTO;
      const palette = WUXING_PALETTE[this.tianGan.element];
      if (action === ActionType.ATK) {
        if (this.progress >= this.releaseRatio) {
          const fadeIn = Math.min(1, (this.progress - this.releaseRatio) / 0.1);
          drawCrescentWave(
            ctx,
            0,
            0,
            this.flightAngle,
            Math.max(16, this.radius * 1.2),
            "#ffd875",
            "#fff8d6",
            false,
            fadeIn
          );
        }
        return;
      }
      if (action === ActionType.BURST_ATK) {
        const launch2 = burstSecondWaveRatio(this.releaseRatio);
        if (this.progress >= launch2) {
          const fadeIn = Math.min(1, (this.progress - launch2) / 0.1);
          drawCrescentWave(
            ctx,
            0,
            0,
            this.flightAngle,
            Math.max(20, this.radius * 1.45),
            "#ff6338",
            "#ffe0a3",
            true,
            fadeIn
          );
        }
        return;
      }
      if (action === ActionType.DISSIPATE) {
        return;
      }
      if (action === ActionType.PASS) {
        drawActionAura(
          ctx,
          ActionType.PASS,
          this.progress,
          Math.max(16, this.radius * 1.15),
          palette.light,
          false
        );
        return;
      }
      if (isRefinementAction(action) || action === ActionType.BURST) {
        return;
      }
      ctx.save();
      if (isAttackAction(action)) {
        ctx.rotate(this.flightAngle);
      }
      drawActionAura(
        ctx,
        action,
        this.progress,
        Math.max(16, this.radius * 1.25),
        palette.light,
        false
      );
      ctx.restore();
    }
  }
  class ImpactNode extends Node {
    constructor() {
      super(...arguments);
      __publicField(this, "radius", 0);
      __publicField(this, "showImpact", true);
      __publicField(this, "hitBall", false);
      __publicField(this, "hitBody", false);
      __publicField(this, "pass2Overload", false);
      __publicField(this, "maxRadius", IMPACT_MAX_RADIUS);
      __publicField(this, "lightColor", "#ffffff");
      __publicField(this, "actionType", null);
      __publicField(this, "progress", 0);
    }
    renderSelf(ctx) {
      if (this.radius <= 0 || this.actionType === ActionType.PASS || !this.showImpact) return;
      if (this.actionType === ActionType.BURST && this.pass2Overload) {
        drawDissipateOverload(ctx, this.progress, Math.max(20, this.maxRadius * 0.65), false);
        return;
      }
      if (this.actionType !== null && isAttackAction(this.actionType) && this.hitBall && !this.hitBody) {
        drawShieldShatter(ctx, this.progress, Math.max(18, this.maxRadius), this.lightColor);
        return;
      }
      drawActionAura(
        ctx,
        this.actionType ?? ActionType.AUTO,
        this.progress,
        Math.max(18, this.maxRadius),
        this.lightColor,
        true
      );
    }
  }
  function easeOutBack(x) {
    if (x >= 1) return 1;
    if (x <= 0) return 0;
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
  }
  class QiVortexNode extends Node {
    constructor() {
      super(...arguments);
      __publicField(this, "progress", 0);
      __publicField(this, "owner", "P1");
      __publicField(this, "targetElement", WuXing.WOOD);
      __publicField(this, "centerX", 0);
      __publicField(this, "centerY", 0);
      __publicField(this, "particles", []);
      __publicField(this, "sources", []);
    }
    /** 初始化克制的灵气光点群（每主印 4 颗，共 20 颗）与发射源坐标。 */
    setup(board, owner, targetElement, centerX, centerY) {
      this.owner = owner;
      this.targetElement = targetElement;
      this.centerX = centerX;
      this.centerY = centerY;
      this.progress = 0;
      this.visible = true;
      const matched = board.elements.filter((e) => e.player === owner);
      this.sources = matched.map((e) => ({
        x: e.x,
        y: e.y,
        element: e.element,
        sealSize: e.sealSize
      }));
      this.particles = [];
      const countPerElement = 4;
      for (let i = 0; i < matched.length; i++) {
        const src = matched[i];
        const palette = WUXING_PALETTE[src.element];
        const startAngle = Math.atan2(src.y - centerY, src.x - centerX);
        const startDist = Math.hypot(src.x - centerX, src.y - centerY);
        for (let k = 0; k < countPerElement; k++) {
          this.particles.push({
            element: src.element,
            lightColor: palette.light,
            startX: src.x,
            startY: src.y,
            startAngle,
            startDist,
            progressOffset: k / countPerElement * 0.2,
            speedMult: 0.92 + (i + k) % 3 * 0.04,
            spreadAngle: ((i * 3 + k) % 5 - 2) * 0.1,
            size: 2.2 + k % 2 * 0.7,
            opacity: 0.58 + (i + k) % 3 * 0.1
          });
        }
      }
    }
    reset() {
      this.visible = false;
      this.progress = 0;
      this.particles = [];
      this.sources = [];
    }
    renderSelf(ctx) {
      if (!this.visible || this.progress <= 0 || this.progress >= 1) return;
      const t = this.progress;
      const isP1 = this.owner === "P1";
      const curlDir = isP1 ? 1 : -1;
      if (t < 0.5) {
        const glow = Math.sin(t / 0.5 * Math.PI);
        for (let i = 0; i < this.sources.length; i++) {
          const src = this.sources[i];
          const palette = WUXING_PALETTE[src.element];
          const glowR = src.sealSize * 1.45;
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          ctx.globalAlpha = glow * 0.42;
          if (typeof ctx.createRadialGradient === "function") {
            const grad = ctx.createRadialGradient(src.x, src.y, 0, src.x, src.y, glowR);
            grad.addColorStop(0, "#ffffff");
            grad.addColorStop(0.35, palette.light);
            grad.addColorStop(1, "rgba(0, 0, 0, 0)");
            ctx.fillStyle = grad;
          } else {
            ctx.fillStyle = palette.light;
          }
          ctx.beginPath();
          ctx.arc(src.x, src.y, glowR, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        const rawP = (t - p.progressOffset) / 0.72;
        if (rawP <= 0 || rawP >= 1) continue;
        const progress = Math.min(1, rawP * rawP * p.speedMult);
        const alpha = p.opacity * Math.sin(rawP * Math.PI);
        if (alpha <= 0.01) continue;
        const curAngle = p.startAngle + progress * Math.PI * 0.9 * curlDir + p.spreadAngle * (1 - progress);
        const curDist = p.startDist * (1 - progress);
        const px = this.centerX + curDist * Math.cos(curAngle);
        const py = this.centerY + curDist * Math.sin(curAngle);
        const moteRadius = p.size * 2.6;
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, alpha * 0.85));
        if (typeof ctx.createRadialGradient === "function") {
          const grad = ctx.createRadialGradient(px, py, 0, px, py, moteRadius);
          grad.addColorStop(0, "#ffffff");
          grad.addColorStop(0.38, p.lightColor);
          grad.addColorStop(1, "rgba(0, 0, 0, 0)");
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(px, py, moteRadius, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = p.lightColor;
          ctx.beginPath();
          ctx.arc(px, py, p.size * 0.9, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
      ctx.restore();
      if (t >= 0.4 && t <= 0.7) {
        const vortexP = (t - 0.4) / 0.3;
        const targetPalette = WUXING_PALETTE[this.targetElement];
        ctx.save();
        ctx.translate(this.centerX, this.centerY);
        ctx.rotate(t * 12 * curlDir);
        drawActionAura(
          ctx,
          ActionType.TRANS,
          vortexP,
          Math.max(4, 22 * (1 - vortexP * 0.45)),
          targetPalette.light,
          false
        );
        ctx.restore();
      }
    }
  }
  const DEFAULT_SAFE_TOP = 24;
  const DEFAULT_SAFE_BOTTOM = 12;
  const DEFAULT_AUTO_EXECUTE_DELAY = 0.75;
  const DEFAULT_AI_THINK_DELAY = 0.55;
  const DEFAULT_EXPRESSION_HOLD = 0.6;
  const DEFAULT_CELEBRATE_HOLD = 1.2;
  const ACTION_BAR_MARGIN = 14;
  const ACTION_BAR_RESERVED_HEIGHT = 110;
  function describeEndReason(endReason) {
    switch (endReason) {
      case "GUI_YUAN":
        return "五行归元";
      case "MAX_ROUNDS":
        return "终局回合结算";
      default:
        return "对局结束";
    }
  }
  class GameScene extends Container {
    constructor(options) {
      super();
      /** 五行法盘视图（与符文层同一父节点、零位移，见 RuneFlightView 的挂载前提）。 */
      __publicField(this, "board");
      /** 天干降临与飞行动效视图；视口变化时会被重建（见 `resize`）。 */
      __publicField(this, "runeFlight");
      /** 双方角色卡视图。 */
      __publicField(this, "characters");
      /** 操作面板视图；唯一候选时整体隐藏（ADR 0008）。 */
      __publicField(this, "actionBar");
      __publicField(this, "_turnManager");
      __publicField(this, "strategy");
      __publicField(this, "rules");
      __publicField(this, "autoExecuteDelay");
      __publicField(this, "aiThinkDelay");
      __publicField(this, "expressionHold");
      __publicField(this, "celebrateHold");
      __publicField(this, "entranceDuration");
      __publicField(this, "flightDuration");
      __publicField(this, "impactDuration");
      __publicField(this, "resultHold");
      __publicField(this, "lastAction");
      __publicField(this, "visualStem", null);
      __publicField(this, "visualActor", null);
      __publicField(this, "_phase", "idle");
      __publicField(this, "width");
      __publicField(this, "height");
      __publicField(this, "safeTop");
      __publicField(this, "safeBottom");
      /** 缓冲倒计时剩余秒数（`auto-pending` / `ai-thinking`）。 */
      __publicField(this, "timer", 0);
      /** 缓冲期结束后要提交的动作（唯一候选或 AI 决策）。 */
      __publicField(this, "pendingAction", null);
      /** `action:execute` 记录的完整载荷，供 `action:executed` 计算飞行落点。 */
      __publicField(this, "actionInFlight", null);
      __publicField(this, "pendingCelebrations", /* @__PURE__ */ new Map());
      __publicField(this, "actionBefore", null);
      __publicField(this, "lastShowdown", null);
      __publicField(this, "unsubscribes", []);
      /** 视口在对局中变化时，符文层延到下一个回合开始前重建（不打断当前动效）。 */
      __publicField(this, "runeFlightStale", false);
      /** 受击轻微震屏计时器、总时长与幅度（像素）。 */
      __publicField(this, "shakeTimer", 0);
      __publicField(this, "shakeDuration", 0.22);
      __publicField(this, "shakeAmplitude", 3.2);
      /** 强破贯体顿帧计时器（秒）。 */
      __publicField(this, "hitStopTimer", 0);
      __publicField(this, "backgroundImage", null);
      this.width = options.width;
      this.height = options.height;
      this.safeTop = options.safeTop ?? DEFAULT_SAFE_TOP;
      this.safeBottom = options.safeBottom ?? DEFAULT_SAFE_BOTTOM;
      this.rules = options.rules ?? {};
      this.autoExecuteDelay = options.autoExecuteDelay ?? DEFAULT_AUTO_EXECUTE_DELAY;
      this.aiThinkDelay = options.aiThinkDelay ?? DEFAULT_AI_THINK_DELAY;
      this.expressionHold = options.expressionHold ?? DEFAULT_EXPRESSION_HOLD;
      this.celebrateHold = options.celebrateHold ?? DEFAULT_CELEBRATE_HOLD;
      this.entranceDuration = options.entranceDuration ?? 0.8;
      this.flightDuration = options.flightDuration ?? 0.55;
      this.impactDuration = options.impactDuration ?? 0.44;
      this.resultHold = options.resultHold ?? 0.65;
      this.strategy = createStrategy(BALANCED_WEIGHTS, { rules: this.rules });
      this._turnManager = options.turnManager ?? new TurnManager({
        prng: options.prng ?? createPRNG(options.seed ?? Date.now()),
        initialState: options.initialState
      });
      this.board = new BoardView();
      this.layoutBoard();
      this.runeFlight = this.buildRuneFlight();
      this.characters = new CharacterView({
        width: this.width,
        safeTop: this.safeTop,
        compact: this.height < 650 || this.safeTop > 24
      });
      this.characters.setInterleavedWithBoard(true);
      this.characters.syncWithBoard(this.board);
      this.board.setCharacterLayerRenderer((ctx) => this.characters.renderCharacters(ctx));
      this.actionBar = this.buildActionBar(this._turnManager);
      this.actionBar.visible = false;
      this.placeActionBar();
      this.lastAction = new ActionResultView(this.width - 20);
      this.lastAction.x = 10;
      this.placeResult();
      this.addChild(this.board);
      this.addChild(this.runeFlight);
      this.addChild(this.characters);
      this.addChild(this.actionBar);
      this.addChild(this.lastAction);
      this.bindTurnManager(this._turnManager);
    }
    /** 注入战斗背景图（传 null 回退至程序化深空渐变背景）。 */
    setBackgroundImage(bg) {
      this.backgroundImage = bg;
    }
    /** 核心状态机（只读；`restart()` 会换成新实例）。 */
    get turnManager() {
      return this._turnManager;
    }
    /** 当前表现阶段。 */
    get visualTurn() {
      return { player: this.visualActor, stem: this.visualStem };
    }
    get phase() {
      return this._phase;
    }
    /** 切换表现阶段：连线高亮、候选落点弧与阶段一致（只有 `awaiting-player` 有待定动作）。 */
    setPhase(phase) {
      this._phase = phase;
      this.board.setPreview(null);
      if (phase !== "awaiting-player") {
        this.characters.setWuxingPreview(null);
        this.lastAction.clearPreview();
      }
      this.board.setActivePaths(this.activePathsFor(phase));
      this.board.setCandidates(this.candidatesFor(phase));
      this.placeResult();
    }
    /**
     * 当前阶段该点亮的连线：候选动作各自映射成路径后取并集（同一根天干下最多两类，
     * 分别指向内环相生边与跨环径向线）；非抉择阶段一律为空，避免误导。
     */
    activePathsFor(phase) {
      if (phase !== "awaiting-player") {
        return [];
      }
      const tianGan = this._turnManager.getCurrentTianGan();
      if (tianGan === null) {
        return [];
      }
      const paths = [];
      for (const action of this._turnManager.getAvailableActions()) {
        const path = resolveActionPath(action.actionType, tianGan.element);
        if (path !== null) {
          paths.push(path);
        }
      }
      return paths;
    }
    /**
     * 当前阶段该画的候选落点弧（票 03）：只在玩家抉择期有内容，每个候选一段弧，
     * 画在「会变的那一侧」外沿。落点解析与呼吸相位都归 `BoardView`，这里只负责按阶段喂候选。
     */
    candidatesFor(phase) {
      if (phase !== "awaiting-player") {
        return [];
      }
      const state = this._turnManager.getState();
      const tianGan = this._turnManager.getCurrentTianGan();
      if (tianGan === null) {
        return [];
      }
      const candidates = [];
      for (const action of this._turnManager.getAvailableActions()) {
        const target = resolveCandidateTarget(action, {
          tianGan,
          boards: {
            P1: state.players.P1.board,
            P2: state.players.P2.board
          }
        });
        if (target !== null) {
          candidates.push(target);
        }
      }
      return candidates;
    }
    /**
     * 视口自适应：法盘、角色卡与操作台重新排布。
     * 符文层的入场锚点是构造期常量，只能重建；空闲 / 终局时立即重建，对局中则延到下一回合开始前。
     */
    resize(width, height, safeTop, safeBottom) {
      this.width = width;
      this.height = height;
      this.safeTop = safeTop ?? this.safeTop;
      this.safeBottom = safeBottom ?? this.safeBottom;
      this.actionBar.resize(width - ACTION_BAR_MARGIN * 2);
      this.layoutBoard();
      this.runeFlight.syncCenter();
      this.characters.resize(width, this.safeTop, this.height < 650 || this.safeTop > 24);
      this.characters.syncWithBoard(this.board);
      this.placeActionBar();
      if (this._phase === "idle" || this._phase === "game-over") {
        this.replaceRuneFlight();
        this.runeFlightStale = false;
      } else {
        this.runeFlightStale = true;
      }
    }
    /** 受击轻微震屏偏移（仅在渲染时施加衰减偏移，不修改节点 `x` / `y`）。 */
    get shakeOffset() {
      if (this.shakeTimer <= 0 || this.shakeDuration <= 0) {
        return { x: 0, y: 0 };
      }
      const progress = Math.min(1, this.shakeTimer / this.shakeDuration);
      const phase = (this.shakeDuration - this.shakeTimer) * 72;
      return {
        x: Math.sin(phase) * this.shakeAmplitude * progress,
        y: Math.cos(phase * 1.3) * this.shakeAmplitude * 0.65 * progress
      };
    }
    triggerShake(amplitude = 3.2, duration = 0.22) {
      this.shakeAmplitude = amplitude;
      this.shakeDuration = duration;
      this.shakeTimer = duration;
    }
    triggerHitStop(duration = 0.065) {
      this.hitStopTimer = Math.max(this.hitStopTimer, duration);
    }
    /** 开局：抽第一个天干并播放降临。重复调用无副作用。 */
    start() {
      if (this._phase !== "idle") {
        return;
      }
      this.beginTurn();
    }
    /** 终局后重新开局：换一颗随机源、重置表现态，从第 1 回合重来。 */
    restart(seedOrPrng = Date.now()) {
      this.unbindTurnManager();
      const prng = typeof seedOrPrng === "number" ? createPRNG(seedOrPrng) : seedOrPrng;
      this._turnManager = new TurnManager({ prng });
      this.lastShowdown = null;
      this.actionInFlight = null;
      this.pendingCelebrations.clear();
      this.actionBefore = null;
      this.runeFlight.cancel();
      this.shakeTimer = 0;
      this.hitStopTimer = 0;
      this.x = 0;
      this.y = 0;
      this.characters.resetFeedback();
      this.lastAction.reset();
      this.board.resetGuiYiTimes();
      this.visualStem = null;
      this.visualActor = null;
      this.actionBar.dispose();
      this.actionBar.removeFromParent();
      this.actionBar = this.buildActionBar(this._turnManager);
      this.placeActionBar();
      this.addChild(this.actionBar);
      this.bindTurnManager(this._turnManager);
      this.setPhase("idle");
      this.beginTurn();
    }
    /** 退订核心事件（销毁场景时调用）。 */
    dispose() {
      this.unbindTurnManager();
      this.actionBar.dispose();
      this.runeFlight.cancel();
      this.characters.resetFeedback();
      this.lastAction.reset();
      this.shakeTimer = 0;
      this.timer = 0;
      this.setPhase("idle");
    }
    /**
     * 主循环步进（秒）：推进动效与缓冲倒计时。
     * `Tween` 不掌握帧循环，时钟完全由这里注入。
     */
    update(dt) {
      const phaseBefore = this._phase;
      if (this.shakeTimer > 0) {
        this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      }
      if (this.hitStopTimer > 0) {
        this.hitStopTimer = Math.max(0, this.hitStopTimer - dt);
        return;
      }
      this.board.tick(dt);
      this.characters.updateTimers(dt);
      this.runeFlight.update(dt);
      this.actionBar.update(dt);
      this.lastAction.update(dt);
      if (this._phase === "result") {
        if (phaseBefore !== "result") return;
        this.timer -= dt;
        if (this.timer <= 0) this.finishResult();
        return;
      }
      if (this._phase !== "auto-pending" && this._phase !== "ai-thinking") {
        return;
      }
      this.timer -= dt;
      if (this.timer <= 0) {
        this.commitPendingDecision();
      }
    }
    /**
     * 「点击屏幕任意处」的统一入口：
     * - 唯一候选的缓冲期内：立即加速结算（GDD §2.4「允许随时加速」）；
     * - 终局展示：重新开局。
     */
    handleTap() {
      if (this._phase === "auto-pending") {
        this.commitPendingDecision();
        return;
      }
      if (this._phase === "game-over") {
        this.restart();
      }
    }
    /** 抽天干并开始一个回合（连动回合由核心层决定仍是同一行动方）。 */
    beginTurn() {
      if (this.runeFlightStale) {
        this.replaceRuneFlight();
        this.runeFlightStale = false;
      }
      const before = this._turnManager.getState();
      const actions = this._turnManager.startTurn();
      const state = this._turnManager.getState();
      const tianGan = this._turnManager.getCurrentTianGan();
      this.pendingAction = null;
      this.timer = 0;
      this.visualStem = tianGan;
      this.visualActor = state.currentPlayer;
      this.characters.update(state, { isExtraTurn: this._turnManager.isExtraTurnActive() });
      if (state.isGameOver) {
        this.presentGameOver(before);
        return;
      }
      this.lastAction.clearPreview();
      this.lastAction.fadeOut(Math.min(0.18, this.entranceDuration * 0.5));
      this.projectBoards(state);
      this.hideActionBar(true);
      if (actions.length > 1) this.actionBar.refresh();
      this.announceTurnStart(state);
      if (tianGan === null) {
        this.afterEntrance();
        return;
      }
      this.setPhase("entrance");
      this.runeFlight.playEntrance(tianGan, {
        owner: state.currentPlayer,
        duration: this.entranceDuration,
        onComplete: () => this.afterEntrance()
      });
    }
    /** 降临结束：确保旧战报彻底清空后进入玩家抉择 / 自动流转 / 天道推演三者之一。 */
    afterEntrance() {
      this.lastAction.clearResult();
      const state = this._turnManager.getState();
      const actions = this._turnManager.getAvailableActions();
      if (state.currentPlayer === "P2") {
        this.setPhase("ai-thinking");
        this.timer = this.aiThinkDelay;
        return;
      }
      if (actions.length === 1) {
        this.setPhase("auto-pending");
        this.timer = this.autoExecuteDelay;
        this.pendingAction = actions[0];
        return;
      }
      this.setPhase("awaiting-player");
      this.actionBar.showAt(this.height - this.safeBottom - this.actionBar.contentHeight);
      this.actionBar.refresh();
      this.placeActionBar();
    }
    /** 缓冲结束（或被点击加速）：把待定动作交给核心层结算。 */
    commitPendingDecision() {
      let action = this.pendingAction;
      if (this._phase === "ai-thinking") {
        action = this.decideAiAction();
      }
      this.pendingAction = null;
      this.timer = 0;
      if (action === null) {
        this.afterEntrance();
        return;
      }
      const result = this._turnManager.executeAction(action);
      if (!result.success) {
        console.warn(`[Guiyuan] 动作提交被核心拒绝：${result.message ?? ""}`);
        this.afterEntrance();
      }
    }
    /** 天道决策：把只读快照与候选交给注入的策略函数。 */
    decideAiAction() {
      const state = this._turnManager.getState();
      const tianGan = this._turnManager.getCurrentTianGan();
      const actions = this._turnManager.getAvailableActions();
      if (tianGan === null || actions.length === 0) {
        return null;
      }
      return this.strategy(state, tianGan, actions);
    }
    /** `action:execute`：记录完整载荷（此时核心尚未结算），供 `action:executed` 解析飞行落点。 */
    handleActionExecute(event) {
      this.pendingCelebrations.clear();
      this.actionBefore = null;
      this.actionBefore = this._turnManager.getState();
      this.actionInFlight = event.action;
    }
    /** `action:executed`：动作已结算，播放符文飞行；法盘已是行动前等级，落点后才投影结算结果。 */
    handleActionExecuted(event) {
      const action = this.actionInFlight;
      this.actionInFlight = null;
      const state = this._turnManager.getState();
      const actor = event.player;
      const resolved = resolveActionTarget(action, event.actionType, actor, this._turnManager);
      const beforeState = this.actionBefore;
      const changes = changedNodes(beforeState, state).sort(
        (a, b) => Number(a.player === resolved.player && a.element === resolved.element) - Number(b.player === resolved.player && b.element === resolved.element)
      );
      const targetChanges = changes.filter(
        (change) => change.player === resolved.player && change.element === resolved.element
      );
      const beforeNode = this.actionBefore?.players[resolved.player].board[resolved.element];
      const afterNode = state.players[resolved.player].board[resolved.element];
      const changedPolarities = beforeNode === void 0 ? [] : [Polarity.YIN, Polarity.YANG].filter(
        (polarity) => polarity === Polarity.YIN ? beforeNode.yin !== afterNode.yin : beforeNode.yang !== afterNode.yang
      );
      const target = { ...resolved, polarity: changedPolarities[0] ?? resolved.polarity };
      const secondaryPolarity = changedPolarities.find((polarity) => polarity !== target.polarity);
      this.actionBefore = null;
      const isAttack = isAttackAction(event.actionType);
      this.hideActionBar(false);
      const stemLabel = this.visualStem?.name ?? "";
      this.characters.update(beforeState ?? state, {
        isExtraTurn: this._turnManager.isExtraTurnActive(),
        actingPlayer: actor
      });
      const hasBodyHit = targetChanges.some((change) => change.after === -1 && change.before >= 0);
      const hasBallHit = targetChanges.some(
        (change) => change.before > 0 && change.after < change.before
      );
      const hitBody = isAttack && hasBodyHit;
      const hitBall = isAttack && hasBallHit && !hitBody;
      const stage1HitsBall = event.actionType === ActionType.BURST_ATK && hasBallHit;
      const timingScale = this.flightDuration / 0.55;
      const isRefinement = event.actionType === ActionType.CONVERT || event.actionType === ActionType.TRANS || event.actionType === ActionType.AUTO;
      const actionFlightDuration = isRefinement ? 1.35 * timingScale : event.actionType === ActionType.BURST ? 1.42 * timingScale : event.actionType === ActionType.BURST_ATK ? 1.15 * timingScale : event.actionType === ActionType.DISSIPATE ? 0.68 * timingScale : this.flightDuration;
      const actionImpactDuration = isRefinement ? this.impactDuration * 0.92 : event.actionType === ActionType.BURST ? this.impactDuration * 0.95 : this.impactDuration;
      const burstSourceElement = action?.sourceElement ?? this.visualStem?.element;
      const burstStages = (event.actionType === ActionType.BURST || event.actionType === ActionType.BURST_ATK) && beforeState !== null && burstSourceElement !== void 0 ? buildBurstIntermediateStates(
        beforeState,
        event.actionType,
        actor,
        burstSourceElement,
        target,
        action?.consumePolarity
      ) : null;
      this.characters.playAction(
        actor,
        event.actionType,
        actionFlightDuration,
        actionImpactDuration,
        target.element
      );
      this.setPhase("flying");
      this.characters.setWuxingPreview(null);
      this.lastAction.reset();
      this.runeFlight.flyTo(target.player, target.element, target.polarity, {
        actionType: event.actionType,
        actor,
        from: this.characters.getPalmPosition(actor),
        sourceElement: burstSourceElement,
        secondaryPolarity,
        duration: actionFlightDuration,
        impactDuration: actionImpactDuration,
        bodyTarget: isAttack ? this.characters.getChestPosition(opponentOf(actor)) : void 0,
        hitBall: hitBall || stage1HitsBall,
        hitBody,
        stage1HitsBall,
        pass1Overload: burstStages?.pass1Overload ?? false,
        pass2Overload: burstStages?.pass2Overload ?? false,
        showImpact: targetChanges.length > 0 || (burstStages?.pass2Overload ?? false),
        onBurstDrain: burstStages === null || beforeState === null || burstSourceElement === void 0 ? void 0 : () => {
          this.board.update(burstStages.afterDrain.P1, burstStages.afterDrain.P2);
          this.characters.update(withUpdatedBoards(beforeState, burstStages.afterDrain), {
            actingPlayer: actor
          });
          this.characters.triggerWuxingPulse(
            actor,
            burstSourceElement,
            burstStages.consumePolarity,
            -1
          );
        },
        onBurstFirstHit: burstStages === null || beforeState === null ? void 0 : () => {
          this.board.update(burstStages.afterHit1.P1, burstStages.afterHit1.P2);
          this.characters.update(withUpdatedBoards(beforeState, burstStages.afterHit1), {
            actingPlayer: actor
          });
          if (burstStages.pass1Polarity !== null && burstStages.pass1Delta !== 0) {
            this.characters.triggerWuxingPulse(
              target.player,
              target.element,
              burstStages.pass1Polarity,
              burstStages.pass1Delta
            );
          }
        },
        onImpact: () => {
          this.projectBoards(state);
          this.characters.update(
            { ...state, round: beforeState?.round ?? state.round },
            { actingPlayer: actor }
          );
          if (burstStages !== null) {
            if (burstStages.pass2Polarity !== null && burstStages.pass2Delta !== 0) {
              this.characters.triggerWuxingPulse(
                target.player,
                target.element,
                burstStages.pass2Polarity,
                burstStages.pass2Delta
              );
            }
          } else {
            for (const change of changes) {
              const delta = change.after - change.before;
              if (delta !== 0) {
                this.characters.triggerWuxingPulse(
                  change.player,
                  change.element,
                  change.polarity,
                  delta
                );
              }
            }
          }
          this.showActionResult(
            actor,
            event.actionType,
            stemLabel,
            changes,
            targetChanges.length === 0
          );
          if (hitBody) {
            this.triggerHitStop(0.09);
            this.triggerShake(6.5, 0.28);
            this.characters.setExpression(
              opponentOf(actor),
              "hurt",
              Math.max(this.expressionHold, actionImpactDuration),
              Math.min(0.08, actionImpactDuration * 0.3)
            );
          } else if (hitBall) {
            this.triggerHitStop(0.04);
            this.triggerShake(2.5, 0.22);
          } else if (event.actionType === ActionType.DISSIPATE && targetChanges.length > 0) {
            this.triggerShake(3.2, 0.24);
          } else if (event.actionType === ActionType.BURST && targetChanges.length > 0) {
            this.triggerShake(2.2, 0.18);
          }
          for (const { player, element } of this.pendingCelebrations.values()) {
            this.board.triggerGuiYiCelebration(player, element, this.celebrateHold);
          }
          this.pendingCelebrations.clear();
        },
        onComplete: () => {
          if (event.actionType === ActionType.PASS)
            this.showActionResult(actor, event.actionType, stemLabel, changes);
          this.afterFlight();
        }
      });
    }
    /**
     * `node:stateChanged`：某侧由 <1 变 ≥1 且该节点达成归一（核心真源 `isNodeGuiYi`）——
     * 在刚达成归一的那颗太极球自身位置触发翠金谐振光环 + 星芒涟漪，不再让人物发黄光。
     */
    handleNodeStateChanged(event) {
      if (event.prevLevel >= 1 || event.newLevel < 1) {
        return;
      }
      const node = this._turnManager.getState().players[event.player].board[event.element];
      if (isNodeGuiYi(node)) {
        if (this._phase === "flying") {
          this.pendingCelebrations.set(`${event.player}:${event.element}`, {
            player: event.player,
            element: event.element
          });
        } else {
          this.board.triggerGuiYiCelebration(event.player, event.element, this.celebrateHold);
        }
      }
    }
    showActionResult(actor, action, stem, changes, targetUnchanged = false) {
      this.lastAction.setResult(
        actor,
        action,
        stem,
        changes,
        targetUnchanged && action !== ActionType.PASS ? "目标阴阳未变" : void 0
      );
      this.placeResult();
    }
    /** Keep the acting player and stem visible long enough to read the change before handover. */
    afterFlight() {
      this.projectBoards(this._turnManager.getState());
      this.setPhase("result");
      this.timer = this.resultHold;
    }
    finishResult() {
      const state = this._turnManager.getState();
      if (state.isGameOver) this.presentGameOver(null);
      else this.beginTurn();
    }
    /**
     * 终局展示：天命揭牌保留抽牌横幅与符文揭示动效，常规终局用胜负横幅。
     * `beforeShowdown` 是天命揭牌抽牌前的快照（只有揭牌路径传入），用于「落点才点亮」的定格。
     */
    presentGameOver(beforeShowdown) {
      const state = this._turnManager.getState();
      this.setPhase("game-over");
      this.pendingAction = null;
      this.timer = 0;
      this.hideActionBar(true);
      this.characters.update(state, { isExtraTurn: false });
      const showdown = this.lastShowdown;
      if (showdown !== null && beforeShowdown !== null) {
        const elementName = WUXING_PALETTE[showdown.tianGan.element].name;
        const label = `${showdown.tianGan.name}${elementName}`;
        this.characters.showBanner(
          "【终轮绝杀·天命抽牌】",
          showdown.success ? `【天命逆转】五行归元·后发制人！(抽中【${label}】)` : `【天命难违】差之一线·先手锁定胜局！(抽中【${label}】)`
        );
        this.characters.setExpression("P2", "cast", 0);
        this.board.update(beforeShowdown.players.P1.board, beforeShowdown.players.P2.board);
        const { element, polarity } = showdown.tianGan;
        this.visualStem = showdown.tianGan;
        this.visualActor = "P2";
        this.characters.update(state, { actingPlayer: "P2" });
        this.runeFlight.playEntrance(showdown.tianGan, {
          owner: "P2",
          duration: this.entranceDuration,
          onComplete: () => {
            this.runeFlight.flyTo("P2", element, polarity, {
              onImpact: () => {
                this.board.update(state.players.P1.board, state.players.P2.board);
                this.lastAction.setResult(
                  "P2",
                  "showdown",
                  showdown.tianGan.name,
                  changedNodes(beforeShowdown, state)
                );
                this.placeResult();
              },
              onComplete: () => {
                this.board.update(state.players.P1.board, state.players.P2.board);
                this.showFinalPoses(state);
              }
            });
          }
        });
        return;
      }
      this.characters.showBanner(
        state.winner === "P1" ? "★ 五行归元 ★ 玩家大胜！" : "天道通玄 · 遗憾惜败！",
        describeEndReason(state.endReason)
      );
      this.showFinalPoses(state);
      this.projectBoards(state);
    }
    /** 终局姿势：胜方「胜」、负方「负」，持续到重开（`restart()` 清掉）；平局不摆姿势。 */
    showFinalPoses(state) {
      const winner = state.winner;
      if (winner !== "P1" && winner !== "P2") {
        return;
      }
      this.characters.setExpression(winner, "win", 0);
      this.characters.setExpression(opponentOf(winner), "lose", 0);
    }
    /** 回合开始的播报：仅保留清晰行动方提示（你的回合 / 天道回合）。 */
    announceTurnStart(state) {
      const isExtraTurn = this._turnManager.isExtraTurnActive();
      const isPlayer = state.currentPlayer === "P1";
      const main = isPlayer ? isExtraTurn ? "你的连动回合" : "你的回合" : isExtraTurn ? "天道连动回合" : "天道回合";
      this.characters.showBanner(main);
    }
    /** 一次投影双方的棋盘到法盘双环（只读快照，不写回；ADR 0015）。 */
    projectBoards(state) {
      this.board.update(state.players.P1.board, state.players.P2.board);
    }
    hideActionBar(immediate = false) {
      if (immediate) {
        this.actionBar.hideImmediate();
      } else {
        this.actionBar.dismiss();
      }
      this.placeResult();
    }
    /** 把操作面板底对齐到安全区底部：按钮实测多高就占多高，不留空档。 */
    placeActionBar() {
      this.actionBar.x = ACTION_BAR_MARGIN;
      this.actionBar.y = this.height - this.safeBottom - this.actionBar.contentHeight;
      this.placeResult();
    }
    layoutBoard() {
      const compact = this.height < 650 || this.safeTop > 24;
      const buttonHeight = compact ? ACTION_BAR_RESERVED_HEIGHT : Math.max(ACTION_BAR_RESERVED_HEIGHT, this.actionBar?.contentHeight ?? 0);
      this.board.resize(this.width, this.height, {
        top: this.safeTop + (compact ? 72 : 58),
        bottom: this.height - this.safeBottom - buttonHeight - 42
      });
      this.characters?.syncWithBoard(this.board);
    }
    buildActionBar(turnManager) {
      const actionBar = new ActionBarView({
        turnManager,
        width: this.width - ACTION_BAR_MARGIN * 2
      });
      actionBar.onPreview = (action) => this.previewAction(action);
      return actionBar;
    }
    /**
     * 按住 / 松开按钮的预览（票 04）：按下时把连线高亮收窄到这一下的路径，并叠加路径箭头与
     * 目标侧幽灵态；松开 / 取消（`action === null`）回到决策期。
     *
     * 幽灵态真跑一遍核心解析器（`resolvePreviewGhost`）取目标节点结算后的等级——
     * 强化 / 强破的目标侧不在载荷里，只有解析结果才是真实落点，不能用近似落点。
     */
    previewAction(action) {
      if (action === null || this._phase !== "awaiting-player") {
        this.board.setPreview(null);
        this.characters.setWuxingPreview(null);
        this.lastAction.clearPreview();
        return;
      }
      const state = this._turnManager.getState();
      const tianGan = this._turnManager.getCurrentTianGan();
      const path = tianGan === null ? null : resolveActionPath(action.actionType, tianGan.element);
      const { ghost, nextState } = resolvePreviewOutcome(action, state);
      this.lastAction.setPreview(describeActionPreview(action, state, nextState));
      this.placeResult();
      const statusHighlights = [];
      const isBurst = action.actionType === ActionType.BURST || action.actionType === ActionType.BURST_ATK;
      const consumeElement = action.sourceElement ?? tianGan?.element;
      const consumePolarity = action.consumePolarity ?? (action.actionType === ActionType.BURST ? Polarity.YIN : Polarity.YANG);
      const sourceConsume = isBurst && consumeElement !== void 0 ? {
        player: action.player,
        element: consumeElement,
        polarity: consumePolarity,
        delta: -1
      } : null;
      if (sourceConsume !== null) {
        statusHighlights.push({
          ...sourceConsume,
          kind: "consume"
        });
      }
      const totalDelta = ghost === null ? 0 : ghost.after.yin - ghost.before.yin + (ghost.after.yang - ghost.before.yang);
      const targetBadge = ghost !== null && totalDelta !== 0 ? {
        player: ghost.player,
        element: ghost.element,
        delta: totalDelta
      } : null;
      if (ghost !== null) {
        if (ghost.after.yin !== ghost.before.yin) {
          statusHighlights.push({
            player: ghost.player,
            element: ghost.element,
            polarity: Polarity.YIN,
            delta: ghost.after.yin - ghost.before.yin,
            kind: "target"
          });
        }
        if (ghost.after.yang !== ghost.before.yang) {
          statusHighlights.push({
            player: ghost.player,
            element: ghost.element,
            polarity: Polarity.YANG,
            delta: ghost.after.yang - ghost.before.yang,
            kind: "target"
          });
        }
      }
      this.characters.setWuxingPreview(statusHighlights.length > 0 ? statusHighlights : null);
      this.board.setPreview({
        path,
        convert: action.actionType === ActionType.CONVERT && action.polarity !== void 0 ? {
          player: action.player,
          element: getActionTargetElement(action, tianGan?.element),
          from: getOppositePolarity(action.polarity),
          to: action.polarity
        } : null,
        ghost: ghost === null ? null : {
          player: ghost.player,
          element: ghost.element,
          yin: ghost.after.yin,
          yang: ghost.after.yang
        },
        sourceConsume,
        targetBadge
      });
    }
    buildRuneFlight() {
      return new RuneFlightView({
        board: this.board,
        centerX: this.board.layout.centerX,
        centerY: this.board.layout.centerY,
        entranceDuration: this.entranceDuration,
        flightDuration: this.flightDuration,
        impactDuration: this.impactDuration
      });
    }
    /** 重建符文层（视口变化时），保持挂载顺序：法盘 -> 符文 -> 角色卡 -> 操作台。 */
    replaceRuneFlight() {
      this.runeFlight.removeFromParent();
      this.runeFlight = this.buildRuneFlight();
      this.addChild(this.runeFlight);
      this.addChild(this.characters);
      this.addChild(this.actionBar);
      this.addChild(this.lastAction);
    }
    bindTurnManager(turnManager) {
      const bus = turnManager.getEventBus();
      this.unsubscribes.push(
        bus.on("action:execute", (event) => this.handleActionExecute(event)),
        bus.on("action:executed", (event) => this.handleActionExecuted(event)),
        bus.on("node:stateChanged", (event) => this.handleNodeStateChanged(event)),
        bus.on("showdown:draw", (event) => {
          this.lastShowdown = { tianGan: event.tianGan, success: event.success };
        })
      );
    }
    unbindTurnManager() {
      for (const unsubscribe of this.unsubscribes) {
        unsubscribe();
      }
      this.unsubscribes.length = 0;
    }
    /** 底色与中央道场光晕（各视图画在其上）。 */
    renderSelf(ctx) {
      const bg = this.backgroundImage;
      if (bg !== null && bg.width > 0 && bg.height > 0) {
        const scale = Math.max(this.width / bg.width, this.height / bg.height);
        const drawW = bg.width * scale;
        const drawH = bg.height * scale;
        const dx = (this.width - drawW) / 2;
        const dy = (this.height - drawH) / 2;
        ctx.drawImage(bg.image, 0, 0, bg.width, bg.height, dx, dy, drawW, drawH);
        ctx.fillStyle = "rgba(6, 10, 20, 0.12)";
        ctx.fillRect(0, 0, this.width, this.height);
      } else {
        drawLandscape(ctx, this.width, this.height);
      }
      ctx.save();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "rgba(216, 184, 118, 0.14)";
      ctx.font = `10px ${THEME.font}`;
      ctx.fillText("归元弈", this.width / 2, this.safeTop + 3);
      ctx.restore();
    }
    render(ctx) {
      const shake = this.shakeOffset;
      ctx.save();
      if (shake.x !== 0 || shake.y !== 0) {
        ctx.translate(shake.x, shake.y);
      }
      super.render(ctx);
      ctx.restore();
    }
    placeResult() {
      if (this.lastAction === void 0) return;
      this.lastAction.resize(this.width - 20);
      const hasButtons = this.actionBar.visible && !this.actionBar.isDismissing && this.actionBar.contentHeight > 0;
      const bottomEdge = hasButtons ? this.height - this.safeBottom - this.actionBar.contentHeight - 8 : this.height - this.safeBottom - 8;
      this.lastAction.y = bottomEdge - ACTION_RESULT_COLLAPSED_HEIGHT;
    }
  }
  function opponentOf(player) {
    return player === "P1" ? "P2" : "P1";
  }
  function resolveActionTarget(action, actionType, actor, turnManager) {
    const tianGan = turnManager.getCurrentTianGan();
    const element = action === null ? tianGan?.element ?? WuXing.WOOD : getActionTargetElement(action, tianGan?.element);
    const polarity = action?.polarity ?? (actionType === ActionType.BURST ? Polarity.YIN : tianGan?.polarity) ?? Polarity.YANG;
    const isAttack = isAttackAction(actionType);
    return { player: isAttack ? opponentOf(actor) : actor, element, polarity };
  }
  function withUpdatedBoards(state, boards) {
    return {
      ...state,
      players: {
        ...state.players,
        P1: { ...state.players.P1, board: boards.P1 },
        P2: { ...state.players.P2, board: boards.P2 }
      }
    };
  }
  function buildBurstIntermediateStates(beforeState, actionType, actor, sourceElement, target, explicitConsumePolarity) {
    const consumePolarity = explicitConsumePolarity ?? (actionType === ActionType.BURST ? Polarity.YIN : Polarity.YANG);
    const afterDrain = {
      P1: { ...beforeState.players.P1.board },
      P2: { ...beforeState.players.P2.board }
    };
    const sourceBefore = beforeState.players[actor].board[sourceElement];
    afterDrain[actor] = {
      ...afterDrain[actor],
      [sourceElement]: {
        ...sourceBefore,
        [consumePolarity]: clampNodeLevel(sourceBefore[consumePolarity] - 1)
      }
    };
    const afterHit1 = {
      P1: { ...afterDrain.P1 },
      P2: { ...afterDrain.P2 }
    };
    const beforeTarget = afterDrain[target.player][target.element];
    if (actionType === ActionType.BURST) {
      const p12 = getPlusTargetPolarity(beforeTarget);
      const pass1Overload = p12 === null;
      const pass1Polarity2 = p12 ?? Polarity.YIN;
      const pass1Delta2 = pass1Overload ? -1 : 1;
      const after1Node2 = {
        ...beforeTarget,
        [pass1Polarity2]: clampNodeLevel(beforeTarget[pass1Polarity2] + pass1Delta2)
      };
      afterHit1[target.player] = {
        ...afterHit1[target.player],
        [target.element]: after1Node2
      };
      const p22 = getPlusTargetPolarity(after1Node2);
      const pass2Overload = p22 === null;
      const pass2Polarity2 = p22 ?? Polarity.YIN;
      const pass2Delta2 = pass2Overload ? -1 : 1;
      return {
        consumePolarity,
        afterDrain,
        afterHit1,
        pass1Polarity: pass1Polarity2,
        pass1Delta: pass1Delta2,
        pass1Overload,
        pass2Polarity: pass2Polarity2,
        pass2Delta: pass2Delta2,
        pass2Overload
      };
    }
    const p1 = getMinusTargetPolarity(beforeTarget);
    const pass1Polarity = p1;
    const pass1Delta = p1 === null ? 0 : -1;
    let after1Node = beforeTarget;
    if (p1 !== null) {
      after1Node = {
        ...beforeTarget,
        [p1]: clampNodeLevel(beforeTarget[p1] - 1)
      };
      afterHit1[target.player] = {
        ...afterHit1[target.player],
        [target.element]: after1Node
      };
    }
    const p2 = getMinusTargetPolarity(after1Node);
    const pass2Polarity = p2;
    const pass2Delta = p2 === null ? 0 : -1;
    return {
      consumePolarity,
      afterDrain,
      afterHit1,
      pass1Polarity,
      pass1Delta,
      pass1Overload: false,
      pass2Polarity,
      pass2Delta,
      pass2Overload: false
    };
  }
  function resolveLoadedCharacterDimensions(image, fallbackSize = CHARACTER_ATLAS_SIZE) {
    const valid = (value) => typeof value === "number" && Number.isFinite(value) && value > 0;
    if (valid(image.naturalWidth) && valid(image.naturalHeight)) {
      return { width: image.naturalWidth, height: image.naturalHeight, source: "natural" };
    }
    if (valid(image.width) && valid(image.height)) {
      return { width: image.width, height: image.height, source: "reported" };
    }
    return { width: fallbackSize.width, height: fallbackSize.height, source: "packaged" };
  }
  const pendingImages = /* @__PURE__ */ new Set();
  function errorReason(error, depth = 0) {
    if (typeof error === "string" && error.length > 0) return error;
    if (error === null || typeof error !== "object" || depth > 2) return "";
    const fields = error;
    const details = [fields.errMsg, fields.message, fields.type].filter(
      (value) => typeof value === "string" && value.length > 0
    );
    for (const nested of [fields.error, fields.detail, fields.cause]) {
      const reason = errorReason(nested, depth + 1);
      if (reason) details.push(reason);
    }
    return [...new Set(details)].join("；");
  }
  function loadWechatCacheFirstImage(host, assetPath, cacheName, fallbackSize, onSuccess, onFailure) {
    let phase = "reading";
    const diagnostic = (level, stage, path, error) => {
      console[level](`[Guiyuan] 人物图集${stage}`, {
        path,
        reason: errorReason(error) || "宿主未提供错误详情"
      });
    };
    const useDirect = (stage, path = assetPath, error) => {
      if (phase === "direct-loading" || phase === "done") return;
      if (stage) diagnostic("warn", stage, path, error);
      phase = "direct-loading";
      loadImage(assetPath, "direct-loading");
    };
    const loadImage = (path, expectedPhase) => {
      const failed = (error) => {
        if (phase !== expectedPhase) return;
        if (expectedPhase === "cache-loading") {
          useDirect("缓存解码失败，尝试包内路径", path, error);
        } else {
          phase = "done";
          onFailure();
          diagnostic("error", "加载失败", path, error);
        }
      };
      let image;
      try {
        image = host.createImage();
      } catch (error) {
        failed(error);
        return;
      }
      let settled = false;
      const finish = () => {
        if (settled) return false;
        settled = true;
        pendingImages.delete(image);
        image.onload = null;
        image.onerror = null;
        return phase === expectedPhase;
      };
      const fail = (error) => {
        if (finish()) failed(error);
      };
      pendingImages.add(image);
      image.onload = () => {
        if (!finish()) return;
        phase = "done";
        const dimensions = resolveLoadedCharacterDimensions(image, fallbackSize);
        if (dimensions.source === "packaged") {
          console.warn("[Guiyuan] 人物图集 onload 未提供有效尺寸，采用已打包资源尺寸", {
            path,
            width: image.width,
            height: image.height,
            naturalWidth: image.naturalWidth,
            naturalHeight: image.naturalHeight
          });
        }
        onSuccess(image, dimensions);
      };
      image.onerror = fail;
      try {
        image.src = path;
      } catch (error) {
        fail(error);
      }
    };
    const directory = host.env?.USER_DATA_PATH;
    if (typeof host.getFileSystemManager !== "function" || !directory) {
      useDirect();
      return;
    }
    const cachedPath = `${directory.replace(/\/$/, "")}/${cacheName}`;
    const loadCached = () => {
      phase = "cache-loading";
      loadImage(cachedPath, "cache-loading");
    };
    const prepareCache = (fs) => {
      phase = "reading";
      try {
        fs.readFile({
          filePath: assetPath,
          fail: (error) => {
            if (phase === "reading") useDirect("文件读取失败，尝试包内路径", assetPath, error);
          },
          success: ({ data }) => {
            if (phase !== "reading") return;
            try {
              if (typeof data === "string" || !data || typeof data.byteLength !== "number") {
                useDirect("文件格式无效，尝试包内路径", assetPath, "读取结果不是二进制 ArrayBuffer");
                return;
              }
              const bytes = new Uint8Array(data);
              const magic = Array.from(bytes.subarray(0, 8)).map((byte) => byte.toString(16).padStart(2, "0")).join("");
              if (bytes.byteLength < 33 || magic !== "89504e470d0a1a0a") {
                useDirect("文件格式无效，尝试包内路径", assetPath, "PNG 签名或最小长度检查未通过");
                return;
              }
              phase = "writing";
              fs.writeFile({
                filePath: cachedPath,
                data,
                fail: (error) => {
                  if (phase === "writing") useDirect("缓存写入失败，尝试包内路径", cachedPath, error);
                },
                success: () => {
                  if (phase !== "writing") return;
                  loadCached();
                }
              });
            } catch (error) {
              if (phase === "reading" || phase === "writing")
                useDirect("缓存准备失败，尝试包内路径", assetPath, error);
            }
          }
        });
      } catch (error) {
        if (phase === "reading") useDirect("文件读取失败，尝试包内路径", assetPath, error);
      }
    };
    try {
      const fs = host.getFileSystemManager();
      if (typeof fs.access === "function") {
        phase = "checking-cache";
        fs.access({
          path: cachedPath,
          success: () => {
            if (phase === "checking-cache") loadCached();
          },
          fail: () => {
            if (phase === "checking-cache") prepareCache(fs);
          }
        });
        return;
      }
      prepareCache(fs);
    } catch (error) {
      if (phase === "checking-cache" || phase === "reading")
        useDirect("缓存准备失败，尝试包内路径", assetPath, error);
    }
  }
  function loadWechatHdAtlas(host, assetPath, cacheName, fallbackSize, onLoaded) {
    loadWechatCacheFirstImage(
      host,
      assetPath,
      cacheName,
      fallbackSize,
      (image, dimensions) => onLoaded({
        image,
        width: dimensions.width,
        height: dimensions.height,
        cellWidth: Math.round(dimensions.width / HD_ATLAS_COLUMNS),
        cellHeight: Math.round(dimensions.height / HD_ATLAS_ROWS)
      }),
      () => onLoaded(null)
    );
  }
  const BATTLE_BG_PATH = "assets/battle_bg.jpg";
  const BATTLE_BG_SIZE = { width: 768, height: 1376 };
  function loadWechatBackgroundImage(host, onLoaded) {
    let image;
    try {
      image = host.createImage();
    } catch {
      onLoaded(null);
      return;
    }
    let settled = false;
    const finish = () => {
      if (settled) return false;
      settled = true;
      pendingImages.delete(image);
      image.onload = null;
      image.onerror = null;
      return true;
    };
    pendingImages.add(image);
    image.onload = () => {
      if (!finish()) return;
      const dimensions = resolveLoadedCharacterDimensions(image, BATTLE_BG_SIZE);
      onLoaded({
        image,
        width: dimensions.width,
        height: dimensions.height
      });
    };
    image.onerror = () => {
      if (finish()) onLoaded(null);
    };
    try {
      image.src = BATTLE_BG_PATH;
    } catch {
      if (finish()) onLoaded(null);
    }
  }
  function loadWechatDualHdAtlases(host, onAtlas) {
    loadWechatHdAtlas(
      host,
      P1_HD_ATLAS_PATH,
      "guiyuan-p1-hd.png",
      P1_HD_ATLAS_SIZE,
      (atlas) => onAtlas("P1", atlas)
    );
    loadWechatHdAtlas(
      host,
      P2_HD_ATLAS_PATH,
      "guiyuan-p2-hd.png",
      P2_HD_ATLAS_SIZE,
      (atlas) => onAtlas("P2", atlas)
    );
  }
  class InputManager {
    constructor(stage) {
      __publicField(this, "stage");
      /** 本次触摸按下时命中的节点；抬起时与同一节点重合才算一次点击。 */
      __publicField(this, "pressedNode", null);
      /** 当前悬停命中的节点（仅桌面/鼠标指针移动使用）。 */
      __publicField(this, "hoveredNode", null);
      this.stage = stage;
    }
    handleTouchStart(screenX, screenY) {
      const target = this.stage.hitTest(screenX, screenY);
      this.pressedNode = target;
      target?.onTouchStart?.(screenX, screenY);
    }
    handleTouchEnd(screenX, screenY) {
      const target = this.stage.hitTest(screenX, screenY);
      const pressed = this.pressedNode;
      this.pressedNode = null;
      pressed?.onTouchEnd?.(screenX, screenY);
      if (pressed !== null && pressed === target) {
        pressed.onTap?.(screenX, screenY);
      }
    }
    /**
     * 触摸被系统收回（来电 / 切后台 / 手势被系统接管）：只复位按压态，**不**当作抬起也不发 `onTap`。
     * 复位整棵子树而不是只复位按下节点：丢事件时按压态可能已经与 `pressedNode` 不一致。
     */
    handleTouchCancel() {
      this.pressedNode = null;
      this.cancelPressed(this.stage);
    }
    /** 递归通知子树里的节点取消按压（`Button` 借此复位 `_pressed` 与按压缩放）。 */
    cancelPressed(node) {
      node.onTouchCancel?.();
      for (const child of node.children) {
        this.cancelPressed(child);
      }
    }
    /** 鼠标/指针移动：同一节点内移动不重复触发，避免悬停高亮闪烁；按住期间不切换悬停目标。 */
    handlePointerMove(screenX, screenY) {
      if (this.pressedNode !== null) {
        return;
      }
      const target = this.stage.hitTest(screenX, screenY);
      if (target === this.hoveredNode) {
        return;
      }
      const prev = this.hoveredNode;
      this.hoveredNode = target;
      prev?.onHoverLeave?.(screenX, screenY);
      target?.onHoverEnter?.(screenX, screenY);
    }
    /** 指针离开画布或取消时清理悬停态。 */
    handlePointerLeave() {
      if (this.hoveredNode === null) {
        return;
      }
      const prev = this.hoveredNode;
      this.hoveredNode = null;
      prev.onHoverLeave?.(-1, -1);
    }
    /** 绑定 `wx.onTouchStart` / `wx.onTouchEnd` 风格的事件源。 */
    bindTouchEvents(source) {
      source.onTouchStart((event) => {
        const point = firstTouch(event, false);
        if (point !== null) {
          this.handleTouchStart(point.x, point.y);
        }
      });
      source.onTouchEnd((event) => {
        const point = firstTouch(event, true);
        if (point !== null) {
          this.handleTouchEnd(point.x, point.y);
        }
      });
      if (typeof source.onTouchCancel === "function") {
        source.onTouchCancel(() => this.handleTouchCancel());
      }
    }
  }
  function firstTouch(event, preferChanged) {
    const primary = preferChanged ? event.changedTouches : event.touches;
    const fallback = preferChanged ? event.touches : event.changedTouches;
    const touch = primary?.[0] ?? fallback?.[0];
    return touch === void 0 ? null : { x: touch.clientX, y: touch.clientY };
  }
  const MAX_FRAME_DELTA = 1 / 20;
  function initMiniGame() {
    if (typeof wx === "undefined") {
      console.log("[Guiyuan] 非微信小游戏环境，跳过 Canvas 初始化");
      return;
    }
    const sysInfo = wx.getSystemInfoSync();
    const { windowWidth, windowHeight, pixelRatio } = sysInfo;
    let safeTop = sysInfo.safeArea ? sysInfo.safeArea.top : sysInfo.statusBarHeight || 20;
    try {
      const menu = wx.getMenuButtonBoundingClientRect?.();
      if (menu !== void 0 && Number.isFinite(menu.bottom) && menu.bottom > 0 && menu.bottom < windowHeight / 2)
        safeTop = Math.max(safeTop, menu.bottom + 8);
    } catch {
    }
    const safeBottom = sysInfo.safeArea ? Math.max(0, windowHeight - sysInfo.safeArea.bottom) : 10;
    const canvas = wx.createCanvas();
    canvas.width = windowWidth * pixelRatio;
    canvas.height = windowHeight * pixelRatio;
    const ctx = canvas.getContext("2d");
    ctx.scale(pixelRatio, pixelRatio);
    const stage = new Container();
    stage.hitArea = { x: 0, y: 0, width: windowWidth, height: windowHeight };
    const scene = new GameScene({
      width: windowWidth,
      height: windowHeight,
      safeTop,
      safeBottom
    });
    stage.onTap = () => scene.handleTap();
    stage.addChild(scene);
    loadWechatDualHdAtlases(wx, (player, atlas) => scene.characters.setHdAtlas(player, atlas));
    loadWechatBackgroundImage(wx, (bg) => scene.setBackgroundImage(bg));
    const input = new InputManager(stage);
    input.bindTouchEvents(wx);
    scene.start();
    let lastTimestamp = null;
    function loop(timestamp) {
      const now = typeof timestamp === "number" ? timestamp : Date.now();
      const dt = lastTimestamp === null ? 0 : Math.min(MAX_FRAME_DELTA, Math.max(0, (now - lastTimestamp) / 1e3));
      lastTimestamp = now;
      scene.update(dt);
      scene.render(ctx);
      if (typeof requestAnimationFrame !== "undefined") {
        requestAnimationFrame(loop);
      }
    }
    loop();
    console.log("[Guiyuan] 场景树对局初始化成功！");
  }
  initMiniGame();
  exports.initMiniGame = initMiniGame;
  Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
  return exports;
})({});
