import type { HoleId, JumperWire, MainColumn, PlacedComponent } from './types';

export const BREADBOARD_ROWS = 30;
export const RAIL_HOLES = 25;
export const LEFT_COLUMNS: readonly MainColumn[] = ['a', 'b', 'c', 'd', 'e'];
export const RIGHT_COLUMNS: readonly MainColumn[] = ['f', 'g', 'h', 'i', 'j'];
export const ALL_COLUMNS: readonly MainColumn[] = [...LEFT_COLUMNS, ...RIGHT_COLUMNS];

export const VCC_CANONICAL_HOLE: HoleId = 't+1';
export const GND_CANONICAL_HOLE: HoleId = 't-1';

export interface ParsedMainHole {
  kind: 'main';
  row: number;
  col: MainColumn;
  side: 'L' | 'R';
}

export interface ParsedRailHole {
  kind: 'rail';
  railSide: 't' | 'b';
  polarity: '+' | '-';
  index: number;
}

export type ParsedHole = ParsedMainHole | ParsedRailHole;

const MAIN_HOLE_RE = /^(\d{1,2})([a-j])$/;
const RAIL_HOLE_RE = /^([tb])([+-])(\d{1,2})$/;

export function parseHoleId(hole: HoleId): ParsedHole | null {
  const mainMatch = MAIN_HOLE_RE.exec(hole);
  if (mainMatch) {
    const row = Number(mainMatch[1]);
    const col = mainMatch[2] as MainColumn;
    if (row < 1 || row > BREADBOARD_ROWS) return null;
    const side: 'L' | 'R' = LEFT_COLUMNS.includes(col) ? 'L' : 'R';
    return { kind: 'main', row, col, side };
  }

  const railMatch = RAIL_HOLE_RE.exec(hole);
  if (railMatch) {
    const railSide = railMatch[1] as 't' | 'b';
    const polarity = railMatch[2] as '+' | '-';
    const index = Number(railMatch[3]);
    if (index < 1 || index > RAIL_HOLES) return null;
    return { kind: 'rail', railSide, polarity, index };
  }

  return null;
}

export function isValidHoleId(hole: HoleId): boolean {
  return parseHoleId(hole) !== null;
}

/**
 * Returns the internal metal strip identifier for a breadboard hole.
 * - Rows 1..30 left (a-e):  "strip:12L"
 * - Rows 1..30 right (f-j): "strip:12R" (separated across center ravine)
 * - Top & bottom '+' rails: "rail:VCC" (pre-linked)
 * - Top & bottom '-' rails: "rail:GND" (pre-linked)
 */
export function getInternalStripId(hole: HoleId): string | null {
  const parsed = parseHoleId(hole);
  if (!parsed) return null;
  if (parsed.kind === 'main') {
    return `strip:${parsed.row}${parsed.side}`;
  }
  return parsed.polarity === '+' ? 'rail:VCC' : 'rail:GND';
}

/**
 * Enumerates all 400 holes on the 30-row breadboard (300 main + 100 rail holes).
 */
export function getAllBreadboardHoles(): HoleId[] {
  const holes: HoleId[] = [];
  for (let r = 1; r <= BREADBOARD_ROWS; r++) {
    for (const c of ALL_COLUMNS) {
      holes.push(`${r}${c}`);
    }
  }
  for (const side of ['t', 'b'] as const) {
    for (const pol of ['+', '-'] as const) {
      for (let i = 1; i <= RAIL_HOLES; i++) {
        holes.push(`${side}${pol}${i}`);
      }
    }
  }
  return holes;
}

const ALL_HOLES_CACHE: readonly HoleId[] = getAllBreadboardHoles();

/**
 * Returns all holes physically sharing the same internal metal strip as `hole`.
 * For main grid holes, returns only the 5 holes on the same side of the center ravine.
 * For power rail holes, returns all pre-linked '+' or '-' rail holes.
 */
export function getStripHoles(hole: HoleId): HoleId[] {
  const parsed = parseHoleId(hole);
  if (!parsed) return [];
  if (parsed.kind === 'main') {
    const cols = parsed.side === 'L' ? LEFT_COLUMNS : RIGHT_COLUMNS;
    return cols.map((c) => `${parsed.row}${c}`);
  }
  const out: HoleId[] = [];
  for (const side of ['t', 'b'] as const) {
    for (let i = 1; i <= RAIL_HOLES; i++) {
      out.push(`${side}${parsed.polarity}${i}`);
    }
  }
  return out;
}

/**
 * Union-Find (Disjoint Set Union) with path compression and union-by-rank.
 */
export class DisjointSet {
  private parent = new Map<string, string>();
  private rank = new Map<string, number>();

  constructor(elements?: Iterable<string>) {
    if (elements) {
      for (const el of elements) {
        this.makeSet(el);
      }
    }
  }

  makeSet(x: string): void {
    if (!this.parent.has(x)) {
      this.parent.set(x, x);
      this.rank.set(x, 0);
    }
  }

  find(x: string): string {
    if (!this.parent.has(x)) {
      this.makeSet(x);
      return x;
    }
    let root = x;
    while (this.parent.get(root) !== root) {
      root = this.parent.get(root)!;
    }
    // Path compression
    let curr = x;
    while (curr !== root) {
      const next = this.parent.get(curr)!;
      this.parent.set(curr, root);
      curr = next;
    }
    return root;
  }

  union(a: string, b: string): string {
    const rootA = this.find(a);
    const rootB = this.find(b);
    if (rootA === rootB) return rootA;

    const rankA = this.rank.get(rootA) ?? 0;
    const rankB = this.rank.get(rootB) ?? 0;

    if (rankA < rankB) {
      this.parent.set(rootA, rootB);
      return rootB;
    }
    if (rankA > rankB) {
      this.parent.set(rootB, rootA);
      return rootA;
    }
    this.parent.set(rootB, rootA);
    this.rank.set(rootA, rankA + 1);
    return rootA;
  }

  connected(a: string, b: string): boolean {
    return this.find(a) === this.find(b);
  }
}

export interface BreadboardNetlist {
  dsu: DisjointSet;
  vccRoot: string;
  gndRoot: string;
  isPowerShorted: boolean;
  /** Returns all holes electrically connected to the given hole (strip + jumpers + button bridges) */
  getConnectedHoles: (hole: HoleId) => HoleId[];
  /** Returns all jumper wire IDs electrically attached to the same net as `hole` */
  getConnectedWireIds: (hole: HoleId) => string[];
  /** Returns canonical net root string for a hole */
  getNetRoot: (hole: HoleId) => string;
}

/**
 * Initializes the 30-row breadboard topology and unions:
 * 1. Internal 5-hole horizontal strips (a-e and f-j per row, isolated across center ravine)
 * 2. Pre-linked top & bottom VCC (+) rails and top & bottom GND (-) rails
 * 3. User-placed jumper wires
 * 4. Internal metal bridges inside 4-pin tactile buttons (a1<->a2 and b1<->b2)
 */
export function buildBreadboardNetlist(
  components: readonly PlacedComponent[],
  wires: readonly JumperWire[],
): BreadboardNetlist {
  const dsu = new DisjointSet(ALL_HOLES_CACHE);

  // 1. Union internal main-grid strips (a-e separate from f-j)
  for (let r = 1; r <= BREADBOARD_ROWS; r++) {
    const leftAnchor = `${r}a`;
    for (let i = 1; i < LEFT_COLUMNS.length; i++) {
      dsu.union(leftAnchor, `${r}${LEFT_COLUMNS[i]}`);
    }
    const rightAnchor = `${r}f`;
    for (let i = 1; i < RIGHT_COLUMNS.length; i++) {
      dsu.union(rightAnchor, `${r}${RIGHT_COLUMNS[i]}`);
    }
  }

  // 2. Union pre-linked top & bottom power rails
  for (const side of ['t', 'b'] as const) {
    for (let i = 1; i <= RAIL_HOLES; i++) {
      dsu.union(VCC_CANONICAL_HOLE, `${side}+${i}`);
      dsu.union(GND_CANONICAL_HOLE, `${side}-${i}`);
    }
  }

  // 3. Union jumper wires
  for (const wire of wires) {
    if (isValidHoleId(wire.from) && isValidHoleId(wire.to)) {
      dsu.union(wire.from, wire.to);
    }
  }

  // 4. Union internal housing bridges for 4-pin ravine-bridging tactile buttons
  for (const comp of components) {
    if (comp.type === 'button') {
      const { a1, a2, b1, b2 } = comp.pins;
      if (a1 && a2 && isValidHoleId(a1) && isValidHoleId(a2)) {
        dsu.union(a1, a2);
      }
      if (b1 && b2 && isValidHoleId(b1) && isValidHoleId(b2)) {
        dsu.union(b1, b2);
      }
    }
  }

  const vccRoot = dsu.find(VCC_CANONICAL_HOLE);
  const gndRoot = dsu.find(GND_CANONICAL_HOLE);
  const isPowerShorted = vccRoot === gndRoot;

  // Build reverse index root -> holes for O(1) hover lookup
  const holesByRoot = new Map<string, HoleId[]>();
  for (const hole of ALL_HOLES_CACHE) {
    const root = dsu.find(hole);
    let bucket = holesByRoot.get(root);
    if (!bucket) {
      bucket = [];
      holesByRoot.set(root, bucket);
    }
    bucket.push(hole);
  }

  const wiresByRoot = new Map<string, string[]>();
  for (const wire of wires) {
    if (!isValidHoleId(wire.from)) continue;
    const root = dsu.find(wire.from);
    let bucket = wiresByRoot.get(root);
    if (!bucket) {
      bucket = [];
      wiresByRoot.set(root, bucket);
    }
    bucket.push(wire.id);
  }

  return {
    dsu,
    vccRoot,
    gndRoot,
    isPowerShorted,
    getConnectedHoles: (hole: HoleId) => {
      if (!isValidHoleId(hole)) return [];
      return holesByRoot.get(dsu.find(hole)) ?? [];
    },
    getConnectedWireIds: (hole: HoleId) => {
      if (!isValidHoleId(hole)) return [];
      return wiresByRoot.get(dsu.find(hole)) ?? [];
    },
    getNetRoot: (hole: HoleId) => dsu.find(hole),
  };
}

/**
 * Helper to compute the 4-pin ravine-bridging tactile button pin holes
 * anchored at a starting row (spans rows `row` and `row + 2`, columns `e` and `f`).
 */
export function getButtonFootprint(anchorRow: number): Record<'a1' | 'a2' | 'b1' | 'b2', HoleId> | null {
  const clamped = Math.max(1, Math.min(BREADBOARD_ROWS - 2, anchorRow));
  return {
    a1: `${clamped}e`,
    a2: `${clamped}f`,
    b1: `${clamped + 2}e`,
    b2: `${clamped + 2}f`,
  };
}

/**
 * Helper to compute the 3-pin NPN transistor (TO-92) footprint
 * anchored at `(row, col)` spanning 3 consecutive rows (`row`, `row+1`, `row+2`) in the same column.
 * orientation 0: C-B-E top-to-bottom
 * orientation 1: E-B-C top-to-bottom (flipped 180 deg)
 */
export function getNpnFootprint(
  anchorRow: number,
  col: MainColumn,
  orientation: 0 | 1 = 0,
): Record<'collector' | 'base' | 'emitter', HoleId> {
  const r = Math.max(1, Math.min(BREADBOARD_ROWS - 2, anchorRow));
  if (orientation === 0) {
    return {
      collector: `${r}${col}`,
      base: `${r + 1}${col}`,
      emitter: `${r + 2}${col}`,
    };
  }
  return {
    emitter: `${r}${col}`,
    base: `${r + 1}${col}`,
    collector: `${r + 2}${col}`,
  };
}
