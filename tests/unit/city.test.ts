import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import snapshot from '../../src/data/github.json';
import held from '../../src/data/held.json';
import { brightness, type Day, type Domain, formatDay, plural } from '../../src/lib/building.ts';
import { type District, HOME } from '../../src/lib/districts.ts';
import { buildEdges } from '../../src/lib/graph.ts';
import { building, PANES, storeyHeight } from '../../src/lib/iso.ts';
import { clashes, type Plan, type Plot, planTall, planWide, wrapLabel } from '../../src/lib/plan.ts';
import { storey } from '../../src/lib/tower.ts';

interface Entry {
  repo: string;
  title: string;
  domains: Domain[];
  district?: District;
  tools: string[];
}
const dir = new URL('../../src/data/projects/', import.meta.url);
const projects = readdirSync(dir).map((f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8')) as Entry);
const days = (repo: string) => (snapshot as unknown as Record<string, { days: Day[] }>)[repo]?.days ?? [];
const shapes = (path: string) => path.split('M').length - 1;

describe('buildings', () => {
  it('draws one storey of windows for each day', () => {
    const b = building([0, 3, 1], 36, 20, 1);
    const windows = Object.values(b.windows).reduce((n, path) => n + shapes(path), 0);
    expect(windows).toBe(3 * PANES * 2);
    expect(b.height).toBe(60);
  });
  it('looks the same on every build', () => {
    expect(building([1, 2], 36, 20, 5)).toEqual(building([1, 2], 36, 20, 5));
    expect(storey(2, 9)).toEqual(storey(2, 9));
  });
  it('lights busier days more', () => {
    expect([1, 2, 3, 4, 7, 8, 500].map(brightness)).toEqual([0, 1, 1, 2, 2, 3, 3]);
    const lit = (level: 0 | 3) =>
      Array.from({ length: 40 }, (_, seed) => storey(level, seed)).reduce((n, s) => n - shapes(s.dim), 0);
    expect(lit(3)).toBeGreaterThan(lit(0));
  });
  it('stands taller with more floors', () => {
    const height = (n: number) => n * storeyHeight(n, 36);
    for (let n = 1; n < 9; n++) expect(height(n + 1)).toBeGreaterThan(height(n));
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

describe('city plan', () => {
  const plots = (domain?: Domain): Plot[] =>
    projects
      .filter((p) => !domain || p.domains.includes(domain))
      .map((p) => ({
        id: p.repo,
        title: p.title,
        district: p.district ?? HOME[p.domains[0] as Domain],
        floors: days(p.repo).length,
      }));
  const maps: [string, Plot[], (p: Plot[]) => Plan][] = (['all', 'devops', 'cloud', 'ai'] as const).flatMap(
    (d) => {
      const own = plots(d === 'all' ? undefined : d);
      return [
        [`${d}, wide`, own, planWide],
        [`${d}, phone`, own, planTall],
      ] as [string, Plot[], (p: Plot[]) => Plan][];
    },
  );
  it.each(maps)('shows every project once, in view, with a readable name: %s', (_, own, plan) => {
    const map = plan(own);
    const sites = map.streets.flatMap((s) => s.sites);
    expect(sites.map((s) => s.id).sort()).toEqual(own.map((p) => p.id).sort());
    expect(clashes(map)).toEqual([]);
    for (const s of sites) {
      expect(s.x).toBeGreaterThan(0);
      expect(s.x).toBeLessThan(map.w);
      expect(s.y - s.height).toBeGreaterThan(0);
      expect(s.y).toBeLessThan(map.h);
    }
  });
  it('wraps long names without losing a word', () => {
    expect(wrapLabel('Flask with MongoDB Atlas', 15)).toEqual(['Flask with', 'MongoDB Atlas']);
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
