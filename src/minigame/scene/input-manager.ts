import { Node } from './node.js';

/** 微信小游戏触摸事件里本层用到的字段（`touches` / `changedTouches` 均为触点列表）。 */
export interface TouchEventLike {
  touches?: ReadonlyArray<{ clientX: number; clientY: number }>;
  changedTouches?: ReadonlyArray<{ clientX: number; clientY: number }>;
}

/** 触摸事件源：`wx` 在结构上满足本接口。 */
export interface TouchEventSource {
  onTouchStart(callback: (event: TouchEventLike) => void): void;
  onTouchEnd(callback: (event: TouchEventLike) => void): void;
  /** 可选：宿主支持触摸取消时提供（`wx.onTouchCancel`）。 */
  onTouchCancel?(callback: (event: TouchEventLike) => void): void;
}

/**
 * 触控调度器：把屏幕触摸输入翻译成场景树上的命中检测与事件派发。
 *
 * 派发规则：命中检测自顶向下，事件只交给**首个**命中的节点，不会冒泡到祖先、也不会穿透到下层兄弟
 * 节点（即「阻止冒泡 / 阻止穿透」）。回调收到的坐标是屏幕坐标。引擎只跟踪单指（首个触点）。
 */
export class InputManager {
  /** 本次触摸按下时命中的节点；抬起时与同一节点重合才算一次点击。 */
  private pressedNode: Node | null = null;
  /** 当前悬停命中的节点（仅桌面/鼠标指针移动使用）。 */
  private hoveredNode: Node | null = null;

  public constructor(private readonly stage: Node) {}

  public handleTouchStart(screenX: number, screenY: number): void {
    const target = this.stage.hitTest(screenX, screenY);
    this.pressedNode = target;
    target?.onTouchStart?.(screenX, screenY);
  }

  public handleTouchEnd(screenX: number, screenY: number): void {
    const target = this.stage.hitTest(screenX, screenY);
    const pressed = this.pressedNode;
    this.pressedNode = null;
    // 抬起事件恒定回给「按下时命中的节点」：手指移出按钮后抬起也要复位按压态（`Button` 的已知边界）。
    // 命中 `target` 只在它与按下节点同一时才有意义，避免误给从未按下的节点发抬起。
    pressed?.onTouchEnd?.(screenX, screenY);
    if (pressed !== null && pressed === target) {
      pressed.onTap?.(screenX, screenY);
    }
  }

  /**
   * 触摸被系统收回（来电 / 切后台 / 手势被系统接管）：只复位按压态，**不**当作抬起也不发 `onTap`。
   * 复位整棵子树而不是只复位按下节点：丢事件时按压态可能已经与 `pressedNode` 不一致。
   */
  public handleTouchCancel(): void {
    this.pressedNode = null;
    this.cancelPressed(this.stage);
  }

  /** 递归通知子树里的节点取消按压（`Button` 借此复位 `_pressed` 与按压缩放）。 */
  private cancelPressed(node: Node): void {
    node.onTouchCancel?.();
    for (const child of node.children) {
      this.cancelPressed(child);
    }
  }

  /** 鼠标/指针移动：同一节点内移动不重复触发，避免悬停高亮闪烁；按住期间不切换悬停目标。 */
  public handlePointerMove(screenX: number, screenY: number): void {
    if (this.pressedNode !== null) {
      return;
    }
    const target = this.stage.hitTest(screenX, screenY);
    if (target === this.hoveredNode) {
      return;
    }
    const prev = this.hoveredNode;
    this.hoveredNode = target;
    prev?.onHoverLeave?.(screenX, screenY);
    target?.onHoverEnter?.(screenX, screenY);
  }

  /** 指针离开画布或取消时清理悬停态。 */
  public handlePointerLeave(): void {
    if (this.hoveredNode === null) {
      return;
    }
    const prev = this.hoveredNode;
    this.hoveredNode = null;
    prev.onHoverLeave?.(-1, -1);
  }

  /** 绑定 `wx.onTouchStart` / `wx.onTouchEnd` 风格的事件源。 */
  public bindTouchEvents(source: TouchEventSource): void {
    source.onTouchStart((event) => {
      const point = firstTouch(event, false);
      if (point !== null) {
        this.handleTouchStart(point.x, point.y);
      }
    });
    source.onTouchEnd((event) => {
      const point = firstTouch(event, true);
      if (point !== null) {
        this.handleTouchEnd(point.x, point.y);
      }
    });
    if (typeof source.onTouchCancel === 'function') {
      source.onTouchCancel(() => this.handleTouchCancel());
    }
  }
}

/**
 * 取首个触点坐标。抬起事件优先读 `changedTouches`（此时 `touches` 里剩下的是别的仍按着的手指）。
 */
function firstTouch(
  event: TouchEventLike,
  preferChanged: boolean,
): { x: number; y: number } | null {
  const primary = preferChanged ? event.changedTouches : event.touches;
  const fallback = preferChanged ? event.touches : event.changedTouches;
  const touch = primary?.[0] ?? fallback?.[0];
  return touch === undefined ? null : { x: touch.clientX, y: touch.clientY };
}

/** 浏览器 / 预览端的事件目标（`EventTarget` 的结构子集，便于测试注入）。 */
export interface CancelEventTarget {
  addEventListener(type: string, listener: () => void): void;
}

/**
 * 浏览器 / 预览端的取消兜底：微信端走 `wx.onTouchCancel`（见 `bindTouchEvents`），
 * 这里对应 `pointercancel`；宿主没有指针事件时退化成 `touchend` + `window` 的 `blur`。
 */
export function bindBrowserTouchCancel(
  canvas: CancelEventTarget | null,
  windowHost: CancelEventTarget | null,
  onCancel: () => void,
): void {
  if (canvas !== null) {
    canvas.addEventListener('pointercancel', onCancel);
    if (typeof globalThis.PointerEvent === 'undefined') {
      canvas.addEventListener('touchend', onCancel);
    }
  }
  windowHost?.addEventListener('blur', onCancel);
}
