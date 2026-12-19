/** Audits the production build as a mid-range phone and fails if a page drops below its budget. */
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const BUDGET: Record<string, number> = {
  performance: 0.9,
  accessibility: 1,
  'best-practices': 0.95,
  seo: 0.95,
};
const base = `http://127.0.0.1:4321${process.env.SITE_BASE ?? '/abhinav-profile/'}`;
mkdirSync('.lighthouse', { recursive: true });

const server = spawn('npx', ['astro', 'preview', '--host', '127.0.0.1', '--ignore-lock'], {
  stdio: 'ignore',
});
let failed = false;
try {
  for (let i = 0; ; i++) {
    if (
      await fetch(base).then(
        (r) => r.ok,
        () => false,
      )
    )
      break;
    if (i > 100) throw new Error(`Nothing is answering on ${base}`);
    await new Promise((done) => setTimeout(done, 100));
  }
  for (const path of ['', 'projects/', 'projects/ai-blink-auth-app/', 'ai/', 'work-with-me/']) {
    const json = await new Promise<string>((resolve, reject) => {
      const run = spawn(
        'lighthouse',
        [base + path, '--output=json', '--quiet', '--chrome-flags=--headless=new --no-sandbox'],
        {
          env: { ...process.env, CHROME_PATH: chromium.executablePath() },
          stdio: ['ignore', 'pipe', 'inherit'],
        },
      );
      let out = '';
      run.stdout.on('data', (d) => {
        out += d;
      });
      run.on('close', (code) => (code ? reject(new Error(`Lighthouse exited with ${code}`)) : resolve(out)));
    });
    writeFileSync(`.lighthouse/${path.replaceAll('/', '_') || 'home'}.json`, json);
    const { categories, audits } = JSON.parse(json);
    const scores = Object.entries(BUDGET).map(([id, min]) => {
      const score = categories[id].score as number;
      if (score < min) failed = true;
      return `${id} ${Math.round(score * 100)}${score < min ? ` (needs ${min * 100})` : ''}`;
    });
    const weight = Math.round(audits['total-byte-weight'].numericValue / 1024);
    console.log(
      `/${path}  ${scores.join(', ')}, ${weight} KiB, LCP ${audits['largest-contentful-paint'].displayValue}, TBT ${audits['total-blocking-time'].displayValue}`,
    );
  }
} finally {
  server.kill();
}
process.exit(failed ? 1 : 0);
