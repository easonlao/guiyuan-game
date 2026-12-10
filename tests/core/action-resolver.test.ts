import { describe, it, expect } from 'vitest';
import { ActionType, WuXing, Polarity, type BoardState } from '../../src/core/types/index.js';
import { createInitialGameState } from '../../src/core/logic/State.js';
import { ActionResolver } from '../../src/core/logic/ActionResolver.js';
import { gameStateWith } from '../../tools/BoardFixture.js';

describe('ActionResolver (Pure Immutable Calculations)', () => {
  const resolver = new ActionResolver();

  it('AUTO (吸纳): should increase node level from 0 to 1', () => {
    const initialState = createInitialGameState();
    const result = resolver.resolve(initialState, {
      actionType: ActionType.AUTO,
      player: 'P1',
      element: WuXing.WOOD,
      polarity: Polarity.YANG,
    });

    expect(result.success).toBe(true);
    expect(result.nextState.players.P1.board[WuXing.WOOD].yang).toBe(1);
    // 吸纳不改变血量
    expect(result.nextState.players.P1.hp).toBe(6);
    expect(result.nextState.currentPlayer).toBe('P2');
    expect(result.nextState.round).toBe(1);
    // Verify immutability of previous state
    expect(initialState.players.P1.board[WuXing.WOOD].yang).toBe(0);
    // Verify structural sharing: unmodified nodes share reference
    expect(result.nextState.players.P1.board[WuXing.FIRE]).toBe(
      initialState.players.P1.board[WuXing.FIRE],
    );
    expect(result.nextState.players.P2.board).toBe(initialState.players.P2.board);
  });

  it('CONVERT (调息): should transfer energy to opposite polarity', () => {
    const initialState = createInitialGameState();
    const result = resolver.resolve(initialState, {
      actionType: ActionType.CONVERT,
      player: 'P1',
      element: WuXing.WOOD,
      polarity: Polarity.YIN,
    });

    expect(result.success).toBe(true);
    expect(result.nextState.players.P1.board[WuXing.WOOD].yin).toBe(1);
    expect(result.nextState.players.P1.board[WuXing.WOOD].yang).toBe(0);
  });

  it('TRANS (化): should strengthen generating element (WOOD -> FIRE)', () => {
    const initialState = createInitialGameState();
    const result = resolver.resolve(initialState, {
      actionType: ActionType.TRANS,
      player: 'P1',
      sourceElement: WuXing.WOOD,
      polarity: Polarity.YANG,
    });

    expect(result.success).toBe(true);
    expect(result.nextState.players.P1.board[WuXing.FIRE].yang).toBe(1);
  });

  it('ATK (破): strikes the opponent overcoming element (WOOD -> EARTH) and deals 1 damage when unshielded', () => {
    // 对手土·阳已点亮、阴侧为空：挡不住，打中本体
    const initialState = gameStateWith({ P2: { [WuXing.EARTH]: { yin: 0, yang: 1 } } });
    const result = resolver.resolve(initialState, {
      actionType: ActionType.ATK,
      player: 'P1',
      sourceElement: WuXing.WOOD,
      polarity: Polarity.YANG,
    });

    expect(result.success).toBe(true);
    expect(result.damageDealt).toBe(1);
    // 后手初始 7 血，打中掉 1 血；盘面不变
    expect(result.nextState.players.P2.hp).toBe(6);
    expect(result.nextState.players.P2.board[WuXing.EARTH]).toEqual({ yin: 0, yang: 1 });
  });

  it('ATK (破): is blocked when the opponent yin side is lit, shaving 1 level without dealing damage', () => {
    // 对手土·阴为 1：被挡下，阴侧 -1，不掉血
    const initialState = gameStateWith({ P2: { [WuXing.EARTH]: { yin: 1, yang: 0 } } });
    const result = resolver.resolve(initialState, {
      actionType: ActionType.ATK,
      player: 'P1',
      sourceElement: WuXing.WOOD,
      polarity: Polarity.YANG,
    });

    expect(result.success).toBe(true);
    expect(result.damageDealt).toBe(0);
    expect(result.nextState.players.P2.hp).toBe(7);
    expect(result.nextState.players.P2.board[WuXing.EARTH]).toEqual({ yin: 0, yang: 0 });
  });

  it('ATK (破): strikes the body when both sides are 0, dealing 1 damage (yin is the only defense)', () => {
    // 这种局面下「破」不在合法候选里；但结算只看阴侧：阴 = 0 直接打中扣血，阳侧不参与
    const initialState = createInitialGameState();
    const result = resolver.resolve(initialState, {
      actionType: ActionType.ATK,
      player: 'P1',
      sourceElement: WuXing.WOOD,
      polarity: Polarity.YANG,
    });

    expect(result.success).toBe(true);
    expect(result.damageDealt).toBe(1);
    expect(result.nextState.players.P2.hp).toBe(6);
    expect(result.nextState.players.P2.board[WuXing.EARTH]).toEqual({ yin: 0, yang: 0 });
  });

  it('BURST (强化): should require GuiYi, consume 1 level, and grant extra turn', () => {
    const initialState = createInitialGameState();
    // Prepare P1 WOOD with GuiYi (yin: 1, yang: 1)
    const prepResult = resolver.resolve(initialState, {
      actionType: ActionType.AUTO,
      player: 'P1',
      element: WuXing.WOOD,
      polarity: Polarity.YIN,
    });
    const stateWithYin = {
      ...prepResult.nextState,
      currentPlayer: 'P1' as const,
      players: {
        ...prepResult.nextState.players,
        P1: {
          ...prepResult.nextState.players.P1,
          board: {
            ...prepResult.nextState.players.P1.board,
            [WuXing.WOOD]: { yin: 1 as const, yang: 1 as const },
          },
        },
      },
    };

    const burstResult = resolver.resolve(stateWithYin, {
      actionType: ActionType.BURST,
      player: 'P1',
      sourceElement: WuXing.WOOD,
      consumePolarity: Polarity.YIN,
    });

    expect(burstResult.success).toBe(true);
    expect(burstResult.extraTurn).toBe(true);
    // WOOD yin was consumed from 1 to 0
    expect(burstResult.nextState.players.P1.board[WuXing.WOOD].yin).toBe(0);
    // FIRE was buffed twice, yin-first: (0, 0) -> (2, 0)
    expect(burstResult.nextState.players.P1.board[WuXing.FIRE]).toEqual({ yin: 2, yang: 0 });
    // Extra turn keeps current player as P1 without advancing round
    expect(burstResult.nextState.currentPlayer).toBe('P1');
  });

  it('Victory by 五行归元 (GuiYuan) should end game immediately', () => {
    let state = createInitialGameState();
    // Pre-light 4 elements
    const almostWinBoard = {
      [WuXing.WOOD]: { yin: 1, yang: 1 },
      [WuXing.FIRE]: { yin: 1, yang: 1 },
      [WuXing.EARTH]: { yin: 1, yang: 1 },
      [WuXing.METAL]: { yin: 1, yang: 1 },
      [WuXing.WATER]: { yin: 1, yang: 0 },
    } as const;

    state = {
      ...state,
      players: {
        ...state.players,
        P1: { ...state.players.P1, board: almostWinBoard },
      },
    };

    const finalResult = resolver.resolve(state, {
      actionType: ActionType.AUTO,
      player: 'P1',
      element: WuXing.WATER,
      polarity: Polarity.YANG,
    });

    expect(finalResult.success).toBe(true);
    expect(finalResult.nextState.isGameOver).toBe(true);
    expect(finalResult.nextState.winner).toBe('P1');
    expect(finalResult.nextState.endReason).toBe('GUI_YUAN');
  });

  it('Victory by 五行归元 (GuiYuan) for P2 ends the game without granting an extra turn', () => {
    const base = createInitialGameState();
    // P2 差 1 侧归元；本大回合已然闭合，归元即终局，不授予额外行动。
    const almostWinBoard = {
      [WuXing.WOOD]: { yin: 1, yang: 1 },
      [WuXing.FIRE]: { yin: 1, yang: 1 },
      [WuXing.EARTH]: { yin: 1, yang: 1 },
      [WuXing.METAL]: { yin: 1, yang: 1 },
      [WuXing.WATER]: { yin: 1, yang: 0 },
    } as const;

    const state = {
      ...base,
      currentPlayer: 'P2' as const,
      players: {
        ...base.players,
        P2: { ...base.players.P2, board: almostWinBoard },
      },
    };

    const result = resolver.resolve(state, {
      actionType: ActionType.AUTO,
      player: 'P2',
      element: WuXing.WATER,
      polarity: Polarity.YANG,
    });

    expect(result.success).toBe(true);
    expect(result.nextState.isGameOver).toBe(true);
    expect(result.nextState.winner).toBe('P2');
    expect(result.nextState.endReason).toBe('GUI_YUAN');
    // 终局即大回合闭合：extraTurn 必须为 false（HeadlessMatch/ActionEvaluator 会读该字段）
    expect(result.extraTurn).toBe(false);
  });

  it('DISSIPATE (亢极散气): should reduce KangJi side from 2 to 1 and hand over turn', () => {
    let state = createInitialGameState();
    state = {
      ...state,
      players: {
        ...state.players,
        P1: {
          ...state.players.P1,
          board: {
            ...state.players.P1.board,
            [WuXing.WOOD]: { yin: 2, yang: 2 },
          },
        },
      },
    };

    const result = resolver.resolve(state, {
      actionType: ActionType.DISSIPATE,
      player: 'P1',
      element: WuXing.WOOD,
      polarity: Polarity.YANG,
    });

    expect(result.success).toBe(true);
    expect(result.extraTurn).toBe(false);
    // 散气不改变血量
    expect(result.nextState.players.P1.hp).toBe(6);
    expect(result.nextState.players.P1.board[WuXing.WOOD].yang).toBe(1);
    expect(result.nextState.players.P1.board[WuXing.WOOD].yin).toBe(2);
    expect(result.nextState.currentPlayer).toBe('P2');
    expect(result.nextState.round).toBe(1);
  });

  describe('Ticket 01: CONVERT Gate Defensive Check & PASS Resolution', () => {
    it('defensively rejects CONVERT if target polarity level is already LIT (1)', () => {
      let state = createInitialGameState();
      state = {
        ...state,
        players: {
          ...state.players,
          P1: {
            ...state.players.P1,
            board: {
              ...state.players.P1.board,
              [WuXing.WOOD]: { yin: 1, yang: 1 },
            },
          },
        },
      };

      const result = resolver.resolve(state, {
        actionType: ActionType.CONVERT,
        player: 'P1',
        element: WuXing.WOOD,
        polarity: Polarity.YIN,
      });

      expect(result.success).toBe(false);
      expect(result.scoreDelta).toBe(0);
      expect(result.message).toContain('严禁调息');
      expect(result.nextState.players.P1.board[WuXing.WOOD].yin).toBe(1);
    });

    it('defensively rejects CONVERT if target polarity level is already BLESSED (2)', () => {
      let state = createInitialGameState();
      state = {
        ...state,
        players: {
          ...state.players,
          P1: {
            ...state.players.P1,
            board: {
              ...state.players.P1.board,
              [WuXing.WOOD]: { yin: 2, yang: 1 },
            },
          },
        },
      };

      const result = resolver.resolve(state, {
        actionType: ActionType.CONVERT,
        player: 'P1',
        element: WuXing.WOOD,
        polarity: Polarity.YIN,
      });

      expect(result.success).toBe(false);
      expect(result.scoreDelta).toBe(0);
      expect(result.message).toContain('严禁调息');
      expect(result.nextState.players.P1.board[WuXing.WOOD].yin).toBe(2);
    });

    it('resolves PASS with success true, unchanged boards and HP, and hands over turn', () => {
      let state = createInitialGameState();
      state = {
        ...state,
        players: {
          ...state.players,
          P1: {
            ...state.players.P1,
            board: {
              ...state.players.P1.board,
              [WuXing.WOOD]: { yin: 1, yang: 1 },
            },
          },
        },
      };

      const result = resolver.resolve(state, {
        actionType: ActionType.PASS,
        player: 'P1',
        element: WuXing.WOOD,
        polarity: Polarity.YANG,
      });

      expect(result.success).toBe(true);
      expect(result.extraTurn).toBe(false);
      expect(result.nextState.players.P1.hp).toBe(6);
      expect(result.nextState.players.P1.board[WuXing.WOOD]).toEqual({ yin: 1, yang: 1 });
      expect(result.nextState.currentPlayer).toBe('P2');
      expect(result.nextState.round).toBe(1);
    });
  });

  describe('Ticket 04: 终局、封顶与失败路径的真实行为', () => {
    it('rejects every action once the game is already over, without mutating state', () => {
      const gameOverState = {
        ...createInitialGameState(),
        isGameOver: true,
        winner: 'P1' as const,
        endReason: 'GUI_YUAN' as const,
      };

      const result = resolver.resolve(gameOverState, {
        actionType: ActionType.AUTO,
        player: 'P1',
        element: WuXing.WOOD,
        polarity: Polarity.YANG,
      });

      expect(result.success).toBe(false);
      expect(result.nextState).toBe(gameOverState);
      expect(result.extraTurn).toBe(false);
      expect(result.scoreDelta).toBe(0);
    });

    it('CONVERT gate: rejects a target side that is already lit, without granting an extra turn', () => {
      const base = createInitialGameState();
      const state = {
        ...base,
        players: {
          ...base.players,
          P1: {
            ...base.players.P1,
            board: {
              ...base.players.P1.board,
              [WuXing.WOOD]: { yin: 1 as const, yang: 1 as const },
            },
          },
        },
      };

      const result = resolver.resolve(state, {
        actionType: ActionType.CONVERT,
        player: 'P1',
        element: WuXing.WOOD,
        polarity: Polarity.YIN,
      });

      expect(result.success).toBe(false);
      expect(result.extraTurn).toBe(false);
      expect(result.nextState).toBe(state);
    });

    it('AUTO on an already-blessed node (level 2) still succeeds but does not raise the level', () => {
      const base = createInitialGameState();
      const state = {
        ...base,
        players: {
          ...base.players,
          P1: {
            ...base.players.P1,
            board: {
              ...base.players.P1.board,
              [WuXing.WOOD]: { yin: 0 as const, yang: 2 as const },
            },
          },
        },
      };

      const result = resolver.resolve(state, {
        actionType: ActionType.AUTO,
        player: 'P1',
        element: WuXing.WOOD,
        polarity: Polarity.YANG,
      });

      expect(result.success).toBe(true);
      expect(result.nextState.players.P1.board[WuXing.WOOD].yang).toBe(2);
    });

    it('BURST consumes the requested YANG side of the source node', () => {
      const base = createInitialGameState();
      const state = {
        ...base,
        players: {
          ...base.players,
          P1: {
            ...base.players.P1,
            board: {
              ...base.players.P1.board,
              [WuXing.WOOD]: { yin: 1 as const, yang: 1 as const },
            },
          },
        },
      };

      const result = resolver.resolve(state, {
        actionType: ActionType.BURST,
        player: 'P1',
        sourceElement: WuXing.WOOD,
        consumePolarity: Polarity.YANG,
      });

      expect(result.success).toBe(true);
      expect(result.nextState.players.P1.board[WuXing.WOOD].yang).toBe(0);
      expect(result.nextState.players.P1.board[WuXing.WOOD].yin).toBe(1);
    });

    it('BURST rejects a source node that is not yet GuiYi', () => {
      const base = createInitialGameState();
      const state = {
        ...base,
        players: {
          ...base.players,
          P1: {
            ...base.players.P1,
            board: {
              ...base.players.P1.board,
              [WuXing.WOOD]: { yin: 1 as const, yang: 0 as const },
            },
          },
        },
      };

      const result = resolver.resolve(state, {
        actionType: ActionType.BURST,
        player: 'P1',
        sourceElement: WuXing.WOOD,
        consumePolarity: Polarity.YIN,
      });

      expect(result.success).toBe(false);
      expect(result.extraTurn).toBe(false);
      expect(result.nextState).toBe(state);
    });

    it('BURST_ATK rejects a source node that is not yet GuiYi', () => {
      const base = createInitialGameState();
      const state = {
        ...base,
        players: {
          ...base.players,
          P1: {
            ...base.players.P1,
            board: {
              ...base.players.P1.board,
              [WuXing.WOOD]: { yin: 1 as const, yang: 0 as const },
            },
          },
        },
      };

      const result = resolver.resolve(state, {
        actionType: ActionType.BURST_ATK,
        player: 'P1',
        sourceElement: WuXing.WOOD,
        consumePolarity: Polarity.YANG,
        polarity: Polarity.YANG,
      });

      expect(result.success).toBe(false);
      expect(result.extraTurn).toBe(false);
      expect(result.nextState).toBe(state);
    });

    it('BURST_ATK consumes the requested YIN side of the source node', () => {
      const base = createInitialGameState();
      const state = {
        ...base,
        players: {
          ...base.players,
          P1: {
            ...base.players.P1,
            board: {
              ...base.players.P1.board,
              [WuXing.WOOD]: { yin: 1 as const, yang: 1 as const },
            },
          },
        },
      };

      const result = resolver.resolve(state, {
        actionType: ActionType.BURST_ATK,
        player: 'P1',
        sourceElement: WuXing.WOOD,
        consumePolarity: Polarity.YIN,
        polarity: Polarity.YANG,
      });

      expect(result.success).toBe(true);
      expect(result.nextState.players.P1.board[WuXing.WOOD].yin).toBe(0);
      expect(result.nextState.players.P1.board[WuXing.WOOD].yang).toBe(1);
    });

    describe('ROUND_LIMIT: 打满兜底回合仍未分出胜负时的结算', () => {
      /** 第 2 大回合、轮到后手行动；给定双方血量与后手盘面 */
      function stateAtLimit(p1Hp: number, p2Hp: number, p2Board?: Partial<BoardState>) {
        const base = createInitialGameState(2);
        return {
          ...base,
          round: 2,
          currentPlayer: 'P2' as const,
          players: {
            P1: { ...base.players.P1, hp: p1Hp },
            P2: { ...base.players.P2, hp: p2Hp, board: { ...base.players.P2.board, ...p2Board } },
          },
        };
      }

      function pass(state: ReturnType<typeof stateAtLimit>) {
        return resolver.resolve(state, { actionType: ActionType.PASS, player: 'P2' });
      }

      it('compares remaining HP first: the side with more HP wins', () => {
        const result = pass(stateAtLimit(5, 2));

        expect(result.success).toBe(true);
        expect(result.nextState.isGameOver).toBe(true);
        expect(result.nextState.endReason).toBe('ROUND_LIMIT');
        expect(result.nextState.winner).toBe('P1');
      });

      it('falls back to unlighted sides when HP is equal: fewer unlighted sides wins', () => {
        // 双方都是 3 血；后手盘面点亮了 1 侧（未点亮 9 侧），先手是空盘（未点亮 10 侧）
        const result = pass(stateAtLimit(3, 3, { [WuXing.WOOD]: { yin: 1, yang: 0 } }));

        expect(result.nextState.endReason).toBe('ROUND_LIMIT');
        expect(result.nextState.winner).toBe('P2');
      });

      it('declares a draw when HP and unlighted sides are both equal', () => {
        const result = pass(stateAtLimit(4, 4));

        expect(result.nextState.endReason).toBe('ROUND_LIMIT');
        expect(result.nextState.winner).toBe('DRAW');
      });

      it('does not end the game before the fallback round', () => {
        // 同样 3 血对 5 血，但才第 1 大回合：平时无回合上限，对局继续
        const base = createInitialGameState(2);
        const state = {
          ...base,
          round: 1,
          currentPlayer: 'P2' as const,
          players: {
            P1: { ...base.players.P1, hp: 3 },
            P2: { ...base.players.P2, hp: 5 },
          },
        };
        const result = pass(state);

        expect(result.nextState.isGameOver).toBe(false);
        expect(result.nextState.endReason).toBeNull();
      });
    });
  });
});
