import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { AstroIntegration } from 'astro';

/** Writes dist/sw.js with a version taken from the built files, so each deploy gets its own cache. */
export default function serviceWorker(): AstroIntegration {
  return {
    name: 'service-worker',
    hooks: {
      'astro:build:done': ({ dir, logger }) => {
        const root = fileURLToPath(dir);
        const files = readdirSync(root, { recursive: true, withFileTypes: true })
          .filter((f) => f.isFile())
          .map((f) => `${f.parentPath}/${f.name}`.replaceAll('//', '/').slice(root.length))
          .sort();
        const hash = createHash('sha256');
        for (const f of files) hash.update(f).update(readFileSync(root + f));
        const assets = files.filter((f) => f.startsWith('_astro/'));
        const template = readFileSync(new URL('./sw.template.js', import.meta.url), 'utf8');
        writeFileSync(
          `${root}sw.js`,
          template
            .replace("'__VERSION__'", JSON.stringify(hash.digest('hex').slice(0, 12)))
            .replace('__ASSETS__', JSON.stringify(assets)),
        );
        logger.info(`sw.js covers ${assets.length} assets`);
      },
    },
  };
}
