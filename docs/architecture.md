# Architecture

The site is static. Astro turns data and components into HTML at build time, and four small scripts animate it in the browser.

```
GitHub API ── make sync ──> src/data/github.json ─┐
owner's approval ─────────> src/data/projects/ ───┼─> astro build ─> dist/ ─> GitHub Pages
Blender ───── make bake ──> src/assets/ ──────────┘
```

## Where things are

| Path              | Contents                                                                          |
| ----------------- | --------------------------------------------------------------------------------- |
| `src/pages/`      | One file per address                                                              |
| `src/components/` | City, neural network, project list, domain page                                   |
| `src/lib/`        | Logic without a browser: graph links, city layout, building floors, network shape |
| `src/scripts/`    | Browser code for the hole, city, network, tower and message form                  |
| `src/data/`       | Approved projects, held-back repositories, GitHub snapshot, badges                |
| `bake/`           | Blender scene and image packing                                                   |
| `scripts/`        | GitHub sync and approval, Lighthouse, stills                                      |
| `integrations/`   | Writes the service worker after each build                                        |
| `tests/`          | `unit/` (Vitest) and `e2e/` (Playwright and axe)                                  |

## The visual parts

**Black hole** (`blackhole.glsl.ts`, `blackhole.ts`). A WebGL2 fragment shader bends one light ray per pixel around a non-rotating black hole and colours it where it crosses the disc. The edge of the shadow is computed exactly from each ray's impact parameter, which keeps it sharp. Scrolling moves the camera from 24 to 2.1 horizon radii, then opens the shadow onto the city. Devices without a usable GPU get a photograph (`make stills`).

**City** (`City.astro`, `city.ts`). Buildings are stacks of flat images rendered in Blender with one fixed camera, 88px apart at full size. Two layouts, landscape and portrait, are computed at build time with d3-force. The links are ordinary HTML anchors over a canvas, so keyboards and screen readers work.

**Towers** (`projects/[id].astro`, `tower.ts`). Plain HTML and CSS. Floors have no ceiling, so lifting the ones above shows the server hall.

**Neural network** (`network.ts`, `neural.ts`). Canvas 2D. Cells converge on the centre from both sides. Left leaves are tools, right leaves are projects.

## What a floor means

One floor is one UTC day with at least one commit by the owner on the repository's default branch. Window brightness has four steps: 1, 2 to 3, 4 to 7, and 8 or more commits.
