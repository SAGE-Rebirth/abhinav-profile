/**
 * Adds a repository to the site, or holds it back.
 *   node scripts/approve.ts <repo> [--domains devops,cloud] [--title "Name"]
 *   node scripts/approve.ts <repo> --hold
 */
import { parseArgs } from 'node:util';
import { DOMAINS, type Domain, readHeld, writeHeld, writeProject } from './files.ts';
import { listRepos } from './github.ts';
import { suggest } from './suggest.ts';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    domains: { type: 'string' },
    title: { type: 'string' },
    hold: { type: 'boolean', default: false },
  },
});
const name = positionals[0];
if (!name || !/^[\w.-]+$/.test(name))
  throw new Error('Give a repository name, for example: make approve REPO=my-project');

const repo = (await listRepos()).find((r) => r.name === name);
if (!repo) throw new Error(`${name} is not a public, non-fork repository with commits`);

const held = new Set(readHeld());
if (values.hold) {
  held.add(name);
} else {
  const entry = suggest(name, repo.topics);
  if (values.title) entry.title = values.title;
  if (values.domains) {
    const domains = values.domains.split(',').map((d) => d.trim());
    const bad = domains.filter((d) => !(DOMAINS as readonly string[]).includes(d));
    if (bad.length) throw new Error(`Unknown domain ${bad.join(', ')}. Use: ${DOMAINS.join(', ')}`);
    entry.domains = domains as Domain[];
  }
  held.delete(name);
  writeProject(entry);
}
writeHeld([...held].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' })));
console.log(values.hold ? `${name} is held back.` : `${name} is approved. Run sync to add its floors.`);
