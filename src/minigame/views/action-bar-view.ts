/**
 * 操作面板视图（Layer 3）：把 `TurnManager` 的当前合法动作候选投影成一组按钮。
 *
 * 数据流是单向的（`docs/LLD.md` §4）：本视图只读 `getAvailableActions()` 排版，
 * 点击后把候选载荷原样交给 `executeAction()`；不缓存、不改写任何核心状态。
 *
 * 构造后需调用一次 `refresh()` 完成首次投影（`GameScene` 在 `startTurn()` 之后调用）；
 * 之后每次动作结算由订阅的核心事件自动重新投影。
 *
 * 自动尺寸、按压缩放与禁用态由 `Button` 提供；本视图只负责「谁可用、怎么排、点了交给谁」。
 */

import { ActionPayload } from '../../core/types/domain.js';
import { TurnManager, TurnPhase } from '../../core/logic/TurnManager.js';
import { formatActionButton } from '../action-button-formatter.js';
import { Button } from '../scene/button.js';
import { Container } from '../scene/container.js';
import { Node } from '../scene/node.js';

/** 默认单行最多按钮数。 */
const DEFAULT_MAX_COLUMNS = 2;
/** 默认按钮水平/垂直间距。 */
const DEFAULT_GAP_X = 12;
const DEFAULT_GAP_Y = 12;
const DISMISS_DURATION = 0.09;
const DISMISS_SLIDE_Y = 14;

export interface ActionBarViewOptions {
  /** 核心状态机：本视图的唯一数据来源与动作出口。 */
  readonly turnManager: TurnManager;
  /** 面板可用宽度（父坐标系），按钮按列等宽铺满。 */
  readonly width: number;
  /** 面板顶边在父坐标系里的 y，默认 0。 */
  readonly y?: number;
  /** 单行最多按钮数，默认 2。 */
  readonly maxColumns?: number;
  readonly gapX?: number;
  readonly gapY?: number;
  /** 是否允许玩家操作（如非玩家回合置 false）；默认 true。 */
  readonly interactive?: boolean;
}

export class ActionBarView extends Container {
  /** 面板是否允许玩家操作；改完需调用 `refresh()` 重新投影。 */
  public interactive: boolean;
  /**
   * 按住 / 松开按钮的预览回调（票 04）：按下时传出该候选动作，松开或取消时传 `null`。
   * 面板只负责「哪一个候选被按住」，预览的落点与幽灵态归 `GameScene` 处理。
   */
  public onPreview?: (action: ActionPayload | null) => void;

  private readonly turnManager: TurnManager;
  private availableWidth: number;
  private readonly maxColumns: number;
  private readonly gapX: number;
  private readonly gapY: number;
  /** 按动作键复用按钮，避免每次重排都重建节点（保住按压反馈与节点身份）。 */
  private readonly buttonsByKey = new Map<string, Button>();
  /** 当前排版顺序的按钮（与 `getAvailableActions()` 顺序一致）。 */
  private readonly buttons: Button[] = [];
  /** 最近一次排版的实测内容高度（按钮总高 + 行间距）；无按钮时为 0。 */
  private _contentHeight = 0;
  private hoveredKey: string | null = null;
  private pressedKey: string | null = null;
  private activePreviewKey: string | null = null;
  private readonly actionsByKey = new Map<string, ActionPayload>();
  private _dismissing = false;
  private _dismissElapsed = 0;
  private _dismissDuration = DISMISS_DURATION;
  private _baseY = 0;
  private readonly unsubscribes: (() => void)[] = [];

  public constructor(options: ActionBarViewOptions) {
    super();
    this.turnManager = options.turnManager;
    this.availableWidth = options.width;
    this.maxColumns = options.maxColumns ?? DEFAULT_MAX_COLUMNS;
    this.gapX = options.gapX ?? DEFAULT_GAP_X;
    this.gapY = options.gapY ?? DEFAULT_GAP_Y;
    this.interactive = options.interactive ?? true;
    this.y = options.y ?? 0;
    this._baseY = this.y;
    // 订阅核心事件：回合一旦结算，按钮立刻置灰，不会留下能点的陈旧按钮。
    this.unsubscribes.push(
      this.turnManager.getEventBus().on('action:executed', () => this.refresh()),
    );
  }

  public get isDismissing(): boolean {
    return this._dismissing;
  }

  public override hitTest(x: number, y: number): Node | null {
    if (!this.interactive || this._dismissing) {
      return null;
    }
    return super.hitTest(x, y);
  }

  /** 展示面板并复位任意残留收起动效与按压态。 */
  public showAt(y: number): void {
    this._dismissing = false;
    this._dismissElapsed = 0;
    this._baseY = y;
    this.y = y;
    this.alpha = 1;
    this.visible = true;
    this.interactive = true;
  }

  /** 点击触发后立即禁止交互、清理残留按压态并平滑收起。 */
  public dismiss(duration = DISMISS_DURATION): void {
    this.interactive = false;
    this.clearInteractionState();
    if (!this.visible) {
      this._dismissing = false;
      return;
    }
    if (duration <= 0) {
      this.hideImmediate();
      return;
    }
    this._baseY = this.y;
    this._dismissElapsed = 0;
    this._dismissDuration = duration;
    this._dismissing = true;
  }

  /** 立即隐藏面板并清理所有交互态（回合切换 / 重开 / 终局用）。 */
  public hideImmediate(): void {
    this._dismissing = false;
    this._dismissElapsed = 0;
    this.clearInteractionState();
    this.visible = false;
    this.interactive = false;
    this.alpha = 1;
  }

  /** 推进收起动效时钟（秒）。 */
  public update(dt: number): void {
    if (!this._dismissing) {
      return;
    }
    this._dismissElapsed += dt;
    const progress = Math.min(1, this._dismissElapsed / Math.max(0.001, this._dismissDuration));
    const eased = 1 - (1 - progress) * (1 - progress);
    this.alpha = 1 - eased;
    this.y = this._baseY + DISMISS_SLIDE_Y * eased;
    if (progress >= 1) {
      this._dismissing = false;
      this.visible = false;
      this.alpha = 1;
      this.y = this._baseY;
    }
  }

  /** 清理按钮按压/悬停残留态与当前预览。 */
  public clearInteractionState(): void {
    this.hoveredKey = null;
    this.pressedKey = null;
    for (const button of this.buttonsByKey.values()) {
      button.resetInteractionState();
    }
    if (this.activePreviewKey !== null) {
      this.activePreviewKey = null;
      this.onPreview?.(null);
    }
  }

  /** 当前排版的按钮，顺序与候选动作一致。 */
  public getButtons(): readonly Button[] {
    return this.buttons;
  }

  /** 最近一次排版的实测内容高度：调用方据此把面板底对齐到安全区，不预留空高。 */
  public get contentHeight(): number {
    return this._contentHeight;
  }

  /** Reflow existing buttons and their hit regions when the viewport changes. */
  public resize(width: number): void {
    this.availableWidth = width;
    this.layout();
  }

  /**
   * 按 `TurnManager` 的最新候选动作重新投影：
   * 新候选补按钮、消失的候选摘按钮、当前不可执行的候选一律置灰。
   */
  public refresh(): void {
    const actions = this.turnManager.getAvailableActions();
    const enabled = this.canExecuteNow();

    const liveKeys = new Set(actions.map(actionKey));
    for (const [key, button] of this.buttonsByKey) {
      if (!liveKeys.has(key)) {
        this.removeChild(button);
        this.buttonsByKey.delete(key);
        this.actionsByKey.delete(key);
        if (this.hoveredKey === key) this.hoveredKey = null;
        if (this.pressedKey === key) this.pressedKey = null;
      }
    }

    this.buttons.length = 0;
    for (const action of actions) {
      const key = actionKey(action);
      this.actionsByKey.set(key, action);
      let button = this.buttonsByKey.get(key);
      if (button === undefined) {
        button = this.createButton(key, action);
        this.buttonsByKey.set(key, button);
        this.addChild(button);
      }
      button.disabled = !enabled;
      this.buttons.push(button);
    }
    if (!enabled) {
      this.clearInteractionState();
    } else {
      this.syncPreview();
    }

    this.layout();
  }

  /** 退订核心事件（场景销毁时调用）。 */
  public dispose(): void {
    this.clearInteractionState();
    for (const unsubscribe of this.unsubscribes) {
      unsubscribe();
    }
    this.unsubscribes.length = 0;
  }

  private createButton(key: string, action: ActionPayload): Button {
    const formatted = formatActionButton(action);
    return new Button({
      label: formatted.label,
      subLabel: formatted.subLabel,
      color: formatted.color,
      onHoverEnter: () => {
        this.hoveredKey = key;
        this.syncPreview();
      },
      onHoverLeave: () => {
        if (this.hoveredKey === key) {
          this.hoveredKey = null;
          this.syncPreview();
        }
      },
      onPress: () => {
        this.pressedKey = key;
        this.syncPreview();
      },
      onRelease: () => {
        if (this.pressedKey === key) {
          this.pressedKey = null;
          this.syncPreview();
        }
      },
      onTap: () => this.dispatch(action),
    });
  }

  private syncPreview(): void {
    const desiredKey = this.pressedKey ?? this.hoveredKey;
    if (desiredKey === this.activePreviewKey) {
      return;
    }
    this.activePreviewKey = desiredKey;
    const action = desiredKey === null ? null : (this.actionsByKey.get(desiredKey) ?? null);
    this.onPreview?.(action);
  }

  /** 派发前再校验一次：只有仍处于可执行阶段、且仍是候选的动作才会提交给核心。 */
  private dispatch(action: ActionPayload): void {
    if (!this.canExecuteNow()) {
      return;
    }
    if (!this.turnManager.getAvailableActions().some((c) => actionKey(c) === actionKey(action))) {
      return;
    }
    this.clearInteractionState();
    this.turnManager.executeAction(action);
  }

  /** 核心当前是否接受动作提交：面板可交互、非终局，且处于动作执行阶段。 */
  private canExecuteNow(): boolean {
    if (!this.interactive) {
      return false;
    }
    if (this.turnManager.getState().isGameOver) {
      return false;
    }
    return this.turnManager.getCurrentPhase() === TurnPhase.EXECUTE_ACTION;
  }

  /** 等宽网格排版：`columns` 列、行内垂直居中，行高取该行最高的按钮。 */
  private layout(): void {
    const count = this.buttons.length;
    if (count === 0) {
      this._contentHeight = 0;
      return;
    }
    const columns = Math.max(1, Math.min(this.maxColumns, count));
    const cellWidth = Math.floor((this.availableWidth - (columns - 1) * this.gapX) / columns);
    const rowHeights: number[] = [];
    for (let index = 0; index < count; index += 1) {
      const row = Math.floor(index / columns);
      rowHeights[row] = Math.max(rowHeights[row] ?? 0, this.buttons[index].height);
    }

    let cursor = 0;
    for (let row = 0; row < rowHeights.length; row += 1) {
      const rowHeight = rowHeights[row];
      for (let column = 0; column < columns; column += 1) {
        const index = row * columns + column;
        if (index >= count) {
          break;
        }
        const button = this.buttons[index];
        button.width = cellWidth;
        button.x = column * (cellWidth + this.gapX) + cellWidth / 2;
        button.y = cursor + rowHeight / 2;
      }
      cursor += rowHeight + this.gapY;
    }
    // cursor 末尾多算了一行间距，扣回去得到实测内容高度。
    this._contentHeight = cursor - this.gapY;
  }
}

/** 动作键：逐字段标识一个载荷，用于把候选与已排版的按钮对上。 */
function actionKey(action: ActionPayload): string {
  return [
    action.actionType,
    action.player,
    action.element ?? '',
    action.sourceElement ?? '',
    action.polarity ?? '',
    action.consumePolarity ?? '',
  ].join('|');
}
