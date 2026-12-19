import { getCollection } from 'astro:content';
import snapshot from '../data/github.json';
import type { Day, Domain } from './building.ts';
import { type District, HOME } from './districts.ts';

export const OWNER = 'SAGE-Rebirth';

export interface Project {
  id: string;
  repo: string;
  title: string;
  domains: Domain[];
  style: Domain;
  district: District;
  tools: string[];
  description: string;
  homepage: string | null;
  days: Day[];
  commits: number;
  url: string;
}

const data = snapshot as unknown as Record<
  string,
  { description: string; homepage: string | null; days: Day[] }
>;

export async function getProjects(): Promise<Project[]> {
  const entries = await getCollection('projects');
  return entries
    .map(({ data: p }) => {
      const gh = data[p.repo];
      if (!gh) throw new Error(`${p.repo} is approved but has no GitHub data. Run: make sync`);
      const days = gh.days;
      return {
        ...p,
        id: p.repo.toLowerCase(),
        style: p.domains[0] as Domain,
        district: p.district ?? HOME[p.domains[0] as Domain],
        description: gh.description,
        homepage: gh.homepage,
        days,
        commits: days.reduce((n, [, c]) => n + c, 0),
        url: `https://github.com/${OWNER}/${p.repo}`,
      };
    })
    .sort(
      (a, b) =>
        (b.days.at(-1)?.[0] ?? '').localeCompare(a.days.at(-1)?.[0] ?? '') || a.id.localeCompare(b.id),
    );
}
