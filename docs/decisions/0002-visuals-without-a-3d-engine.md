# 2. Visuals without a 3D engine

**Status:** accepted, 2026-12-19

**Context.** The brief asks for ultra-realistic elements that are 2D but look 3D, and stay light on phones.

**Decision.**

- The black hole is one hand-written WebGL2 shader.
- Buildings are path-traced in Blender ahead of time and stacked as flat images.
- The city layout is computed at build time.
- The neural network is Canvas 2D.
- Scrolling is the browser's own.

**Alternatives.** Three.js would add about 168 kB compressed, and real-time lighting on a phone would look worse than path-traced images. GSAP and Lenis add weight for one scroll effect and change how scrolling feels.

**Consequences.** The camera angle is fixed. Changing the buildings means running `make bake`. Shader changes need `make stills` to refresh the fallback pictures.
