import { DISTRICTS, type District } from './districts.ts';
import { iso, storeyHeight, type Vec } from './iso.ts';

/** Labels that would be covered by a building, or by another label. Empty when the map is readable. */
export function clashes({ streets, spec }: Pick<Plan, 'streets' | 'spec'>): string[] {
  const { font, size } = spec;
  const sites = streets.flatMap((s) => s.sites);
  const label = (s: Site) => {
    const x = s.lead[0] + font * 1.75;
    const y = s.lead[1] + font * 0.25;
    return [x, y, x + labelWidth(s, font), y + font * 1.08 * s.lines.length] as const;
  };
  // Tall towers carry a mast.
  const body = (s: Site) =>
    [s.x - size, s.y - s.height - size * (s.floors >= 8 ? 1 : 0.6), s.x + size, s.y + size / 2] as const;
  const meet = (a: readonly number[], b: readonly number[]) =>
    (a[0] ?? 0) < (b[2] ?? 0) &&
    (b[0] ?? 0) < (a[2] ?? 0) &&
    (a[1] ?? 0) < (b[3] ?? 0) &&
    (b[1] ?? 0) < (a[3] ?? 0);
  return sites.flatMap((s, i) => [
    ...sites.filter((o) => meet(label(s), body(o))).map((o) => `${s.id} is behind ${o.id}`),
    ...sites
      .slice(i + 1)
      .filter((o) => meet(label(s), label(o)))
      .map((o) => `${s.id} touches ${o.id}`),
  ]);
}

/** Places every building on its district's street, at build time. */
export interface Plot {
  id: string;
  title: string;
  district: District;
  floors: number;
}
export interface Site extends Plot {
  x: number;
  y: number;
  height: number;
  /** Where the leader line leaves the street, then the label's lines of text. */
  lead: Vec;
  lines: string[];
}
export interface Street {
  district: District;
  /** Screen position of the street's near-left corner, its back edge at the low end. */
  x: number;
  y: number;
  length: number;
  sites: Site[];
}
export interface Plan {
  w: number;
  h: number;
  spec: Spec;
  streets: Street[];
}
export interface Spec {
  /** Distance between buildings, footprint, street depth and thickness. */
  gap: number;
  size: number;
  depth: number;
  thick: number;
  font: number;
  /** Characters a label line may have, and how much of the width labels may use. */
  wrap: number;
}

export const WIDE: Spec = { gap: 90, size: 36, depth: 92, thick: 21, font: 18, wrap: 17 };
export const TALL: Spec = { gap: 57, size: 25, depth: 56, thick: 14, font: 12, wrap: 15 };
/** Phones get short streets stacked up, so nothing has to scroll sideways. */
const TALL_MAX = 4;
const TALL_WIDTH = 400;
/** How near and how far apart rows of streets may be on wide screens. */
const ROW_MIN = 200;
const ROW_MAX = 520;

/** Streets that share a row lie end to end, as seen from the lower left to the upper right. */
const ROWS: District[][] = [['devops'], ['cloud', 'edge'], ['agents', 'vision']];

export function wrapLabel(text: string, max: number): string[] {
  const lines: string[] = [];
  for (const word of text.split(' ')) {
    const last = lines.at(-1);
    if (last !== undefined && last.length + word.length + 1 <= max)
      lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines;
}

function street(district: District, plots: Plot[], spec: Spec, x: number, y: number): Street {
  const length = plots.length * spec.gap + spec.gap * 0.35;
  return {
    district,
    x,
    y,
    length,
    sites: plots.map((p, i) => {
      const a = (i + 0.62) * spec.gap;
      const [sx, sy] = iso(a, spec.depth * 0.42);
      const [lx, ly] = iso(a, spec.depth, -spec.thick);
      return {
        ...p,
        x: x + sx,
        y: y + sy,
        height: p.floors * storeyHeight(p.floors, spec.size),
        lead: [x + lx, y + ly],
        lines: wrapLabel(p.title, spec.wrap),
      };
    }),
  };
}

const byDistrict = (plots: Plot[]) => {
  const groups = new Map<District, Plot[]>();
  for (const d of DISTRICTS) {
    const own = plots.filter((p) => p.district === d);
    // Towers rise along the street, so the tall ones never hide the short ones.
    own.sort((a, b) => a.floors - b.floors || a.id.localeCompare(b.id));
    if (own.length) groups.set(d, own);
  }
  return groups;
};

export const labelWidth = (s: Site, font: number) =>
  Math.max(...s.lines.map((l, i) => (l.length + (i ? 0 : String(s.floors).length + 1)) * font * 0.56));

function frame(streets: Street[], spec: Spec, width?: number): Plan {
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const s of streets) {
    left = Math.min(left, s.x);
    top = Math.min(top, s.y + iso(s.length, 0)[1]);
    right = Math.max(right, s.x + iso(s.length, spec.depth)[0]);
    bottom = Math.max(bottom, s.y + iso(0, spec.depth, -spec.thick)[1] + spec.font);
    for (const b of s.sites) {
      top = Math.min(top, b.y - b.height - spec.size * 1.3);
      right = Math.max(right, b.lead[0] + spec.font * 2.2 + labelWidth(b, spec.font));
      bottom = Math.max(bottom, b.lead[1] + spec.font * (1.2 + b.lines.length * 1.1));
    }
  }
  const pad = spec.font;
  const dx = width ? (width - (right - left)) / 2 - left : pad - left;
  const dy = pad - top;
  return {
    w: width ?? right - left + pad * 2,
    h: bottom - top + pad * 2,
    spec,
    streets: streets.map((s) => ({
      ...s,
      x: s.x + dx,
      y: s.y + dy,
      sites: s.sites.map((b) => ({ ...b, x: b.x + dx, y: b.y + dy, lead: [b.lead[0] + dx, b.lead[1] + dy] })),
    })),
  };
}

export function planWide(plots: Plot[]): Plan {
  const groups = byDistrict(plots);
  const rows = ROWS.map((r) => r.filter((d) => groups.has(d))).filter((r) => r.length);
  const lengthOf = (d: District) => ((groups.get(d)?.length ?? 0) + 0.35) * WIDE.gap;
  const between = WIDE.gap * 0.45;
  const lengths = rows.map((r) => r.reduce((n, d) => n + lengthOf(d), (r.length - 1) * between));
  const longest = Math.max(...lengths);
  let streets: Street[] = [];
  let back = 0;
  rows.forEach((row, k) => {
    const slack = longest - (lengths[k] ?? 0);
    // Short rows sit towards the far end, which leaves the upper left free for the caption.
    const wish = slack * (k ? 0.5 : 0.85);
    const slides = Array.from({ length: 25 }, (_, i) => (slack * i) / 24).sort(
      (a, b) => Math.abs(a - wish) - Math.abs(b - wish),
    );
    const lay = (from: number, b: number) => {
      let a = from;
      return row.map((d) => {
        const [x, y] = iso(a, b);
        a += lengthOf(d) + between;
        return street(d, groups.get(d) ?? [], WIDE, x, y);
      });
    };
    // The closest row that keeps every label readable wins.
    for (let gap = k ? ROW_MIN : 0; ; gap += 8) {
      const tries = slides.map((from) => [...streets, ...lay(from, back + gap)]);
      const good = tries.find((t) => clashes({ streets: t, spec: WIDE }).length === 0);
      if (!good && gap < ROW_MAX) continue;
      streets = good ?? tries[0] ?? streets;
      back += gap;
      break;
    }
  });
  return frame(streets, WIDE);
}

export function planTall(plots: Plot[]): Plan {
  const streets: Street[] = [];
  let y = 0;
  for (const [d, own] of byDistrict(plots)) {
    const parts = Math.ceil(own.length / TALL_MAX);
    const size = Math.ceil(own.length / parts);
    for (let i = 0; i < own.length; i += size) {
      const part = own.slice(i, i + size);
      const far = y + 300;
      if (streets.length) y += 96;
      while (y < far && clashes({ streets: [...streets, street(d, part, TALL, 0, y)], spec: TALL }).length)
        y += 4;
      streets.push(street(d, part, TALL, 0, y));
    }
  }
  return frame(streets, TALL, TALL_WIDTH);
}
