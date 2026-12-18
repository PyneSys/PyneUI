/**
 * A dashboard's layout: its charts in nested horizontal / vertical splits. A
 * leaf is a chart key; a split lays its children side by side (`horizontal`) or
 * one under the other (`vertical`), `sizes` being their shares of the split
 * (they sum to 1). Every edit returns a new layout. Also the limits of one
 * dashboard and its charts, shared by every host so a dashboard moves between
 * them as it is.
 */

/** Charts one dashboard may hold. */
export const MAX_CHARTS = 6;
/** Indicator instances one chart may run (one script added twice counts twice). */
export const MAX_INDICATORS = 4;
/** Strategy instances one chart may run: two would mix their trade markers. */
export const MAX_STRATEGIES = 1;
/** The smallest share a layout cell may be dragged down to. */
export const MIN_SIZE = 0.1;

export type SplitDirection = 'horizontal' | 'vertical';

export interface LayoutSplit {
  split: SplitDirection;
  sizes: number[];
  children: LayoutNode[];
}

/** A chart key, or a split of further nodes. */
export type LayoutNode = string | LayoutSplit;

export type ScriptKind = 'indicator' | 'strategy';

/** The chart keys of a layout, in reading order. */
export function layoutKeys(node: LayoutNode | undefined): string[] {
  if (node === undefined) return [];
  if (typeof node === 'string') return [node];
  return node.children.flatMap(layoutKeys);
}

/** Shares summing to 1. */
export function normalizeSizes(sizes: number[]): number[] {
  const total = sizes.reduce((a, b) => a + b, 0);
  return total > 0 ? sizes.map((s) => s / total) : sizes.map(() => 1 / sizes.length);
}

/**
 * The layout with only the charts `keep` accepts; an emptied split goes, a
 * split left with one child is that child, and a split inside a split of the
 * same direction becomes part of it.
 */
export function pruneLayout(node: LayoutNode, keep: (key: string) => boolean): LayoutNode | undefined {
  if (typeof node === 'string') return keep(node) ? node : undefined;
  const children: LayoutNode[] = [];
  const sizes: number[] = [];
  node.children.forEach((child, i) => {
    const pruned = pruneLayout(child, keep);
    if (pruned === undefined) return;
    // A split inside a split of the same direction is one split
    if (typeof pruned !== 'string' && pruned.split === node.split) {
      pruned.children.forEach((c, j) => {
        children.push(c);
        sizes.push(node.sizes[i] * pruned.sizes[j]);
      });
      return;
    }
    children.push(pruned);
    sizes.push(node.sizes[i]);
  });
  if (children.length === 0) return undefined;
  if (children.length === 1) return children[0];
  return { split: node.split, sizes: normalizeSizes(sizes), children };
}

/**
 * Put `key` beside `target` (`horizontal`: to its right, `vertical`: below it;
 * `before`: to its left / above it), halving the target's cell; without a
 * target, beside the whole layout, taking an equal share of a split of the
 * same direction.
 */
export function insertBeside(
  layout: LayoutNode | undefined,
  target: string | undefined,
  key: string,
  direction: SplitDirection,
  before = false
): LayoutNode {
  if (layout === undefined) return key;
  const pair = (node: LayoutNode): LayoutSplit =>
    ({ split: direction, sizes: [0.5, 0.5], children: before ? [key, node] : [node, key] });
  if (target === undefined) {
    if (typeof layout !== 'string' && layout.split === direction) {
      const n = layout.children.length + 1;
      const sizes = layout.sizes.map((s) => s * (n - 1));
      return {
        split: direction,
        sizes: normalizeSizes(before ? [1, ...sizes] : [...sizes, 1]),
        children: before ? [key, ...layout.children] : [...layout.children, key],
      };
    }
    return pair(layout);
  }
  const visit = (node: LayoutNode): LayoutNode => {
    if (typeof node === 'string') return node === target ? pair(node) : node;
    const at = node.children.indexOf(target);
    if (at >= 0 && node.split === direction) {
      const half = node.sizes[at] / 2;
      const sizes = [...node.sizes];
      sizes.splice(at, 1, half, half);
      const children = [...node.children];
      children.splice(before ? at : at + 1, 0, key);
      return { split: node.split, sizes, children };
    }
    return { ...node, children: node.children.map(visit) };
  };
  return visit(layout);
}

/** The layout without `key`; its cell's space goes to its neighbours. */
export function removeFromLayout(layout: LayoutNode | undefined, key: string): LayoutNode | undefined {
  return layout === undefined ? undefined : pruneLayout(layout, (k) => k !== key);
}

/** Where a dragged chart lands: a side of a cell (or of the whole layout), or
 * the cell's middle, trading places with its chart. */
export type DropSide = 'left' | 'right' | 'top' | 'bottom' | 'swap';

/**
 * Move `key` to `side` of `target`'s cell (no target: to that edge of the whole
 * layout). Its old cell's space goes to its neighbours, and it halves the
 * target's cell as {@link insertBeside} does; `swap` trades the two charts'
 * cells and keeps every size. A move onto `key` itself, or onto a chart the
 * layout does not hold, leaves the layout as it is.
 */
export function moveInLayout(
  layout: LayoutNode | undefined,
  key: string,
  target: string | undefined,
  side: DropSide
): LayoutNode | undefined {
  const keys = layoutKeys(layout);
  if (layout === undefined || !keys.includes(key) || target === key ||
    (target !== undefined && !keys.includes(target))) {
    return layout;
  }
  if (side === 'swap') {
    if (target === undefined) return layout;
    const visit = (node: LayoutNode): LayoutNode => {
      if (typeof node === 'string') return node === key ? target : node === target ? key : node;
      return { ...node, children: node.children.map(visit) };
    };
    return visit(layout);
  }
  const direction: SplitDirection = side === 'left' || side === 'right' ? 'horizontal' : 'vertical';
  const before = side === 'left' || side === 'top';
  return insertBeside(removeFromLayout(layout, key), target, key, direction, before);
}

/**
 * Set the shares of the split at `path` (child indexes from the root). Shares
 * below {@link MIN_SIZE} are raised to it.
 */
export function resizeSplit(layout: LayoutNode | undefined, path: number[], sizes: number[]): LayoutNode | undefined {
  if (layout === undefined) return undefined;
  const visit = (node: LayoutNode, depth: number): LayoutNode => {
    if (typeof node === 'string') return node;
    if (depth === path.length) {
      if (sizes.length !== node.children.length || sizes.some((s) => !Number.isFinite(s) || s <= 0)) {
        return node;
      }
      return { ...node, sizes: normalizeSizes(normalizeSizes(sizes).map((s) => Math.max(s, MIN_SIZE))) };
    }
    const at = path[depth];
    if (at < 0 || at >= node.children.length) return node;
    const children = [...node.children];
    children[at] = visit(children[at], depth + 1);
    return { ...node, children };
  };
  return visit(layout, 0);
}

/** A key not yet in `taken`, from `base` (made key-safe), suffixed `-2`, `-3`, ... */
export function uniqueKey(base: string, taken: Iterable<string>): string {
  const used = new Set(taken);
  const safe = base.toLowerCase().replace(/[^a-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || 'chart';
  if (!used.has(safe)) return safe;
  for (let n = 2; ; n++) {
    const candidate = `${safe}-${n}`;
    if (!used.has(candidate)) return candidate;
  }
}

/** Why another script of this kind cannot join the chart, or undefined when it can. */
export function scriptLimitReason(kinds: ScriptKind[], adding: ScriptKind): string | undefined {
  const count = kinds.filter((k) => k === adding).length;
  if (adding === 'strategy' && count >= MAX_STRATEGIES) {
    return `A chart runs at most ${MAX_STRATEGIES} strategy.`;
  }
  if (adding === 'indicator' && count >= MAX_INDICATORS) {
    return `A chart runs at most ${MAX_INDICATORS} indicators.`;
  }
  return undefined;
}
