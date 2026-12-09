import {
  ActionType,
  BoardState,
  NodeData,
  NodeLevel,
  PlayerId,
  Polarity,
  WuXing,
  GENERATION_CYCLE,
  OVERCOMING_CYCLE,
} from '../../core/types/domain.js';
import { isNodeGuiYi, isNodeKangJi } from '../../core/logic/State.js';
import { CandidateTarget } from '../candidate-target.js';
import { isAttackAction } from '../action-semantics.js';
import { ENERGY_ORB_PALETTE, WUXING_PALETTE } from '../pixel-art.js';
import { estimateTextWidth } from '../text-metrics.js';
import { THEME } from '../theme.js';
import { Container } from '../scene/container.js';

/** 五行主印个数，也是相生环的边数。 */
const WUXING_COUNT = 5;
/** 相生环相邻方位夹角（2π / 5）。 */
const RING_STEP = (Math.PI * 2) / WUXING_COUNT;

/** 内环恒为己方盘（钉死 P1），外环恒为对方盘（钉死 P2）——ADR 0015。 */
const OWN_PLAYER: PlayerId = 'P1';
const OPPONENT_PLAYER: PlayerId = 'P2';
const BOARD_PLAYERS: readonly PlayerId[] = [OWN_PLAYER, OPPONENT_PLAYER];
/** 外环相对内环逆时针偏移的格数：每根射线上「己方克对方」（ADR 0015）。 */
const OUTER_RING_OFFSET = 2;

/** P1（己方阵）顺时针公转角速度（弧度/秒）。 */
export const P1_ORBIT_SPEED = 0.38;
/** P2（天道阵）逆时针公转角速度（弧度/秒）。 */
export const P2_ORBIT_SPEED = -0.32;

/** 2.5D 椭圆 y 轴压缩系数（水平环绕腰腹的立体轨道感）。 */
export const ELLIPSE_Y_SCALE = 0.42;
/** 前半圈太极能量球判定阈值：`sin(angle) > 0.1` 位于角色前方，`<= 0.1` 位于角色后方。 */
export const FRONT_ORB_SIN_THRESHOLD = 0.1;
/** 后半圈太极球近大远小缩放下限（最远端 `sin = -1`）。 */
export const BACK_ORB_DEPTH_SCALE = 0.85;
/** 前半圈太极球近大远小缩放上限（最近端 `sin = +1`）。 */
export const FRONT_ORB_DEPTH_SCALE = 1.08;
/** 天道（P2）阵心相对对称位整体下移占画布高度的比例（5.5%），与顶部 HUD 拉开呼吸空间并贴近中央天干。 */
export const P2_TOP_BREATHING_SHIFT_RATIO = 0.055;

/** 判断方位角是否落在前半圈（`sin(angle) > 0.1`，压在角色立绘前方）。 */
export function isFrontOrbAngle(angle: number): boolean {
  return Math.sin(angle) > FRONT_ORB_SIN_THRESHOLD;
}

/** 按 2.5D 纵深角 `sin(angle)` 计算球体近大远小透视缩放（后半圈约 0.85×，前半圈约 1.08×）。 */
export function orbDepthScale(angle: number): number {
  const t = Math.min(1, Math.max(0, (Math.sin(angle) + 1) / 2));
  return BACK_ORB_DEPTH_SCALE + (FRONT_ORB_DEPTH_SCALE - BACK_ORB_DEPTH_SCALE) * t;
}

/** 法盘双阵极坐标与 2.5D 椭圆布局参数（单位：像素 / 弧度）。 */
export interface BoardViewLayout {
  /** 战场对峙几何中心（双阵中心中点，兼作天干降临锚点）。 */
  centerX: number;
  centerY: number;
  /** 左下角玩家（P1）五行阵中心。 */
  p1CenterX: number;
  p1CenterY: number;
  /** 右上角天道（P2）五行阵中心。 */
  p2CenterX: number;
  p2CenterY: number;
  /** 己方阵（P1）水平长轴半径（兼容旧字段名 innerRadius）。 */
  innerRadius: number;
  /** 对方阵（P2）水平长轴半径（兼容旧字段名 outerRadius）。 */
  outerRadius: number;
  /** 2.5D 椭圆 y 轴压缩系数（默认 0.6）。 */
  ellipseYScale: number;
  /** 己方盘主印圆的视觉半径（对方盘按 `OPPONENT_SEAL_SCALE` 缩小）。 */
  sealSize: number;
  /** 首个方位（木）的角度，默认正上方。 */
  startAngle: number;
}

/** 视口自适应时，阵半径与主印半径占视口短边的比例。 */
const INNER_RADIUS_RATIO = 0.29;
const MAX_INNER_RADIUS = 120;
const SEAL_SIZE_RATIO = 0.044;
/**
 * 主印半径的可读性下限（像素）：可用高度宽裕时不再往小缩——再小鱼身上的等级就读不出来了。
 * `MIN_SEAL_COMPACT` 是内容区极矮（只剩一条缝）时的下限。
 */
const MIN_SEAL_READABLE = 14;
const MIN_SEAL_COMPACT = 4;
/** 避让把主印挤小了也不能低于可读性下限的这个比例：再小就不成其为法盘了，宁可让外溢稍稍越界。 */
const SEAL_READABILITY_FLOOR = 0.6;

/**
 * 对方盘主印与阵半径相对己方盘的缩放：天道在右上远景略小，仍一眼分得清主次。
 * 只改尺寸、不改亮度——「暗」已被等级通道征用（虚空 = 空心）。
 */
export const OPPONENT_SEAL_SCALE = 0.92;

/** 虚空描边的不透明度：只描边不填充，元素色淡到仍能读出身份（ADR 0018 的亮度阶梯最低档）。 */
const VOID_OUTLINE_ALPHA = 0.55;

/** 归一 / 亢极外圈：暖金底色与流转高光色（高光比底色亮，才读成「光」）。 */
export const GUIYI_RING_INK = { main: '#d8b876', light: '#ffe4a0' } as const;
/**
 * 归一 / 亢极外圈：柔和暖金径向微光晕（光心随节点独立时钟缓慢流转）。
 * 归一只有这一层；亢极（`layers === 2`）再叠一层元素色柔光与外扩涟漪，
 * 表达「满溢 / 泄露 / 不稳」。
 * `KANGJI_OVERFLOW_SCALE + AURA_FALLOFF` 是元素外溢相对主印中心的最大外沿（票 05 的 `resize` 避让口径）。
 */
const NODE_RING_SCALE = 1.13;
const NODE_RING_WIDTH_RATIO = 0.048;
/** 暖金微光晕流转一圈的秒数。 */
const GUIYI_FLOW_PERIOD = 4.5;
const KANGJI_OVERFLOW_SCALE = 1.6;
/** 柔光渐变在 `scale + AURA_FALLOFF` 处淡到 0（额外的柔和外沿）。 */
const AURA_FALLOFF = 0.25;
/** 亢极外溢涟漪的扩张速度（圈 / 秒）：7.5s 一圈，更慢。 */
const KANGJI_RIPPLE_SPEED = 1 / 7.5;
/** 亢极涟漪带的最大厚度（相对主印半径）。 */
const KANGJI_RIPPLE_THICKNESS = 0.16;
/** 亢极涟漪从主印内缘扩起。 */
const KANGJI_RIPPLE_INNER = 1.05;
/**
 * 元素外溢相对主印半径的最大外沿：柔光渐变的淡出半径。
 * 法盘底晕（`_drawEngraving`）、盘面上下外沿与 `resize` 的高度预算都拿它当口径（票 05）。
 */
export const NODE_AURA_OUTSET_RATIO = KANGJI_OVERFLOW_SCALE + AURA_FALLOFF;
/** 亢极涟漪能扩到的最外半径：再叠上最大厚度也不超过 `NODE_AURA_OUTSET_RATIO`。 */
const KANGJI_RIPPLE_OUTER = NODE_AURA_OUTSET_RATIO - KANGJI_RIPPLE_THICKNESS;

/**
 * 金环外沿相对主印半径的最大外沿（环半径 + 半线宽；线宽的 1px 下界最多再多 0.5px，按比例算即可）。
 * `resize` 的环间距按它预留：环是实线，与相邻主印压不得（票 05）。
 */
export const NODE_RING_OUTSET_RATIO = NODE_RING_SCALE + NODE_RING_WIDTH_RATIO / 2;

/** 阴阳槽位相对主印中心在阴/阳一侧的横向偏移（占主印半径的比例）。 */
const SLOT_SIDE_RATIO = 0.7;

/** 跨环最小间隙（像素）：两枚主印的环外沿之间留这一点，不留就贴着。 */
const BOARD_RING_CLEARANCE = 3;

/**
 * 归元图例的基线位置与字号（占主印半径的比例与像素下界）：`_drawGuiYuanLegend` 与 `resize` 的高度预算共用，
 * 免得「算高度」与「画在哪儿」各存一份。
 */
export const LEGEND_BASELINE_RATIO = 2.0;
export const LEGEND_FONT_RATIO = 0.55;
export const LEGEND_FONT_MIN = 11;

/**
 * 图例文字下沿相对主印半径的外沿（比例部分；主印很小时字号有像素下界，实际下沿更靠外）。
 * `resize` 的可用高度按它留底，图例才不会被操作栏或结果条压住。
 */
export const LEGEND_OUTSET_RATIO = LEGEND_BASELINE_RATIO + LEGEND_FONT_RATIO / 2;

/** 盘面上下各留的边距：法盘顶到内容区上沿、外沿到下沿（像素）。 */
const BOARD_EDGE_PADDING = 14;

/** 柔光半径随呼吸伸缩的区间（占主印半径）。 */
const CANDIDATE_GLOW_MIN_RATIO = 0.92;
const CANDIDATE_GLOW_MAX_RATIO = 1.24;
/**
 * 半身标记随呼吸胀缩的比例：底色本来就亮的节点（归一后的金最明显）上，加色填充一加就打到
 * 上限、明暗变化看不出来，于是再给一条不依赖底色的位移线索（仍在金环内侧）。 */
const CANDIDATE_SWELL_MIN_RATIO = 1;
const CANDIDATE_SWELL_MAX_RATIO = 1.08;
/** 候选呼吸周期（秒）：慢呼吸，一次往返远长于归一金环流光的一圈（4.5s）。 */
export const CANDIDATE_BREATH_PERIOD = 2.6;
/** 呼吸的最低 / 最高不透明度：全程可见（低位也保持色相），只是有节拍地深浅。 */
const CANDIDATE_BREATH_MIN = 0.6;
/** 呼吸的最高不透明度。 */
const CANDIDATE_BREATH_MAX = 1;

/**
 * 按住预览时候选标记的呼吸倍率（票 04）：加快节拍，在节点级常驻流动之上仍读得出「我正在预览这一下」。
 * 所有候选共用一条相位，做不到只加快被按住那一个；「是哪一下」由路径箭头与目标侧幽灵态指出。
 */
export const PREVIEW_BREATH_SPEED = 3;
/**
 * 幽灵态的绘制不透明度与被预览半身的淡化倍率：
 * 淡化当前将被替换的那半身，再在共用旋转局部坐标系内以新版 `drawEnergyFishHalf` 叠加呼吸透明度与高光描边。
 */
const GHOST_ALPHA = 0.88;
const GHOST_REPLACED_HALF_ALPHA = 0.25;
/** 候选半身流光的阴/阳冷暖主辉（阴侧偏冷清辉、阳侧偏暖金辉）。 */
const CANDIDATE_YIN_GLEAM = '#9fd4ff';
const CANDIDATE_YANG_GLEAM = '#ffe08a';
/**
 * 路径箭头的墨与线宽：复用候选标记的专属强调色（紫），与节点级状态的金色流光 / 元素外溢分开——
 * 箭头答的是「这一下走哪条线」，和「这里能打」（半身紫）属于同一层临时提示。
 */
const PREVIEW_ARROW_INK = THEME.candidateLit;
const PREVIEW_ARROW_ALPHA = 0.95;
const PREVIEW_ARROW_WIDTH_RATIO = 0.11;
const PREVIEW_ARROW_WIDTH_MIN = 2;
/** 内环相生弧箭相对内环外推的距离（占主印半径）：走到两环之间，不压主印也不压环带。 */
const PREVIEW_ARROW_RING_OFFSET = 0.9;
/** 箭头长度相对主印半径的区间（像素下界兜底）。 */
const PREVIEW_ARROW_HEAD_RATIO = 0.4;
const PREVIEW_ARROW_HEAD_MIN = 6;
/** 箭头的两撇相对箭尖长度的比例。 */
const PREVIEW_ARROW_BARB_RATIO = 0.7;
/** 相生弧箭两端的主印缩进上限（弧度）：主印在盘心张角超过它时按它截断。 */
const PREVIEW_ARROW_SEAL_ANGLE_MAX = 0.85;
/** 相生弧箭两端从主印中心各自缩进的比例（乘主印张角），留出与鱼形的间隙。 */
const PREVIEW_ARROW_PAD_RATIO = 0.35;
/** 能量头半径（占主印半径）。 */
const PREVIEW_ATTACK_HEAD_RATIO = 0.34;

/**
 * 调息漩涡：从当前点亮侧（大半径）螺旋一卷到对侧（小半径），像能量被卷进节点里。
 * 调息节点不可能归一（对侧必 ≤ 0），主印外没有金环占位，所以可以绕到 1.4 倍主印半径。
 */
const PREVIEW_CONVERT_VORTEX_OUTER_RATIO = 1.4;
const PREVIEW_CONVERT_VORTEX_INNER_RATIO = 0.95;
/** 除半圈位移外额外多绕的整圈数。 */
const PREVIEW_CONVERT_VORTEX_TURNS = 1;
/** 调息一股能量从源侧卷到对侧的秒数。 */
const PREVIEW_CONVERT_FLOW_PERIOD = 1.6;
/** 调息流动尾长（占整条螺旋的比例）。 */
const PREVIEW_CONVERT_TAIL_RATIO = 0.55;
/** 漩涡线宽（占主印半径）。 */
const PREVIEW_CONVERT_WIDTH_RATIO = 0.11;
/** 漩涡采样段数。 */
const PREVIEW_CONVERT_SAMPLES = 90;

export const DEFAULT_BOARD_LAYOUT: BoardViewLayout = {
  centerX: 0,
  centerY: 0,
  p1CenterX: -60,
  p1CenterY: 100,
  p2CenterX: 60,
  p2CenterY: -100,
  innerRadius: 106,
  outerRadius: 97.52,
  ellipseYScale: ELLIPSE_Y_SCALE,
  sealSize: 17,
  startAngle: -Math.PI / 2,
};

/** 单个五行主印的投影视图。 */
export interface BoardElementView {
  /** 归属盘：P1 恒在内环、P2 恒在外环。 */
  readonly player: PlayerId;
  readonly element: WuXing;
  readonly angle: number;
  readonly x: number;
  readonly y: number;
  /** 主印圆的视觉半径（对方盘更小）。 */
  readonly sealSize: number;
  readonly yin: NodeLevel;
  readonly yang: NodeLevel;
  /** 归一：阴侧与阳侧均已点亮（均 ≥ 1）。 */
  readonly isGuiYi: boolean;
  /** 亢极：阴侧与阳侧均达加持（(2, 2)）。 */
  readonly isKangJi: boolean;
}

/** 单个阴阳槽位的投影视图（落在归属盘主印的阴/阳半环一侧）。 */
export interface BoardSlotView {
  /** 归属盘：P1 恒在内环、P2 恒在外环。 */
  readonly player: PlayerId;
  readonly element: WuXing;
  readonly polarity: Polarity;
  readonly level: NodeLevel;
  /** 所在主印的射线角。 */
  readonly angle: number;
  readonly x: number;
  readonly y: number;
  /** 所在主印的归一高亮（节点级，两侧槽位共享）。 */
  readonly isGuiYi: boolean;
  /** 所在主印的亢极高亮（节点级，两侧槽位共享）。 */
  readonly isKangJi: boolean;
}

/** 虚空：未指定快照或快照缺省时的槽位等级。 */
const VOID_LEVEL: NodeLevel = 0;
/** 虚空节点：未投影过该盘时，归一 / 亢极判定按它走（真源仍是核心层 `isNodeGuiYi`）。 */
const VOID_NODE: NodeData = { yin: VOID_LEVEL, yang: VOID_LEVEL };

/** 连线类型：内环相生边（表「化 / 强化」）与跨环径向线（表「破 / 强破」）。 */
export type BoardConnectionKind = 'generation' | 'attack';

/**
 * 一条被点亮的连线路径：由「当前动作会走哪条线」决定（票 02）。
 * `(kind, from)` 唯一确定一条连线（相生边与径向线的终点各自由生 / 克环推导）。
 */
export interface BoardActivePath {
  readonly kind: BoardConnectionKind;
  readonly from: WuXing;
}

/**
 * 一个候选动作的落点（票 03）：会变的那一侧。由 `resolveCandidateTarget` 从候选载荷与盘面解出，
 * 与按钮文案的目标五行同源（`getActionTargetElement`），不从抽中天干的极性推导。
 */
export type BoardCandidatePath = CandidateTarget;

export interface BoardPreviewSourceConsume {
  readonly player: PlayerId;
  readonly element: WuXing;
  readonly polarity: Polarity;
  readonly delta: number;
}

export interface BoardPreviewTargetBadge {
  readonly player: PlayerId;
  readonly element: WuXing;
  readonly delta: number;
}

/**
 * 按住/悬停按钮的预览（票 04）：这一下会走的连线 + 目标侧结算后的幽灵态 + 源消耗与净增量角标。
 * 由 `GameScene` 在悬停 / 按下 / 松开时整体设置；`null` 表示回到决策期口径。
 */
export interface BoardPreview {
  /** 这一下会走的连线（化 / 强化 = 内环相生弧；破 / 强破 = 跨环径向）；PASS 等无路径时为 `null`。 */
  readonly path: BoardActivePath | null;
  /** 调息的同节点换侧（源侧 → 对侧）；非调息时不带（`null` / 缺省都表示不画）。 */
  readonly convert?: BoardConvert | null;
  /** 目标侧「下一步」形态：结算后的目标节点；无落点 / 净零变化时为 `null`。 */
  readonly ghost: BoardGhost | null;
  /** 爆发类动作消耗己方源节点时的「-1 消耗」提示。 */
  readonly sourceConsume?: BoardPreviewSourceConsume | null;
  /** 最终目标节点的净变化角标（+1 / +2 / -1 / -2）。 */
  readonly targetBadge?: BoardPreviewTargetBadge | null;
}

/**
 * 调息的换侧方向（票 04 rev）：能量从当前点亮的一侧转到同节点的对侧。
 * 与 `path` 不同，它不跨节点，没有连线可借，用节点内的横向箭单独表达。
 */
export interface BoardConvert {
  readonly player: PlayerId;
  readonly element: WuXing;
  /** 能量从哪一侧转出（抽中天干所在、当前已点亮的那侧）。 */
  readonly from: Polarity;
  /** 转到哪一侧（幽灵态所在侧）。 */
  readonly to: Polarity;
}

/** 目标侧的幽灵态：结算后的目标节点（由 `resolvePreviewGhost` 真跑解析器得到）。 */
export interface BoardGhost {
  readonly player: PlayerId;
  readonly element: WuXing;
  readonly yin: NodeLevel;
  readonly yang: NodeLevel;
}

/** Ring ownership remains warm/solid and cool/dashed (ADR 0015). */

/** 一条生克连线的投影视图。 */
export interface BoardConnectionView {
  readonly kind: BoardConnectionKind;
  readonly from: WuXing;
  readonly to: WuXing;
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
  /** 表现态：是否属于当前动作会走的路径（由 `setActivePaths` 驱动，与盘面等级无关）。 */
  readonly isActive: boolean;
}

/**
 * 五行法盘视图：双阵环身（2.5D 椭圆对峙），左下角为己方阵（P1）、右上角为天道阵（P2）。
 * 把两块只读 `BoardState` 快照投影成十个主印（十二态太极能量球）、二十个槽位与十条连线；
 * 支持按 `sin(angle) <= 0.1` / `> 0.1` 拆分后半圈与前半圈绘制，供场景层实现 2.5D 角色穿插遮挡。
 */
export class BoardView extends Container {
  private _layout: BoardViewLayout;
  private readonly _elements: BoardElementView[] = [];
  private readonly _slots: BoardSlotView[] = [];
  private readonly _connections: BoardConnectionView[] = [];
  private readonly _boards: Record<PlayerId, BoardState | null> = { P1: null, P2: null };
  /** 当前动作会走的连线（键为 `kind:from`）；高亮与盘面等级无关（票 02）。 */
  private _activePaths = new Set<string>();
  /** 决策期的候选落点（键为 `player:element:polarity`）；弧与盘面等级、连线高亮都无关（票 03）。 */
  private _candidates: BoardCandidatePath[] = [];
  /** 按住按钮的预览（票 04）：按下时收窄连线高亮并叠加箭头 / 幽灵态，松开回到决策期。 */
  private _preview: BoardPreview | null = null;
  /** 候选弧的呼吸相位（0..1）：所有候选共用一个节拍，做不到逐节点独立闪动（票 03）。 */
  private _breathPhase = 0;
  /** 表现层时钟（秒），由 `tick` 推进；只驱动归一 / 亢极柔光，不参与任何投影。 */
  private _clock = 0;
  /** 各节点达成归一的形成时刻（秒，键为 `${player}:${element}`），驱动光环独立起转时间。 */
  private readonly _guiYiFormedAt = new Map<string, number>();
  /** 刚达成归一时在太极球自身位置触发的翠金谐振光环 + 星芒涟漪计时器。 */
  private readonly _guiYiBursts = new Map<string, { elapsed: number; duration: number }>();
  /** 穿插绘制在后半圈与前半圈之间的角色立绘层回调（由 GameScene 注入）。 */
  private _characterLayerRenderer: ((ctx: CanvasRenderingContext2D) => void) | null = null;

  public constructor(layout: Partial<BoardViewLayout> = {}) {
    super();
    const base: BoardViewLayout = { ...DEFAULT_BOARD_LAYOUT, ...layout };
    const hasExplicitCenters =
      layout.p1CenterX !== undefined ||
      layout.p1CenterY !== undefined ||
      layout.p2CenterX !== undefined ||
      layout.p2CenterY !== undefined;
    if (!hasExplicitCenters && Object.keys(layout).length > 0) {
      const dx = Math.round(Math.max(42, base.innerRadius * 0.72));
      const dy = Math.round(Math.max(52, (base.innerRadius + base.outerRadius) * 0.58));
      base.p1CenterX = base.centerX - dx;
      base.p1CenterY = base.centerY + dy;
      base.p2CenterX = base.centerX + dx;
      base.p2CenterY = base.centerY - dy;
    }
    this._layout = base;
    this._rebuild();
  }

  /** 注册角色立绘穿插回调（渲染顺序：后半圈能量球 -> 角色立绘 -> 前半圈能量球）。 */
  public setCharacterLayerRenderer(
    renderer: ((ctx: CanvasRenderingContext2D) => void) | null,
  ): void {
    this._characterLayerRenderer = renderer;
  }

  /** 返回指定阵盘在当前表现层时钟下的公转角度偏移（P1 顺时针 +0.38·t，P2 逆时针 -0.32·t）。 */
  public getOrbitOffset(player: PlayerId): number {
    return player === OWN_PLAYER ? this._clock * P1_ORBIT_SPEED : this._clock * P2_ORBIT_SPEED;
  }

  /** 返回指定玩家五行阵的 2.5D 椭圆中心坐标。 */
  public getFormationCenter(player: PlayerId): { x: number; y: number } {
    return player === OWN_PLAYER
      ? { x: this._layout.p1CenterX, y: this._layout.p1CenterY }
      : { x: this._layout.p2CenterX, y: this._layout.p2CenterY };
  }

  /** 返回施法者入体/出体锚点坐标（P1 对齐胸前合印双手，P2 对齐胸口青蓝道核中心）。 */
  public getCasterPalm(player: PlayerId): { x: number; y: number } {
    const center = this.getFormationCenter(player);
    const rx = player === OWN_PLAYER ? this._layout.innerRadius : this._layout.outerRadius;
    const heightScale = player === OWN_PLAYER ? 2.02 : 2.3;
    const height = Math.max(150, Math.round(rx * heightScale));
    const frameY = center.y - height * 0.66;
    if (player === OWN_PLAYER) {
      const drawW = height * (292 / 256);
      return { x: center.x + drawW * 0.04, y: frameY + height * 0.322 - 2 };
    }
    const drawW = height * (249 / 256);
    return { x: center.x - drawW * 0.084, y: frameY + height * 0.325 - 2 };
  }

  /** 归元进度图例基线 y 坐标（P1 阵底外沿，供 GameScene 决策图例共用）。 */
  public get legendY(): number {
    return (
      this._layout.p1CenterY +
      this._layout.innerRadius * this._layout.ellipseYScale +
      this._layout.sealSize * LEGEND_BASELINE_RATIO
    );
  }

  /** 当前生效的极坐标布局参数（快照副本）。 */
  public get layout(): Readonly<BoardViewLayout> {
    return { ...this._layout };
  }

  /**
   * 推进表现层时钟（秒）：驱动双阵缓慢公转、归一 / 亢极的流动与候选弧的同相位慢呼吸，
   * 并实时重建主印、槽位与连线的 2.5D 投影坐标。
   * 命名不叫 `update`——那个名字已被双盘快照投影占用（LLD §4.1）。
   */
  public tick(dt: number): void {
    this._clock += dt;
    for (const [key, burst] of this._guiYiBursts) {
      burst.elapsed += dt;
      if (burst.elapsed >= burst.duration) {
        this._guiYiBursts.delete(key);
      }
    }
    // 慢呼吸：共用一条相位曲线，所有候选弧同时亮 / 同时暗——玩家才分得清「这里能打」。
    // 预览期整盘候选一起加快（同一条相位），「是哪一下」交给路径箭头与幽灵态。
    const speed = this._preview === null ? 1 : PREVIEW_BREATH_SPEED;
    this._breathPhase = (this._breathPhase + (dt * speed) / CANDIDATE_BREATH_PERIOD) % 1;
    this._rebuild();
  }

  /**
   * 按视口自适应：左下角己方阵（P1）与右上角天道阵（P2）呈 2.5D 斜向对峙布局。
   * 椭圆半径与主印半径按视口短边等比缩放，纵向阵心距随可用高度伸缩，
   * 确保同阵与跨阵金环不相交、且双阵外溢与归元图例均落在内容边界内。
   */
  public resize(width: number, height: number, bounds?: { top: number; bottom: number }): void {
    const span = Math.min(width, height);
    const available = bounds === undefined ? height : Math.max(100, bounds.bottom - bounds.top);
    const top = bounds?.top ?? 0;
    const minInner = available < 244 ? Math.min(40, Math.max(22, (available - 60) / 4.2)) : 40;
    const floor = available < 244 ? MIN_SEAL_COMPACT : MIN_SEAL_READABLE;
    const sealFloor = floor * SEAL_READABILITY_FLOOR;
    // 对方阵的标记外沿按最坏情况（整阵亢极）预留，但只在它真的有节点级标记时才收这份高度。
    const markOut = this._elements.some(
      (entry) => entry.player === OPPONENT_PLAYER && (entry.isGuiYi || entry.isKangJi),
    )
      ? NODE_AURA_OUTSET_RATIO
      : NODE_RING_OUTSET_RATIO;
    const dimensions = (size: number) => {
      const widthSize = Math.min(size, span);
      const seal = Math.max(sealFloor, widthSize * SEAL_SIZE_RATIO);
      const edgeClearance = seal * NODE_AURA_OUTSET_RATIO + 8;
      const maxInnerByWidth = Math.max(minInner, width / 2 - 18 - edgeClearance);
      const inner = Math.max(
        minInner,
        Math.min(MAX_INNER_RADIUS, maxInnerByWidth, widthSize * INNER_RADIUS_RATIO),
        seal * 3.28,
      );
      const outer = Math.max(inner * OPPONENT_SEAL_SCALE, seal * OPPONENT_SEAL_SCALE * 3.28);
      const maxDx = Math.max(0, width / 2 - inner - edgeClearance);
      const dx = Math.min(maxDx, Math.max(18, widthSize * 0.18));
      const dy = Math.max(inner * 0.78 + seal * 0.62 + BOARD_RING_CLEARANCE, size * 0.305);
      const topEdge = dy + outer * ELLIPSE_Y_SCALE + seal * OPPONENT_SEAL_SCALE * markOut;
      const bottomEdge = dy + inner * ELLIPSE_Y_SCALE + seal * NODE_AURA_OUTSET_RATIO;
      return {
        seal,
        inner,
        outer,
        dx,
        dy,
        height: topEdge + bottomEdge + BOARD_EDGE_PADDING * 2,
      };
    };
    let low = 0;
    let high = Math.max(span, available);
    for (let i = 0; i < 24; i++) {
      const mid = (low + high) / 2;
      if (dimensions(mid).height <= available) low = mid;
      else high = mid;
    }
    const fitted = dimensions(low);
    const centerX = width / 2;
    const centerY =
      bounds === undefined ? height / 2 : top + Math.max(fitted.height, available) / 2;
    const p2ShiftY = Math.round(height * P2_TOP_BREATHING_SHIFT_RATIO);
    const maxP2Shift = Math.max(0, fitted.dy - Math.max(12, fitted.outer * ELLIPSE_Y_SCALE * 0.5));
    const clampedP2ShiftY = Math.min(p2ShiftY, maxP2Shift);
    this._layout = {
      ...this._layout,
      centerX,
      centerY,
      p1CenterX: centerX - fitted.dx,
      p1CenterY: centerY + fitted.dy,
      p2CenterX: centerX + fitted.dx,
      p2CenterY: centerY - fitted.dy + clampedP2ShiftY,
      innerRadius: fitted.inner,
      outerRadius: fitted.outer,
      ellipseYScale: ELLIPSE_Y_SCALE,
      sealSize: fitted.seal,
    };
    this._rebuild();
  }

  /** 十个五行主印：内环（己方）五个在前、外环（对方）五个在后，各按相生环顺序。 */
  public get elements(): readonly BoardElementView[] {
    return this._elements;
  }

  /** 二十个阴阳槽位：十个主印各带阴/阳两个，按主印顺序排列（内环在前）。 */
  public get slots(): readonly BoardSlotView[] {
    return this._slots;
  }

  /** 十条连线：五条内环相生边 + 五条跨环径向线。 */
  public get connections(): readonly BoardConnectionView[] {
    return this._connections;
  }

  /** 按玩家与五行取主印实时投影视图（含实时公转角与 2.5D 坐标）；未知玩家 / 元素抛错。 */
  public getElementPos(player: PlayerId, element: WuXing): BoardElementView {
    return this._elementView(player, element);
  }

  /** 按玩家、主印与极性取一个槽位的投影视图；未知玩家 / 元素 / 极性抛错。 */
  public getSlot(player: PlayerId, element: WuXing, polarity: Polarity): BoardSlotView {
    const slot = this._slots.find(
      (entry) =>
        entry.player === player && entry.element === element && entry.polarity === polarity,
    );
    if (slot === undefined) {
      throw new Error(`法盘上不存在 ${player} 的五行 ${element} 的 ${polarity} 槽位。`);
    }
    return slot;
  }

  /**
   * 点亮「当前动作会走」的连线路径（其余连线静默）；传空数组清空高亮。
   * 高亮只由这个入口驱动，不再从盘面等级推导（票 02）。
   */
  public setActivePaths(paths: readonly BoardActivePath[]): void {
    this._activePaths = new Set(paths.map((path) => connectionKey(path.kind, path.from)));
    this._rebuild();
  }

  /**
   * 设置决策期的候选落点（票 03）：每个候选在「会变的那一侧」外侧画一段元素色弧。
   * 同一侧被多个候选共享时只画一段（按 `player:element:polarity` 去重）；
   * 传空数组清空（非抉择阶段、唯一候选的自动流转、PASS 都不画弧）。
   */
  public setCandidates(candidates: readonly BoardCandidatePath[]): void {
    const seen = new Set<string>();
    this._candidates = candidates.filter((candidate) => {
      const key = candidateKey(candidate);
      if (seen.has(key)) {
        return false;
      }
      seen.add(key);
      return true;
    });
  }

  /** 当前候选落点（副本）：决策期才有内容，供行为测试断言「候选 → 弧的落点」映射。 */
  public get candidates(): readonly BoardCandidatePath[] {
    return [...this._candidates];
  }

  /** 候选弧呼吸相位（0..1）：由 `tick` 推进，与归一 / 亢极的流动共用同一个时钟。 */
  public get breathPhase(): number {
    return this._breathPhase;
  }

  /**
   * 设置 / 清除按住预览（票 04）：设置后连线高亮收窄到该动作的路径，并叠加路径箭头与目标侧幽灵态；
   * 传 `null` 回到决策期口径（高亮恢复为 `setActivePaths` 给的全部候选）。
   */
  public setPreview(preview: BoardPreview | null): void {
    this._preview = preview;
    this._rebuild();
  }

  /** 当前预览（`null` 表示未按住任何按钮）；返回内部引用，调用方只读。 */
  public get preview(): BoardPreview | null {
    return this._preview;
  }

  /** 一次投影双方只读棋盘快照；只读不写回（LLD §4.1）。 */
  public update(p1Board: BoardState, p2Board: BoardState): void {
    this._boards[OWN_PLAYER] = p1Board;
    this._boards[OPPONENT_PLAYER] = p2Board;
    this._syncGuiYiTimes();
    this._rebuild();
  }

  /**
   * 同步各节点归一形成时刻：
   * - 首次由未归一变为归一时，记录当下的表现层时钟；
   * - 失去归一时移除记录（后续重获归一将重新从零起转）；
   * - 进阶亢极或降级但仍归一时，保留既有时钟平滑延续。
   */
  private _syncGuiYiTimes(): void {
    const ring = buildGenerationRing();
    for (const player of BOARD_PLAYERS) {
      const board = this._boards[player];
      for (const element of ring) {
        const node = board?.[element];
        const isGuiYi = node !== undefined && isNodeGuiYi(node);
        const key = `${player}:${element}`;
        if (isGuiYi) {
          if (!this._guiYiFormedAt.has(key)) {
            this._guiYiFormedAt.set(key, this._clock);
          }
        } else {
          this._guiYiFormedAt.delete(key);
        }
      }
    }
  }

  /** 清空各节点归一形成时刻（重开对局或全盘重置时调用）。 */
  public resetGuiYiTimes(): void {
    this._guiYiFormedAt.clear();
    this._guiYiBursts.clear();
  }

  /** 在刚达成归一的太极球自身位置触发翠金谐振光环 + 微弱星芒涟漪。 */
  public triggerGuiYiCelebration(player: PlayerId, element: WuXing, duration = 0.85): void {
    this._guiYiBursts.set(`${player}:${element}`, {
      elapsed: 0,
      duration: Math.max(0.1, duration),
    });
  }

  /** 查询指定节点归一谐振光环的剩余强度（0..1）；未激活时返回 0。 */
  public getGuiYiCelebration(player: PlayerId, element: WuXing): number {
    const burst = this._guiYiBursts.get(`${player}:${element}`);
    if (burst === undefined || burst.duration <= 0) return 0;
    return Math.max(0, Math.min(1, 1 - burst.elapsed / burst.duration));
  }

  /** 查询指定节点达成归一的形成时刻（秒）；未达成归一返回 undefined。 */
  public getGuiYiFormedAt(player: PlayerId, element: WuXing): number | undefined {
    return this._guiYiFormedAt.get(`${player}:${element}`);
  }

  /** 查询指定节点自达成归一以来的独立历时（秒）；未达成归一返回 0。 */
  public getGuiYiNodeTime(player: PlayerId, element: WuXing): number {
    const formedAt = this.getGuiYiFormedAt(player, element);
    if (formedAt === undefined) return 0;
    return Math.max(0, this._clock - formedAt);
  }

  private _rebuild(): void {
    this._elements.length = 0;
    this._slots.length = 0;
    this._connections.length = 0;
    const ring = buildGenerationRing();
    const yScale = this._layout.ellipseYScale;
    for (const player of BOARD_PLAYERS) {
      const center = this.getFormationCenter(player);
      const radius = player === OWN_PLAYER ? this._layout.innerRadius : this._layout.outerRadius;
      const sealSize =
        player === OWN_PLAYER ? this._layout.sealSize : this._layout.sealSize * OPPONENT_SEAL_SCALE;
      ring.forEach((element, index) => {
        // 己方五行 ring[i] 落在射线 i；对方整体逆时针偏移 2 格，保持相克方位映射一致。
        const rayIndex =
          player === OWN_PLAYER ? index : (index - OUTER_RING_OFFSET + WUXING_COUNT) % WUXING_COUNT;
        const angle = this._layout.startAngle + rayIndex * RING_STEP + this.getOrbitOffset(player);
        const node = this._boards[player]?.[element] ?? VOID_NODE;
        const x = center.x + radius * Math.cos(angle);
        const y = center.y + radius * yScale * Math.sin(angle);
        const view: BoardElementView = {
          player,
          element,
          angle,
          x,
          y,
          sealSize,
          yin: node.yin,
          yang: node.yang,
          // 归一 / 亢极的真源在核心层（`src/core/logic/State.ts`），这里不再各推一份。
          isGuiYi: isNodeGuiYi(node),
          isKangJi: isNodeKangJi(node),
        };
        this._elements.push(view);
        // 阴阳状态由主印左右半环承载：阴侧偏左、阳侧偏右，槽位点落在点亮的半环上。
        this._slots.push(
          this._projectSlot(view, Polarity.YIN),
          this._projectSlot(view, Polarity.YANG),
        );
      });
    }
    for (const element of ring) {
      // 相生边在己方盘内部（表「化 / 强化」）；径向线跨环指向同射线上的对方主印（表「破 / 强破」）。
      this._connections.push(
        this._projectConnection(
          'generation',
          OWN_PLAYER,
          element,
          OWN_PLAYER,
          GENERATION_CYCLE[element],
        ),
        this._projectConnection(
          'attack',
          OWN_PLAYER,
          element,
          OPPONENT_PLAYER,
          OVERCOMING_CYCLE[element],
        ),
      );
    }
  }

  private _projectConnection(
    kind: BoardConnectionKind,
    fromPlayer: PlayerId,
    from: WuXing,
    toPlayer: PlayerId,
    to: WuXing,
  ): BoardConnectionView {
    const source = this._elementView(fromPlayer, from);
    const target = this._elementView(toPlayer, to);
    return {
      kind,
      from,
      to,
      x1: source.x,
      y1: source.y,
      x2: target.x,
      y2: target.y,
      isActive: this._isActivePath(kind, from),
    };
  }

  /**
   * 一条连线当前是否被强调：按住预览时只强调被按住那一下的路径（`BoardPreview.path`），
   * 其余候选静默；未预览时回到 `setActivePaths` 给的全部候选路径。
   */
  private _isActivePath(kind: BoardConnectionKind, from: WuXing): boolean {
    const preview = this._preview;
    if (preview !== null) {
      return preview.path !== null && preview.path.kind === kind && preview.path.from === from;
    }
    return this._activePaths.has(connectionKey(kind, from));
  }

  private _elementView(player: PlayerId, element: WuXing): BoardElementView {
    const view = this._elements.find(
      (entry) => entry.player === player && entry.element === element,
    );
    if (view === undefined) {
      throw new Error(`法盘上不存在 ${player} 的五行 ${element}。`);
    }
    return view;
  }

  /** 槽位投影：只收主印视图与极性，落点由主印中心向阴 / 阳一侧偏移推出。 */
  private _projectSlot(element: BoardElementView, polarity: Polarity): BoardSlotView {
    const isYin = polarity === Polarity.YIN;
    const sideOffset = element.sealSize * SLOT_SIDE_RATIO;
    return {
      player: element.player,
      element: element.element,
      polarity,
      level: isYin ? element.yin : element.yang,
      angle: element.angle,
      x: element.x + (isYin ? -sideOffset : sideOffset),
      y: element.y,
      isGuiYi: element.isGuiYi,
      isKangJi: element.isKangJi,
    };
  }

  /** 按前后半圈拆分主印：后半圈（`sin(angle) <= 0.1`）垫在角色立绘后方。 */
  public getBackElements(player?: PlayerId): readonly BoardElementView[] {
    return this._elements.filter(
      (entry) => (player === undefined || entry.player === player) && !isFrontOrbAngle(entry.angle),
    );
  }

  /** 按前后半圈拆分主印：前半圈（`sin(angle) > 0.1`）压在角色立绘前方。 */
  public getFrontElements(player?: PlayerId): readonly BoardElementView[] {
    return this._elements.filter(
      (entry) => (player === undefined || entry.player === player) && isFrontOrbAngle(entry.angle),
    );
  }

  /** 绘制后半圈（径向气场底晕 + `sin(angle) <= 0.1` 太极能量球与节点层）。 */
  public renderBackHalf(ctx: CanvasRenderingContext2D, player?: PlayerId): void {
    this._drawEngraving(ctx, player);
    const back = this.getBackElements(player);
    this._drawSealsFor(ctx, back);
    this._drawNodeMarksFor(ctx, back);
    this._drawCandidateMarksFor(ctx, back);
    this._drawGhostFor(ctx, back);
    this._drawConvertVortexFor(ctx, back);
  }

  /** 绘制前半圈（`sin(angle) > 0.1` 太极能量球与节点层 + 预览路径与结果浮标）。 */
  public renderFrontHalf(ctx: CanvasRenderingContext2D, player?: PlayerId): void {
    const front = this.getFrontElements(player);
    this._drawSealsFor(ctx, front);
    this._drawNodeMarksFor(ctx, front);
    this._drawCandidateMarksFor(ctx, front);
    this._drawGhostFor(ctx, front);
    this._drawConvertVortexFor(ctx, front);
    if (player === undefined || player === OWN_PLAYER) {
      this._drawPreviewArrow(ctx);
      this._drawPreviewResultOverlays(ctx);
    }
  }

  /** 2.5D 穿插顺序：后半圈能量球 -> 角色立绘 -> 前半圈能量球。 */
  protected override renderSelf(ctx: CanvasRenderingContext2D): void {
    this.renderBackHalf(ctx);
    this._characterLayerRenderer?.(ctx);
    this.renderFrontHalf(ctx);
  }

  /** 极淡无边径向气场底晕托底：去除硬边圆圈与中线，做视觉减法。 */
  private _drawEngraving(ctx: CanvasRenderingContext2D, player?: PlayerId): void {
    const targets: readonly PlayerId[] = player === undefined ? BOARD_PLAYERS : [player];
    for (const owner of targets) {
      const center = this.getFormationCenter(owner);
      const rx = owner === OWN_PLAYER ? this._layout.innerRadius : this._layout.outerRadius;
      const seal =
        owner === OWN_PLAYER ? this._layout.sealSize : this._layout.sealSize * OPPONENT_SEAL_SCALE;
      const radius = rx + seal * NODE_AURA_OUTSET_RATIO;
      const auraColor = owner === OWN_PLAYER ? THEME.jade : THEME.rival;
      ctx.save();
      if (typeof ctx.createRadialGradient === 'function') {
        const grad = ctx.createRadialGradient(center.x, center.y, 0, center.x, center.y, radius);
        grad.addColorStop(0, withAlpha(auraColor, 0.14));
        grad.addColorStop(0.52, withAlpha(auraColor, 0.055));
        grad.addColorStop(0.84, withAlpha(THEME.deep, 0.025));
        grad.addColorStop(1, withAlpha(THEME.deep, 0));
        ctx.fillStyle = grad;
      } else {
        ctx.fillStyle = withAlpha(auraColor, 0.08);
      }
      ctx.beginPath();
      ctx.arc(center.x, center.y, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  /**
   * 归一 = 主印外一圈金环 + 沿环流动的金色高光；亢极 = 再叠元素色外溢（ADR 0018，票 02 修订）：
   * 中性、双阵一视同仁；环半径与外溢尺度按各自主印半径等比缩放。
   */
  private _drawNodeMarksFor(
    ctx: CanvasRenderingContext2D,
    elements: readonly BoardElementView[],
  ): void {
    for (const entry of elements) {
      const key = `${entry.player}:${entry.element}`;
      const formedAt = this._guiYiFormedAt.get(key) ?? this._clock;
      const nodeTime = Math.max(0, this._clock - formedAt);
      drawNodeMark(
        ctx,
        entry.x,
        entry.y,
        entry.sealSize,
        entry.element,
        nodeMarkLayers(entry),
        nodeTime,
      );
      const burst = this._guiYiBursts.get(key);
      if (burst !== undefined) {
        drawGuiYiCelebrationBurst(
          ctx,
          entry.x,
          entry.y,
          entry.sealSize,
          Math.min(1, burst.elapsed / Math.max(0.01, burst.duration)),
        );
      }
    }
  }

  private _orbScaleFor(entry: BoardElementView): number {
    const depthScale = orbDepthScale(entry.angle);
    const isCandidate = this._candidates.some(
      (candidate) => candidate.player === entry.player && candidate.element === entry.element,
    );
    const candidateScale = isCandidate
      ? CANDIDATE_SWELL_MIN_RATIO +
        (CANDIDATE_SWELL_MAX_RATIO - CANDIDATE_SWELL_MIN_RATIO) * breathWave(this._breathPhase)
      : 1;
    return depthScale * candidateScale;
  }

  private _orbTransformFor(entry: BoardElementView, ring: readonly WuXing[]): OrbVisualTransform {
    return getOrbVisualTransform(entry.yin, entry.yang, this._clock, ring.indexOf(entry.element));
  }

  /**
   * 决策期的候选落点标记（票 03，rev）：沿会变的那半身轮廓绘制随节拍呼吸的通透描边流光与轻微柔光，
   * 与太极能量球共用同一套局部实时变换（浮沉 / 呼吸 / 旋转 / 深度缩放）。
   */
  private _drawCandidateMarksFor(
    ctx: CanvasRenderingContext2D,
    elements: readonly BoardElementView[],
  ): void {
    const ring = buildGenerationRing();
    const visibleKeys = new Set(elements.map((entry) => `${entry.player}:${entry.element}`));
    for (const candidate of this._candidates) {
      if (!visibleKeys.has(`${candidate.player}:${candidate.element}`)) continue;
      const seal = this._elementView(candidate.player, candidate.element);
      drawCandidateMark(
        ctx,
        seal.x,
        seal.y,
        seal.sealSize,
        candidate.polarity,
        this._breathPhase,
        seal.element,
        {
          transform: this._orbTransformFor(seal, ring),
          scale: this._orbScaleFor(seal),
          clock: this._clock,
        },
      );
    }
  }

  /**
   * 按住预览的目标侧幽灵态（票 04）：只画**真的会变**的那几侧结算后的形态，
   * 与太极能量球共用同一套局部实时变换。
   */
  private _drawGhostFor(
    ctx: CanvasRenderingContext2D,
    elements: readonly BoardElementView[],
  ): void {
    const ghost = this._preview?.ghost;
    if (ghost === null || ghost === undefined) return;
    const match = elements.find(
      (entry) => entry.player === ghost.player && entry.element === ghost.element,
    );
    if (match === undefined) return;
    const ring = buildGenerationRing();
    const transform = this._orbTransformFor(match, ring);
    const orbScale = this._orbScaleFor(match);
    const before = this._boards[ghost.player]?.[ghost.element] ?? VOID_NODE;
    for (const polarity of [Polarity.YIN, Polarity.YANG]) {
      const after = polarity === Polarity.YIN ? ghost.yin : ghost.yang;
      const prev = polarity === Polarity.YIN ? before.yin : before.yang;
      if (after === prev) continue;
      drawGhostHalf(
        ctx,
        match.x,
        match.y,
        match.sealSize,
        match.element,
        polarity,
        after,
        this._clock,
        transform,
        orbScale,
        this._breathPhase,
      );
    }
  }

  /** 按住预览的路径箭头（票 04）：化 / 强化 = 己阵顺时针椭圆弧箭，破 / 强破 = 跨阵贯穿突刺。 */
  private _drawPreviewArrow(ctx: CanvasRenderingContext2D): void {
    if (this._preview === null) return;
    const width = Math.max(
      PREVIEW_ARROW_WIDTH_MIN,
      this._layout.sealSize * PREVIEW_ARROW_WIDTH_RATIO,
    );
    const head = Math.max(PREVIEW_ARROW_HEAD_MIN, this._layout.sealSize * PREVIEW_ARROW_HEAD_RATIO);
    for (const line of this._connections) {
      if (!line.isActive) continue;
      if (line.kind === 'generation') {
        this._drawGenerationArrow(ctx, line, width, head);
      } else {
        this._drawAttackThrust(ctx, line);
      }
    }
  }

  /** 己阵相生椭圆弧箭：沿 P1 2.5D 椭圆顺时针扫到相生目标，箭尖指向环序的下一个节点。 */
  private _drawGenerationArrow(
    ctx: CanvasRenderingContext2D,
    line: BoardConnectionView,
    width: number,
    head: number,
  ): void {
    const p1Center = this.getFormationCenter(OWN_PLAYER);
    const rx = this._layout.innerRadius + this._layout.sealSize * PREVIEW_ARROW_RING_OFFSET;
    const yScale = this._layout.ellipseYScale;
    const ry = rx * yScale;
    const startAngle = Math.atan2((line.y1 - p1Center.y) / yScale, line.x1 - p1Center.x);
    const endAngle = Math.atan2((line.y2 - p1Center.y) / yScale, line.x2 - p1Center.x);
    // 顺时针 = 角度递增；相生目标恒在下一个环位，把差值归一到 (0, 2π)。
    const sweep = (((endAngle - startAngle) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    // 弧两端的缩进：别伸进主印本体，留出与能量球的间隙；弧太短时仍保住一段可见长度。
    const halfSealAngle = Math.asin(
      Math.min(
        PREVIEW_ARROW_SEAL_ANGLE_MAX,
        this._layout.sealSize / Math.max(1, this._layout.innerRadius),
      ),
    );
    const pad = Math.min(halfSealAngle, sweep * PREVIEW_ARROW_PAD_RATIO);
    const from = startAngle + pad;
    const to = startAngle + sweep - pad;
    if (to <= from) return;
    const steps = 24;
    ctx.save();
    ctx.strokeStyle = withAlpha(PREVIEW_ARROW_INK, PREVIEW_ARROW_ALPHA);
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let index = 0; index <= steps; index += 1) {
      const angle = from + ((to - from) * index) / steps;
      const px = p1Center.x + rx * Math.cos(angle);
      const py = p1Center.y + ry * Math.sin(angle);
      if (index === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    // 箭尖：沿椭圆切向，落在弧的终点上。
    const tipX = p1Center.x + rx * Math.cos(to);
    const tipY = p1Center.y + ry * Math.sin(to);
    const tx = -rx * Math.sin(to);
    const ty = ry * Math.cos(to);
    const tLen = Math.hypot(tx, ty) || 1;
    drawArrowHead(ctx, tipX, tipY, tx / tLen, ty / tLen, head);
    ctx.restore();
  }

  /**
   * 攻击预览目标光晕：取消跨阵紫色直线激光，仅在敌方目标节点保留柔和呼吸外晕。
   */
  private _drawAttackThrust(ctx: CanvasRenderingContext2D, line: BoardConnectionView): void {
    const ring = buildGenerationRing();
    const targetEntry = this._elements.find(
      (entry) => entry.player === OPPONENT_PLAYER && entry.element === line.to,
    );
    const transform =
      targetEntry === undefined ? IDENTITY_ORB_TRANSFORM : this._orbTransformFor(targetEntry, ring);
    const depthScale = targetEntry === undefined ? 1 : orbDepthScale(targetEntry.angle);
    const targetSeal =
      (targetEntry?.sealSize ?? this._layout.sealSize * OPPONENT_SEAL_SCALE) *
      depthScale *
      transform.breath;
    const cx = (targetEntry?.x ?? line.x2) + transform.dx;
    const cy = (targetEntry?.y ?? line.y2) + transform.dy;
    const wave = breathWave(this._breathPhase);
    const haloRadius =
      targetSeal *
      (CANDIDATE_GLOW_MIN_RATIO + (CANDIDATE_GLOW_MAX_RATIO - CANDIDATE_GLOW_MIN_RATIO) * wave);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    if (typeof ctx.createRadialGradient === 'function') {
      const glow = ctx.createRadialGradient(cx, cy, targetSeal * 0.45, cx, cy, haloRadius);
      glow.addColorStop(0, withAlpha(THEME.candidateLit, 0.36 * (0.65 + 0.35 * wave)));
      glow.addColorStop(0.55, withAlpha(THEME.candidate, 0.2 * (0.65 + 0.35 * wave)));
      glow.addColorStop(1, withAlpha(THEME.candidate, 0));
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, haloRadius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = withAlpha(THEME.candidateLit, 0.45 + 0.25 * wave);
    ctx.lineWidth = Math.max(1.1, targetSeal * 0.06);
    ctx.beginPath();
    ctx.arc(cx, cy, targetSeal * (1.06 + 0.1 * wave), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  /** 在对应的源消耗节点与最终目标节点上方绘制「-1 消耗」微缩光效及「+1/+2/-1/-2」浮动圆角角标。 */
  private _drawPreviewResultOverlays(ctx: CanvasRenderingContext2D): void {
    const preview = this._preview;
    if (preview === null) return;
    const ring = buildGenerationRing();
    const steadyWave = 0.65 + 0.35 * breathWave(this._breathPhase);

    const sourceConsume = preview.sourceConsume;
    if (sourceConsume !== undefined && sourceConsume !== null) {
      const seal = this._elements.find(
        (entry) => entry.player === sourceConsume.player && entry.element === sourceConsume.element,
      );
      if (seal !== undefined) {
        const transform = this._orbTransformFor(seal, ring);
        const orbScale = this._orbScaleFor(seal);
        const depthScale = orbDepthScale(seal.angle);
        const depthRadius = seal.sealSize * depthScale;
        const cx = seal.x + transform.dx;
        const cy = seal.y + transform.dy;
        const isYin = sourceConsume.polarity === Polarity.YIN;
        ctx.save();
        enterOrbLocalSpace(ctx, seal.x, seal.y, transform, orbScale);
        if (!isYin) ctx.rotate(Math.PI);
        ctx.globalAlpha *= steadyWave;
        if (typeof ctx.createRadialGradient === 'function') {
          ctx.save();
          traceYinFishLocal(ctx, seal.sealSize);
          ctx.clip();
          const sideX = -seal.sealSize * 0.32;
          const glow = ctx.createRadialGradient(
            sideX,
            0,
            seal.sealSize * 0.1,
            sideX,
            0,
            seal.sealSize,
          );
          glow.addColorStop(0, 'rgba(246, 173, 85, 0.34)');
          glow.addColorStop(1, 'rgba(246, 173, 85, 0)');
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(0, 0, seal.sealSize, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        traceYinFishLocal(ctx, seal.sealSize);
        ctx.strokeStyle = '#f6ad55';
        ctx.lineWidth = Math.max(1.8, seal.sealSize * 0.09);
        ctx.lineJoin = 'round';
        ctx.stroke();
        ctx.restore();
        drawOrbPreviewPill(
          ctx,
          cx,
          cy - depthRadius - Math.round(14 * depthScale),
          '-1 消耗',
          'consume',
        );
      }
    }

    const targetBadge = preview.targetBadge;
    if (targetBadge !== undefined && targetBadge !== null && targetBadge.delta !== 0) {
      const seal = this._elements.find(
        (entry) => entry.player === targetBadge.player && entry.element === targetBadge.element,
      );
      if (seal !== undefined) {
        const transform = this._orbTransformFor(seal, ring);
        const orbScale = this._orbScaleFor(seal);
        const depthScale = orbDepthScale(seal.angle);
        const depthRadius = seal.sealSize * depthScale;
        const ringRadius = seal.sealSize * orbScale * transform.breath;
        const cx = seal.x + transform.dx;
        const cy = seal.y + transform.dy;
        const isGain = targetBadge.delta > 0;
        const ringColor = isGain ? (targetBadge.delta >= 2 ? '#ffd875' : '#80d6ba') : '#ff6b6b';
        ctx.save();
        ctx.globalAlpha *= steadyWave;
        ctx.strokeStyle = ringColor;
        ctx.lineWidth = Math.max(1.8, ringRadius * 0.11);
        ctx.beginPath();
        ctx.arc(cx, cy, ringRadius * (1.14 + 0.04 * steadyWave), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        const label = isGain ? `+${targetBadge.delta}` : String(targetBadge.delta);
        drawOrbPreviewPill(
          ctx,
          cx,
          cy - depthRadius - Math.round(15 * depthScale),
          label,
          isGain ? 'gain' : 'damage',
        );
      }
    }
  }

  /**
   * 调息的内部流转（票 04 rev3，用户选定 B 方案漩涡）：一股能量从当前点亮侧（大半径）
   * 螺旋一卷卷到对侧（小半径），拖一条渐隐的尾——「转化」是卷进节点里，不是横线也不是半环。
   */
  private _drawConvertVortexFor(
    ctx: CanvasRenderingContext2D,
    elements: readonly BoardElementView[],
  ): void {
    const convert = this._preview?.convert;
    if (convert === null || convert === undefined) return;
    const seal = elements.find(
      (entry) => entry.player === convert.player && entry.element === convert.element,
    );
    if (seal === undefined) return;
    const ring = buildGenerationRing();
    const transform = this._orbTransformFor(seal, ring);
    const cx = seal.x + transform.dx;
    const cy = seal.y + transform.dy;
    const fromRight = convert.from === Polarity.YANG;
    // 阴在左（π）、阳在右（0 / 2π），叠加当前节点的旋转角以贴合正在自转的阴阳鱼。
    const sourceAngle = (fromRight ? 0 : Math.PI) + transform.rotation;
    const targetAngle = (fromRight ? Math.PI : Math.PI * 2) + transform.rotation;
    const sweep = targetAngle - sourceAngle + Math.PI * 2 * PREVIEW_CONVERT_VORTEX_TURNS;
    const outer = seal.sealSize * transform.breath * PREVIEW_CONVERT_VORTEX_OUTER_RATIO;
    const inner = seal.sealSize * transform.breath * PREVIEW_CONVERT_VORTEX_INNER_RATIO;
    const width = Math.max(PREVIEW_ARROW_WIDTH_MIN, seal.sealSize * PREVIEW_CONVERT_WIDTH_RATIO);
    const progress = (this._clock / PREVIEW_CONVERT_FLOW_PERIOD) % 1;
    const samples = PREVIEW_CONVERT_SAMPLES;
    const pointAt = (s: number) => {
      const angle = sourceAngle + sweep * s;
      const radius = outer + (inner - outer) * s;
      return { x: cx + radius * Math.cos(angle), y: cy + radius * Math.sin(angle) };
    };

    ctx.save();
    ctx.lineCap = 'round';
    // 底螺旋：淡淡的整条，先把「卷进去」的路径交代清楚。
    ctx.strokeStyle = withAlpha(THEME.candidateDeep, 0.4);
    ctx.lineWidth = width;
    for (let index = 0; index < samples; index += 1) {
      const a = pointAt(index / samples);
      const b = pointAt((index + 1) / samples);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    // 亮尾：从头往后渐隐，随能量头一起卷。
    for (let index = 0; index < samples; index += 1) {
      const s0 = index / samples;
      const behind = progress - s0;
      if (behind < 0 || behind >= PREVIEW_CONVERT_TAIL_RATIO) continue;
      const a = pointAt(s0);
      const b = pointAt((index + 1) / samples);
      const falloff = 1 - behind / PREVIEW_CONVERT_TAIL_RATIO;
      ctx.strokeStyle = withAlpha(THEME.candidateLit, falloff ** 1.5 * 0.95);
      ctx.lineWidth = width * (0.6 + falloff);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    // 卷入末端的能量头。
    const headPoint = pointAt(progress);
    const headRadius = seal.sealSize * PREVIEW_ATTACK_HEAD_RATIO;
    const glow = ctx.createRadialGradient(
      headPoint.x,
      headPoint.y,
      0,
      headPoint.x,
      headPoint.y,
      headRadius,
    );
    glow.addColorStop(0, withAlpha('#ffffff', 0.95));
    glow.addColorStop(0.5, withAlpha(THEME.candidateLit, 0.55));
    glow.addColorStop(1, withAlpha(THEME.candidate, 0));
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(headPoint.x, headPoint.y, headRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /** Each node draws a pure 12-state Taiji energy orb without floating element labels. */
  private _drawSealsFor(
    ctx: CanvasRenderingContext2D,
    elements: readonly BoardElementView[],
  ): void {
    const ring = buildGenerationRing();
    const ghost = this._preview?.ghost;
    for (const entry of elements) {
      const radius = entry.sealSize;
      const orbScale = this._orbScaleFor(entry);
      const halfAlphas =
        ghost !== null &&
        ghost !== undefined &&
        ghost.player === entry.player &&
        ghost.element === entry.element
          ? {
              yin: ghost.yin !== entry.yin ? GHOST_REPLACED_HALF_ALPHA : 1,
              yang: ghost.yang !== entry.yang ? GHOST_REPLACED_HALF_ALPHA : 1,
            }
          : undefined;
      ctx.save();
      drawTaijiEnergyOrb(
        ctx,
        entry.x,
        entry.y,
        radius,
        entry.yin,
        entry.yang,
        entry.element,
        this._clock,
        ring.indexOf(entry.element),
        orbScale,
        halfAlphas,
      );
      ctx.restore();
    }
  }
}

/** 主印的节点级状态层数：亢极 2、归一 1、其余 0（ADR 0018）。 */
function nodeMarkLayers(element: BoardElementView): 0 | 1 | 2 {
  if (element.isKangJi) return 2;
  if (element.isGuiYi) return 1;
  return 0;
}

/**
 * 画一个主印的节点级状态标记（ADR 0018，票 02 修订）：
 * 0 层不画；1 层（归一）= 柔和暖金径向微光晕（随独立时钟缓慢流转）；
 * 2 层（亢极）= 归一微光晕之外再叠元素色柔光与外扩涟漪（满溢 / 泄露 / 不稳）。
 */
export function drawNodeMark(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  sealSize: number,
  element: WuXing,
  layers: 0 | 1 | 2,
  time: number,
): void {
  if (layers === 0) return;
  if (layers === 2) {
    const ink = WUXING_PALETTE[element];
    drawSoftAura(ctx, x, y, sealSize, ink, 0.85, KANGJI_OVERFLOW_SCALE, time);
    drawOverflowRipples(ctx, x, y, sealSize, ink, time);
  }
  drawGuiYiGlow(ctx, x, y, sealSize, time);
}

/** 归一暖金径向微光晕：去掉闭合细金线圆环，以柔和暖金微光晕表现归一态。 */
function drawGuiYiGlow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  sealSize: number,
  time: number,
): void {
  const phase = ((time / GUIYI_FLOW_PERIOD) % 1) * Math.PI * 2;
  const focusX = x + Math.cos(phase) * sealSize * 0.18;
  const focusY = y + Math.sin(phase) * sealSize * 0.18;
  const outer = sealSize * NODE_RING_OUTSET_RATIO;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  if (typeof ctx.createRadialGradient === 'function') {
    const grad = ctx.createRadialGradient(focusX, focusY, sealSize * 0.35, x, y, outer);
    grad.addColorStop(0, withAlpha(GUIYI_RING_INK.light, 0.44));
    grad.addColorStop(0.58, withAlpha(GUIYI_RING_INK.main, 0.24));
    grad.addColorStop(1, withAlpha(GUIYI_RING_INK.main, 0));
    ctx.fillStyle = grad;
  } else {
    ctx.fillStyle = withAlpha(GUIYI_RING_INK.main, 0.24);
  }
  ctx.beginPath();
  ctx.arc(x, y, outer, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** 一圈平滑径向柔光：光心随时间缓慢偏移（一侧偏亮），渐变淡到 0，没有硬边。 */
function drawSoftAura(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  sealSize: number,
  ink: { readonly main: string; readonly light: string },
  strength: number,
  scale: number,
  time: number,
): void {
  const offsetX = Math.cos(time * 0.23) * sealSize * 0.3;
  const offsetY = Math.sin(time * 0.17) * sealSize * 0.3;
  const outer = sealSize * (scale + AURA_FALLOFF);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const grad = ctx.createRadialGradient(x + offsetX, y + offsetY, sealSize * 0.78, x, y, outer);
  grad.addColorStop(0, withAlpha(ink.light, 0));
  grad.addColorStop(0.4, withAlpha(ink.light, 0.5 * strength));
  grad.addColorStop(0.75, withAlpha(ink.main, 0.22 * strength));
  grad.addColorStop(1, withAlpha(ink.main, 0));
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, outer, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** 亢极外溢：元素色软边光带一圈圈向外扩、淡入再淡出，像装不住往外漫。 */
function drawOverflowRipples(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  sealSize: number,
  ink: { readonly main: string; readonly light: string },
  time: number,
): void {
  const count = 1;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let index = 0; index < count; index += 1) {
    const progress = (time * KANGJI_RIPPLE_SPEED + index / count) % 1;
    const eased = 1 - (1 - progress) ** 2;
    const radius =
      sealSize * (KANGJI_RIPPLE_INNER + eased * (KANGJI_RIPPLE_OUTER - KANGJI_RIPPLE_INNER));
    const alpha = 0.3 * Math.sin(Math.PI * progress) ** 1.2;
    const thickness = sealSize * KANGJI_RIPPLE_THICKNESS * (1 - progress * 0.3);
    const outer = radius + thickness;
    const grad = ctx.createRadialGradient(x, y, Math.max(0.1, radius - thickness), x, y, outer);
    grad.addColorStop(0, withAlpha(ink.main, 0));
    grad.addColorStop(0.5, withAlpha(ink.light, alpha));
    grad.addColorStop(1, withAlpha(ink.main, 0));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, outer, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * 把 `#rrggbb` 压到指定不透明度（归一流光、亢极柔光与涟漪共用，避免为每档新增调色板常量）。
 */
function withAlpha(hex: string, alpha: number): string {
  const value = Number.parseInt(hex.slice(1), 16);
  const red = (value >> 16) & 0xff;
  const green = (value >> 8) & 0xff;
  const blue = value & 0xff;
  return `rgba(${String(red)}, ${String(green)}, ${String(blue)}, ${String(alpha)})`;
}

/**
 * 画一条 S 形阴阳鱼：色相恒表五行身份，等级只走亮度阶梯（ADR 0018）。
 * 虚空 = 空心（元素色淡描边、无填充）、点亮 = 元素色实心、加持 = 实心 + 径向光晕 + 闪点、
 * 道损 = 暗化元素色实心 + 裂纹；四档都保留元素色描边。
 */
export function drawYinYangFish(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  polarity: Polarity,
  level: NodeLevel,
  element: WuXing,
): void {
  const yin = polarity === Polarity.YIN;
  const palette = WUXING_PALETTE[element];
  ctx.save();
  traceFishHalf(ctx, x, y, radius, polarity);
  // 裂纹（道损）与闪点（加持）裁进鱼身；虚空是空心，不需要裁剪。
  if (level === 2 || level === -1) ctx.clip();
  if (level !== 0) {
    // 三档实心填充：点亮 = 元素本色、加持 = 径向光晕、道损 = 暗化元素色。
    if (level === 2) {
      const core = ctx.createRadialGradient(
        x,
        y + ((yin ? 1 : -1) * radius) / 2,
        0,
        x,
        y + ((yin ? 1 : -1) * radius) / 2,
        radius * 1.5,
      );
      core.addColorStop(0, palette.light);
      core.addColorStop(0.45, palette.light);
      core.addColorStop(1, palette.main);
      ctx.fillStyle = core;
      ctx.shadowColor = palette.main;
      ctx.shadowBlur = 7;
    } else {
      ctx.fillStyle = level === -1 ? palette.dark : palette.main;
    }
    ctx.fill();
  }
  // 四档都保留元素色描边：虚空最淡、道损暗化、点亮本色、加持亮色。
  ctx.strokeStyle =
    level === 0
      ? withAlpha(palette.main, VOID_OUTLINE_ALPHA)
      : level === -1
        ? palette.dark
        : level === 1
          ? palette.main
          : palette.light;
  ctx.lineWidth = level === 2 ? 2.2 : level === 0 ? 1.4 : 1;
  ctx.stroke();
  ctx.shadowBlur = 0;
  const eyeY = y + ((yin ? 1 : -1) * radius) / 2;
  ctx.beginPath();
  ctx.arc(x, eyeY, Math.max(2, radius * 0.13), 0, Math.PI * 2);
  ctx.fillStyle = yin ? '#112129' : '#e5eee4';
  ctx.fill();
  if (level === -1) {
    const side = yin ? -1 : 1;
    ctx.beginPath();
    ctx.moveTo(x + side * radius * 0.62, y - radius * 0.48);
    ctx.lineTo(x + side * radius * 0.36, y - radius * 0.1);
    ctx.lineTo(x + side * radius * 0.6, y + radius * 0.04);
    ctx.lineTo(x + side * radius * 0.72, y + radius * 0.48);
    ctx.strokeStyle = '#0b1d24';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
  if (level === 2) {
    const sx = x + (yin ? -1 : 1) * radius * 0.66;
    ctx.beginPath();
    ctx.moveTo(sx - 2, y - 2);
    ctx.lineTo(sx + 2, y + 2);
    ctx.moveTo(sx + 2, y - 2);
    ctx.lineTo(sx - 2, y + 2);
    ctx.strokeStyle = palette.light;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  ctx.restore();
}

/** 刚达成归一时在太极球自身位置触发一圈清亮的翠金谐振光环 + 微弱星芒涟漪。 */
function drawGuiYiCelebrationBurst(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  sealSize: number,
  progress: number,
): void {
  const p = Math.min(1, Math.max(0, progress));
  const ease = 1 - (1 - p) * (1 - p);
  const fade = Math.sin(p * Math.PI);
  if (fade <= 0.01) return;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // 主翠金谐振光环
  const ringR = sealSize * (0.95 + ease * 1.15);
  ctx.globalAlpha = fade * 0.72;
  ctx.strokeStyle = '#5ce6b8';
  ctx.lineWidth = Math.max(2, sealSize * 0.14 * (1 - p * 0.45));
  ctx.beginPath();
  ctx.arc(x, y, ringR, 0, Math.PI * 2);
  ctx.stroke();

  ctx.globalAlpha = fade * 0.9;
  ctx.strokeStyle = '#ffe99e';
  ctx.lineWidth = Math.max(1.1, sealSize * 0.06 * (1 - p * 0.35));
  ctx.beginPath();
  ctx.arc(x, y, ringR * 0.96, 0, Math.PI * 2);
  ctx.stroke();

  // 外扩微弱星芒涟漪
  const rippleR = sealSize * (0.8 + ease * 1.55);
  ctx.globalAlpha = fade * 0.42;
  ctx.strokeStyle = '#b9ffdf';
  ctx.lineWidth = Math.max(0.85, sealSize * 0.032);
  ctx.beginPath();
  ctx.arc(x, y, rippleR, 0, Math.PI * 2);
  ctx.stroke();

  const starArm = sealSize * 0.16 * (1 - p * 0.45);
  ctx.globalAlpha = fade * 0.65;
  ctx.strokeStyle = '#fff7d1';
  ctx.lineWidth = Math.max(1, sealSize * 0.04);
  for (let k = 0; k < 6; k += 1) {
    const ang = k * (Math.PI / 3) + p * 0.55;
    const sx = x + Math.cos(ang) * rippleR;
    const sy = y + Math.sin(ang) * rippleR;
    ctx.beginPath();
    ctx.moveTo(sx - starArm, sy);
    ctx.lineTo(sx + starArm, sy);
    ctx.moveTo(sx, sy - starArm);
    ctx.lineTo(sx, sy + starArm);
    ctx.stroke();
  }

  ctx.restore();
}

function drawRadialOrbGlow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string,
): void {
  if (typeof ctx.createRadialGradient !== 'function') return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.24, color);
  g.addColorStop(0.58, withAlpha(color, 0.27));
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}

function traceYinFishLocal(ctx: CanvasRenderingContext2D, radius: number): void {
  ctx.beginPath();
  ctx.arc(0, 0, radius, -Math.PI / 2, Math.PI / 2, true);
  ctx.arc(0, radius / 2, radius / 2, Math.PI / 2, -Math.PI / 2, false);
  ctx.arc(0, -radius / 2, radius / 2, Math.PI / 2, -Math.PI / 2, true);
  ctx.closePath();
}

function drawEnergyFishHalf(
  ctx: CanvasRenderingContext2D,
  radius: number,
  isYin: boolean,
  lv: NodeLevel,
  element: WuXing,
  clock: number,
  pulse: number,
): void {
  const pal = ENERGY_ORB_PALETTE[element];
  const baseColor = isYin ? pal.yin : pal.yang;
  const rimColor = isYin ? pal.yinRim : pal.yangRim;
  const eyeY = -radius / 2;

  ctx.save();
  if (!isYin) ctx.rotate(Math.PI);
  traceYinFishLocal(ctx, radius);

  if (lv === 0) {
    ctx.save();
    ctx.clip();
    if (typeof ctx.createRadialGradient === 'function') {
      const vg = ctx.createRadialGradient(0, eyeY, radius * 0.15, 0, 0, radius);
      vg.addColorStop(0, 'rgba(0, 0, 0, 0)');
      vg.addColorStop(0.8, 'rgba(165, 185, 215, 0.05)');
      vg.addColorStop(1, 'rgba(175, 195, 225, 0.14)');
      ctx.fillStyle = vg;
      ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
    }
    ctx.restore();

    traceYinFishLocal(ctx, radius);
    ctx.strokeStyle = 'rgba(180, 202, 232, 0.42)';
    ctx.globalAlpha = 0.85 + 0.15 * pulse;
    ctx.lineWidth = Math.max(1.0, radius * 0.04);
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (lv === -1) {
    const pieces: readonly {
      dx: number;
      dy: number;
      rot: number;
      poly: readonly [number, number][];
    }[] = [
      {
        dx: -radius * 0.05,
        dy: -radius * 0.05,
        rot: -0.05,
        poly: [
          [-1.2, -1.2],
          [1.2, -1.2],
          [1.2, -0.18],
          [-1.2, -0.04],
        ],
      },
      {
        dx: radius * 0.04,
        dy: radius * 0.03,
        rot: 0.04,
        poly: [
          [-1.2, 0.02],
          [1.2, -0.12],
          [1.2, 0.42],
          [-1.2, 0.28],
        ],
      },
      {
        dx: -radius * 0.03,
        dy: radius * 0.11,
        rot: -0.08,
        poly: [
          [-1.2, 0.35],
          [1.2, 0.49],
          [1.2, 1.2],
          [-1.2, 1.2],
        ],
      },
    ];
    for (let idx = 0; idx < pieces.length; idx += 1) {
      const pc = pieces[idx];
      const bob = Math.sin(clock * 2.1 + idx * 1.9) * radius * 0.02;
      ctx.save();
      ctx.translate(pc.dx, pc.dy + bob);
      ctx.rotate(pc.rot);
      ctx.beginPath();
      for (let i = 0; i < pc.poly.length; i += 1) {
        const [px, py] = pc.poly[i];
        if (i === 0) ctx.moveTo(px * radius, py * radius);
        else ctx.lineTo(px * radius, py * radius);
      }
      ctx.closePath();
      ctx.clip();

      traceYinFishLocal(ctx, radius);
      ctx.save();
      ctx.clip();
      if (typeof ctx.createRadialGradient === 'function') {
        const fg = ctx.createRadialGradient(0, eyeY, radius * 0.05, 0, 0, radius * 1.15);
        if (isYin) {
          fg.addColorStop(0, 'rgba(14, 17, 26, 0.94)');
          fg.addColorStop(0.55, 'rgba(42, 48, 66, 0.78)');
          fg.addColorStop(1, 'rgba(82, 92, 118, 0.35)');
        } else {
          fg.addColorStop(0, 'rgba(30, 34, 40, 0.90)');
          fg.addColorStop(0.55, 'rgba(78, 86, 96, 0.72)');
          fg.addColorStop(1, 'rgba(148, 156, 168, 0.35)');
        }
        ctx.fillStyle = fg;
      } else {
        ctx.fillStyle = isYin ? '#2a3042' : '#4e5660';
      }
      ctx.fillRect(-radius * 1.2, -radius * 1.2, radius * 2.4, radius * 2.4);
      if (idx === 0) {
        ctx.fillStyle = 'rgba(5, 7, 12, 0.92)';
        ctx.beginPath();
        ctx.arc(0, eyeY, radius * 0.16, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      traceYinFishLocal(ctx, radius);
      ctx.strokeStyle = isYin ? 'rgba(162, 178, 212, 0.86)' : 'rgba(212, 222, 236, 0.88)';
      ctx.lineWidth = Math.max(1.1, radius * 0.05);
      ctx.stroke();

      // 断裂边界冷灰微提亮描边，确保三段碎裂缝隙在暗星背景上清晰可辨
      ctx.save();
      traceYinFishLocal(ctx, radius);
      ctx.clip();
      ctx.beginPath();
      for (let i = 0; i < pc.poly.length; i += 1) {
        const [px, py] = pc.poly[i];
        if (i === 0) ctx.moveTo(px * radius, py * radius);
        else ctx.lineTo(px * radius, py * radius);
      }
      ctx.closePath();
      ctx.strokeStyle = isYin ? 'rgba(176, 192, 224, 0.82)' : 'rgba(220, 230, 242, 0.86)';
      ctx.lineWidth = Math.max(1.0, radius * 0.045);
      ctx.stroke();
      ctx.restore();
      ctx.restore();
    }
    for (let k = 0; k < 3; k += 1) {
      const ph = (clock * 0.65 + k * 0.333) % 1;
      const fade = Math.sin(ph * Math.PI);
      if (fade <= 0.01) continue;
      const px = -radius * (0.22 + k * 0.22);
      const py = (k === 0 ? -radius * 0.05 : radius * 0.35) + ph * radius * 0.75;
      const sz = Math.max(1.8, radius * 0.14 * (1 - ph * 0.4));
      const moteColor = isYin ? '#6c7794' : '#a8b0bc';
      ctx.save();
      ctx.globalAlpha = fade * 0.72;
      if (typeof ctx.createRadialGradient === 'function') {
        const mg = ctx.createRadialGradient(px, py, 0, px, py, sz * 1.4);
        mg.addColorStop(0, moteColor);
        mg.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = mg;
        ctx.beginPath();
        ctx.arc(px, py, sz * 1.4, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = moteColor;
        ctx.beginPath();
        ctx.arc(px, py, sz * 0.7, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();
    return;
  }

  ctx.save();
  ctx.clip();
  if (typeof ctx.createRadialGradient === 'function') {
    const g = ctx.createRadialGradient(0, eyeY, radius * 0.06, 0, 0, radius * 1.15);
    if (lv === 1) {
      g.addColorStop(0, withAlpha(baseColor, isYin ? 0.88 : 0.47));
      g.addColorStop(0.65, isYin ? withAlpha(rimColor, 0.38) : withAlpha(baseColor, 0.18));
      g.addColorStop(1, 'rgba(0,0,0,0)');
    } else {
      g.addColorStop(0, withAlpha(isYin ? rimColor : baseColor, isYin ? 0.67 : 0.62));
      g.addColorStop(0.55, withAlpha(baseColor, isYin ? 0.47 : 0.38));
      g.addColorStop(1, withAlpha(rimColor, 0.13));
    }
    ctx.fillStyle = g;
  } else {
    ctx.fillStyle = baseColor;
  }
  ctx.fillRect(-radius, -radius, radius * 2, radius * 2);

  if (lv === 2) {
    const eyeR = radius * 0.16;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.34;
    drawRadialOrbGlow(ctx, 0, eyeY, eyeR * 1.7, rimColor);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 0.92;
    ctx.fillStyle = isYin ? '#cfefff' : '#ffefc4';
    ctx.beginPath();
    ctx.arc(0, eyeY, eyeR * 0.86, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(16, 22, 38, 0.75)';
    ctx.lineWidth = Math.max(0.75, radius * 0.028);
    ctx.stroke();
  }
  ctx.restore();

  // 赛璐璐细描边：深墨外缘与 S 形分界线 + 轻量高光内边
  ctx.save();
  traceYinFishLocal(ctx, radius);
  ctx.strokeStyle = 'rgba(16, 22, 38, 0.78)';
  ctx.lineWidth = Math.max(1.15, radius * 0.055);
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.strokeStyle = rimColor;
  ctx.globalAlpha = lv === 2 ? 0.55 : 0.42;
  ctx.lineWidth = Math.max(0.8, radius * 0.032);
  ctx.stroke();
  ctx.restore();

  ctx.restore();
}

/** 太极能量球节点级局部实时变换（浮沉 / 颤动偏移、呼吸缩放、旋转角与脉动）。 */
export interface OrbVisualTransform {
  readonly dx: number;
  readonly dy: number;
  readonly breath: number;
  readonly rotation: number;
  readonly pulse: number;
}

const IDENTITY_ORB_TRANSFORM: OrbVisualTransform = {
  dx: 0,
  dy: 0,
  breath: 1,
  rotation: 0,
  pulse: 0.5,
};

/**
 * 计算太极能量球在当前时钟下的节点局部变换：
 * - 当 `max(yin, yang) >= 1` 时包含 `hoverY` / `tremor` 偏移、`breath` 缩放与 `clock * spinSpeed + indexOffset * 1.25` 旋转；
 * - 全虚空 `(0, 0)`（或无点亮侧）时为无偏移、无缩放、零旋转。
 */
export function getOrbVisualTransform(
  yin: NodeLevel,
  yang: NodeLevel,
  clock: number,
  indexOffset: number,
): OrbVisualTransform {
  const maxLv = Math.max(yin, yang);
  const pulse = 0.5 + 0.5 * Math.sin(clock * 2.6 + indexOffset * 1.4);
  if (maxLv < 1) {
    return {
      dx: 0,
      dy: 0,
      breath: 1,
      rotation: 0,
      pulse,
    };
  }
  const tremor = yin === 2 && yang === 2 ? Math.sin(clock * 28) * 0.45 : 0;
  const hoverY = Math.sin(clock * 2.0 + indexOffset * 1.7) * 1.3;
  const breath = 1 + Math.sin(clock * 2.6 + indexOffset * 1.4) * (maxLv === 2 ? 0.065 : 0.04);
  const spinSpeed = yin === 2 && yang === 2 ? 1.65 : maxLv === 2 ? 1.15 : 0.65;
  return {
    dx: tremor,
    dy: hoverY - tremor * 0.6,
    breath,
    rotation: clock * spinSpeed + indexOffset * 1.25,
    pulse,
  };
}

/** 统一进入太极能量球的局部坐标系（平移、轨道与候选缩放、呼吸缩放、旋转）。 */
function enterOrbLocalSpace(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  transform: OrbVisualTransform,
  orbScale: number,
  includeBreathAndRotation = true,
): void {
  ctx.translate(x + transform.dx, y + transform.dy);
  if (orbScale !== 1) ctx.scale(orbScale, orbScale);
  if (includeBreathAndRotation) {
    if (transform.breath !== 1) ctx.scale(transform.breath, transform.breath);
    if (transform.rotation !== 0) ctx.rotate(transform.rotation);
  }
}

function drawTaijiEnergyOrb(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  yin: NodeLevel,
  yang: NodeLevel,
  element: WuXing,
  clock: number,
  indexOffset: number,
  orbScale = 1,
  halfAlphas?: { readonly yin?: number; readonly yang?: number },
): void {
  const pal = ENERGY_ORB_PALETTE[element];
  const maxLv = Math.max(yin, yang);
  const transform = getOrbVisualTransform(yin, yang, clock, indexOffset);

  ctx.beginPath();
  ctx.arc(x, y, radius, -Math.PI / 2, Math.PI / 2, true);
  ctx.arc(x, y, radius, -Math.PI / 2, Math.PI / 2, false);
  ctx.beginPath();

  ctx.save();
  enterOrbLocalSpace(ctx, x, y, transform, orbScale, false);

  if (maxLv >= 1) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = maxLv === 2 ? 0.13 + 0.07 * transform.pulse : 0.07 + 0.04 * transform.pulse;
    const gr =
      radius * (maxLv === 2 ? 1.34 + 0.1 * transform.pulse : 1.18 + 0.06 * transform.pulse);
    drawRadialOrbGlow(ctx, 0, 0, gr, pal.glow);
    ctx.restore();

    if (transform.breath !== 1) ctx.scale(transform.breath, transform.breath);
    if (transform.rotation !== 0) ctx.rotate(transform.rotation);
  }

  const drawHalf = (isYin: boolean, lv: NodeLevel, alpha: number) => {
    if (alpha < 1) {
      ctx.save();
      ctx.globalAlpha *= alpha;
      drawEnergyFishHalf(ctx, radius, isYin, lv, element, clock, transform.pulse);
      ctx.restore();
    } else {
      drawEnergyFishHalf(ctx, radius, isYin, lv, element, clock, transform.pulse);
    }
  };
  drawHalf(true, yin, halfAlphas?.yin ?? 1);
  drawHalf(false, yang, halfAlphas?.yang ?? 1);

  if (maxLv >= 1) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(14, 20, 36, 0.82)';
    ctx.lineWidth = Math.max(1.3, radius * 0.065);
    ctx.stroke();
    ctx.strokeStyle = withAlpha(pal.glow, 0.52);
    ctx.lineWidth = Math.max(0.8, radius * 0.03);
    ctx.stroke();
    ctx.restore();
  }

  if (yin === 2 && yang === 2) {
    const warnPulse = 0.5 + 0.5 * Math.sin(clock * 5.2);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.14 + 0.1 * warnPulse;
    const wr = radius * (1.32 + 0.1 * warnPulse);
    drawRadialOrbGlow(ctx, 0, 0, wr, '#ff6842');

    for (let k = 0; k < 8; k += 1) {
      const phase = (clock * 0.85 + k * 0.125) % 1;
      const ang = k * ((Math.PI * 2) / 8) + Math.sin(clock * 1.5 + k) * 0.25;
      const dist = radius * (0.85 + phase * 0.36);
      const px = Math.cos(ang) * dist;
      const py = Math.sin(ang) * dist - phase * radius * 0.14;
      const ms = radius * (0.18 * (1 - phase * 0.6));
      ctx.globalAlpha = Math.sin(phase * Math.PI) * 0.68;
      drawRadialOrbGlow(ctx, px, py, ms, '#ff6842');
    }
    ctx.restore();
  }

  ctx.restore();
}

/** 沿相生环从木出发遍历五行；环本身以 `GENERATION_CYCLE` 为唯一真源（LLD §2.3）。 */
function buildGenerationRing(): readonly WuXing[] {
  const ring: WuXing[] = [];
  let current: WuXing = WuXing.WOOD;
  for (let index = 0; index < WUXING_COUNT; index += 1) {
    ring.push(current);
    current = GENERATION_CYCLE[current];
  }
  return ring;
}

/** 连线高亮的键：`(kind, from)` 唯一确定一条连线。 */
function connectionKey(kind: BoardConnectionKind, from: WuXing): string {
  return `${kind}:${from}`;
}

export interface CandidateMarkOptions {
  readonly transform?: OrbVisualTransform;
  readonly scale?: number;
  readonly clock?: number;
}

/**
 * 画一个候选落点标记：沿目标半身（阴鱼或阳鱼）S 形轮廓绘制随节拍呼吸的通透描边流光与轻微柔光
 * （阴侧偏冷清辉、阳侧偏暖金辉，并保留五行亮色），与太极能量球共用局部实时变换。
 */
export function drawCandidateMark(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  sealSize: number,
  polarity: Polarity,
  phase: number,
  element: WuXing = WuXing.WOOD,
  options?: CandidateMarkOptions,
): void {
  const wave = breathWave(phase);
  const alpha = candidateBreathAlpha(phase);
  const palette = WUXING_PALETTE[element];
  const yin = polarity === Polarity.YIN;
  const polarityGlow = yin ? CANDIDATE_YIN_GLEAM : CANDIDATE_YANG_GLEAM;
  const transform = options?.transform ?? IDENTITY_ORB_TRANSFORM;
  const orbScale = options?.scale ?? 1;
  const clock = options?.clock ?? 0;

  ctx.save();
  enterOrbLocalSpace(ctx, x, y, transform, orbScale);
  if (!yin) ctx.rotate(Math.PI);

  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = alpha;

  // 1) 沿目标半身裁切的极轻柔光：保持球体通透质感，不再糊半透明纯色块。
  if (typeof ctx.createRadialGradient === 'function') {
    const glowOuter =
      sealSize *
      (CANDIDATE_GLOW_MIN_RATIO + (CANDIDATE_GLOW_MAX_RATIO - CANDIDATE_GLOW_MIN_RATIO) * wave);
    ctx.save();
    traceYinFishLocal(ctx, sealSize);
    ctx.clip();
    const glow = ctx.createRadialGradient(
      -sealSize * 0.25,
      -sealSize * 0.25,
      sealSize * 0.08,
      0,
      0,
      glowOuter,
    );
    glow.addColorStop(0, withAlpha(polarityGlow, 0.2 + 0.12 * wave));
    glow.addColorStop(0.55, withAlpha(palette.light, 0.12 + 0.08 * wave));
    glow.addColorStop(1, withAlpha(palette.main, 0));
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, glowOuter, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 2) 沿目标半身 S 形轮廓的双层呼吸描边（五行外晕 + 阴冷/阳暖内沿高光）。
  traceYinFishLocal(ctx, sealSize);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = withAlpha(palette.light, 0.34 + 0.18 * wave);
  ctx.lineWidth = Math.max(2.0, sealSize * 0.11);
  ctx.stroke();

  ctx.strokeStyle = withAlpha(polarityGlow, 0.62 + 0.3 * wave);
  ctx.lineWidth = Math.max(1.1, sealSize * 0.048);
  ctx.stroke();

  // 3) 沿半身外弧缓慢游走的流光弧段。
  const flowProgress = (clock * 0.75 + (yin ? 0 : 0.5)) % 1;
  const flowSpan = Math.PI * 0.32;
  const flowCenter = -Math.PI / 2 - Math.PI * (0.16 + 0.68 * flowProgress);
  ctx.beginPath();
  ctx.arc(0, 0, sealSize, flowCenter + flowSpan * 0.5, flowCenter - flowSpan * 0.5, true);
  ctx.strokeStyle = withAlpha('#ffffff', 0.45 + 0.35 * wave);
  ctx.lineWidth = Math.max(1.2, sealSize * 0.055);
  ctx.lineCap = 'round';
  ctx.stroke();

  ctx.restore();
}

/**
 * 目标侧幽灵态的单个半身：在共用旋转局部坐标系内使用新版 `drawEnergyFishHalf` 的几何轮廓与等级质感，
 * 叠加呼吸透明度与高光描边来预览变化后状态（不再调用旧版 `drawYinYangFish` 或压暗黑底遮罩）。
 */
function drawGhostHalf(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  element: WuXing,
  polarity: Polarity,
  level: NodeLevel,
  clock = 0,
  transform: OrbVisualTransform = IDENTITY_ORB_TRANSFORM,
  orbScale = 1,
  breathPhase = 0,
): void {
  const isYin = polarity === Polarity.YIN;
  const wave = breathWave(breathPhase);
  const ghostAlpha = GHOST_ALPHA * (0.72 + 0.28 * wave);
  const pal = ENERGY_ORB_PALETTE[element];
  const rimColor = level === -1 ? '#ff9494' : isYin ? pal.yinRim : pal.yangRim;

  ctx.save();
  enterOrbLocalSpace(ctx, x, y, transform, orbScale);

  ctx.save();
  ctx.globalAlpha *= ghostAlpha;
  drawEnergyFishHalf(ctx, radius, isYin, level, element, clock, transform.pulse);
  ctx.restore();

  ctx.save();
  if (!isYin) ctx.rotate(Math.PI);
  traceYinFishLocal(ctx, radius);
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha *= 0.42 + 0.38 * wave;
  ctx.strokeStyle = rimColor;
  ctx.lineWidth = Math.max(1.2, radius * 0.065);
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();

  ctx.restore();
}

/** 箭头头部：以 `(tipX, tipY)` 为尖、沿单位方向 `(dirX, dirY)` 退后 `size` 画两撇。 */
function drawArrowHead(
  ctx: CanvasRenderingContext2D,
  tipX: number,
  tipY: number,
  dirX: number,
  dirY: number,
  size: number,
): void {
  const barbs = size * PREVIEW_ARROW_BARB_RATIO;
  const normalX = -dirY;
  const normalY = dirX;
  ctx.beginPath();
  ctx.moveTo(tipX - dirX * size + normalX * barbs, tipY - dirY * size + normalY * barbs);
  ctx.lineTo(tipX, tipY);
  ctx.lineTo(tipX - dirX * size - normalX * barbs, tipY - dirY * size - normalY * barbs);
  ctx.stroke();
}

/** 阴阳鱼的半身轮廓（与 `drawYinYangFish` 同一套 S 形）：阴在左、阳在右。 */
function traceFishHalf(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  polarity: Polarity,
): void {
  const yin = polarity === Polarity.YIN;
  ctx.beginPath();
  ctx.moveTo(x, y - radius);
  ctx.arc(x, y, radius, -Math.PI / 2, Math.PI / 2, yin);
  ctx.arc(x, y + radius / 2, radius / 2, Math.PI / 2, -Math.PI / 2, true);
  ctx.arc(x, y - radius / 2, radius / 2, Math.PI / 2, -Math.PI / 2);
  ctx.closePath();
}

/** 在太极球上方绘制轻量圆角结果预览角标（+1 / +2 / -1 / -2 / -1 消耗）。 */
function drawOrbPreviewPill(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  label: string,
  tone: 'gain' | 'damage' | 'consume',
): void {
  const fontSize = tone === 'consume' ? 11 : 12;
  const textW = estimateTextWidth(label, fontSize);
  const width = Math.max(tone === 'consume' ? 50 : 28, Math.ceil(textW + 14));
  const height = 19;
  const x = Math.round(centerX - width / 2);
  const y = Math.round(centerY - height / 2);
  const fill =
    tone === 'gain'
      ? 'rgba(10, 34, 30, 0.92)'
      : tone === 'consume'
        ? 'rgba(42, 22, 12, 0.92)'
        : 'rgba(44, 14, 18, 0.92)';
  const stroke = tone === 'gain' ? '#80d6ba' : tone === 'consume' ? '#f6ad55' : '#ff6b6b';
  const textColor = tone === 'gain' ? '#b8ffe6' : tone === 'consume' ? '#fbd38d' : '#ff9e9e';

  ctx.save();
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, width, height, height / 2);
  } else {
    ctx.rect(x, y, width, height);
  }
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.25;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `bold ${fontSize}px ${THEME.font}`;
  ctx.fillStyle = textColor;
  ctx.fillText(label, centerX, y + height / 2 + 0.5);
  ctx.restore();
}

/** 候选弧的呼吸相位（0..1）：所有候选共用一个节拍，做不到逐节点独立闪动（票 03）。 */
/**
 * 同相位慢呼吸（票 03）：一次低位与满值之间的往返。所有候选共用一个相位，
 * 半周期正弦一次到位——没有逐节点独立闪动；透明度与柔光半径都从这条波推。
 */
function breathWave(phase: number): number {
  return (1 - Math.cos(phase * Math.PI * 2)) / 2;
}

/** 该相位下的标记不透明度；导出供测试直接验呼吸两端。 */
export function candidateBreathAlpha(phase: number): number {
  return CANDIDATE_BREATH_MIN + (CANDIDATE_BREATH_MAX - CANDIDATE_BREATH_MIN) * breathWave(phase);
}

/** 候选弧键：`player:element:polarity` 唯一确定一段弧（同一侧被多个候选共享时不叠成两段）。 */
function candidateKey(candidate: BoardCandidatePath): string {
  return `${candidate.player}:${candidate.element}:${candidate.polarity}`;
}

/**
 * 把一个候选动作映射成它在法盘上的落点；不沿连线走的动作返回 `null`。
 * 起点是当前天干的五行：化 / 强化走内环相生边，攻击类（共享判定 `isAttackAction`）走跨环径向线。
 */
export function resolveActionPath(actionType: ActionType, element: WuXing): BoardActivePath | null {
  if (isAttackAction(actionType)) {
    return { kind: 'attack', from: element };
  }
  switch (actionType) {
    case ActionType.TRANS:
    case ActionType.BURST:
      return { kind: 'generation', from: element };
    case ActionType.AUTO:
    case ActionType.CONVERT:
    case ActionType.DISSIPATE:
    case ActionType.PASS:
      return null;
    default: {
      // 类型穷举保护：新增动作必须显式给路径，不许静默归入「不指向任何连线」。
      const unhandled: never = actionType;
      throw new Error(`未处理的动作类型：${String(unhandled)}`);
    }
  }
}
