import { describe, expect, it } from 'vitest';
import { countByDay } from '../../scripts/github.ts';
import { suggest } from '../../scripts/suggest.ts';
import { buildNetwork } from '../../src/lib/network.ts';

describe('countByDay', () => {
  it('groups by UTC day and sorts', () => {
    expect(countByDay(['2026-03-02T01:00:00Z', '2026-03-02T04:00:00+05:30', '2026-03-02T09:00:00Z'])).toEqual(
      [
        ['2026-03-01', 1],
        ['2026-03-02', 2],
      ],
    );
  });
});

describe('suggest', () => {
  it('guesses fields from topics, strongest first', () => {
    const s = suggest('my-ai_app', ['docker', 'ci-cd', 'aws', 'python']);
    expect(s).toMatchObject({ repo: 'my-ai_app', title: 'My AI App', domains: ['devops', 'cloud'] });
  });
  it('still gives a field when there are no topics', () => {
    expect(suggest('x', []).domains).toEqual(['devops']);
  });
});

describe('neural network', () => {
  it('leads from every cell to the centre, from both sides', () => {
    const { cells, links } = buildNetwork(6, 5);
    expect(cells.filter((c) => c.kind === 'leaf' && c.x < 0)).toHaveLength(6);
    expect(cells.filter((c) => c.kind === 'leaf' && c.x > 0)).toHaveLength(5);
    cells.forEach((_, i) => {
      let at = i;
      for (let step = 0; step < 4 && at !== 0; step++) at = links.find((l) => l.from === at)?.to ?? -1;
      expect(at).toBe(0);
    });
  });
  it('fits the space the shader reserves for cells', () => {
    expect(buildNetwork(6, 6).cells.length).toBeLessThanOrEqual(48);
  });
});
