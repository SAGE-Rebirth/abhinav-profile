import { box, chance, iso, type Level, PANES, pane, poly } from './iso.ts';

/** One storey of the big tower on a project's page, open at the top so its server hall shows. */
export const TOWER = { size: 100, storey: 27, wall: 5 };

export interface Storey {
  walls: { left: string; right: string };
  rim: string;
  hall: string;
  racks: { left: string; right: string; top: string };
  leds: string;
  trim: string;
  lit: { left: string; right: string };
  dim: string;
}

const LIT = [0.4, 0.62, 0.84, 1] as const;

export function storey(level: Level, seed: number): Storey {
  const { size, storey: z, wall } = TOWER;
  const h = size / 2;
  const i = h - wall;
  const walls = box(-h, -h, h, h, 0, z);
  const ring = (d: number) => poly(iso(-d, -d, z), iso(d, -d, z), iso(d, d, z), iso(-d, d, z));
  const racks = { left: '', right: '', top: '' };
  let leds = '';
  // Busier days fill more of the hall.
  for (let row = 2; row >= 0; row--)
    for (let n = 0; n < 4; n++) {
      if (chance(seed, row, n, 5) > 0.74 + level * 0.09) continue;
      const b0 = -i + 8 + row * 27;
      const a0 = i - 8 - n * 20 - 15;
      const r = box(a0, b0, a0 + 15, b0 + 11, z * 0.1, z * 0.86);
      racks.left += r.left;
      racks.right += r.right;
      racks.top += r.top;
      for (let k = 0; k < 4; k++) {
        const [x, y] = iso(a0 + 2.5 + k * 3, b0 + 11, z * (0.3 + 0.4 * chance(seed, row, n, k)));
        leds += `M${x.toFixed(1)} ${y.toFixed(1)}h1.6`;
      }
    }
  const lit = { left: '', right: '' };
  let dim = '';
  for (const face of [0, 1] as const)
    for (let p = 0; p < PANES; p++) {
      const path = poly(...pane(size, z, 0, face, p));
      if (chance(seed, face, p) > LIT[level]) dim += path;
      else lit[face ? 'right' : 'left'] += path;
    }
  const at = ([x, y]: [number, number]) => `${x} ${y}`;
  return {
    walls: { left: walls.left, right: walls.right },
    rim: ring(h) + ring(i),
    hall: ring(i),
    racks,
    leds,
    trim: `M${at(iso(-h, -h, z))}L${at(iso(-h, h, z))}L${at(iso(h, h, z))}`,
    lit,
    dim,
  };
}
