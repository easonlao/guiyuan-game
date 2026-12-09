import {
  ActionPayload,
  ActionType,
  GENERATION_CYCLE,
  OVERCOMING_CYCLE,
  Polarity,
  WuXing,
} from '../core/types/domain.js';
import { WUXING_PALETTE } from './pixel-art.js';
import { isAttackAction } from './action-semantics.js';

export interface FormattedActionButton {
  label: string;
  subLabel: string;
  color: string;
  isBurst: boolean;
}

/**
 * 解析动作的目标元素
 * @param act 动作载荷
 * @param fallbackElement 可选的回退元素（默认木）
 */
export function getActionTargetElement(act: ActionPayload, fallbackElement?: WuXing): WuXing {
  const srcElem = act.sourceElement ?? act.element ?? fallbackElement ?? WuXing.WOOD;
  if (act.actionType === ActionType.TRANS || act.actionType === ActionType.BURST) {
    return act.targetElement ?? GENERATION_CYCLE[srcElem];
  }
  if (isAttackAction(act.actionType)) {
    return act.targetElement ?? OVERCOMING_CYCLE[srcElem];
  }
  return act.targetElement ?? act.element ?? srcElem;
}

/**
 * 格式化动作按钮的文本与样式配置
 *
 * 只服务于「有分支可选、需要玩家点击」的多候选局面（`ActionBarView`）。唯一候选的自动流转
 * 不渲染按钮，其播报文案归 `GameScene.describeAutoFlow()`（ADR 0008 / GDD §2.4）。
 */
export function formatActionButton(act: ActionPayload): FormattedActionButton {
  let label = '';
  let subLabel = '';
  let color = '#63b3ed';
  let isBurst = false;

  const srcElem = act.sourceElement ?? act.element ?? WuXing.WOOD;
  const srcName = WUXING_PALETTE[srcElem]?.name ?? '';
  const polName = act.polarity === Polarity.YANG ? '阳' : '阴';

  switch (act.actionType) {
    case ActionType.AUTO: {
      label = `吸纳 · ${srcName}${polName}`;
      subLabel = '';
      color = '#68d391';
      break;
    }

    case ActionType.CONVERT: {
      label = `调息 · 转${polName}`;
      subLabel = '';
      color = '#63b3ed';
      break;
    }

    case ActionType.TRANS: {
      const targetElem = getActionTargetElement(act);
      const targetName = WUXING_PALETTE[targetElem]?.name ?? '';
      label = `化 · ${srcName}→${targetName}`;
      subLabel = '';
      color = '#4fd1c5';
      break;
    }

    case ActionType.ATK: {
      const targetElem = getActionTargetElement(act);
      const targetName = WUXING_PALETTE[targetElem]?.name ?? '';
      label = `破 · 攻${targetName}`;
      subLabel = '';
      color = '#fc8181';
      break;
    }

    case ActionType.BURST: {
      const targetElem = getActionTargetElement(act);
      const targetName = WUXING_PALETTE[targetElem]?.name ?? '';
      label = `强化 · ${srcName}→${targetName}`;
      subLabel = '';
      color = '#f6e05e';
      isBurst = true;
      break;
    }

    case ActionType.BURST_ATK: {
      const targetElem = getActionTargetElement(act);
      const targetName = WUXING_PALETTE[targetElem]?.name ?? '';
      label = `强破 · 攻${targetName}`;
      subLabel = '';
      color = '#f56565';
      isBurst = true;
      break;
    }

    case ActionType.DISSIPATE: {
      label = `散气 · ${srcName}${polName}`;
      subLabel = '';
      color = '#e2e8f0';
      break;
    }

    case ActionType.PASS: {
      label = '消散 · 过牌';
      subLabel = '';
      color = '#a0aec0';
      break;
    }
  }

  return {
    label,
    subLabel,
    color,
    isBurst,
  };
}
