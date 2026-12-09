import { describe, it, expect } from 'vitest';
import {
  ActionPayload,
  ActionType,
  GENERATION_CYCLE,
  OVERCOMING_CYCLE,
  Polarity,
  WuXing,
} from '../../src/core/types/domain.js';
import {
  formatActionButton,
  getActionTargetElement,
} from '../../src/minigame/action-button-formatter.js';
import { WUXING_PALETTE } from '../../src/minigame/pixel-art.js';

describe('Minigame Action Button Presentation Logic', () => {
  describe('a) AUTO action presentation', () => {
    it('formats AUTO action as concise 吸纳 · 木阳 without verbose subLabel', () => {
      const act: ActionPayload = {
        actionType: ActionType.AUTO,
        player: 'P1',
        element: WuXing.WOOD,
        polarity: Polarity.YANG,
      };
      const formatted = formatActionButton(act);
      expect(formatted.label).toBe('吸纳 · 木阳');
      expect(formatted.subLabel).toBe('');
      expect(formatted.isBurst).toBe(false);
    });
  });

  describe('b) BURST action across all 5 elements', () => {
    const allElements: WuXing[] = [
      WuXing.WOOD,
      WuXing.FIRE,
      WuXing.EARTH,
      WuXing.METAL,
      WuXing.WATER,
    ];

    allElements.forEach((src) => {
      it(`formats BURST correctly for source element ${src}`, () => {
        const target = GENERATION_CYCLE[src];
        const srcName = WUXING_PALETTE[src].name;
        const targetName = WUXING_PALETTE[target].name;

        const act: ActionPayload = {
          actionType: ActionType.BURST,
          player: 'P1',
          sourceElement: src,
          consumePolarity: Polarity.YIN,
          polarity: Polarity.YANG,
        };

        const formatted = formatActionButton(act);
        expect(formatted.label).toBe(`强化 · ${srcName}→${targetName}`);
        expect(formatted.subLabel).toBe('');
        expect(formatted.isBurst).toBe(true);
      });
    });
  });

  describe('c) BURST_ATK action across all 5 elements', () => {
    const allElements: WuXing[] = [
      WuXing.WOOD,
      WuXing.FIRE,
      WuXing.EARTH,
      WuXing.METAL,
      WuXing.WATER,
    ];

    allElements.forEach((src) => {
      it(`formats BURST_ATK correctly for source element ${src}`, () => {
        const target = OVERCOMING_CYCLE[src];
        const targetName = WUXING_PALETTE[target].name;

        const act: ActionPayload = {
          actionType: ActionType.BURST_ATK,
          player: 'P1',
          sourceElement: src,
          consumePolarity: Polarity.YANG,
          polarity: Polarity.YIN,
        };

        const formatted = formatActionButton(act);
        expect(formatted.label).toBe(`强破 · 攻${targetName}`);
        expect(formatted.subLabel).toBe('');
        expect(formatted.isBurst).toBe(true);
      });
    });
  });

  describe('d) TRANS and ATK presentation targets', () => {
    it('formats TRANS using concise generation target label', () => {
      const act: ActionPayload = {
        actionType: ActionType.TRANS,
        player: 'P1',
        sourceElement: WuXing.WOOD,
        polarity: Polarity.YIN,
      };
      // WOOD generates FIRE
      const formatted = formatActionButton(act);
      expect(formatted.label).toBe('化 · 木→火');
      expect(formatted.subLabel).toBe('');
      expect(formatted.isBurst).toBe(false);
    });

    it('formats ATK using concise overcoming target label', () => {
      const act: ActionPayload = {
        actionType: ActionType.ATK,
        player: 'P1',
        sourceElement: WuXing.WOOD,
        polarity: Polarity.YANG,
      };
      // WOOD overcomes EARTH
      const formatted = formatActionButton(act);
      expect(formatted.label).toBe('破 · 攻土');
      expect(formatted.subLabel).toBe('');
      expect(formatted.isBurst).toBe(false);
    });

    it('formats CONVERT correctly', () => {
      const act: ActionPayload = {
        actionType: ActionType.CONVERT,
        player: 'P1',
        element: WuXing.WOOD,
        polarity: Polarity.YIN,
      };
      const formatted = formatActionButton(act);
      expect(formatted.label).toBe('调息 · 转阴');
      expect(formatted.subLabel).toBe('');
      expect(formatted.isBurst).toBe(false);
    });
  });

  describe('e) getActionTargetElement resolution helper', () => {
    it('resolves generation target for TRANS and BURST', () => {
      const transAct: ActionPayload = {
        actionType: ActionType.TRANS,
        player: 'P1',
        sourceElement: WuXing.WOOD,
      };
      expect(getActionTargetElement(transAct)).toBe(WuXing.FIRE);

      const burstAct: ActionPayload = {
        actionType: ActionType.BURST,
        player: 'P1',
        sourceElement: WuXing.WATER,
      };
      expect(getActionTargetElement(burstAct)).toBe(WuXing.WOOD);
    });

    it('resolves overcoming target for ATK and BURST_ATK', () => {
      const atkAct: ActionPayload = {
        actionType: ActionType.ATK,
        player: 'P1',
        sourceElement: WuXing.WOOD,
      };
      expect(getActionTargetElement(atkAct)).toBe(WuXing.EARTH);

      const burstAtkAct: ActionPayload = {
        actionType: ActionType.BURST_ATK,
        player: 'P1',
        sourceElement: WuXing.FIRE,
      };
      expect(getActionTargetElement(burstAtkAct)).toBe(WuXing.METAL);
    });

    it('resolves self/element for AUTO and CONVERT', () => {
      const autoAct: ActionPayload = {
        actionType: ActionType.AUTO,
        player: 'P1',
        element: WuXing.EARTH,
      };
      expect(getActionTargetElement(autoAct)).toBe(WuXing.EARTH);

      const convertAct: ActionPayload = {
        actionType: ActionType.CONVERT,
        player: 'P1',
        element: WuXing.METAL,
      };
      expect(getActionTargetElement(convertAct)).toBe(WuXing.METAL);
    });

    it('respects explicit targetElement when provided', () => {
      const explicitAct: ActionPayload = {
        actionType: ActionType.TRANS,
        player: 'P1',
        sourceElement: WuXing.WOOD,
        targetElement: WuXing.METAL,
      };
      expect(getActionTargetElement(explicitAct)).toBe(WuXing.METAL);
    });

    it('formats PASS action button presentation', () => {
      const passAct: ActionPayload = {
        actionType: ActionType.PASS,
        player: 'P1',
        element: WuXing.WOOD,
        polarity: Polarity.YANG,
      };
      const formatted = formatActionButton(passAct);
      expect(formatted.label).toBe('消散 · 过牌');
      expect(formatted.isBurst).toBe(false);
      expect(formatted.subLabel).toBe('');
    });
  });
});
