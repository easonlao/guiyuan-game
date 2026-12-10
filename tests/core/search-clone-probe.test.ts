import { describe, expect, it } from 'vitest';
import {
  ActionType,
  TIAN_GAN_LIST,
  WuXing,
  type ActionPayload,
  type GameState,
} from '../../src/core/types/domain.js';
import { getAvailableActions } from '../../src/core/logic/ActionCandidates.js';
import { ActionResolver } from '../../src/core/logic/ActionResolver.js';
import { createInitialGameState } from '../../src/core/logic/State.js';
import { createPRNG, drawTianGan } from '../../src/core/utils/prng.js';
import { gameStateWith } from '../../tools/BoardFixture.js';

function cloneSearchState(state: GameState): GameState {
  return structuredClone(state);
}

function resolveFromClone(
  source: GameState,
  tianGan: GameState['currentTianGan'],
  action: ActionPayload,
): ReturnType<ActionResolver['resolve']> {
  const cloned = cloneSearchState(source);
  return new ActionResolver().resolve({ ...cloned, currentTianGan: tianGan }, action);
}

describe('搜索状态克隆可行性探针', () => {
  it('结构化深拷贝切断可变引用，并保留全部状态数据', () => {
    const fixture = gameStateWith({
      round: 12,
      currentPlayer: 'P2',
      P1: { [WuXing.WOOD]: { yin: 1, yang: 2 } },
      P2: { [WuXing.EARTH]: { yin: 1, yang: 0 } },
      hp: { P1: 4, P2: 5 },
      lockedGuiYuan: { P1: true, P2: false },
    });
    const original: GameState = { ...fixture, currentTianGan: TIAN_GAN_LIST[0] };
    const cloned = cloneSearchState(original);

    expect(cloned).toEqual(original);
    expect(cloned).not.toBe(original);
    expect(cloned.players).not.toBe(original.players);
    expect(cloned.players.P1).not.toBe(original.players.P1);
    expect(cloned.players.P1.board).not.toBe(original.players.P1.board);
    expect(cloned.players.P1.board[WuXing.WOOD]).not.toBe(original.players.P1.board[WuXing.WOOD]);
    expect(cloned.players.P1.board[WuXing.WOOD]).toEqual({ yin: 1, yang: 2 });
    expect(cloned.lockedGuiYuan).not.toBe(original.lockedGuiYuan);
    expect(cloned.currentTianGan).toEqual(original.currentTianGan);
  });

  it('中局多个候选均可在独立克隆上执行，原状态逐字节不变', () => {
    const original = gameStateWith({
      P1: { [WuXing.WOOD]: { yin: 1, yang: 1 } },
      P2: { [WuXing.EARTH]: { yin: 1, yang: 1 } },
    });
    const tianGan = TIAN_GAN_LIST[0];
    const originalSnapshot = structuredClone(original);
    const candidates = getAvailableActions(original, tianGan);
    expect(candidates.length).toBeGreaterThan(1);
    expect(candidates.map((action) => action.actionType)).toContain(ActionType.BURST);

    for (const action of candidates) {
      const direct = new ActionResolver().resolve({ ...original, currentTianGan: tianGan }, action);
      const cloned = resolveFromClone(original, tianGan, action);
      expect(direct.success).toBe(true);
      expect(JSON.stringify(cloned)).toBe(JSON.stringify(direct));
    }

    expect(JSON.stringify(original)).toBe(JSON.stringify(originalSnapshot));
  });

  it('PRNG 与 GameState 分开记录和恢复，随机天干序列可复现且分支不消耗母序列', () => {
    const prng = createPRNG(20261210);
    drawTianGan(prng);
    drawTianGan(prng);
    const state = createInitialGameState();
    const checkpoint = prng.getState();
    const clonedState = cloneSearchState(state);

    const replay = (): GameState['currentTianGan'][] => {
      const branchPrng = createPRNG(checkpoint);
      return Array.from({ length: 12 }, () => drawTianGan(branchPrng));
    };
    const first = replay();
    const second = replay();

    expect(second).toEqual(first);
    expect(prng.getState()).toBe(checkpoint);
    expect(createPRNG(checkpoint).getState() >>> 0).toBe(checkpoint >>> 0);
    expect(clonedState).toEqual(state);
  });

  it('克隆同一状态和随机检查点，两次克隆-抽干-执行结果逐字节一致', () => {
    let prng = createPRNG(20261210);
    const state = gameStateWith({
      P1: { [WuXing.WOOD]: { yin: 1, yang: 1 } },
      P2: { [WuXing.EARTH]: { yin: 1, yang: 1 } },
    });
    let checkpoint = prng.getState();
    let tianGan = drawTianGan(prng);
    while (
      !getAvailableActions(state, tianGan).some((action) => action.actionType === ActionType.BURST)
    ) {
      // 寻找能覆盖强化连动的真实 PRNG 检查点，而非手拼动作绕过候选生成。
      checkpoint = prng.getState();
      tianGan = drawTianGan(prng);
    }
    const originalSnapshot = structuredClone(state);
    expect(
      getAvailableActions(state, drawTianGan(createPRNG(checkpoint))).some(
        (candidate) => candidate.actionType === ActionType.BURST,
      ),
    ).toBe(true);

    const runClone = (): { result: ReturnType<ActionResolver['resolve']>; randomState: number } => {
      const cloned = cloneSearchState(state);
      const clonedPrng = createPRNG(checkpoint);
      const tianGan = drawTianGan(clonedPrng);
      const candidates = getAvailableActions(cloned, tianGan);
      const action = candidates.find((candidate) => candidate.actionType === ActionType.BURST)!;
      const result = new ActionResolver().resolve({ ...cloned, currentTianGan: tianGan }, action);
      return { result, randomState: clonedPrng.getState() };
    };

    const first = runClone();
    const second = runClone();
    expect(JSON.stringify(second)).toBe(JSON.stringify(first));
    expect(state).toEqual(originalSnapshot);
    expect(first.result.nextState.currentPlayer).toBe('P1');
    expect(first.result.extraTurn).toBe(true);
    expect(first.result.nextState.currentTianGan).not.toBeNull();
  });

  it('不克隆也可从同一中局状态执行所有候选，分支间不串状态', () => {
    const original = gameStateWith({
      P1: { [WuXing.WOOD]: { yin: 1, yang: 1 } },
      P2: { [WuXing.EARTH]: { yin: 1, yang: 1 } },
    });
    const tianGan = TIAN_GAN_LIST[0];
    const originalSnapshot = structuredClone(original);
    const candidates = getAvailableActions(original, tianGan);
    const resolver = new ActionResolver();
    const results = candidates.map((action) =>
      resolver.resolve({ ...original, currentTianGan: tianGan }, action),
    );

    expect(results.every((result) => result.success)).toBe(true);
    expect(JSON.stringify(original)).toBe(JSON.stringify(originalSnapshot));
    for (const [index, result] of results.entries()) {
      const cloned = resolveFromClone(original, tianGan, candidates[index]);
      expect(JSON.stringify(cloned)).toBe(JSON.stringify(result));
    }
  });

  it('负对照：探针的污染源断言会在人为原地修改时判红', () => {
    const original: { players: { P2: { hp: number } } } = createInitialGameState();
    const originalSnapshot = structuredClone(original);

    // 仅负对照原地写状态；生产 ActionResolver 不这样做。
    original.players.P2.hp -= 1;

    expect(JSON.stringify(original)).not.toBe(JSON.stringify(originalSnapshot));
  });
});
