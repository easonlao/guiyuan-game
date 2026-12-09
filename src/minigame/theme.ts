/** Shared ink, jade and aged-gold materials for the cultivation arena. */
export const THEME = {
  ink: '#081b22',
  deep: '#0c252d',
  panel: '#102e35',
  panelRaised: '#183a40',
  edge: '#36565a',
  ivory: '#f4ead2',
  muted: '#a3b8b3',
  gold: '#d8b876',
  goldDim: '#8d7852',
  jade: '#80d6ba',
  rival: '#86b8cb',
  damage: '#ee8d77',
  /**
   * 候选标记的专属强调色：故意**不取任何五行色、也不取节点级状态的金**。
   * 之前用元素色加亮时，亮底（点亮 / 加持）上趋近白，与「加持」的径向光晕读成同一种东西（金最明显）；
   * 换成一个盘面上不存在的色相，靠**色相**而不是明暗区分，任何底色上都读得出来。
   */
  candidate: '#8d76c9',
  candidateDeep: '#6f5aa8',
  candidateLit: '#cfc2ee',
  font: '"PingFang SC", "Microsoft YaHei", sans-serif',
} as const;

function traceRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, width, height, r);
  } else {
    ctx.rect(x, y, width, height);
  }
}

/** Rounded dark-ink panel with soft inner highlight; relies only on Canvas APIs supported by WeChat. */
export function drawPanel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  accent: string = THEME.edge,
  fill: string = THEME.panel,
  radius = 11,
): void {
  const translucentFill =
    fill === THEME.panel
      ? 'rgba(14, 38, 45, 0.78)'
      : fill === THEME.deep
        ? 'rgba(10, 28, 36, 0.76)'
        : fill === THEME.panelRaised
          ? 'rgba(22, 54, 60, 0.84)'
          : fill;
  ctx.fillStyle = translucentFill;
  traceRoundedRect(ctx, x, y, width, height, radius);
  ctx.fill();

  ctx.strokeStyle = accent;
  ctx.lineWidth = 1;
  traceRoundedRect(
    ctx,
    x + 0.5,
    y + 0.5,
    Math.max(0, width - 1),
    Math.max(0, height - 1),
    Math.max(0, radius - 0.5),
  );
  ctx.stroke();

  if (width > 6 && height > 6) {
    ctx.strokeStyle = 'rgba(216, 184, 118, 0.16)';
    ctx.lineWidth = 1;
    traceRoundedRect(ctx, x + 1.5, y + 1.5, width - 3, height - 3, Math.max(0, radius - 1.5));
    ctx.stroke();
  }
}

/** Deep-space xianxia night sky gradient, subtle upper stardust, soft distant silhouettes and mist. */
export function drawLandscape(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  if (typeof ctx.createLinearGradient === 'function') {
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, '#090e1a');
    sky.addColorStop(0.55, '#111b2e');
    sky.addColorStop(1, '#161420');
    ctx.fillStyle = sky;
  } else {
    ctx.fillStyle = '#090e1a';
  }
  ctx.fillRect(0, 0, width, height);

  const span = Math.min(width, height);
  if (typeof ctx.createRadialGradient === 'function') {
    const nebula = ctx.createRadialGradient(
      width * 0.56,
      height * 0.34,
      8,
      width * 0.56,
      height * 0.34,
      span * 0.85,
    );
    nebula.addColorStop(0, 'rgba(38, 62, 104, 0.2)');
    nebula.addColorStop(0.55, 'rgba(20, 32, 58, 0.08)');
    nebula.addColorStop(1, 'rgba(9, 14, 26, 0)');
    ctx.fillStyle = nebula;
    ctx.fillRect(0, 0, width, height);
  }

  // Faint deterministic stardust concentrated in the upper sky (around P2).
  const upperLimit = Math.max(1, Math.round(height * 0.56));
  for (let index = 0; index < 44; index += 1) {
    const sx = (index * 97 + 29) % Math.max(1, width);
    const sy = (index * 131 + 19) % upperLimit;
    const heightFade = 1 - sy / upperLimit;
    const alpha = (0.08 + (index % 5) * 0.045) * (0.45 + 0.55 * heightFade);
    const size = index % 9 === 0 ? 1.6 : 1;
    ctx.fillStyle =
      index % 3 === 0
        ? `rgba(205, 224, 255, ${alpha.toFixed(3)})`
        : `rgba(244, 234, 210, ${alpha.toFixed(3)})`;
    ctx.fillRect(sx, sy, size, size);
  }

  // Soft semi-transparent distant mountain silhouettes at the bottom (smooth curves, no jagged peaks).
  const mountainColors = [
    'rgba(18, 28, 50, 0.42)',
    'rgba(13, 20, 38, 0.62)',
    'rgba(9, 13, 25, 0.82)',
  ];
  const steps = 40;
  for (let layer = 0; layer < 3; layer += 1) {
    const base = height * (0.76 + layer * 0.065);
    const amp = span * (0.065 - layer * 0.014);
    const points: { x: number; y: number }[] = [];
    for (let step = 0; step <= steps; step += 1) {
      const t = step / steps;
      const x = width * t;
      const wave =
        Math.sin(t * Math.PI * (1.8 + layer * 0.4) + layer * 1.7) * 0.55 +
        Math.sin(t * Math.PI * (3.2 + layer * 0.6) + layer * 0.9) * 0.3 +
        Math.cos(t * Math.PI * 0.9 + layer) * 0.15;
      points.push({ x, y: base - (wave + 0.8) * amp });
    }
    ctx.beginPath();
    ctx.moveTo(0, height);
    ctx.lineTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length - 1; i += 1) {
      const xc = (points[i].x + points[i + 1].x) / 2;
      const yc = (points[i].y + points[i + 1].y) / 2;
      ctx.quadraticCurveTo(points[i].x, points[i].y, xc, yc);
    }
    const last = points[points.length - 1];
    ctx.lineTo(last.x, last.y);
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fillStyle = mountainColors[layer];
    ctx.fill();
  }

  // Soft mist veil blending the mountain base into the lower arena.
  if (typeof ctx.createLinearGradient === 'function') {
    const mistTop = height * 0.68;
    const mist = ctx.createLinearGradient(0, mistTop, 0, height);
    mist.addColorStop(0, 'rgba(22, 30, 52, 0)');
    mist.addColorStop(0.5, 'rgba(24, 34, 58, 0.22)');
    mist.addColorStop(1, 'rgba(12, 16, 28, 0.52)');
    ctx.fillStyle = mist;
    ctx.fillRect(0, mistTop, width, height - mistTop);
  }
}
