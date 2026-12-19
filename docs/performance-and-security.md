# Performance and security

## Budgets

`make lighthouse` audits five pages as a mid-range phone and fails below performance 90, accessibility 100, best practices 95 or SEO 95. The audit browser has no GPU, so it measures the still black hole and not the live one.

## Keeping animation light

- Drawing stops when an element is off screen or the tab is hidden.
- The black hole draws 30 frames a second at rest and up to 60 while scrolling.
- It has a pixel budget: 1.1 million on desktop, 420,000 on touch devices. If frames stay slow, the budget drops until they don't.
- The city's buildings are painted once into an off-screen canvas and reused.
- Visitors who ask for reduced motion get still pictures and no pinned scrolling.

## Caching on GitHub Pages

Pages doesn't allow custom cache headers. `integrations/sw.template.js` makes up for it:

- Files in `_astro/` have a content hash in their name, so they are cached until a deploy drops them.
- Pages are always fetched fresh, with the last copy used offline.
- The worker only touches caches under its own path, because other projects share the `github.io` origin.

## Security

- A Content Security Policy in every page allows only this site's own files. Scripts must match a hash or come from this site. A meta tag can't set `frame-ancestors`, so framing can't be blocked on Pages.
- No third-party scripts, fonts, cookies or analytics.
- The message form sends nothing. It writes text that the visitor sends themselves.
- The sync refuses private repositories, so one made private later can't leak.
- Actions are pinned to commit hashes, and each job gets only the permissions it needs.
