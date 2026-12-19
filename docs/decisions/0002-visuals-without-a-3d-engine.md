# 2. Visuals without a 3D engine

**Status:** accepted, 2026-12-19

**Context.** The brief asks for realistic elements that are 2D but look 3D, move, and stay light on phones. A first version used buildings rendered in Blender and a Canvas 2D network. The owner found both too plain, so version 2 replaced them.

**Decision.**

- The black hole and the neural network are hand-written WebGL2 shaders.
- Buildings are isometric SVG, drawn at build time from the commit data.
- The city layout is computed at build time.
- Scrolling is the browser's own.

**Alternatives.** Three.js would add about 168 kB compressed, and its general renderer draws neither bent light nor thousands of fibres any better. Rendered images stay blurry between sizes and need a render for every change. GSAP and Lenis add weight for one scroll effect and change how scrolling feels.

**Consequences.** The camera angle is fixed. Colours and shapes of the buildings change with a line of CSS or TypeScript, and stay sharp on any screen. Shader changes need `make stills` to refresh the fallback pictures.
