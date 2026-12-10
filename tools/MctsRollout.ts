import { performance } from 'node:perf_hooks';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { writeFileSync } from 'node:fs';
import {
  ActionPayload,
  GameState,
  INITIAL_HP,
  PlayerId,
  TianGanInfo,
} from '@guiyuan/game/core/types/domain.js';
import { ActionResolver } from '@guiyuan/game/core/logic/ActionResolver.js';
import { getAvailableActions } from '@guiyuan/game/core/logic/ActionCandidates.js';
import { TurnManager } from '@guiyuan/game/core/logic/TurnManager.js';
import { createPRNG, drawTianGan } from '@guiyuan/game/core/utils/prng.js';
import { createInitialGameState } from '@guiyuan/game/core/logic/State.js';

export interface SearchContext {
  readonly state: GameState;
  readonly prngState: number;
  readonly isExtraTurn: boolean;
}

export interface MctsOptions {
  readonly simulations: number;
  readonly seed: number;
}

export interface InitialHp {
  readonly P1: number;
  readonly P2: number;
}

export interface ChanceStats {
  /** null 表示动作直接终局，无需抽干。 */
  readonly tianGan: TianGanInfo | null;
  readonly visits: number;
}

export interface CandidateStats {
  readonly action: ActionPayload;
  readonly visits: number;
  readonly wins: number;
  readonly winRate: number;
  readonly chanceSamples: readonly ChanceStats[];
}

export interface MctsDecision {
  readonly action: ActionPayload;
  readonly candidates: readonly CandidateStats[];
}

function terminalScore(state: GameState, player: PlayerId): number {
  if (state.winner === 'DRAW') return 0.5;
  return state.winner === player ? 1 : 0;
}

function drawNextDecision(
  context: SearchContext,
  prng: ReturnType<typeof createPRNG>,
): SearchContext {
  const manager = new TurnManager({ initialState: context.state, prng });
  manager.startTurn();
  return {
    state: manager.getState(),
    prngState: prng.getState(),
    isExtraTurn: context.isExtraTurn,
  };
}

function randomPlayout(initial: SearchContext, rootPlayer: PlayerId): number {
  const prng = createPRNG(initial.prngState);
  let context = initial;
  while (!context.state.isGameOver) {
    const tianGan = context.state.currentTianGan;
    if (!tianGan) throw new Error('随机模拟缺少当前天干');
    const actions = getAvailableActions(context.state, tianGan, {
      isExtraTurn: context.isExtraTurn,
    });
    const action = actions[prng.nextInt(0, actions.length - 1)];
    const result = new ActionResolver().resolve(context.state, action);
    if (!result.success) throw new Error(result.message ?? '随机模拟失败');
    context = {
      state: result.nextState,
      prngState: prng.getState(),
      isExtraTurn: result.extraTurn && !context.isExtraTurn,
    };
    if (!context.state.isGameOver) context = drawNextDecision(context, prng);
  }
  return terminalScore(context.state, rootPlayer);
}

interface TreeNode {
  readonly context: SearchContext;
  readonly player: PlayerId;
  readonly parentPlayer: PlayerId;
  readonly actions: readonly ActionPayload[];
  readonly children: TreeNode[];
  readonly chanceChildren: TreeNode[];
  visits: number;
  wins: number;
}

function createNode(context: SearchContext, parentPlayer?: PlayerId): TreeNode {
  const tianGan = context.state.currentTianGan;
  if (!context.state.isGameOver && !tianGan) throw new Error('MCTS 决策缺少当前天干');
  const actions = context.state.isGameOver
    ? []
    : getAvailableActions(context.state, tianGan!, {
        isExtraTurn: context.isExtraTurn,
      });
  return {
    context,
    player: context.state.currentPlayer,
    parentPlayer: parentPlayer ?? context.state.currentPlayer,
    actions,
    children: [],
    chanceChildren: [],
    visits: 0,
    wins: 0,
  };
}

/** 动作子节点保存下一决策的天干分支；终局由唯一的 null 分支表示。 */
function sampleChance(edge: TreeNode, prng: ReturnType<typeof createPRNG>): TreeNode {
  let context = edge.context;
  if (!context.state.isGameOver) context = drawNextDecision(context, prng);
  const tianGan = context.state.currentTianGan;
  let chance = edge.chanceChildren.find(
    (child) => child.context.state.currentTianGan?.name === tianGan?.name,
  );
  if (!chance) {
    chance = createNode(context, edge.player);
    edge.chanceChildren.push(chance);
  }
  return chance;
}

function terminalEdge(state: GameState, player: PlayerId): TreeNode {
  return {
    context: { state, prngState: 0, isExtraTurn: false },
    player,
    parentPlayer: player,
    actions: [],
    children: [],
    chanceChildren: [],
    visits: 0,
    wins: 0,
  };
}

function expand(node: TreeNode): void {
  if (node.children.length > 0 || node.context.state.isGameOver) return;
  const resolver = new ActionResolver();
  for (const action of node.actions) {
    const result = resolver.resolve(node.context.state, action);
    if (!result.success) throw new Error(result.message ?? 'MCTS 动作执行失败');
    const afterAction: SearchContext = {
      state: result.nextState,
      prngState: node.context.prngState,
      isExtraTurn: result.extraTurn && !node.context.isExtraTurn,
    };
    // 终局不再抽干；它的 null chance 分支只用于统一统计与回传。
    if (afterAction.state.isGameOver) {
      const edge = terminalEdge(afterAction.state, afterAction.state.currentPlayer);
      edge.chanceChildren.push(terminalEdge(afterAction.state, afterAction.state.currentPlayer));
      node.children.push(edge);
      continue;
    }
    node.children.push({
      ...terminalEdge(afterAction.state, afterAction.state.currentPlayer),
      context: afterAction,
      parentPlayer: node.player,
    });
  }
}

function selectChild(node: TreeNode): TreeNode {
  const unvisited = node.children.find((child) => child.visits === 0);
  if (unvisited) return unvisited;
  return node.children.reduce((best, child) => {
    const score = (child: TreeNode) => {
      const wins = child.parentPlayer === child.player ? child.wins : child.visits - child.wins;
      return wins / child.visits + Math.SQRT2 * Math.sqrt(Math.log(node.visits) / child.visits);
    };
    return score(child) > score(best) ? child : best;
  });
}

export function chooseMctsAction(context: SearchContext, options: MctsOptions): MctsDecision {
  if (!Number.isInteger(options.simulations) || options.simulations < 1) {
    throw new Error('模拟次数必须是正整数');
  }
  if (context.state.isGameOver) throw new Error('终局局面没有可选动作');
  const prng = createPRNG(options.seed);
  const root = createNode(context);
  expand(root);
  for (let simulation = 0; simulation < options.simulations; simulation++) {
    const path = [root];
    let node = root;
    while (node.children.length > 0 && node.children.every((child) => child.visits > 0)) {
      node = selectChild(node);
      path.push(node);
      node = sampleChance(node, prng);
      path.push(node);
    }
    expand(node);
    if (node.children.length > 0) {
      node = selectChild(node);
      path.push(node);
      node = sampleChance(node, prng);
      path.push(node);
    }
    const score = node.context.state.isGameOver
      ? terminalScore(node.context.state, root.player)
      : randomPlayout({ ...node.context, prngState: prng.getState() }, root.player);
    for (const visited of path) {
      visited.visits++;
      visited.wins += visited.player === root.player ? score : 1 - score;
    }
    prng.next();
  }
  const stats = root.children.map((child, index) => {
    const wins = child.player === root.player ? child.wins : child.visits - child.wins;
    return {
      action: root.actions[index],
      visits: child.visits,
      wins,
      winRate: wins / child.visits,
      chanceSamples: child.chanceChildren.map((chance) => ({
        tianGan: chance.context.state.currentTianGan,
        visits: chance.visits,
      })),
    };
  });
  const best = stats.reduce((previous, current) =>
    current.visits > previous.visits ? current : previous,
  );
  return { action: best.action, candidates: stats };
}

export interface MctsDecisionRecord extends MctsDecision {
  readonly round: number;
  readonly player: PlayerId;
  readonly tianGan: string;
  readonly isExtraTurn: boolean;
  readonly durationMs: number;
}

export interface MctsMatchResult {
  readonly seed: number;
  readonly simulations: number;
  readonly initialHp: InitialHp;
  readonly finalState: GameState;
  readonly durationMs: number;
  readonly decisions: readonly MctsDecisionRecord[];
}

export function runMctsMatch(
  seed: number,
  simulations = 200,
  initialHp?: InitialHp,
): MctsMatchResult {
  const hp: InitialHp = initialHp ?? { P1: INITIAL_HP.P1, P2: INITIAL_HP.P2 };
  const prng = createPRNG(seed);
  const initial = createInitialGameState();
  const state: GameState = {
    ...initial,
    players: {
      P1: { ...initial.players.P1, hp: hp.P1 },
      P2: { ...initial.players.P2, hp: hp.P2 },
    },
  };
  let context: SearchContext = {
    state,
    prngState: prng.getState(),
    isExtraTurn: false,
  };
  context = drawNextDecision(context, prng);
  const decisions: MctsDecisionRecord[] = [];
  const start = performance.now();
  while (!context.state.isGameOver) {
    const decisionStart = performance.now();
    const decision = chooseMctsAction(context, { simulations, seed: prng.getState() });
    const result = new ActionResolver().resolve(context.state, decision.action);
    if (!result.success) throw new Error(result.message ?? 'MCTS 对局动作失败');
    decisions.push({
      ...decision,
      round: context.state.round,
      player: context.state.currentPlayer,
      tianGan: context.state.currentTianGan!.name,
      isExtraTurn: context.isExtraTurn,
      durationMs: performance.now() - decisionStart,
    });
    context = {
      state: result.nextState,
      prngState: prng.getState(),
      isExtraTurn: result.extraTurn && !context.isExtraTurn,
    };
    if (!context.state.isGameOver) context = drawNextDecision(context, prng);
  }
  return {
    seed,
    simulations,
    initialHp: hp,
    finalState: context.state,
    durationMs: performance.now() - start,
    decisions,
  };
}

function durationStats(values: readonly number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  return {
    meanMs: values.reduce((sum, value) => sum + value, 0) / values.length,
    p95Ms: sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.95) - 1)],
    maxMs: sorted[sorted.length - 1],
  };
}

function readIntegerFlag(name: string, fallback: number): number {
  const index = process.argv.indexOf(name);
  const value = index >= 0 ? Number(process.argv[index + 1]) : fallback;
  if (!Number.isInteger(value) || value < 1) throw new Error(`${name} 必须是正整数`);
  return value;
}

function main(): void {
  const games = readIntegerFlag('--games', 1);
  const simulations = readIntegerFlag('--simulations', 200);
  const seed = readIntegerFlag('--seed', 20261210);
  if (!Number.isInteger(games) || games < 1) throw new Error('--games 必须是正整数');
  const prng = createPRNG(seed);
  const tianGan = drawTianGan(prng);
  const context: SearchContext = {
    state: { ...createInitialGameState(), currentTianGan: tianGan },
    prngState: prng.getState(),
    isExtraTurn: false,
  };
  const decision = chooseMctsAction(context, { simulations, seed });
  console.log(
    `单决策：seed=${seed}，每决策模拟=${simulations}，选择=${decision.action.actionType}`,
  );
  for (const candidate of decision.candidates) {
    const target = candidate.action.sourceElement ?? candidate.action.element ?? '-';
    console.log(
      `  ${candidate.action.actionType} ${target}: visits=${candidate.visits}, ` +
        `胜率=${(candidate.winRate * 100).toFixed(1)}%, wins=${candidate.wins.toFixed(1)}`,
    );
  }
  if (games > 1) {
    const results = Array.from({ length: games }, (_, index) =>
      runMctsMatch(seed + index, simulations),
    );
    const decisionTimes = results.flatMap((result) =>
      result.decisions.map((record) => record.durationMs),
    );
    const summary = {
      games,
      simulations,
      seed,
      decision: durationStats(decisionTimes),
      game: durationStats(results.map((result) => result.durationMs)),
      outcomes: results.map((result) => ({
        seed: result.seed,
        winner: result.finalState.winner,
        endReason: result.finalState.endReason,
        rounds: result.finalState.round,
        decisions: result.decisions.length,
        durationMs: result.durationMs,
      })),
    };
    const outputPath = resolve(`.scratch/mcts-rollout-${games}-${simulations}-${seed}.json`);
    writeFileSync(outputPath, `${JSON.stringify({ summary, results }, null, 2)}\n`);
    console.log(JSON.stringify({ outputPath, ...summary }, null, 2));
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main();
}
