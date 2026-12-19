# 1. Static site with Astro

**Status:** accepted, 2026-12-19

**Context.** The site must run on GitHub Pages, feel light on phones, and carry heavy visuals.

**Decision.** Astro 7 with TypeScript. Pages are plain HTML. Each visual loads its own small script.

**Alternatives.** Next.js and SvelteKit can export static sites but send a framework runtime to every page. Plain HTML would repeat the layout across more than 30 pages.

**Consequences.** Anything that needs a server, such as storing form messages, needs an outside service.
