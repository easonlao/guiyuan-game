import { describe, it, expect } from 'vitest';
import { ActionType, WuXing, Polarity, TIAN_GAN_LIST } from '../../src/core/types/domain.js';
import { createInitialGameState } from '../../src/core/logic/State.js';
import { gameStateWith } from '../../tools/BoardFixture.js';
import { ActionEvaluator, DEFAULT_STRATEGY_WEIGHTS } from '../../src/core/ai/ActionEvaluator.js';
import {
  balancedStrategy,
  rushGuiyuanStrategy,
  aggressiveStrategy,
} from '../../src/core/ai/Strategy.js';
import { HeadlessBenchmark } from '../../tools/HeadlessBenchmark.js';
import { checkGuardrailBand } from '../../tools/GuardrailBand.js';

describe('Ticket 03: 策略 AI 价值评估器对接与平衡性基线验收', () => {
  const evaluator = new ActionEvaluator();
  const jiaWoodYang = TIAN_GAN_LIST[0]; // 甲木 (阳)

  describe('1. ActionEvaluator 真实 scoreDelta 无缝注入与攻防平衡', () => {
    it('consumes true scoreDelta in evaluation breakdown', () => {
      const state = createInitialGameState();
      // P1 performs AUTO on WOOD (yang) -> 0 to 1 (light up: 100 points)
      const autoAction = {
        actionType: ActionType.AUTO,
        player: 'P1' as const,
        element: WuXing.WOOD,
        polarity: Polarity.YANG,
      };

      const score = evaluator.evaluate(state, jiaWoodYang, autoAction);
      expect(score.breakdown.scoreDeltaPoints).toBe(100);

      // P1 performs CONVERT on WOOD (yin) -> 50 action + 100 light up = 150 points
      const convertAction = {
        actionType: ActionType.CONVERT,
        player: 'P1' as const,
        element: WuXing.WOOD,
        polarity: Polarity.YIN,
      };
      const convertScore = evaluator.evaluate(state, jiaWoodYang, convertAction);
      expect(convertScore.breakdown.scoreDeltaPoints).toBe(150);
    });

    it('values an attack by the HP it actually takes off the opponent', () => {
      // 对手土·阳已点亮、阴侧为空：挡不住，破打中 1 下。
      const state = gameStateWith({ P2: { [WuXing.EARTH]: { yin: 0, yang: 1 } } });
      const atkAction = {
        actionType: ActionType.ATK,
        player: 'P1' as const,
        sourceElement: WuXing.WOOD,
        polarity: Polarity.YANG,
      };

      const score = evaluator.evaluate(state, jiaWoodYang, atkAction);
      expect(score.breakdown.hpScore).toBe(DEFAULT_STRATEGY_WEIGHTS.hpDamage);
      expect(score.breakdown.hpScore).toBeGreaterThan(0);

      // 对手土·阴为 1：被挡下，一滴血都没打进去。
      const blocked = gameStateWith({ P2: { [WuXing.EARTH]: { yin: 1, yang: 0 } } });
      const blockedScore = evaluator.evaluate(blocked, jiaWoodYang, atkAction);
      expect(blockedScore.breakdown.hpScore).toBe(0);
      // 被挡下的一下仍然削掉了对方阴侧，压制项不为 0。
      expect(blockedScore.breakdown.suppressionScore).toBeGreaterThan(0);
    });
  });

  describe('2. 各项预设策略行为倾向验证', () => {
    it('aggressive strategy prioritizes opponent disruption', () => {
      const dingFireYin = TIAN_GAN_LIST[3];

      const dilemmaState = gameStateWith({
        P1: {
          [WuXing.WOOD]: { yin: 1, yang: 1 },
          [WuXing.FIRE]: { yin: -1, yang: 0 },
        },
        P2: { [WuXing.EARTH]: { yin: 1, yang: 1 } },
      });

      const repairOption = {
        actionType: ActionType.AUTO,
        player: 'P1' as const,
        element: WuXing.FIRE,
        polarity: Polarity.YIN,
      };

      const attackOption = {
        actionType: ActionType.BURST_ATK,
        player: 'P1' as const,
        sourceElement: WuXing.WOOD,
        consumePolarity: Polarity.YANG,
        polarity: Polarity.YIN,
      };

      const choice = aggressiveStrategy(dilemmaState, dingFireYin, [repairOption, attackOption]);
      expect(choice.actionType).toBe(ActionType.BURST_ATK);
    });

    it('rushGuiyuan strategy prioritizes unity completion over suppression', () => {
      const testState = gameStateWith({
        P1: { [WuXing.WOOD]: { yin: 0, yang: 1 } },
        P2: { [WuXing.EARTH]: { yin: 1, yang: 1 } },
      });

      const convertAction = {
        actionType: ActionType.CONVERT,
        player: 'P1' as const,
        element: WuXing.WOOD,
        polarity: Polarity.YIN,
      };

      const atkAction = {
        actionType: ActionType.ATK,
        player: 'P1' as const,
        sourceElement: WuXing.WOOD,
        polarity: Polarity.YIN,
      };

      const choice = rushGuiyuanStrategy(testState, jiaWoodYang, [convertAction, atkAction]);
      expect(choice.actionType).toBe(ActionType.CONVERT);
    });
  });

  describe('3. live 启发式预设护栏基线推演验收', () => {
    it('satisfies the live heuristic-preset guardrails: GuiYuan and HP-win rates balanced, fair win rates, sane game length, low GC delta', () => {
      const benchmark = new HeadlessBenchmark();
      // Run 500 matches verification sample
      const metrics = benchmark.run({
        matches: 500,
        strategyP1: balancedStrategy,
        strategyP2: balancedStrategy,
      });

      // 护栏：与带比较的唯一实现是 `checkGuardrailBand`（`tools/GuardrailBand.ts`）。
      // 本测试只调用谓词、不与任何数字比较，因此没有可硬编码的副本。
      // 血量版护栏的四个指标是 归元率 / 先手胜率 / 平均回合数 / 堆内存增量；
      // 带的中心取启发式 AI 实测值（500 局平衡自对弈、baseSeed 默认 10000），
      // 依据见 GuardrailBand.ts 的头注释。失败时 `toEqual([])` 的 diff
      // 会列出每条违规的 bound / actual / boundValue。
      expect(
        checkGuardrailBand({
          guiYuanRate: metrics.guiYuanRate,
          p1WinRate: metrics.p1WinRate,
          avgRounds: metrics.avgRounds,
          heapUsedDeltaMB: metrics.heapUsedDeltaMB,
        }),
      ).toEqual([]);
    });
  });
});
