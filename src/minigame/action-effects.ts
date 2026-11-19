import { ActionType } from '../core/types/domain.js';

function drawSoftGlow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string,
  alpha: number,
): void {
  if (typeof ctx.createRadialGradient !== 'function' || radius <= 0) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.28, color);
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  size: number,
  color: string,
  alpha: number,
): void {
  drawSoftGlow(ctx, 0, 0, size, color, alpha * 0.7);
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = color;
  ctx.fillRect(-size, -size * 0.08, size * 2, size * 0.16);
  ctx.fillRect(-size * 0.08, -size, size * 0.16, size * 2);
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(0.1, size * 0.24), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Rule-isomorphic combat & refinement aura/impact effects:
 * - CONVERT / TRANS / AUTO: soft additive convergence & spirit-ribbon glow
 * - BURST: double-ring overdrive surge + dual-core burst
 * - ATK / BURST_ATK: directional crescent shockwaves + impact star + double shock-ring
 * - DISSIPATE / PASS: outward dispersion embers
 */
export function drawActionAura(
  ctx: CanvasRenderingContext2D,
  action: ActionType,
  progress: number,
  radius: number,
  color: string,
  impact = false,
): void {
  const p = Math.max(0, Math.min(1, progress));
  const inv = 1 - p;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineCap = 'round';
  ctx.lineWidth = action === ActionType.BURST_ATK ? 2.6 : 1.8;
  const turn = p * Math.PI * 2;
  const ring = (r: number, start = 0, sweep = Math.PI * 2): void => {
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(0.1, r), start, start + sweep);
    ctx.stroke();
  };

  switch (action) {
    case ActionType.AUTO:
    case ActionType.CONVERT: {
      drawSoftGlow(ctx, 0, 0, radius * (impact ? 1.25 : 0.9), color, impact ? inv * 0.75 : 0.45);
      if (impact) {
        ctx.globalAlpha *= inv;
        ring(radius * (0.35 + p * 0.75));
        drawFourPointStar(ctx, radius * 0.75 * (1 - p * 0.5), '#ffffff', inv * 0.85);
      } else {
        ring(radius * 0.78, turn, Math.PI * 0.85);
        ring(radius * 0.78, turn + Math.PI, Math.PI * 0.85);
      }
      break;
    }
    case ActionType.TRANS: {
      drawSoftGlow(ctx, 0, 0, radius * 0.95, color, impact ? inv * 0.7 : 0.42);
      for (let i = 0; i < 5; i++) {
        const a = turn * 0.4 + (i * Math.PI * 2) / 5;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(
          Math.cos(a + 0.55) * radius * 0.75,
          Math.sin(a + 0.55) * radius * 0.75,
          Math.cos(a) * radius,
          Math.sin(a) * radius,
        );
        ctx.stroke();
      }
      break;
    }
    case ActionType.BURST: {
      drawSoftGlow(ctx, 0, 0, radius * (impact ? 1.45 : 1.1), color, impact ? inv * 0.85 : 0.55);
      if (impact) {
        ctx.globalAlpha *= inv;
        ring(radius * (0.3 + p * 0.85));
        ring(radius * (0.18 + p * 0.55));
        drawFourPointStar(ctx, radius * 0.95 * (1 - p * 0.4), '#ffffff', inv);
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
        radius * (impact ? (isHeavy ? 1.6 : 1.3) : 1.0),
        color,
        impact ? inv * 0.9 : 0.5,
      );
      if (impact) {
        ctx.globalAlpha *= inv;
        ring(radius * (0.28 + p * 0.85));
        if (isHeavy && p > 0.25) {
          ring(radius * ((p - 0.25) / 0.75));
        }
        drawFourPointStar(ctx, radius * (isHeavy ? 1.15 : 0.85) * (1 - p * 0.4), '#ffffff', inv);
      } else {
        // Directional crescent palm-wave silhouette
        ctx.beginPath();
        ctx.arc(0, 0, radius * 0.85, -Math.PI * 0.45, Math.PI * 0.45, false);
        ctx.quadraticCurveTo(
          radius * 0.22,
          0,
          Math.cos(-Math.PI * 0.45) * radius * 0.85,
          Math.sin(-Math.PI * 0.45) * radius * 0.85,
        );
        ctx.closePath();
        ctx.fill();
      }
      break;
    }
    case ActionType.DISSIPATE:
    case ActionType.PASS: {
      ctx.globalAlpha *= inv * 0.85;
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4 + turn * 0.15;
        const r = radius * (0.3 + p * 0.75);
        drawSoftGlow(ctx, Math.cos(a) * r, Math.sin(a) * r, radius * 0.16, color, inv);
      }
      break;
    }
  }
  ctx.restore();
}
