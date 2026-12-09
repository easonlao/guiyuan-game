import { describe, it, expect } from 'vitest';
import { ScoreCalculator, POINTS_CONFIG } from '../../src/core/logic/ScoreCalculator.js';
import { ActionType, Polarity } from '../../src/core/types/index.js';

describe('ScoreCalculator', () => {
  const calculator = new ScoreCalculator();

  it('should award points for light up and bless transitions', () => {
    // Light up: 0 -> 1
    expect(calculator.calculateTransitionPoints(0, 1)).toBe(POINTS_CONFIG.STATE_CHANGE.LIGHT_UP);
    // Bless: 1 -> 2
    expect(calculator.calculateTransitionPoints(1, 2)).toBe(POINTS_CONFIG.STATE_CHANGE.BLESSING);
    // No change / invalid
    expect(calculator.calculateTransitionPoints(1, 1)).toBe(0);
  });

  it('should award bonus points for attack and burst actions', () => {
    expect(calculator.calculateActionPoints(ActionType.ATK)).toBe(POINTS_CONFIG.ACTION.ATK);
    expect(calculator.calculateActionPoints(ActionType.BURST)).toBe(POINTS_CONFIG.ACTION.BURST);
    expect(calculator.calculateActionPoints(ActionType.AUTO)).toBe(0);
  });

  it('should score every suppression pattern on both polarities', () => {
    // 破点亮: 1 -> 0（阴侧护体被削；阴阳两套分值）
    expect(calculator.calculateTransitionPoints(1, 0, Polarity.YANG, true)).toBe(
      POINTS_CONFIG.STATE_CHANGE.BREAK_LIGHT.yang,
    );
    expect(calculator.calculateTransitionPoints(1, 0, Polarity.YIN, true)).toBe(
      POINTS_CONFIG.STATE_CHANGE.BREAK_LIGHT.yin,
    );
    // 削弱加持: 2 -> 1（阴阳同分）
    expect(calculator.calculateTransitionPoints(2, 1, Polarity.YANG, true)).toBe(
      POINTS_CONFIG.STATE_CHANGE.WEAKEN,
    );
    expect(calculator.calculateTransitionPoints(2, 1, Polarity.YIN, true)).toBe(
      POINTS_CONFIG.STATE_CHANGE.WEAKEN,
    );
  });

  it('should return 0 for attack transitions that match no suppression pattern', () => {
    // 攻击只造成「下降一步」；升级或跳级都不属于任何压制档位
    expect(calculator.calculateTransitionPoints(0, 1, Polarity.YANG, true)).toBe(0);
    expect(calculator.calculateTransitionPoints(1, 2, Polarity.YANG, true)).toBe(0);
    // 节点等级下限为 0（道损档已取消），攻击不会把等级打到 -1
    expect(calculator.calculateTransitionPoints(2, 0, Polarity.YANG, true)).toBe(0);
  });

  it('should return 0 for construction transitions that match no construction pattern', () => {
    // 建设只造成「上升一步」；降级或跳级都不计建设分
    expect(calculator.calculateTransitionPoints(1, 0, Polarity.YANG, false)).toBe(0);
    expect(calculator.calculateTransitionPoints(0, 2, Polarity.YANG, false)).toBe(0);
    expect(calculator.calculateTransitionPoints(2, 1, Polarity.YANG, false)).toBe(0);
  });
});
