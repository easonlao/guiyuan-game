import { describe, it, expect } from 'vitest';
import { HeadlessMatch } from '../../tools/HeadlessMatch.js';

describe('HeadlessMatch (Headless Simulation)', () => {
  it('should run a simulation match to completion without error', () => {
    const match = new HeadlessMatch();
    const result = match.run(undefined, undefined, 20);

    expect(result.roundsPlayed).toBeGreaterThanOrEqual(1);
    expect(result.finalState).toBeDefined();
    // 血量版：对局结果给出双方剩余血量，不再有分数。
    expect(typeof result.finalP1Hp).toBe('number');
    expect(typeof result.finalP2Hp).toBe('number');
    expect(result.finalP1Hp).not.toBeUndefined();
    expect(result.finalP2Hp).not.toBeUndefined();
    expect(result.closureType).toBeDefined();
    expect(result.record).toBeDefined();
    expect(result.record.actions.length).toBeGreaterThan(0);
  });

  it('should reproduce identical match results given the same seed', () => {
    const match = new HeadlessMatch();
    const result1 = match.run(undefined, undefined, { seed: 8888 });
    const result2 = match.run(undefined, undefined, { seed: 8888 });

    expect(result1.roundsPlayed).toBe(result2.roundsPlayed);
    expect(result1.winner).toBe(result2.winner);
    expect(result1.endReason).toBe(result2.endReason);
    expect(result1.closureType).toBe(result2.closureType);
    expect(result1.finalP1Hp).toBe(result2.finalP1Hp);
    expect(result1.finalP2Hp).toBe(result2.finalP2Hp);
    expect(result1.record).toEqual(result2.record);
  });
});
