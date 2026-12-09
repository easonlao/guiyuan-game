import { ActionType } from '../core/types/domain.js';

function drawSoftGlow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string,
  alpha: number,
  whiteCore = true,
): void {
  if (typeof ctx.createRadialGradient !== 'function' || radius <= 0) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
  g.addColorStop(0, whiteCore ? '#ffffff' : color);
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

/** 颜色线性插值（#rrggbb 格式），用于调息「原极性色 → 相反极性色」平滑反转过渡。 */
export function lerpHexColor(hexA: string, hexB: string, t: number): string {
  const clamped = Math.max(0, Math.min(1, t));
  const parse = (hex: string): [number, number, number] => {
    const clean = hex.startsWith('#') ? hex.slice(1) : hex;
    if (clean.length !== 6) return [255, 255, 255];
    return [
      Number.parseInt(clean.slice(0, 2), 16) || 0,
      Number.parseInt(clean.slice(2, 4), 16) || 0,
      Number.parseInt(clean.slice(4, 6), 16) || 0,
    ];
  };
  const [r1, g1, b1] = parse(hexA);
  const [r2, g2, b2] = parse(hexB);
  const r = Math.round(r1 + (r2 - r1) * clamped);
  const g = Math.round(g1 + (g2 - g1) * clamped);
  const b = Math.round(b1 + (b2 - b1) * clamped);
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

/** 亢极散气 / 亢极反噬：临界震颤赤橙过载光晕与向四周爆散消逝的赤橙光尘。 */
export function drawDissipateOverload(
  ctx: CanvasRenderingContext2D,
  progress: number,
  radius: number,
  tremorOnly = false,
): void {
  const p = Math.max(0, Math.min(1, progress));
  const inv = 1 - p;
  if (radius <= 0) return;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  if (tremorOnly) {
    const pulse = 0.45 + 0.55 * Math.sin(p * Math.PI * 5);
    drawSoftGlow(ctx, 0, 0, radius * (0.95 + p * 0.35), '#ff6b35', 0.38 + 0.35 * pulse, false);
    drawSoftGlow(ctx, 0, 0, radius * 0.55, '#ffaa44', 0.45 * pulse, true);
    ctx.globalAlpha *= 0.45 + 0.45 * pulse;
    ctx.strokeStyle = '#ff7a3d';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 3; i += 1) {
      const start = p * Math.PI * 3 + (i * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(2, radius * (0.68 + (i % 2) * 0.16)), start, start + Math.PI * 0.45);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  // 爆散阶段：赤橙过载光环 + 10 颗向四周爆散消逝的赤橙光尘
  drawSoftGlow(ctx, 0, 0, radius * (0.75 + p * 0.65), '#ff6b35', inv * 0.72, false);
  ctx.globalAlpha *= inv;
  ctx.strokeStyle = '#ff7a3d';
  ctx.lineWidth = Math.max(1.1, 2.2 * inv);
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(1, radius * (0.3 + p * 0.95)), 0, Math.PI * 2);
  ctx.stroke();

  const moteCount = 10;
  const moteFade = Math.sin(p * Math.PI);
  for (let i = 0; i < moteCount; i += 1) {
    const angle = (i * Math.PI * 2) / moteCount + 0.18 * (i % 2);
    const dist = radius * (0.28 + p * (0.92 + (i % 3) * 0.18));
    const mx = Math.cos(angle) * dist;
    const my = Math.sin(angle) * dist;
    const moteR = Math.max(2.2, radius * 0.18 * (1 - p * 0.45));
    drawSoftGlow(
      ctx,
      mx,
      my,
      moteR,
      i % 2 === 0 ? '#ff6b35' : '#ffaa44',
      moteFade * 0.85,
      i % 3 === 0,
    );
  }
  ctx.restore();
}

/** 角色周身无边径向柔光团：仅用径向渐变平滑衰减，不绘制任何圆形/椭圆描边线框。 */
export function drawCharacterSoftAura(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radiusX: number,
  radiusY: number,
  color: string,
  alpha: number,
): void {
  if (alpha <= 0 || radiusX <= 0 || radiusY <= 0) return;
  if (typeof ctx.createRadialGradient !== 'function') return;
  const baseR = Math.max(radiusX, radiusY);
  const scaleX = radiusX / baseR;
  const scaleY = radiusY / baseR;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scaleX, scaleY);
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha *= alpha;
  const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, baseR);
  grad.addColorStop(0, color);
  grad.addColorStop(0.45, color);
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, baseR, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  size: number,
  color: string,
  alpha: number,
): void {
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

/** 炼化/注阵点亮瞬间的克制落点：纤细清透双层涟漪环与少量柔和余烬，无过曝白光块。 */
function drawRefinementImpact(
  ctx: CanvasRenderingContext2D,
  p: number,
  radius: number,
  color: string,
): void {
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
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 0.9 * (1 - p * 0.35);
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(1, radius * (0.16 + p * 0.58)), 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  const emberCount = 5;
  const emberFade = Math.sin(p * Math.PI);
  for (let i = 0; i < emberCount; i += 1) {
    const a = (i * Math.PI * 2) / emberCount + 0.35;
    const dist = radius * (0.32 + p * (0.62 + (i % 2) * 0.16));
    drawSoftGlow(
      ctx,
      Math.cos(a) * dist,
      Math.sin(a) * dist,
      Math.max(1.8, radius * 0.14 * (1 - p * 0.4)),
      color,
      emberFade * 0.58,
      false,
    );
  }
}

/** 掌心爆气环：在施法者掌心起手瞬间扩散的亮环与短促冲击辉光。 */
export function drawPalmBurstRing(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  progress: number,
  maxRadius: number,
  color: string,
  isHeavy = false,
): void {
  const p = Math.max(0, Math.min(1, progress));
  if (p <= 0 || p >= 1) return;
  const inv = 1 - p;
  ctx.save();
  ctx.translate(x, y);
  ctx.globalCompositeOperation = 'lighter';
  drawSoftGlow(ctx, 0, 0, maxRadius * (0.45 + p * 0.65), color, inv * (isHeavy ? 0.85 : 0.65));
  ctx.globalAlpha *= inv;
  ctx.strokeStyle = color;
  ctx.lineWidth = (isHeavy ? 2.6 : 1.8) * (1 - p * 0.45);
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(1, maxRadius * (0.2 + p * 0.8)), 0, Math.PI * 2);
  ctx.stroke();
  if (isHeavy) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.4 * (1 - p * 0.5);
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(1, maxRadius * (0.1 + p * 0.52)), 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

/** 独立飞行的月牙形掌风冲击波（普通破为金色单波，强破为金波碎盾 + 赤金重波贯体）。 */
export function drawCrescentWave(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  radius: number,
  color: string,
  coreColor = '#ffffff',
  isHeavy = false,
  alpha = 1,
): void {
  if (alpha <= 0 || radius <= 0) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha *= Math.max(0, Math.min(1, alpha));
  drawSoftGlow(ctx, 0, 0, radius * (isHeavy ? 1.25 : 0.95), color, isHeavy ? 0.65 : 0.45);

  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.88, -Math.PI * 0.46, Math.PI * 0.46, false);
  ctx.quadraticCurveTo(
    radius * 0.2,
    0,
    Math.cos(-Math.PI * 0.46) * radius * 0.88,
    Math.sin(-Math.PI * 0.46) * radius * 0.88,
  );
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = coreColor;
  ctx.lineCap = 'round';
  ctx.lineWidth = isHeavy ? 2.4 : 1.7;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.98, -Math.PI * 0.38, Math.PI * 0.38, false);
  ctx.stroke();
  ctx.restore();
}

/** 元素碎盾粒子：攻击命中五行球（2→1 / 1→0）时在球体处炸裂的元素晶屑与冲击环。 */
export function drawShieldShatter(
  ctx: CanvasRenderingContext2D,
  progress: number,
  radius: number,
  color: string,
  coreColor = '#ffffff',
): void {
  const p = Math.max(0, Math.min(1, progress));
  const inv = 1 - p;
  if (inv <= 0 || radius <= 0) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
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
    const angle = (i * Math.PI * 2) / shardCount + 0.28;
    const dist = radius * (0.28 + p * 0.95 * (0.8 + (i % 3) * 0.14));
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
      i % 2 === 0,
    );
  }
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
          const a = turn * 0.4 + (i * Math.PI * 2) / 5;
          const endX = Math.cos(a) * radius;
          const endY = Math.sin(a) * radius;
          if (typeof ctx.createLinearGradient === 'function') {
            const ribbon = ctx.createLinearGradient(0, 0, endX, endY);
            ribbon.addColorStop(0, '#ffffff');
            ribbon.addColorStop(0.45, color);
            ribbon.addColorStop(1, 'rgba(0, 0, 0, 0)');
            ctx.strokeStyle = ribbon;
          }
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(
            Math.cos(a + 0.55) * radius * 0.75,
            Math.sin(a + 0.55) * radius * 0.75,
            endX,
            endY,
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
        false,
      );
      if (impact) {
        ctx.globalAlpha *= inv;
        ctx.lineWidth = 1.5;
        ring(radius * (0.28 + p * 0.88));
        ctx.lineWidth = 1.1;
        ring(radius * (0.16 + p * 0.56));
        drawFourPointStar(ctx, radius * 0.74 * (1 - p * 0.42), '#ffe999', inv * 0.88);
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
        radius * (impact ? (isHeavy ? 0.95 : 0.8) : 1.0),
        color,
        impact ? inv * 0.42 : 0.5,
        !impact,
      );
      if (impact) {
        ctx.globalAlpha *= inv;
        ring(radius * (0.28 + p * 0.85));
        if (isHeavy && p > 0.25) {
          ring(radius * ((p - 0.25) / 0.75));
        }
        drawFourPointStar(ctx, radius * (isHeavy ? 1.15 : 0.85) * (1 - p * 0.4), '#ffffff', inv);
      } else {
        // Directional crescent palm-wave silhouette + outer shock arc
        ctx.save();
        ctx.globalAlpha *= 0.85;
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
        ctx.strokeStyle = '#ffffff';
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
        const a = (i * Math.PI) / 3 + turn * 0.1;
        const r = radius * (0.22 + p * 0.52);
        drawSoftGlow(
          ctx,
          Math.cos(a) * r,
          Math.sin(a) * r,
          radius * 0.14,
          color,
          moteFade * 0.75,
          false,
        );
      }
      break;
    }
  }
  ctx.restore();
}
