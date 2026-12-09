import { describe, expect, it } from 'vitest';
import {
  CHARACTER_ATLAS_FRAMES,
  drawAnimatedCharacterSprite,
  drawCharacterSprite,
  HD_ANIM_TIMINGS,
  P1_HD_ATLAS_SIZE,
  P2_HD_ATLAS_SIZE,
  resolveHdAnimRow,
} from '../../src/minigame/character-sprite.js';
import { CharacterActionState } from '../../src/minigame/types.js';
import { CharacterView } from '../../src/minigame/views/character-view.js';
import { ActionType } from '../../src/core/types/domain.js';
import { RecordingContext } from './helpers/recording-context.js';

const image = {} as CanvasImageSource;
const atlas = { image, width: 800, height: 1200 };
const poses: readonly CharacterActionState[] = [
  'idle',
  'attack',
  'hurt',
  'cast',
  'celebrate',
  'win',
  'lose',
];

describe('Character sprite atlas', () => {
  it('selects seven poses per player in the occupied 4×4 cells', () => {
    for (const [column, pose] of poses.entries()) {
      for (const player of ['P1', 'P2'] as const) {
        const ctx = new RecordingContext();
        drawCharacterSprite(ctx.asContext(), atlas, player, pose, 0, 10, 54, 88, 112);
        const drawn = ctx.images[0];
        expect(drawn.image).toBe(image);
        const index = column + (player === 'P1' ? 0 : 7);
        expect(drawn.sx).toBe((index % 4) * 200);
        expect(drawn.sy).toBe(Math.floor(index / 4) * 300);
        expect(drawn.sw).toBe(200);
        expect(drawn.sh).toBe(300);
      }
    }
  });

  it('fits rectangular cells without stretching or clipping during breathing and jumping', () => {
    for (const dimensions of [
      { width: 1400, height: 600 },
      { width: 2100, height: 200 },
    ]) {
      for (const pose of poses) {
        for (const tick of [0, 12, 24, 39]) {
          const ctx = new RecordingContext();
          drawCharacterSprite(
            ctx.asContext(),
            { image, ...dimensions },
            'P1',
            pose,
            tick,
            10,
            54,
            88,
            112,
          );
          const drawn = ctx.images[0];
          expect(drawn.w / drawn.h).toBeCloseTo(drawn.sw / drawn.sh);
          expect(drawn.x).toBeGreaterThanOrEqual(10);
          expect(drawn.x + drawn.w).toBeLessThanOrEqual(98);
          expect(drawn.y).toBeGreaterThanOrEqual(54);
          expect(drawn.y + drawn.h).toBeLessThanOrEqual(166);
        }
      }
    }
  });

  it('uses explicit artwork crops and preserves their individual proportions', () => {
    const ctx = new RecordingContext();
    drawCharacterSprite(
      ctx.asContext(),
      {
        ...atlas,
        frames: { P1: { attack: { x: 208, y: 12, width: 182, height: 276 } } },
      },
      'P1',
      'attack',
      0,
      10,
      54,
      88,
      112,
    );
    const drawn = ctx.images[0];
    expect({ x: drawn.sx, y: drawn.sy, w: drawn.sw, h: drawn.sh }).toEqual({
      x: 208,
      y: 12,
      w: 182,
      h: 276,
    });
    expect(drawn.w / drawn.h).toBeCloseTo(182 / 276);
  });

  it('keeps a common body scale and ground line when sleeves make pose crops wider', () => {
    const characterAtlas = {
      ...atlas,
      frames: {
        P1: {
          idle: { x: 0, y: 0, width: 120, height: 300 },
          attack: { x: 200, y: 0, width: 300, height: 300 },
        },
      },
    };
    const ctx = new RecordingContext();
    drawCharacterSprite(ctx.asContext(), characterAtlas, 'P1', 'idle', 0, 10, 54, 88, 112);
    drawCharacterSprite(ctx.asContext(), characterAtlas, 'P1', 'attack', 0, 10, 54, 88, 112);
    const [idle, attack] = ctx.images;
    expect(idle.w / idle.sw).toBeCloseTo(attack.w / attack.sw);
    expect(idle.h).toBeCloseTo(attack.h);
    // Attack retains its deliberate two-pixel forward-stance lift.
    expect(idle.y + idle.h).toBeCloseTo(attack.y + attack.h + 2);
  });

  it('keeps every packaged-art crop inside the source and avatar frame across all poses', () => {
    const actualAtlas = { image, width: 1254, height: 1254, frames: CHARACTER_ATLAS_FRAMES };
    for (const player of ['P1', 'P2'] as const) {
      for (const pose of poses) {
        for (const tick of [0, 12, 24, 39]) {
          const ctx = new RecordingContext();
          drawCharacterSprite(ctx.asContext(), actualAtlas, player, pose, tick, 10, 54, 88, 112);
          const drawn = ctx.images[0];
          expect(drawn.sx).toBeGreaterThanOrEqual(0);
          expect(drawn.sy).toBeGreaterThanOrEqual(0);
          expect(drawn.sx + drawn.sw).toBeLessThanOrEqual(1254);
          expect(drawn.sy + drawn.sh).toBeLessThanOrEqual(1254);
          expect(drawn.x).toBeGreaterThanOrEqual(10);
          expect(drawn.x + drawn.w).toBeLessThanOrEqual(98);
          expect(drawn.y).toBeGreaterThanOrEqual(54);
          expect(drawn.y + drawn.h).toBeLessThanOrEqual(166);
        }
      }
    }
  });

  it('skips drawing character before loading (no pixel fallback flash), switches to both sprites and stays clean after clearing', () => {
    const view = new CharacterView({ width: 390, safeTop: 24 });
    const before = new RecordingContext();
    view.render(before.asContext());
    expect(before.images).toHaveLength(0);
    expect(before.calls).not.toContain('quadraticCurveTo');
    view.setSpriteAtlas(atlas);
    view.setExpression('P1', 'attack', 0);
    view.setExpression('P2', 'hurt', 0);
    const loaded = new RecordingContext();
    view.render(loaded.asContext());
    expect(loaded.images).toHaveLength(2);
    expect(loaded.images[0].sx).toBe(200);
    expect(loaded.images[1].sx).toBe(200);
    expect(loaded.images[1].sy).toBe(600);
    expect(loaded.calls).not.toContain('quadraticCurveTo');
    view.setSpriteAtlas(null);
    const failed = new RecordingContext();
    view.render(failed.asContext());
    expect(failed.images).toHaveLength(0);
    expect(failed.calls).not.toContain('quadraticCurveTo');
  });

  it('keeps the fallback when dimensions are not usable', () => {
    const view = new CharacterView({ width: 390 });
    view.setSpriteAtlas({ image, width: 0, height: 600 });
    const ctx = new RecordingContext();
    view.render(ctx.asContext());
    expect(ctx.images).toHaveLength(0);
  });
});

describe('Dual 5x6 HD animated atlases', () => {
  it('maps burst state to row 4 and draws the exact cell frame', () => {
    expect(resolveHdAnimRow('burst')).toBe('burst');
    expect(resolveHdAnimRow('celebrate')).toBe('idle');
    expect(HD_ANIM_TIMINGS.P1.burst.row).toBe(4);
    expect(HD_ANIM_TIMINGS.P2.burst.row).toBe(4);

    const ctx = new RecordingContext();
    const hdAtlas = {
      image,
      width: P1_HD_ATLAS_SIZE.width,
      height: P1_HD_ATLAS_SIZE.height,
      cellWidth: P1_HD_ATLAS_SIZE.cellWidth,
      cellHeight: P1_HD_ATLAS_SIZE.cellHeight,
    };
    drawAnimatedCharacterSprite(ctx.asContext(), hdAtlas, 'P1', 'burst', 5, 0, 10, 54, 88, 112);
    const drawn = ctx.images[0];
    expect(drawn.sx).toBe(5 * P1_HD_ATLAS_SIZE.cellWidth);
    expect(drawn.sy).toBe(4 * P1_HD_ATLAS_SIZE.cellHeight);
    expect(drawn.sw).toBe(P1_HD_ATLAS_SIZE.cellWidth);
    expect(drawn.sh).toBe(P1_HD_ATLAS_SIZE.cellHeight);
  });

  it('advances HD frames in CharacterView and falls back cleanly when cleared', () => {
    const view = new CharacterView({ width: 390, safeTop: 24 });
    view.setHdAtlas('P2', {
      image,
      width: P2_HD_ATLAS_SIZE.width,
      height: P2_HD_ATLAS_SIZE.height,
      cellWidth: P2_HD_ATLAS_SIZE.cellWidth,
      cellHeight: P2_HD_ATLAS_SIZE.cellHeight,
    });
    view.setExpression('P2', 'burst', 1.0);
    view.updateTimers(0.08);
    const ctx = new RecordingContext();
    view.render(ctx.asContext());
    expect(ctx.images).toHaveLength(1);
    expect(ctx.images[0].sx).toBe(P2_HD_ATLAS_SIZE.cellWidth);
    expect(ctx.images[0].sy).toBe(4 * P2_HD_ATLAS_SIZE.cellHeight);
  });

  it('does not truncate HD cast/attack/burst/hurt early on short flight/recoverAt and advances all 5 P2 rows smoothly', () => {
    const view = new CharacterView({ width: 390, safeTop: 24 });
    view.setHdAtlas('P2', {
      image,
      width: P2_HD_ATLAS_SIZE.width,
      height: P2_HD_ATLAS_SIZE.height,
      cellWidth: P2_HD_ATLAS_SIZE.cellWidth,
      cellHeight: P2_HD_ATLAS_SIZE.cellHeight,
    });

    // CONVERT cast for P2 is 1540ms; even with a shorter 0.8s+0.15s flight/impact, cast must finish all 9 steps.
    view.playAction('P2', ActionType.CONVERT, 0.8, 0.15);
    view.updateTimers(1.45);
    expect(view.getExpression('P2')).toBe('cast');
    view.updateTimers(0.12);
    expect(view.getExpression('P2')).toBe('idle');

    // BURST_ATK burst for P2 is 720ms; short 0.3s+0.1s flight/impact must not cut it off.
    view.playAction('P2', ActionType.BURST_ATK, 0.3, 0.1);
    view.updateTimers(0.65);
    expect(view.getExpression('P2')).toBe('burst');
    view.updateTimers(0.1);
    expect(view.getExpression('P2')).toBe('idle');

    // hurt for P2 is 495ms; short 0.2s holdSeconds must not cut it off.
    view.setExpression('P2', 'hurt', 0.2);
    view.updateTimers(0.45);
    expect(view.getExpression('P2')).toBe('hurt');
    view.updateTimers(0.08);
    expect(view.getExpression('P2')).toBe('idle');

    // Verify P2 attack row (row 2) steps smoothly through all 6 columns (0..5) without skipping.
    view.playAction('P2', ActionType.ATK, 0.2, 0.1);
    view.updateTimers(0.025);
    const seenCols: number[] = [];
    for (let i = 0; i < 6; i += 1) {
      const ctx = new RecordingContext();
      view.render(ctx.asContext());
      const drawn = ctx.images[0];
      expect(drawn.sy).toBe(2 * P2_HD_ATLAS_SIZE.cellHeight);
      expect(drawn.sw).toBe(P2_HD_ATLAS_SIZE.cellWidth);
      expect(drawn.sh).toBe(P2_HD_ATLAS_SIZE.cellHeight);
      seenCols.push(Math.round(drawn.sx / P2_HD_ATLAS_SIZE.cellWidth));
      const stepMs = HD_ANIM_TIMINGS.P2.attack.durationsMs[i] ?? 80;
      const advanceSec =
        i === 0 ? Math.max(0.01, stepMs / 1000 - 0.025 + 0.002) : stepMs / 1000 + 0.002;
      view.updateTimers(advanceSec);
    }
    expect(seenCols).toEqual([0, 1, 2, 3, 4, 5]);
    expect(view.getExpression('P2')).toBe('idle');
  });
});
