import { describe, it, expect } from 'vitest';
import { Container } from '../../src/minigame/scene/container.js';
import {
  bindBrowserTouchCancel,
  InputManager,
  TouchEventLike,
} from '../../src/minigame/scene/input-manager.js';
import { Button } from '../../src/minigame/scene/button.js';
import { Node } from '../../src/minigame/scene/node.js';

/** 一个 100x40、以原点为中心的交互节点，挂在屏幕 (100, 100) 处。 */
function createInteractiveNode(): Node {
  const node = new Node();
  node.x = 100;
  node.y = 100;
  node.hitArea = { x: -50, y: -20, width: 100, height: 40 };
  return node;
}

/** 模拟 `wx` 的触摸事件源：记录回调，由测试手动发事件。 */
class FakeTouchSource {
  private startHandler?: (event: TouchEventLike) => void;
  private endHandler?: (event: TouchEventLike) => void;
  private cancelHandler?: (event: TouchEventLike) => void;

  public onTouchStart(callback: (event: TouchEventLike) => void): void {
    this.startHandler = callback;
  }

  public onTouchEnd(callback: (event: TouchEventLike) => void): void {
    this.endHandler = callback;
  }

  public emitStart(event: TouchEventLike): void {
    this.startHandler?.(event);
  }

  public onTouchCancel(callback: (event: TouchEventLike) => void): void {
    this.cancelHandler = callback;
  }

  public emitCancel(event: TouchEventLike = {}): void {
    this.cancelHandler?.(event);
  }

  public emitEnd(event: TouchEventLike): void {
    this.endHandler?.(event);
  }
}

describe('Minigame InputManager: 触摸取消复位', () => {
  /** 挂一个真实 `Button`（自带 `_pressed` 与 `onPress` / `onRelease` 配对）。 */
  function mountButton(options?: {
    onPress?: () => void;
    onRelease?: () => void;
    onTap?: () => void;
  }): { input: InputManager; button: Button } {
    const stage = new Container();
    const button = new Button({
      label: '吸纳',
      onPress: options?.onPress,
      onRelease: options?.onRelease,
      onTap: options?.onTap,
    });
    button.x = 100;
    button.y = 100;
    stage.addChild(button);
    return { input: new InputManager(stage), button };
  }

  it('来电 / 切后台收回触摸：按压态复位、不发 onTap、按住预览结束', () => {
    const events: string[] = [];
    const { input, button } = mountButton({
      onPress: () => events.push('press'),
      onRelease: () => events.push('release'),
      onTap: () => events.push('tap'),
    });

    input.handleTouchStart(100, 100);
    expect(button.isPressed).toBe(true);
    expect(events).toEqual(['press']);

    input.handleTouchCancel();
    expect(button.isPressed).toBe(false);
    // 取消不是点击：只复位按压态（按住预览靠这条 release 收尾）。
    expect(events).toEqual(['press', 'release']);
  });

  it('复位整棵子树：丢事件导致状态失同步时，没被按住的按钮也一并复位', () => {
    const { input, button } = mountButton();
    const stage = button.parent!;
    const stale = new Button({ label: '破' });
    stale.x = 260;
    stale.y = 100;
    stage.addChild(stale);

    input.handleTouchStart(100, 100);
    stale.press();
    expect(button.isPressed).toBe(true);
    expect(stale.isPressed).toBe(true);

    input.handleTouchCancel();
    expect(button.isPressed).toBe(false);
    expect(stale.isPressed).toBe(false);
    expect(stale.scaleX).toBe(1);
  });

  it('取消后的抬起不再算一次点击', () => {
    const taps: string[] = [];
    const { input } = mountButton({ onTap: () => taps.push('tap') });

    input.handleTouchStart(100, 100);
    input.handleTouchCancel();
    input.handleTouchEnd(100, 100);

    expect(taps).toEqual([]);
  });

  it('宿主提供 onTouchCancel 时由它驱动复位（微信端 wx.onTouchCancel）', () => {
    const { input, button } = mountButton();
    const source = new FakeTouchSource();
    input.bindTouchEvents(source);

    source.emitStart({ touches: [{ clientX: 100, clientY: 100 }] });
    expect(button.isPressed).toBe(true);

    source.emitCancel();
    expect(button.isPressed).toBe(false);
  });

  it('浏览器端：pointercancel 与 window blur 都能触发取消（无指针事件时加绑 touchend）', () => {
    const listeners = new Map<string, () => void>();
    const canvas = {
      addEventListener(type: string, listener: () => void) {
        listeners.set(type, listener);
      },
    };
    const windowHost = {
      addEventListener(type: string, listener: () => void) {
        listeners.set(`window:${type}`, listener);
      },
    };
    let cancelled = 0;
    bindBrowserTouchCancel(canvas, windowHost, () => {
      cancelled += 1;
    });

    listeners.get('pointercancel')?.();
    listeners.get('window:blur')?.();
    expect(cancelled).toBe(2);
    // `PointerEvent` 存在时不该再绑 `touchend`（每次抬起都会误判成取消）。
    expect(listeners.has('touchend')).toBe(typeof globalThis.PointerEvent === 'undefined');
  });
});

describe('Minigame InputManager: touch dispatch', () => {
  it('dispatches touch start/end to the hit node with screen coordinates', () => {
    const stage = new Container();
    const node = createInteractiveNode();
    const starts: [number, number][] = [];
    const ends: [number, number][] = [];
    node.onTouchStart = (x, y) => starts.push([x, y]);
    node.onTouchEnd = (x, y) => ends.push([x, y]);
    stage.addChild(node);
    const input = new InputManager(stage);

    input.handleTouchStart(120, 110);
    input.handleTouchEnd(120, 110);

    expect(starts).toEqual([[120, 110]]);
    expect(ends).toEqual([[120, 110]]);
  });

  it('dispatches nothing when the touch misses every hit area', () => {
    const stage = new Container();
    const node = createInteractiveNode();
    const starts: [number, number][] = [];
    node.onTouchStart = (x, y) => starts.push([x, y]);
    stage.addChild(node);
    const input = new InputManager(stage);

    input.handleTouchStart(0, 0);
    input.handleTouchEnd(0, 0);

    expect(starts).toEqual([]);
  });

  it('fires onTap when the touch starts and ends on the same node', () => {
    const stage = new Container();
    const node = createInteractiveNode();
    const taps: [number, number][] = [];
    node.onTap = (x, y) => taps.push([x, y]);
    stage.addChild(node);
    const input = new InputManager(stage);

    input.handleTouchStart(120, 110);
    input.handleTouchEnd(125, 115);

    expect(taps).toEqual([[125, 115]]);
  });

  it('does not fire onTap when the finger lifts outside the node', () => {
    const stage = new Container();
    const node = createInteractiveNode();
    const taps: [number, number][] = [];
    node.onTap = (x, y) => taps.push([x, y]);
    stage.addChild(node);
    const input = new InputManager(stage);

    input.handleTouchStart(120, 110);
    input.handleTouchEnd(0, 0);

    expect(taps).toEqual([]);
  });

  it('finger moves out of the node and lifts elsewhere: release still reaches the pressed node', () => {
    // 按下后移出再抬指也要复位按压态（取消预览 / 按压缩放）。
    const stage = new Container();
    const node = createInteractiveNode();
    const ends: [number, number][] = [];
    const taps: [number, number][] = [];
    node.onTouchEnd = (x, y) => ends.push([x, y]);
    node.onTap = (x, y) => taps.push([x, y]);
    stage.addChild(node);
    const input = new InputManager(stage);

    input.handleTouchStart(120, 110);
    input.handleTouchEnd(0, 0);

    expect(ends).toEqual([[0, 0]]);
    expect(taps).toEqual([]);
  });

  it('does not fire onTap when the touch starts outside the node', () => {
    const stage = new Container();
    const node = createInteractiveNode();
    const taps: [number, number][] = [];
    node.onTap = (x, y) => taps.push([x, y]);
    stage.addChild(node);
    const input = new InputManager(stage);

    input.handleTouchStart(0, 0);
    input.handleTouchEnd(120, 110);

    expect(taps).toEqual([]);
  });

  it('delivers the touch only to the top-most overlapping node', () => {
    const stage = new Container();
    const under = createInteractiveNode();
    const over = createInteractiveNode();
    const taps: string[] = [];
    under.onTap = () => taps.push('under');
    over.onTap = () => taps.push('over');
    stage.addChild(under);
    stage.addChild(over);
    const input = new InputManager(stage);

    input.handleTouchStart(120, 110);
    input.handleTouchEnd(120, 110);

    expect(taps).toEqual(['over']);
  });

  it('tracks pointer hover enter/leave without flickering inside the same node', () => {
    const stage = new Container();
    const node = createInteractiveNode();
    const events: string[] = [];
    node.onHoverEnter = () => events.push('enter');
    node.onHoverLeave = () => events.push('leave');
    stage.addChild(node);
    const input = new InputManager(stage);

    input.handlePointerMove(110, 100);
    input.handlePointerMove(120, 105);
    expect(events).toEqual(['enter']);

    // 按住期间移动不切走悬停目标
    input.handleTouchStart(120, 105);
    input.handlePointerMove(0, 0);
    expect(events).toEqual(['enter']);
    input.handleTouchEnd(120, 105);

    input.handlePointerMove(0, 0);
    expect(events).toEqual(['enter', 'leave']);

    input.handlePointerMove(110, 100);
    input.handlePointerLeave();
    expect(events).toEqual(['enter', 'leave', 'enter', 'leave']);
  });
});

describe('Minigame InputManager: wx touch event source', () => {
  it('translates wx touch events into hit-test dispatch', () => {
    const stage = new Container();
    const node = createInteractiveNode();
    const starts: [number, number][] = [];
    const taps: [number, number][] = [];
    node.onTouchStart = (x, y) => starts.push([x, y]);
    node.onTap = (x, y) => taps.push([x, y]);
    stage.addChild(node);
    const input = new InputManager(stage);
    const source = new FakeTouchSource();
    input.bindTouchEvents(source);

    source.emitStart({ touches: [{ clientX: 120, clientY: 110 }] });
    // 手指抬起：触点只在 changedTouches 里，touches 为空。
    source.emitEnd({ touches: [], changedTouches: [{ clientX: 122, clientY: 112 }] });

    expect(starts).toEqual([[120, 110]]);
    expect(taps).toEqual([[122, 112]]);
  });

  it('ignores touch events that carry no touch point', () => {
    const stage = new Container();
    const node = createInteractiveNode();
    const starts: [number, number][] = [];
    node.onTouchStart = (x, y) => starts.push([x, y]);
    stage.addChild(node);
    const input = new InputManager(stage);
    const source = new FakeTouchSource();
    input.bindTouchEvents(source);

    source.emitStart({ touches: [] });
    source.emitStart({});

    expect(starts).toEqual([]);
  });
});
