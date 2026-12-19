/**
 * Shape of the neural network: signals enter at both edges, pass a hidden layer on each side
 * and meet in the middle. Positions run from -1 to 1. Cell 0 is the centre.
 */
export interface Cell {
  x: number;
  y: number;
  /** Depth: positive is nearer. */
  z: number;
  size: number;
  kind: 'core' | 'hidden' | 'leaf';
}
export interface Link {
  from: number;
  to: number;
  fibres: number;
}
export interface Network {
  cells: Cell[];
  links: Link[];
}

/** A repeatable number from 0 to 1. */
export const noise = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

const spread = (count: number, i: number, reach: number) =>
  count === 1 ? 0 : (i / (count - 1)) * 2 * reach - reach;

export const LEAF_X = 0.67;
const HIDDEN = 4;

export function buildNetwork(left: number, right: number): Network {
  const cells: Cell[] = [{ x: 0, y: 0, z: 0.2, size: 2.5, kind: 'core' }];
  const links: Link[] = [];
  for (const [side, count] of [
    [-1, left],
    [1, right],
  ] as const) {
    const first = cells.length;
    for (let i = 0; i < HIDDEN; i++) {
      const n = noise(i * 3 + side);
      cells.push({
        x: side * (0.33 + 0.07 * n),
        y: spread(HIDDEN, i, 0.66) + (noise(i + side * 9) - 0.5) * 0.12,
        z: (noise(i * 7 + side) - 0.5) * 1.5,
        size: 0.95 + 0.5 * n,
        kind: 'hidden',
      });
      links.push({ from: first + i, to: 0, fibres: 34 });
    }
    for (let i = 0; i < count; i++) {
      const y = spread(count, i, 0.82);
      const leaf = cells.length;
      cells.push({ x: side * LEAF_X, y, z: (noise(i * 5 + side * 2) - 0.5) * 0.6, size: 0.85, kind: 'leaf' });
      // Each leaf feeds the two hidden cells nearest to its own height.
      const at = count === 1 ? (HIDDEN - 1) / 2 : (i / (count - 1)) * (HIDDEN - 1);
      const low = Math.min(HIDDEN - 2, Math.floor(at));
      const near = at - low < 0.5 ? low : low + 1;
      links.push({ from: leaf, to: first + near, fibres: 20 });
      links.push({ from: leaf, to: first + (near === low ? low + 1 : low), fibres: 10 });
    }
  }
  return { cells, links };
}
