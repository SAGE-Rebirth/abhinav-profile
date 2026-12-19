export interface Cell {
  x: number;
  y: number;
  z: number;
  seed: number;
  heat: number;
  /** Index of the cells this one fires into, one step nearer the centre. */
  to: number[];
  size: number;
  sx: number;
  sy: number;
  near: number;
}

/**
 * The network from the sketch: leaves on both sides, converging on one cell in the middle.
 * Coordinates run from -1 to 1 across the canvas.
 */
export function buildNetwork(left: number, right: number): Cell[] {
  const cells: Cell[] = [];
  const add = (x: number, y: number, size: number, to: number[]) => {
    const i = cells.length;
    const seed = ((i * 2654435761) % 1000) / 1000;
    cells.push({ x, y, z: Math.sin(i * 2.4) * 0.5, seed, heat: 0, to, size, sx: 0, sy: 0, near: 1 });
    return i;
  };
  const spread = (n: number, i: number, reach: number) => (n === 1 ? 0 : ((i / (n - 1)) * 2 - 1) * reach);
  const centre = add(0, 0, 1.9, []);
  for (const [side, count] of [
    [-1, left],
    [1, right],
  ] as const) {
    if (!count) continue;
    const inner = [0, 1].map((i) => add(side * 0.27, spread(2, i, 0.34), 1.3, [centre]));
    const middle = [0, 1, 2].map((i) =>
      add(
        side * 0.49,
        spread(3, i, 0.57),
        1.1,
        (i === 1 ? [0, 1] : [i / 2]).map((k) => inner[k] as number),
      ),
    );
    for (let i = 0; i < count; i++) {
      const m = middle[Math.min(2, Math.floor((i * 3) / count))] as number;
      add(side * 0.72, spread(count, i, 0.8), 0.85, [m]);
    }
  }
  return cells;
}
