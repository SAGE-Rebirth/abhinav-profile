/** Refreshes src/data/github.json with the commit days of every approved project. */
import { readProjects, writeSnapshot } from './files.ts';
import { fetchOwnerId, fetchRepo, type RepoData } from './github.ts';

const projects = readProjects();
const author = await fetchOwnerId();
const entries: [string, RepoData][] = [];
// Written only once everything has arrived, so a failure leaves the last good snapshot in place.
for (const { repo } of projects) entries.push([repo, await fetchRepo(repo, author)]);
entries.sort(([a], [b]) => a.localeCompare(b));
writeSnapshot(Object.fromEntries(entries));
console.log(
  `Synced ${entries.length} projects, ${entries.reduce((n, [, r]) => n + r.days.length, 0)} floors.`,
);
