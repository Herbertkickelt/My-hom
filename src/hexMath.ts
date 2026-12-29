import { Hex, Tile } from './types';

export const MAP_W = 24;
export const MAP_H = 14;

export const BATTLE_W = 11;
export const BATTLE_H = 9;

export const SQRT3 = 1.7320508075688772;

// Uniform tilted ortho-isometric geometry (eliminates the PERSP_K horizon-crush bug)
export const HEX_R = 46;
export const MAP_TILT = 0.72; // gentle HoMM6 camera pitch without collapsing upper rows

export function hexCenter(x: number, y: number, r = HEX_R, tilt = MAP_TILT): { px: number; py: number } {
  const w = r * SQRT3;
  const offset = (y & 1) === 1 ? w * 0.5 : 0;
  return {
    px: x * w + offset + w * 0.5,
    py: (y * r * 1.5 + r) * tilt,
  };
}

export function hexVertices(cx: number, cy: number, r = HEX_R, tilt = MAP_TILT): Array<{ x: number; y: number }> {
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 180) * (60 * i - 30);
    pts.push({
      x: cx + Math.cos(angle) * r,
      y: cy + Math.sin(angle) * r * tilt,
    });
  }
  return pts;
}

// Odd-r offset neighbors
const DIRS_EVEN: ReadonlyArray<[number, number]> = [
  [1, 0], [0, -1], [-1, -1], [-1, 0], [-1, 1], [0, 1],
];
const DIRS_ODD: ReadonlyArray<[number, number]> = [
  [1, 0], [1, -1], [0, -1], [-1, 0], [0, 1], [1, 1],
];

export function hexNeighbors(x: number, y: number, w = MAP_W, h = MAP_H): Hex[] {
  const dirs = (y & 1) === 1 ? DIRS_ODD : DIRS_EVEN;
  const out: Hex[] = [];
  for (const [dx, dy] of dirs) {
    const nx = x + dx;
    const ny = y + dy;
    if (nx >= 0 && nx < w && ny >= 0 && ny < h) {
      out.push({ x: nx, y: ny });
    }
  }
  return out;
}

function offsetToCube(x: number, y: number) {
  const q = x - ((y - (y & 1)) >> 1);
  const r = y;
  return { q, r, s: -q - r };
}

export function hexDistance(a: Hex, b: Hex): number {
  const ca = offsetToCube(a.x, a.y);
  const cb = offsetToCube(b.x, b.y);
  return Math.max(Math.abs(ca.q - cb.q), Math.abs(ca.r - cb.r), Math.abs(ca.s - cb.s));
}

export function tileMoveCost(tile: Tile): number {
  if (tile.bridge) return 0.65;
  if (tile.terrain === 'mountain' || tile.terrain === 'water') return Infinity;
  if (tile.road) return 0.65;
  switch (tile.terrain) {
    case 'grass': return 1.0;
    case 'ruins': return 1.05;
    case 'hills': return 1.25;
    case 'forest': return 1.3;
    case 'snow': return 1.35;
    case 'sand': return 1.4;
    case 'swamp': return 1.5;
    default: return 1.0;
  }
}

export function isPassable(tile: Tile): boolean {
  return Number.isFinite(tileMoveCost(tile));
}

export function keyOf(x: number, y: number): string {
  return `${x},${y}`;
}

export interface PathResult {
  path: Hex[];
  cost: number;
}

/**
 * True A* hex pathfinding with road discount, bridge river crossings,
 * and mountain/water blocking.
 */
export function findPath(
  map: Tile[][],
  start: Hex,
  goal: Hex,
  blockedKeys?: Set<string>
): PathResult | null {
  const h = map.length;
  const w = map[0]?.length ?? 0;
  if (goal.x < 0 || goal.y < 0 || goal.x >= w || goal.y >= h) return null;
  if (!isPassable(map[goal.y][goal.x])) return null;
  if (start.x === goal.x && start.y === goal.y) return { path: [], cost: 0 };

  const gScore = new Map<string, number>();
  const fScore = new Map<string, number>();
  const cameFrom = new Map<string, Hex>();
  const open: Array<{ x: number; y: number; f: number }> = [];
  const closed = new Set<string>();

  const startKey = keyOf(start.x, start.y);
  const goalKey = keyOf(goal.x, goal.y);
  gScore.set(startKey, 0);
  fScore.set(startKey, hexDistance(start, goal) * 0.65);
  open.push({ x: start.x, y: start.y, f: fScore.get(startKey)! });

  while (open.length > 0) {
    let bestIdx = 0;
    for (let i = 1; i < open.length; i++) {
      if (open[i].f < open[bestIdx].f) bestIdx = i;
    }
    const cur = open.splice(bestIdx, 1)[0];
    const ck = keyOf(cur.x, cur.y);
    if (ck === goalKey) {
      const path: Hex[] = [];
      let p: Hex | undefined = goal;
      while (p && !(p.x === start.x && p.y === start.y)) {
        path.unshift(p);
        p = cameFrom.get(keyOf(p.x, p.y));
      }
      return { path, cost: gScore.get(goalKey) ?? 0 };
    }
    closed.add(ck);

    for (const n of hexNeighbors(cur.x, cur.y, w, h)) {
      const nk = keyOf(n.x, n.y);
      if (closed.has(nk)) continue;
      const tile = map[n.y][n.x];
      const step = tileMoveCost(tile);
      if (!Number.isFinite(step)) continue;
      // Don't route THROUGH enemies/structures except at the final destination
      if (nk !== goalKey && blockedKeys?.has(nk)) continue;

      const tentative = (gScore.get(ck) ?? Infinity) + step;
      if (tentative < (gScore.get(nk) ?? Infinity)) {
        cameFrom.set(nk, { x: cur.x, y: cur.y });
        gScore.set(nk, tentative);
        const f = tentative + hexDistance(n, goal) * 0.65;
        fScore.set(nk, f);
        if (!open.some(o => o.x === n.x && o.y === n.y)) {
          open.push({ x: n.x, y: n.y, f });
        }
      }
    }
  }
  return null;
}

/**
 * Computes all tiles reachable within maxPoints from start (for subtle movement tint).
 */
export function computeReachable(
  map: Tile[][],
  start: Hex,
  maxPoints: number,
  blockedKeys?: Set<string>
): Map<string, number> {
  const h = map.length;
  const w = map[0]?.length ?? 0;
  const dist = new Map<string, number>();
  const startKey = keyOf(start.x, start.y);
  dist.set(startKey, 0);
  const queue: Array<{ x: number; y: number; d: number }> = [{ x: start.x, y: start.y, d: 0 }];

  while (queue.length > 0) {
    let best = 0;
    for (let i = 1; i < queue.length; i++) {
      if (queue[i].d < queue[best].d) best = i;
    }
    const cur = queue.splice(best, 1)[0];
    if (cur.d > (dist.get(keyOf(cur.x, cur.y)) ?? Infinity)) continue;

    for (const n of hexNeighbors(cur.x, cur.y, w, h)) {
      const nk = keyOf(n.x, n.y);
      const step = tileMoveCost(map[n.y][n.x]);
      if (!Number.isFinite(step)) continue;
      const nd = cur.d + step;
      if (nd <= maxPoints && nd < (dist.get(nk) ?? Infinity)) {
        dist.set(nk, nd);
        if (!blockedKeys?.has(nk)) {
          queue.push({ x: n.x, y: n.y, d: nd });
        }
      }
    }
  }
  dist.delete(startKey);
  return dist;
}

export function pickHexAtWorld(
  map: Tile[][],
  worldX: number,
  worldY: number,
  r = HEX_R,
  tilt = MAP_TILT
): Hex | null {
  const h = map.length;
  const w = map[0]?.length ?? 0;
  let best: Hex | null = null;
  let bestDist = Infinity;

  const approxY = Math.round((worldY / tilt - r) / (r * 1.5));
  for (let y = Math.max(0, approxY - 2); y <= Math.min(h - 1, approxY + 2); y++) {
    for (let x = 0; x < w; x++) {
      const c = hexCenter(x, y, r, tilt);
      const dx = worldX - c.px;
      const dy = (worldY - c.py) / tilt;
      const d = Math.hypot(dx, dy);
      if (d < r * 0.96 && d < bestDist) {
        bestDist = d;
        best = { x, y };
      }
    }
  }
  return best;
}

export function revealFog(map: Tile[][], center: Hex, radius = 4): Tile[][] {
  return map.map(row =>
    row.map(t => {
      const d = hexDistance(center, { x: t.x, y: t.y });
      if (d <= radius) {
        return { ...t, explored: true, visible: true };
      }
      return t.visible ? { ...t, visible: false } : t;
    })
  );
}
