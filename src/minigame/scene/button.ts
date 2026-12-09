/**
 * 轻量交互按钮组件（Layer 3）：自动尺寸 + 按压缩放反馈 + 禁用态 + `onTap` 回调。
 *
 * 尺寸策略：标题与副标题按字号估算文本宽度（口径见 `text-metrics.ts`：全角 1.2 倍字号、
 * 其余 0.6 倍的上界），加上内边距得到自动尺寸；`hitArea` 始终以节点原点为中心，因此按钮的
 * `x` / `y` 即按钮中心。
 * 命中检测、局部变换与渲染顺序由 `Node` 提供，见 `docs/HLD.md` §2 Layer 3。
 *
 * 抬起回调由 `InputManager` 恒定回给**按下时命中的节点**，因此手指移出按钮后抬起也会复位按压态；
 * 调用方仍可在需要时手动调用 `release()`（例如预览宿主在指针取消时兜底）。
 */

import { estimateTextWidth } from '../text-metrics.js';
import { drawPanel, THEME } from '../theme.js';
import { Node } from './node.js';

/** 按钮内边距与字号（舒展留白 + 清晰易读）。 */
const PADDING_X = 16;
const PADDING_Y = 12;
const LABEL_FONT_SIZE = 15;
const SUB_LABEL_FONT_SIZE = 11;
const LABEL_LINE_HEIGHT = 22;
const SUB_LABEL_LINE_HEIGHT = 16;
/** 最小按钮宽度，保证短标签也有可点面积。 */
const MIN_WIDTH = 80;

/** 按下时的缩放系数（干脆的 0.97× 触觉微缩）。 */
const DEFAULT_PRESS_SCALE = 0.97;

/** 未被选中时按钮描边与文字的颜色。 */
const DEFAULT_COLOR = THEME.jade;

const SUB_LABEL_COLOR = THEME.muted;
/** 禁用态描边与文字颜色。 */
const DISABLED_COLOR = THEME.edge;

export interface ButtonOptions {
  /** 主标题，如【吸纳】。 */
  readonly label: string;
  /** 副标题，如“生火(阳)+1”。 */
  readonly subLabel?: string;
  /** 主标题与描边颜色。 */
  readonly color?: string;
  /** 覆盖自动宽度。 */
  readonly width?: number;
  /** 覆盖自动高度。 */
  readonly height?: number;
  /** 初始是否置灰禁用（禁用时不可点击、不响应按压）。 */
  readonly disabled?: boolean;
  /** 按下时的缩放系数，默认 0.97。 */
  readonly pressScale?: number;
  /** 悬停进入回调（桌面指针悬停且未禁用时触发）。 */
  readonly onHoverEnter?: (button: Button) => void;
  /** 悬停离开回调。 */
  readonly onHoverLeave?: (button: Button) => void;
  /** 按下回调（命中并按下时触发，禁用态不触发）；用于「按住预览」这类交互。 */
  readonly onPress?: (button: Button) => void;
  /** 抬起 / 取消回调（与 `onPress` 配对，含手指移出后抬起的手动 / 自动复位）。 */
  readonly onRelease?: (button: Button) => void;
  readonly onTap?: (button: Button) => void;
}

export class Button extends Node {
  public readonly label: string;
  public readonly subLabel: string;
  public readonly color: string;
  /** 按下时的缩放系数。 */
  public pressScale: number;

  private readonly tapHandler?: (button: Button) => void;
  private readonly pressHandler?: (button: Button) => void;
  private readonly releaseHandler?: (button: Button) => void;
  private readonly hoverEnterHandler?: (button: Button) => void;
  private readonly hoverLeaveHandler?: (button: Button) => void;
  private _disabled: boolean;
  private _pressed = false;
  private _hovered = false;
  private _width: number;
  private _height: number;

  public constructor(options: ButtonOptions) {
    super();
    this.label = options.label;
    this.subLabel = options.subLabel ?? '';
    this.color = options.color ?? DEFAULT_COLOR;
    this.tapHandler = options.onTap;
    this.pressHandler = options.onPress;
    this.releaseHandler = options.onRelease;
    this.hoverEnterHandler = options.onHoverEnter;
    this.hoverLeaveHandler = options.onHoverLeave;
    this.pressScale = options.pressScale ?? DEFAULT_PRESS_SCALE;
    this._disabled = options.disabled ?? false;
    this._width = options.width ?? autoWidth(this.label, this.subLabel);
    this._height = options.height ?? autoHeight(this.subLabel);
    this.applySize();
    // `InputManager` 派发触摸与悬停事件，这里统一包一层状态守卫避免重复触发。
    this.onTouchStart = () => this.press();
    this.onTouchEnd = () => this.release();
    // 触摸被系统收回（来电 / 切后台）：复位按压态，但不触发 `onTap`。
    this.onTouchCancel = () => this.release();
    this.onHoverEnter = () => this.enterHover();
    this.onHoverLeave = () => this.leaveHover();
    this.onTap = () => {
      if (!this._disabled) {
        this.tapHandler?.(this);
      }
    };
  }

  /** 禁用态：置灰、不响应按压、不派发 `onTap`。 */
  public get disabled(): boolean {
    return this._disabled;
  }

  public set disabled(value: boolean) {
    this._disabled = value;
    if (value) {
      this.leaveHover();
      this.release();
    }
  }

  public get isPressed(): boolean {
    return this._pressed;
  }

  public get isHovered(): boolean {
    return this._hovered;
  }

  public get width(): number {
    return this._width;
  }

  /** 改尺寸时同步把命中区重新居中到原点。 */
  public set width(value: number) {
    this._width = value;
    this.applySize();
  }

  public get height(): number {
    return this._height;
  }

  public set height(value: number) {
    this._height = value;
    this.applySize();
  }

  public getSize(): { width: number; height: number } {
    return { width: this._width, height: this._height };
  }

  /** 保持按下微缩（0.97×）期间命中矩形不随视觉缩水，避免边缘点击失灵。 */
  public override containsPoint(localX: number, localY: number): boolean {
    const area = this.hitArea;
    if (area === null) {
      return false;
    }
    const unscaledX = localX * this.scaleX;
    const unscaledY = localY * this.scaleY;
    return (
      unscaledX >= area.x &&
      unscaledX <= area.x + area.width &&
      unscaledY >= area.y &&
      unscaledY <= area.y + area.height
    );
  }

  /** 悬停进入（禁用时忽略，已悬停时不重复触发）。 */
  public enterHover(): void {
    if (this._disabled || this._hovered) {
      return;
    }
    this._hovered = true;
    this.hoverEnterHandler?.(this);
  }

  /** 悬停离开。 */
  public leaveHover(): void {
    if (!this._hovered) {
      return;
    }
    this._hovered = false;
    this.hoverLeaveHandler?.(this);
  }

  /** 按下：进入 0.97× 缩放反馈态（禁用时忽略，幂等保稳不闪烁）。 */
  public press(): void {
    if (this._disabled) {
      return;
    }
    this.scaleX = this.pressScale;
    this.scaleY = this.pressScale;
    if (this._pressed) {
      return;
    }
    this._pressed = true;
    this.pressHandler?.(this);
  }

  /** 抬起（或取消）：恢复常态缩放。 */
  public release(): void {
    this.scaleX = 1;
    this.scaleY = 1;
    if (!this._pressed) {
      return;
    }
    this._pressed = false;
    this.releaseHandler?.(this);
  }

  /** 面板收起/切换时静默清理全部残留按压与悬停态。 */
  public resetInteractionState(): void {
    this._pressed = false;
    this._hovered = false;
    this.scaleX = 1;
    this.scaleY = 1;
  }

  /** 画一个底色方块 + 描边 + 标题/副标题；变换与透明度已由 `Node.render` 就位。 */
  protected renderSelf(ctx: CanvasRenderingContext2D): void {
    const left = -this._width / 2;
    const top = -this._height / 2;
    const accent = this._disabled ? DISABLED_COLOR : this.color;
    const active = !this._disabled && (this._pressed || this._hovered || this.scaleX < 1);
    drawPanel(
      ctx,
      left,
      top,
      this._width,
      this._height,
      accent,
      this._disabled ? THEME.deep : active ? THEME.panelRaised : THEME.panel,
    );
    ctx.save();
    ctx.globalAlpha *= active ? 0.96 : 0.78;
    ctx.fillStyle = accent;
    const barHeight = Math.max(4, this._height - 22);
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(left + 10, top + 11, 3, barHeight, 1.5);
      ctx.fill();
    } else {
      ctx.fillRect(left + 10, top + 11, 3, barHeight);
    }
    ctx.restore();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = this._disabled ? DISABLED_COLOR : THEME.ivory;
    ctx.font = `bold ${LABEL_FONT_SIZE}px ${THEME.font}`;
    if (this.subLabel === '') {
      ctx.fillText(this.label, 0, 0);
    } else {
      ctx.fillText(this.label, 0, top + PADDING_Y + LABEL_LINE_HEIGHT / 2);
      ctx.fillStyle = this._disabled ? DISABLED_COLOR : SUB_LABEL_COLOR;
      ctx.font = `${SUB_LABEL_FONT_SIZE}px ${THEME.font}`;
      ctx.fillText(
        this.subLabel,
        0,
        top + PADDING_Y + LABEL_LINE_HEIGHT + SUB_LABEL_LINE_HEIGHT / 2,
      );
    }
  }

  /** 把命中区重新居中到原点。 */
  private applySize(): void {
    this.hitArea = {
      x: -this._width / 2,
      y: -this._height / 2,
      width: this._width,
      height: this._height,
    };
  }
}

/** 自动宽度：左右内边距 + 较长一行的文本宽度，且不小于最小宽度。 */
function autoWidth(label: string, subLabel: string): number {
  const contentWidth = Math.ceil(
    Math.max(
      estimateTextWidth(label, LABEL_FONT_SIZE),
      estimateTextWidth(subLabel, SUB_LABEL_FONT_SIZE),
    ),
  );
  return Math.max(MIN_WIDTH, PADDING_X * 2 + contentWidth);
}

/** 自动高度：上下内边距 + 标题行 + 有副标题时的副标题行。 */
function autoHeight(subLabel: string): number {
  const lines = subLabel === '' ? LABEL_LINE_HEIGHT : LABEL_LINE_HEIGHT + SUB_LABEL_LINE_HEIGHT;
  return PADDING_Y * 2 + lines;
}
