import sitemap from '@astrojs/sitemap';
import { defineConfig } from 'astro/config';
import serviceWorker from './integrations/service-worker.ts';

const base = process.env.SITE_BASE || '/abhinav-profile/';

export default defineConfig({
  site: 'https://sage-rebirth.github.io',
  base,
  trailingSlash: 'always',
  integrations: [sitemap(), serviceWorker()],
  build: { inlineStylesheets: 'never' },
  vite: { build: { assetsInlineLimit: 0 } },
  // GitHub Pages can't send headers, so the policy ships in each page.
  security: {
    csp: {
      directives: [
        "default-src 'none'",
        "img-src 'self' data:",
        "font-src 'self'",
        "connect-src 'self' https://formsubmit.co", // the message form
        "manifest-src 'self'",
        "worker-src 'self'",
        "base-uri 'none'",
        "form-action 'none'",
      ],
      // Building positions are style attributes computed at build time. Scripts stay hash-only.
      styleDirective: { resources: ["'self'", { resource: "'unsafe-inline'", kind: 'attribute' }] },
    },
  },
});
