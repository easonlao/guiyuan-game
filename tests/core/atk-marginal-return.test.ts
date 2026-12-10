import { describe, it, expect } from 'vitest';
import {
  ActionType,
  BoardState,
  GameState,
  Polarity,
  WuXing,
} from '../../src/core/types/domain.js';
import { ActionResolver } from '../../src/core/logic/ActionResolver.js';
import {
  POINTS_CONFIG,
  ScoreCalculator,
  type PointsConfig,
} from '../../src/core/logic/ScoreCalculator.js';
import { BALANCED_WEIGHTS } from '../../src/core/ai/Strategy.js';
import { gameStateWith } from '../../tools/BoardFixture.js';
import { atkTempoGain, countActionsToGuiYuan } from '../../tools/Metrics.js';
import { measureAtkSequence, runAtkMarginalReturn } from '../../tools/AtkMarginalReturn.js';

/** 全零估值配置：用于证明盘面边际收益口径与估值分无关 */
const ZERO_POINTS_CONFIG: PointsConfig = {
  ACTION: {
    AUTO: 0,
    CONVERT: 0,
    TRANS: 0,
    ATK: 0,
    BURST: 0,
    BURST_ATK: 0,
  },
  STATE_CHANGE: {
    LIGHT_UP: 0,
    BLESSING: 0,
    BREAK_LIGHT: { yang: 0, yin: 0 },
    WEAKEN: 0,
  },
  GUI_YI_MILESTONE: 0,
};

const defaultResolver = new ActionResolver();
const zeroScoreResolver = new ActionResolver(new ScoreCalculator(ZERO_POINTS_CONFIG));

/**
 * 在受控盘面上执行一次【破】。
 * sourceElement 决定被克目标：木克土、土克水、水克火、火克金、金克木。
 */
function resolveAtk(
  state: GameState,
  sourceElement: WuXing,
  polarity: Polarity,
  resolver = defaultResolver,
) {
  return resolver.resolve(state, {
    actionType: ActionType.ATK,
    player: 'P1',
    sourceElement,
    polarity,
  });
}

function opponentBoard(state: GameState): BoardState {
  return state.players.P2.board;
}

describe('【破】盘面边际收益口径 (atkTempoGain)', () => {
  it('被阴侧挡下（阴 1 -> 0）：对手还差行动数 +1，不掉血', () => {
    // 对手水 (阴 1, 阳 0)：土克水，攻击落在阴侧。
    const state = gameStateWith({ P2: { [WuXing.WATER]: { yin: 1, yang: 0 } } });
    const before = opponentBoard(state);
    const result = resolveAtk(state, WuXing.EARTH, Polarity.YIN);

    expect(atkTempoGain(before, opponentBoard(result.nextState))).toBe(1);
    expect(countActionsToGuiYuan(opponentBoard(result.nextState))).toBe(
      countActionsToGuiYuan(before) + 1,
    );
    // 被挡下的一下不掉血。
    expect(result.damageDealt).toBe(0);
    expect(result.nextState.players.P2.hp).toBe(7);
  });

  it('阴侧为空时打中本体：对手掉 1 血，盘面不变、盘面边际收益为 0', () => {
    // 对手水 (阴 0, 阳 1)：阴侧已空，攻击打中本体。
    const state = gameStateWith({ P2: { [WuXing.WATER]: { yin: 0, yang: 1 } } });
    const before = opponentBoard(state);
    const result = resolveAtk(state, WuXing.EARTH, Polarity.YANG);

    expect(result.damageDealt).toBe(1);
    expect(result.nextState.players.P2.hp).toBe(6);
    expect(opponentBoard(result.nextState)).toEqual(before);
    expect(atkTempoGain(before, opponentBoard(result.nextState))).toBe(0);
  });

  it('加持 2 -> 点亮 1：被挡下，对手还差行动数不变（盘面收益为 0 的拐点）', () => {
    const state = gameStateWith({ P2: { [WuXing.WATER]: { yin: 2, yang: 0 } } });
    const before = opponentBoard(state);
    const result = resolveAtk(state, WuXing.EARTH, Polarity.YIN);

    expect(atkTempoGain(before, opponentBoard(result.nextState))).toBe(0);
    expect(result.damageDealt).toBe(0);
    // 阴侧被削掉 1 级。
    expect(opponentBoard(result.nextState)[WuXing.WATER].yin).toBe(1);
  });

  it('双侧都是 0：结算只看阴侧，直接打中扣 1 血（破不在候选里；强破仍能发动）', () => {
    const state = gameStateWith({
      P2: { [WuXing.WATER]: { yin: 0, yang: 0 } },
    });
    const before = opponentBoard(state);
    // 强制结算：这种局面下【破】本不在合法候选里；但结算只看阴侧，阴 = 0 直接扣血。
    const result = resolveAtk(state, WuXing.EARTH, Polarity.YIN);

    expect(opponentBoard(result.nextState)).toEqual(before);
    expect(result.damageDealt).toBe(1);
    expect(result.nextState.players.P2.hp).toBe(6);
    expect(atkTempoGain(before, opponentBoard(result.nextState))).toBe(0);
  });

  it('口径与估值分剥离：估值配置全零时盘面边际收益逐字节不变', () => {
    const state = gameStateWith({
      P2: {
        [WuXing.WATER]: { yin: 0, yang: 1 },
        [WuXing.WOOD]: { yin: 1, yang: 0 },
        [WuXing.FIRE]: { yin: 2, yang: 0 },
      },
    });
    const before = opponentBoard(state);

    const scored = resolveAtk(state, WuXing.EARTH, Polarity.YANG, defaultResolver);
    const stripped = resolveAtk(state, WuXing.EARTH, Polarity.YANG, zeroScoreResolver);

    // 估值分确实被改动（证明估值轴并非静默无效）……
    expect(stripped.scoreDelta).not.toBe(scored.scoreDelta);
    expect(stripped.scoreDelta).toBe(0);
    // ……但盘面变化、掉血与盘面边际收益完全一致。
    expect(opponentBoard(stripped.nextState)).toEqual(opponentBoard(scored.nextState));
    expect(stripped.damageDealt).toBe(scored.damageDealt);
    expect(atkTempoGain(before, opponentBoard(stripped.nextState))).toBe(
      atkTempoGain(before, opponentBoard(scored.nextState)),
    );
  });

  it('默认估值下的盘面边际收益与全零估值一致（口径不读取 POINTS_CONFIG）', () => {
    const state = gameStateWith({ P2: { [WuXing.WATER]: { yin: 1, yang: 0 } } });
    const before = opponentBoard(state);

    const scored = resolveAtk(state, WuXing.EARTH, Polarity.YIN, defaultResolver);
    const stripped = resolveAtk(state, WuXing.EARTH, Polarity.YIN, zeroScoreResolver);

    expect(POINTS_CONFIG.ACTION.ATK).toBeGreaterThan(0);
    expect(atkTempoGain(before, opponentBoard(scored.nextState))).toBe(
      atkTempoGain(before, opponentBoard(stripped.nextState)),
    );
  });
});

describe('【破】连续序列的不变量（不是复述报告数字）', () => {
  it('打中本体时按生产平衡策略计入掉血价值，削阴收益保持不变', () => {
    const sequence = measureAtkSequence({
      [WuXing.WATER]: { yin: 0, yang: 1 },
    });

    expect(BALANCED_WEIGHTS.hpDamage).toBe(380);
    expect(sequence.steps).toHaveLength(7);
    for (const step of sequence.steps) {
      expect(step.gain).toBe(0);
      expect(step.damageDealt).toBe(1);
      expect(step.hpGain).toBe(BALANCED_WEIGHTS.hpDamage);
      expect(step.combinedGain).toBe(BALANCED_WEIGHTS.hpDamage);
    }
    expect(sequence.totalGain).toBe(0);
    expect(sequence.totalHpGain).toBe(7 * BALANCED_WEIGHTS.hpDamage);
    expect(sequence.totalCombinedGain).toBe(7 * BALANCED_WEIGHTS.hpDamage);
  });

  it('削阴与掉血分开计量，合计同时包含两种收益', () => {
    const sequence = measureAtkSequence({
      [WuXing.WATER]: { yin: 2, yang: 1 },
    });

    expect(sequence.steps.map((step) => step.gain)).toEqual([
      0,
      1,
      ...Array.from({ length: 7 }, () => 0),
    ]);
    expect(sequence.steps.map((step) => step.hpGain)).toEqual([
      0,
      0,
      ...Array.from({ length: 7 }, () => BALANCED_WEIGHTS.hpDamage),
    ]);
    expect(sequence.steps.map((step) => step.combinedGain)).toEqual([
      0,
      1,
      ...Array.from({ length: 7 }, () => BALANCED_WEIGHTS.hpDamage),
    ]);
    expect(sequence.totalCombinedGain).toBe(sequence.totalGain + sequence.totalHpGain);
  });

  it('双侧全空的盘面没有可打的目标：0 次命中且封顶', () => {
    const sequence = measureAtkSequence({
      [WuXing.WOOD]: { yin: 0, yang: 0 },
      [WuXing.FIRE]: { yin: 0, yang: 0 },
      [WuXing.EARTH]: { yin: 0, yang: 0 },
      [WuXing.METAL]: { yin: 0, yang: 0 },
      [WuXing.WATER]: { yin: 0, yang: 0 },
    });

    expect(sequence.steps).toHaveLength(0);
    expect(sequence.isCapped).toBe(true);
    expect(sequence.isGameOver).toBe(false);
    expect(sequence.totalGain).toBe(0);
    expect(sequence.damageDealt).toBe(0);
  });

  it('每次命中只产生 0 或 +1 的盘面收益，且累计收益等于终点减起点', () => {
    const report = runAtkMarginalReturn();
    for (const phase of report.phases) {
      const seq = phase.sequence;
      let running = 0;
      for (const step of seq.steps) {
        expect([0, 1]).toContain(step.gain);
        running += step.gain;
        expect(step.cumulativeGain).toBe(running);
      }
      expect(seq.totalGain).toBe(running);
      expect(seq.finalActionsToGuiYuan).toBe(seq.initialActionsToGuiYuan + seq.totalGain);
    }
  });

  it('对同一目标连续破：先磨阴侧（盘面 +1、不掉血），阴侧空了才打中（盘面不变、掉血）', () => {
    // 只有水节点 (阴 2, 阳 1) 可被打，其余 4 节点全空；土克水。
    const sequence = measureAtkSequence({
      ...Object.fromEntries(
        [WuXing.WOOD, WuXing.FIRE, WuXing.EARTH, WuXing.METAL].map((el) => [
          el,
          { yin: 0, yang: 0 },
        ]),
      ),
      [WuXing.WATER]: { yin: 2, yang: 1 },
    } as const);

    // 前两下落在阴侧（阴 2 → 1 → 0），之后每一下都打中本体。
    expect(sequence.steps.map((step) => step.polarity)).toEqual([
      Polarity.YIN,
      Polarity.YIN,
      ...Array.from({ length: 7 }, () => Polarity.YANG),
    ]);
    // 盘面收益只有「阴 1 → 0」那一下记 +1；阴 2 → 1 不改变未点亮侧数，打中本体盘面不变。
    expect(sequence.steps.map((step) => step.gain)).toEqual([
      0,
      1,
      ...Array.from({ length: 7 }, () => 0),
    ]);
    expect(sequence.steps.slice(0, 2).map((step) => step.levelBefore)).toEqual([2, 1]);
    // 被挡的 2 下不掉血；之后 7 下全部打中，对手 7 血归零、对局结束。
    expect(sequence.damageDealt).toBe(7);
    expect(sequence.isGameOver).toBe(true);
    expect(sequence.isCapped).toBe(false);
  });

  it('阴侧打空后继续破：每一下掉 1 血，直到对手血量归零、序列以对局结束而终止', () => {
    // 对手水 (阴 0, 阳 1)：每一下都打中。后手 7 血，7 下后血量归零。
    const sequence = measureAtkSequence({
      ...Object.fromEntries(
        [WuXing.WOOD, WuXing.FIRE, WuXing.EARTH, WuXing.METAL].map((el) => [
          el,
          { yin: 0, yang: 0 },
        ]),
      ),
      [WuXing.WATER]: { yin: 0, yang: 1 },
    } as const);

    expect(sequence.steps).toHaveLength(7);
    expect(sequence.isGameOver).toBe(true);
    expect(sequence.isCapped).toBe(false);
    expect(sequence.damageDealt).toBe(7);
    expect(sequence.totalGain).toBe(0);
  });
});
