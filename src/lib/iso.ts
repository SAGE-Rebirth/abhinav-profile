/**
 * Isometric geometry. `a` runs along a street (up and to the right), `b` runs across it
 * (down and to the right) and `z` is height. Everything returns SVG path data.
 */
export type Level = 0 | 1 | 2 | 3;
export type Vec = [x: number, y: number];

export const iso = (a: number, b: number, z = 0): Vec => [a + b, (b - a) / 2 - z];

const num = (n: number) => String(Math.round(n * 10) / 10);
export const poly = (...points: Vec[]) => `M${points.map(([x, y]) => `${num(x)} ${num(y)}`).join('L')}Z`;

/** A box standing on z0, as its three visible faces. */
export function box(a0: number, b0: number, a1: number, b1: number, z0: number, z1: number) {
  return {
    left: poly(iso(a0, b0, z1), iso(a0, b1, z1), iso(a0, b1, z0), iso(a0, b0, z0)),
    right: poly(iso(a0, b1, z1), iso(a1, b1, z1), iso(a1, b1, z0), iso(a0, b1, z0)),
    top: poly(iso(a0, b0, z1), iso(a1, b0, z1), iso(a1, b1, z1), iso(a0, b1, z1)),
  };
}

/** The same input always gives the same number, so a building never changes between builds. */
export function chance(...seed: number[]): number {
  let h = 2166136261;
  for (const s of seed) h = Math.imul(h ^ (s + 101), 16777619);
  h ^= h >>> 13;
  h = Math.imul(h, 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export const PANES = 3;
const LIT = [0.34, 0.56, 0.78, 1] as const;

/** One window. `face` 0 looks down and left, 1 looks down and right. */
export function pane(size: number, storey: number, floor: number, face: 0 | 1, i: number): Vec[] {
  const h = size / 2;
  const from = -h + size * (0.1 + i * 0.29);
  const to = from + size * 0.22;
  const low = floor * storey + storey * 0.24;
  const high = floor * storey + storey * 0.76;
  return face === 0
    ? [iso(-h, from, high), iso(-h, to, high), iso(-h, to, low), iso(-h, from, low)]
    : [iso(from, h, high), iso(to, h, high), iso(to, h, low), iso(from, h, low)];
}

export interface Building {
  height: number;
  walls: { left: string; right: string };
  trim: string;
  windows: { left: string; right: string; dim: string; hot: string };
  roof: string;
  deck: string;
  plant: { left: string; right: string; top: string };
  fans: { x: number; y: number; r: number }[];
  mast: number;
}

/** A data centre centred on the origin, one storey for each level. */
export function building(levels: Level[], size: number, storey: number, seed: number): Building {
  const h = size / 2;
  const height = levels.length * storey;
  const walls = box(-h, -h, h, h, 0, height);
  let trim = '';
  const windows = { left: '', right: '', dim: '', hot: '' };
  levels.forEach((level, f) => {
    const z = (f + 1) * storey;
    const [lx, ly] = iso(-h, -h, z);
    const [mx, my] = iso(-h, h, z);
    const [rx, ry] = iso(h, h, z);
    trim += `M${num(lx)} ${num(ly)}L${num(mx)} ${num(my)}L${num(rx)} ${num(ry)}`;
    for (const face of [0, 1] as const)
      for (let i = 0; i < PANES; i++) {
        const path = poly(...pane(size, storey, f, face, i));
        if (chance(seed, f, face, i) > LIT[level]) windows.dim += path;
        else if (level === 3) windows.hot += path;
        else windows[face ? 'right' : 'left'] += path;
      }
  });
  const d = h * 0.78;
  const u = size * 0.2;
  const unit = box(-u, -u * 0.8, u, u * 0.8, height, height + size * 0.16);
  const fans = [-0.5, 0.5].map((t) => {
    const [x, y] = iso(u * t, 0, height + size * 0.16);
    return { x, y, r: size * 0.085 };
  });
  return {
    height,
    walls,
    trim,
    windows,
    roof: walls.top,
    deck: poly(iso(-d, -d, height), iso(d, -d, height), iso(d, d, height), iso(-d, d, height)),
    plant: unit,
    fans,
    mast: levels.length >= 8 ? size * 0.75 : 0,
  };
}

/** Tall histories get thinner storeys, so a long project still fits its street. */
export const storeyHeight = (floors: number, size: number) =>
  Math.min(size * 0.56, (size * 5.4) / Math.max(1, floors));
