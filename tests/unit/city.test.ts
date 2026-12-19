import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import sheet from '../../src/assets/city.json';
import snapshot from '../../src/data/github.json';
import held from '../../src/data/held.json';
import { brightness, type Day, type Domain, floorPieces, formatDay, plural } from '../../src/lib/building.ts';
import { buildEdges } from '../../src/lib/graph.ts';
import { bodyHeight, layout, overlaps } from '../../src/lib/layout.ts';

const dir = new URL('../../src/data/projects/', import.meta.url);
const projects = readdirSync(dir).map(
  (f) =>
    JSON.parse(readFileSync(new URL(f, dir), 'utf8')) as { repo: string; domains: Domain[]; tools: string[] },
);
const days = (repo: string) => (snapshot as unknown as Record<string, { days: Day[] }>)[repo]?.days ?? [];

describe('buildings', () => {
  it('adds one floor per day, oldest at the bottom', () => {
    expect(
      floorPieces('ai', [
        ['2026-01-01', 1],
        ['2026-01-02', 9],
      ]),
    ).toEqual(['ai-floor-0a', 'ai-floor-3b']);
  });
  it('lights busier days more', () => {
    expect([1, 2, 3, 4, 7, 8, 500].map(brightness)).toEqual([0, 1, 1, 2, 2, 3, 3]);
  });
  it('only asks for sprites that were rendered', () => {
    const have = new Set(sheet.pieces);
    for (const p of projects) {
      const style = p.domains[0] as Domain;
      for (const piece of [`${style}-plinth`, `${style}-roof`, ...floorPieces(style, days(p.repo))])
        expect(have).toContain(piece);
    }
  });
  it('formats dates in UTC', () => {
    expect(formatDay('2026-02-01')).toBe('1 Feb 2026');
    expect([plural(1, 'floor'), plural(2, 'floor')]).toEqual(['1 floor', '2 floors']);
  });
});

describe('graph', () => {
  it('links projects through shared tools and explains the link', () => {
    const edges = buildEdges([
      { id: 'a', tools: ['Docker', 'Redis'] },
      { id: 'b', tools: ['Redis'] },
      { id: 'c', tools: ['Rust'] },
    ]);
    expect(edges).toEqual([{ a: 0, b: 1, shared: ['Redis'] }]);
  });
  it('never drops a project that shares a tool with another', () => {
    const nodes = projects.map((p) => ({ id: p.repo, tools: p.tools }));
    const linked = new Set(buildEdges(nodes).flatMap((e) => [e.a, e.b]));
    nodes.forEach((n, i) => {
      const shares = nodes.some((o, j) => j !== i && o.tools.some((t) => n.tools.includes(t)));
      expect(linked.has(i), n.id).toBe(shares);
    });
  });
});

describe('layout', () => {
  const plots = projects.map((p) => ({ domain: p.domains[0] as Domain, floors: days(p.repo).length }));
  const edges = buildEdges(projects.map((p) => ({ id: p.repo, tools: p.tools })));
  it.each([
    ['wide', { w: 1400, h: 760 }],
    ['tall', { w: 900, h: 1000 }],
  ])('keeps every building apart and in view: %s', (_, world) => {
    const points = layout(plots, edges, world);
    expect(overlaps(points, plots)).toEqual([]);
    points.forEach((p, i) => {
      expect(p.x).toBeGreaterThan(0);
      expect(p.x).toBeLessThan(world.w);
      expect(p.y - bodyHeight(plots[i]?.floors ?? 0)).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeLessThan(world.h);
    });
    expect(layout(plots, edges, world)).toEqual(points);
  });
});

describe('approved content', () => {
  it('has GitHub data for every project, and nothing that was held back', () => {
    for (const p of projects) {
      expect(days(p.repo).length, p.repo).toBeGreaterThan(0);
      expect(held.held).not.toContain(p.repo);
    }
    expect(Object.keys(snapshot).sort()).toEqual(projects.map((p) => p.repo).sort());
  });
});
