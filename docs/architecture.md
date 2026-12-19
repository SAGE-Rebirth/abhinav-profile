# Architecture

The site is static. Astro turns data and components into HTML at build time, and four small scripts animate it in the browser.

```
GitHub API ── make sync ──> src/data/github.json ─┐
owner's approval ─────────> src/data/projects/ ───┴─> astro build ─> dist/ ─> GitHub Pages
```

## Where things are

| Path              | Contents                                                                          |
| ----------------- | --------------------------------------------------------------------------------- |
| `src/pages/`      | One file per address                                                              |
| `src/components/` | City, neural network, project list, domain page                                   |
| `src/lib/`        | Logic without a browser: graph links, city layout, building floors, network shape |
| `src/scripts/`    | Browser code for the hole, city, network, tower and message form                  |
| `src/data/`       | Approved projects, held-back repositories, GitHub snapshot, badges                |
| `scripts/`        | GitHub sync and approval, Lighthouse, stills                                      |
| `integrations/`   | Writes the service worker after each build                                        |
| `tests/`          | `unit/` (Vitest) and `e2e/` (Playwright and axe)                                  |

## The visual parts

**Black hole** (`blackhole.glsl.ts`, `blackhole.ts`). A WebGL2 fragment shader bends one light ray per pixel around a non-rotating black hole. Where a ray crosses the disc it meets hundreds of thin rings of gas, each turning at its own speed. Bent light lifts the far side of the disc into the arch over the shadow. The edge of the shadow is computed exactly from each ray's impact parameter, which keeps it sharp. Scrolling moves the camera from 34 to 2.1 horizon radii, then opens the shadow onto the city. Devices without a usable GPU get a photograph (`make stills`).

**City** (`City.astro`, `Buildings.astro`, `city.ts`). An isometric SVG drawn at build time from the commit data (`iso.ts`). `plan.ts` puts each project on its district's street, in one layout for wide screens and one for phones, and spaces the streets so that no name is hidden behind a building. A canvas on top adds what moves: traffic, windows, the beacon on the newest project, and light travelling between projects that share tools.

**Towers** (`projects/[id].astro`, `tower.ts`). The same geometry, one SVG per floor (`src/lib/tower.ts`). Floors have no ceiling, so lifting the ones above shows the server hall.

**Neural network** (`network.ts`, `neural.ts`). WebGL2. Hundreds of fibres run from both sides through a hidden layer into the centre, and each pulse lights the cell it reaches. Left leaves are tools, right leaves are projects. A still SVG drawing stands in without a GPU.

## What a floor means

One floor is one UTC day with at least one commit by the owner on the repository's default branch. Window brightness has four steps: 1, 2 to 3, 4 to 7, and 8 or more commits.
