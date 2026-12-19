/**
 * Prints repositories that are neither on the site nor held back, as JSON lines.
 * The workflow opens one approval issue per line. Nothing is published from here.
 */
import { readHeld, readProjects } from './files.ts';
import { listRepos } from './github.ts';
import { suggest } from './suggest.ts';

const SELF = 'abhinav-profile';
const known = new Set([SELF, ...readProjects().map((p) => p.repo), ...readHeld()]);
for (const r of await listRepos()) {
  if (known.has(r.name)) continue;
  const s = suggest(r.name, r.topics);
  console.log(
    JSON.stringify({
      repo: r.name,
      url: r.url,
      description: r.description ?? '',
      domains: s.domains,
      tools: s.tools,
    }),
  );
}
