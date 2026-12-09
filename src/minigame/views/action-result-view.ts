import {
  ActionPayload,
  ActionType,
  GameState,
  NodeLevel,
  PlayerId,
  Polarity,
  WuXing,
} from '../../core/types/domain.js';
import { getActionTargetElement } from '../action-button-formatter.js';
import { Container } from '../scene/container.js';
import { WUXING_PALETTE } from '../pixel-art.js';
import { estimateTextWidth } from '../text-metrics.js';
import { THEME } from '../theme.js';

export const ACTION_RESULT_COLLAPSED_HEIGHT = 32;
const RESULT_FONT_SIZE = 12;
const RESULT_LINE_HEIGHT = 20;

export interface NodeChange {
  readonly player: PlayerId;
  readonly element: WuXing;
  readonly polarity: Polarity;
  readonly before: NodeLevel;
  readonly after: NodeLevel;
}
export const LEVEL_LABEL: Record<NodeLevel, string> = {
  0: '虚空',
  1: '点亮',
  2: '加持',
};

/**
 * 一次动作打掉对手的血量：由前后状态里对手血量之差得出。
 * 血量版下攻击打中时盘面不变、只掉血，所以战报不能只看节点变化。
 */
export function damageDealtBetween(before: GameState, after: GameState): number {
  const opponent: PlayerId = before.currentPlayer === 'P1' ? 'P2' : 'P1';
  return Math.max(0, before.players[opponent].hp - after.players[opponent].hp);
}
export const ACTION_LABEL: Record<ActionType, string> = {
  [ActionType.AUTO]: '吸纳',
  [ActionType.CONVERT]: '调息',
  [ActionType.TRANS]: '化',
  [ActionType.ATK]: '破',
  [ActionType.BURST]: '强化',
  [ActionType.BURST_ATK]: '强破',
  [ActionType.DISSIPATE]: '散气',
  [ActionType.PASS]: '消散',
};
export function changedNodes(before: GameState | null, after: GameState): NodeChange[] {
  if (before === null) return [];
  const changes: NodeChange[] = [];
  for (const player of ['P1', 'P2'] as const)
    for (const element of Object.values(WuXing)) {
      for (const polarity of [Polarity.YIN, Polarity.YANG]) {
        const key = polarity === Polarity.YIN ? 'yin' : 'yang';
        const previous = before.players[player].board[element][key];
        const next = after.players[player].board[element][key];
        if (previous !== next)
          changes.push({ player, element, polarity, before: previous, after: next });
      }
    }
  return changes;
}
export function describeNodeChange(change: NodeChange): string {
  return `${change.player === 'P1' ? '你' : '天道'}·${WUXING_PALETTE[change.element].name}${change.polarity === Polarity.YIN ? '阴' : '阳'} ${LEVEL_LABEL[change.before]}→${LEVEL_LABEL[change.after]}`;
}

export function describeCompactNodeChange(change: NodeChange): string {
  const delta = change.after - change.before;
  const deltaLabel = delta >= 0 ? `+${delta}` : String(delta);
  const side = change.polarity === Polarity.YIN ? '阴' : '阳';
  const who = change.player === 'P1' ? '己' : '敌';
  return `${who}${WUXING_PALETTE[change.element].name}${side} ${deltaLabel}`;
}

function formatPolarityDeltaList(changes: readonly NodeChange[]): string {
  if (changes.length === 0) return '';
  const elemName = WUXING_PALETTE[changes[0].element].name;
  if (changes.length === 1) {
    const c = changes[0];
    const delta = c.after - c.before;
    const deltaStr = delta >= 0 ? `+${delta}` : String(delta);
    return `${elemName}${c.polarity === Polarity.YIN ? '阴' : '阳'}${deltaStr}`;
  }
  const parts = changes.map((c) => {
    const delta = c.after - c.before;
    const deltaStr = delta >= 0 ? `+${delta}` : String(delta);
    return `${c.polarity === Polarity.YIN ? '阴' : '阳'}${deltaStr}`;
  });
  return `${elemName}${parts.join('、')}`;
}

/** 根据核心解析前后状态，生成悬停预览时的简短明确说明（与实际变更 100% 一致）。 */
export function describeActionPreview(
  action: ActionPayload,
  before: GameState,
  after: GameState,
): string {
  const changes = changedNodes(before, after);
  const tianGan = before.currentTianGan;
  const label = ACTION_LABEL[action.actionType];

  switch (action.actionType) {
    case ActionType.PASS:
      return `${label}：无有效落点，过牌流转`;
    case ActionType.AUTO:
    case ActionType.CONVERT:
    case ActionType.TRANS:
    case ActionType.DISSIPATE: {
      const c = changes[0];
      if (c === undefined) return `${label}：目标阴阳未变`;
      const delta = c.after - c.before;
      const deltaStr = delta >= 0 ? `+${delta}` : String(delta);
      const side = c.polarity === Polarity.YIN ? '阴' : '阳';
      return `${label}：己方${WUXING_PALETTE[c.element].name}${side} ${deltaStr}`;
    }
    case ActionType.ATK: {
      const damage = damageDealtBetween(before, after);
      if (damage > 0) return `${label}：击中敌方，掉 ${damage} 血`;
      const c = changes[0];
      if (c === undefined) return `${label}：敌方无护体可破，未造成变化`;
      const delta = c.after - c.before;
      const deltaStr = delta >= 0 ? `+${delta}` : String(delta);
      const side = c.polarity === Polarity.YIN ? '阴' : '阳';
      return `${label}：破敌${WUXING_PALETTE[c.element].name}${side} ${deltaStr}（被挡下）`;
    }
    case ActionType.BURST: {
      const srcElem = action.sourceElement ?? tianGan?.element ?? WuXing.WOOD;
      const consumePol = action.consumePolarity ?? Polarity.YIN;
      const srcSide = consumePol === Polarity.YIN ? '阴' : '阳';
      const targetElem = getActionTargetElement(action, tianGan?.element);
      const targetChanges = changes.filter(
        (c) => c.player === action.player && c.element === targetElem,
      );
      const consumeText = `先耗${WUXING_PALETTE[srcElem].name}${srcSide}-1`;
      if (targetChanges.length === 0) return `${label}：${consumeText}，目标阴阳未变`;
      const hasNegative = targetChanges.some((c) => c.after < c.before);
      const verb = hasNegative ? '再使己方' : '再增己方';
      return `${label}：${consumeText}，${verb}${formatPolarityDeltaList(targetChanges)}`;
    }
    case ActionType.BURST_ATK: {
      const srcElem = action.sourceElement ?? tianGan?.element ?? WuXing.WOOD;
      const consumePol = action.consumePolarity ?? Polarity.YANG;
      const srcSide = consumePol === Polarity.YIN ? '阴' : '阳';
      const targetElem = getActionTargetElement(action, tianGan?.element);
      const opp: PlayerId = action.player === 'P1' ? 'P2' : 'P1';
      const targetChanges = changes.filter((c) => c.player === opp && c.element === targetElem);
      const consumeText = `先耗${WUXING_PALETTE[srcElem].name}${srcSide}-1`;
      const damage = damageDealtBetween(before, after);
      const damageText = damage > 0 ? `掉 ${damage} 血` : '';
      const blockText =
        targetChanges.length > 0 ? `破敌${formatPolarityDeltaList(targetChanges)}` : '';
      const parts = [blockText, damageText].filter((part) => part !== '');
      if (parts.length === 0) return `${label}：${consumeText}，敌方无护体可破，未造成变化`;
      return `${label}：${consumeText}，${parts.join('，')}`;
    }
  }
}

export type ActionResultMode = 'idle' | 'result' | 'preview';

/** 底部提示栏：回合同频展示命中结算战报，并在新天干阶段淡出清空，悬停按钮时同步展示预览说明。 */
export class ActionResultView extends Container {
  public changes: readonly NodeChange[] = [];
  public title = '';
  public note: string | undefined;
  private width: number;
  private expanded = false;
  private _mode: ActionResultMode = 'idle';
  private previewText = '';
  private fadeTimer = 0;
  private fadeDuration = 0;

  public constructor(width: number) {
    super();
    this.width = width;
    this.visible = false;
    this.onTap = () => {
      if (this._mode !== 'result' || this.isFading) {
        return false;
      }
      this.expanded = !this.expanded;
      this.reflow();
      return true;
    };
  }

  public get mode(): ActionResultMode {
    return this._mode;
  }

  public get isFading(): boolean {
    return this.fadeDuration > 0;
  }

  public get isPreview(): boolean {
    return this._mode === 'preview';
  }

  public get currentText(): string {
    return this.summaryText();
  }

  public setResult(
    actor: PlayerId,
    action: ActionType | 'showdown',
    stem: string,
    changes: readonly NodeChange[],
    note?: string,
  ): void {
    this._mode = 'result';
    this.previewText = '';
    this.fadeTimer = 0;
    this.fadeDuration = 0;
    this.alpha = 1;
    this.title = `上一招 · ${actor === 'P1' ? '你' : '天道'}用${stem} · ${action === 'showdown' ? '天命抽牌' : ACTION_LABEL[action]}`;
    this.changes = [...changes];
    this.note = note;
    this.expanded = false;
    this.visible = true;
    this.reflow();
  }

  /** 悬停/按住操作按钮时在底部栏同步显示当前预览动作说明。 */
  public setPreview(text: string): void {
    this._mode = 'preview';
    this.previewText = text;
    this.title = '';
    this.changes = [];
    this.note = undefined;
    this.expanded = false;
    this.fadeTimer = 0;
    this.fadeDuration = 0;
    this.alpha = 1;
    this.visible = true;
    this.reflow();
  }

  /** 仅在处于预览态时清空底部栏，避免误清已结算战报。 */
  public clearPreview(): void {
    if (this._mode === 'preview') {
      this.reset();
    }
  }

  /** 回合进入新天干阶段时平滑淡出旧战报；duration <= 0 时立即清空。 */
  public fadeOut(duration = 0.18): void {
    if (this._mode !== 'result' || !this.visible) {
      return;
    }
    if (duration <= 0) {
      this.reset();
      return;
    }
    this.expanded = false;
    this.fadeTimer = 0;
    this.fadeDuration = duration;
    this.reflow();
  }

  /** 立即清空仍在展示或淡出中的旧战报（保留预览态不被误清）。 */
  public clearResult(): void {
    if (this._mode === 'result') {
      this.reset();
    }
  }

  public update(dt: number): void {
    if (this.fadeDuration <= 0) {
      return;
    }
    this.fadeTimer += dt;
    const progress = Math.min(1, this.fadeTimer / this.fadeDuration);
    this.alpha = 1 - progress;
    if (progress >= 1) {
      this.reset();
    }
  }

  public reset(): void {
    this._mode = 'idle';
    this.previewText = '';
    this.fadeTimer = 0;
    this.fadeDuration = 0;
    this.alpha = 1;
    this.visible = false;
    this.title = '';
    this.changes = [];
    this.note = undefined;
    this.expanded = false;
  }
  public resize(width: number): void {
    this.width = width;
    this.reflow();
  }
  private summaryText(): string {
    if (this._mode === 'preview') {
      return this.previewText;
    }
    if (this._mode === 'idle') {
      return '';
    }
    const shortTitle = this.title.replace(/^上一招\s*·\s*/, '');
    let detail: string;
    if (this.changes.length === 0) {
      detail = this.note ?? '无节点变化';
    } else {
      const changesText = this.changes.map(describeCompactNodeChange).join('、');
      detail = this.note ? `${changesText}（${this.note}）` : changesText;
    }
    return `${shortTitle} ｜ ${detail}`;
  }

  private expandedLines(): string[] {
    const lines =
      this.changes.length === 0 ? ['未改变任何阴阳状态'] : this.changes.map(describeNodeChange);
    if (this.note) lines.unshift(this.note);
    return lines;
  }

  private reflow(): void {
    if (this.expanded) {
      const lines = this.expandedLines();
      const maxLineW = Math.max(
        estimateTextWidth(`${this.title}  收起`, RESULT_FONT_SIZE),
        ...lines.map((line) => estimateTextWidth(line, RESULT_FONT_SIZE)),
      );
      const pillWidth = Math.min(this.width, Math.max(228, Math.round(maxLineW + 40)));
      const pillX = Math.round((this.width - pillWidth) / 2);
      const height = 36 + Math.max(1, lines.length) * RESULT_LINE_HEIGHT;
      this.hitArea = {
        x: pillX,
        y: ACTION_RESULT_COLLAPSED_HEIGHT - height,
        width: pillWidth,
        height,
      };
      return;
    }

    const summary = this.summaryText();
    const pillWidth = Math.min(
      this.width,
      Math.max(180, Math.round(estimateTextWidth(summary, RESULT_FONT_SIZE) + 36)),
    );
    const pillX = Math.round((this.width - pillWidth) / 2);
    this.hitArea = {
      x: pillX,
      y: 0,
      width: pillWidth,
      height: ACTION_RESULT_COLLAPSED_HEIGHT,
    };
  }

  private drawCapsuleRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    width: number,
    height: number,
    radius: number,
    fillColor: string,
    strokeColor: string,
  ): void {
    const r = Math.max(0, Math.min(radius, width / 2, height / 2));
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(x, y, width, height, r);
    } else {
      ctx.rect(x, y, width, height);
    }
    ctx.fillStyle = fillColor;
    ctx.fill();
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  protected override renderSelf(ctx: CanvasRenderingContext2D): void {
    const area = this.hitArea!;
    ctx.save();
    if (this.expanded) {
      this.drawCapsuleRect(
        ctx,
        area.x,
        area.y,
        area.width,
        area.height,
        14,
        'rgba(10, 26, 33, 0.78)',
        'rgba(216, 184, 118, 0.36)',
      );
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = `${RESULT_FONT_SIZE}px ${THEME.font}`;
      ctx.fillStyle = THEME.muted;
      ctx.fillText(this.title, area.x + 16, area.y + 14);
      ctx.textAlign = 'right';
      ctx.fillStyle = THEME.jade;
      ctx.fillText('收起', area.x + area.width - 16, area.y + 14);
      ctx.textAlign = 'left';
      ctx.fillStyle = THEME.ivory;
      const lines = this.expandedLines();
      lines.forEach((line, index) =>
        ctx.fillText(line, area.x + 16, area.y + 36 + index * RESULT_LINE_HEIGHT),
      );
    } else {
      const isPreview = this._mode === 'preview';
      this.drawCapsuleRect(
        ctx,
        area.x,
        area.y,
        area.width,
        area.height,
        area.height / 2,
        isPreview ? 'rgba(10, 28, 34, 0.72)' : 'rgba(10, 26, 33, 0.54)',
        isPreview ? 'rgba(128, 214, 186, 0.52)' : 'rgba(216, 184, 118, 0.32)',
      );
      const summary = this.summaryText();
      const maxTextWidth = Math.max(80, area.width - 24);
      const fontSize =
        estimateTextWidth(summary, RESULT_FONT_SIZE) > maxTextWidth ? 11 : RESULT_FONT_SIZE;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `${fontSize}px ${THEME.font}`;
      ctx.fillStyle = isPreview ? '#d6fff0' : THEME.ivory;
      ctx.fillText(summary, area.x + area.width / 2, area.y + area.height / 2);
    }
    ctx.restore();
  }
}
