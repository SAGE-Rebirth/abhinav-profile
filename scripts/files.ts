import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const DATA = new URL('../src/data/', import.meta.url);
const PROJECTS = new URL('projects/', DATA);

export const DOMAINS = ['devops', 'cloud', 'ai'] as const;
export type Domain = (typeof DOMAINS)[number];

export interface ProjectFile {
  repo: string;
  title: string;
  domains: Domain[];
  tools: string[];
}

const readJson = <T>(url: URL): T => JSON.parse(readFileSync(url, 'utf8')) as T;
const writeJson = (url: URL, value: unknown) => writeFileSync(url, `${JSON.stringify(value, null, 2)}\n`);

export const readProjects = (): ProjectFile[] =>
  readdirSync(PROJECTS)
    .filter((f) => f.endsWith('.json'))
    .map((f) => readJson<ProjectFile>(new URL(f, PROJECTS)));

export const writeProject = (p: ProjectFile) =>
  writeJson(new URL(`${p.repo.toLowerCase()}.json`, PROJECTS), p);
export const readHeld = () => readJson<{ held: string[] }>(new URL('held.json', DATA)).held;
export const writeHeld = (held: string[]) => writeJson(new URL('held.json', DATA), { held });
export const writeSnapshot = (data: unknown) =>
  writeFileSync(new URL('github.json', DATA), `${JSON.stringify(data, null, 1)}\n`);
