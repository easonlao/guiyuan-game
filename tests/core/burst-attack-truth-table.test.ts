/**
 * 强破 (BURST_ATK) 两次独立结算真值表 —— 血量版
 *
 * 规则：源节点消耗阳侧 1 级；对对手相克节点连打 2 次，每次重新读盘面独立结算——
 * 目标阴侧 >= 1 则被挡下（阴侧 -1、不掉血）；阴侧为 0 则打中本体（对手掉 1 血，盘面不变）。
 * 两次攻击都按当次盘面单独判定，目标双侧为 0 时也照样扣血，没有「落空」。
 *
 * 接缝：`ActionResolver.resolve`（断言结算后的盘面、掉血数 `damageDealt`、`extraTurn` 与引用相等）。
 */
import { describe, it, expect } from 'vitest';
import { ActionResolver } from '../../src/core/logic/ActionResolver.js';
import { getAvailableActions } from '../../src/core/logic/ActionCandidates.js';
import { ActionType, NodeLevel, Polarity, WuXing } from '../../src/core/types/index.js';
import { gameStateWith } from '../../tools/BoardFixture.js';

/** 节点状态记法 (阴, 阳)，与表现层「左阴右阳」一致 */
type Side = readonly [yin: NodeLevel, yang: NodeLevel];

interface BurstAtkCell {
  /** 对手相克目标 EARTH 强破前的 (阴, 阳) */
  readonly before: Side;
  /** 强破后的 (阴, 阳) */
  readonly after: Side;
  /** 两次攻击累计造成的掉血数 */
  readonly damage: number;
}

/**
 * 血量版的 9 格强破真值表（节点等级只有 0/1/2 三档）。
 * 命中判定只看阴侧：阴 ≥ 1 挡下（阴 -1）；阴 = 0 直接掉 1 血，阳侧不参与。
 * 阴 = 2：两下都挡；阴 = 1：第一下挡、第二下打中；阴 = 0：两下都打中（含阳 = 0）。
 */
const TRUTH_TABLE: readonly BurstAtkCell[] = [
  { before: [0, 0], after: [0, 0], damage: 2 },
  { before: [0, 1], after: [0, 1], damage: 2 },
  { before: [0, 2], after: [0, 2], damage: 2 },
  { before: [1, 0], after: [0, 0], damage: 1 },
  { before: [1, 1], after: [0, 1], damage: 1 },
  { before: [1, 2], after: [0, 2], damage: 1 },
  { before: [2, 0], after: [0, 0], damage: 0 },
  { before: [2, 1], after: [0, 1], damage: 0 },
  { before: [2, 2], after: [0, 2], damage: 0 },
];

/** 目标是否达成归一（阴阳双侧均 >= 1） */
const isGuiYi = ([yin, yang]: Side) => yin >= 1 && yang >= 1;

describe('强破 (BURST_ATK) 两次独立结算真值表', () => {
  const resolver = new ActionResolver();

  // 源节点 WOOD 归一 (1, 1)，强破消耗其阳侧；相克目标是 P2 的 EARTH
  const burstAtkPayload = {
    actionType: ActionType.BURST_ATK,
    player: 'P1' as const,
    sourceElement: WuXing.WOOD,
    consumePolarity: Polarity.YANG,
  };

  const buildState = (target: Side) =>
    gameStateWith({
      P1: {
        [WuXing.WOOD]: { yin: 1, yang: 1 },
      },
      P2: {
        [WuXing.EARTH]: { yin: target[0], yang: target[1] },
        // 让对手盘面与旧版夹具保持同构：目标未归一时另放两个归一节点
        [WuXing.METAL]: { yin: 1, yang: 1 },
        ...(isGuiYi(target) ? {} : { [WuXing.WATER]: { yin: 1, yang: 1 } }),
      },
    });

  for (const cell of TRUTH_TABLE) {
    const [beforeYin, beforeYang] = cell.before;
    const [afterYin, afterYang] = cell.after;
    const label = `(${beforeYin}, ${beforeYang}) → (${afterYin}, ${afterYang})`;

    it(`${label}：掉 ${cell.damage} 血`, () => {
      const state = buildState(cell.before);

      const result = resolver.resolve(state, burstAtkPayload);

      expect(result.success).toBe(true);
      expect(result.extraTurn).toBe(true);

      // 掉血数（后手初始 7 血）
      expect(result.damageDealt).toBe(cell.damage);
      expect(result.nextState.players.P2.hp).toBe(7 - cell.damage);

      // 对手相克目标落位
      expect(result.nextState.players.P2.board[WuXing.EARTH]).toEqual({
        yin: afterYin,
        yang: afterYang,
      });

      // 源节点阳侧 -1、阴侧不变
      expect(result.nextState.players.P1.board[WuXing.WOOD]).toEqual({ yin: 1, yang: 0 });

      // 盘面不可变性：未改动节点保持引用相等，原状态不被修改
      expect(result.nextState.players.P2.board[WuXing.METAL]).toBe(
        state.players.P2.board[WuXing.METAL],
      );
      expect(result.nextState.players.P1.board[WuXing.FIRE]).toBe(
        state.players.P1.board[WuXing.FIRE],
      );
      expect(state.players.P2.board[WuXing.EARTH]).toEqual({
        yin: beforeYin,
        yang: beforeYang,
      });
    });
  }

  it('两次独立结算：第一下打掉护体后，第二下才能打中本体', () => {
    const state = buildState([1, 1]);

    const result = resolver.resolve(state, burstAtkPayload);

    // 第一下被阴侧挡下（阴 1→0），第二下阴侧已空、打中掉 1 血
    expect(result.nextState.players.P2.board[WuXing.EARTH]).toEqual({ yin: 0, yang: 1 });
    expect(result.damageDealt).toBe(1);
  });

  it('作用侧由解析器逐次决定，载荷里的 polarity 不再影响结果', () => {
    const state = buildState([1, 1]);

    const result = resolver.resolve(state, { ...burstAtkPayload, polarity: Polarity.YIN });

    // 载荷里的 polarity 被忽略：仍然先挡一下（阴 1→0），第二下打中
    expect(result.nextState.players.P2.board[WuXing.EARTH]).toEqual({ yin: 0, yang: 1 });
    expect(result.damageDealt).toBe(1);
  });

  it('目标双侧为空 (0, 0)：两下都直接扣血，不落空', () => {
    const state = buildState([0, 0]);

    const result = resolver.resolve(state, burstAtkPayload);

    expect(result.success).toBe(true);
    expect(result.damageDealt).toBe(2);
    expect(result.nextState.players.P2.hp).toBe(5);
    expect(result.extraTurn).toBe(true);
  });

  it('普通破打 (阴0, 阳0)：候选层不生成【破】（防止开局满盘空节点被刷伤害），有意为之', () => {
    const state = buildState([0, 0]);
    // 甲 = 木·阳；P2 土 = (0,0) 时普通破不可用。
    const jiaWoodYang = { name: '甲', element: WuXing.WOOD, polarity: Polarity.YANG };

    const actions = getAvailableActions(state, jiaWoodYang);

    expect(actions.some((a) => a.actionType === ActionType.ATK)).toBe(false);
    // 强破不受目标状态限制，源归一即可发动。
    expect(actions.some((a) => a.actionType === ActionType.BURST_ATK)).toBe(true);
  });
});
