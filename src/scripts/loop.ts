/**
 * Runs a draw function only while its element is on screen and the tab is visible.
 * With reduced motion it draws once, and again only when asked to.
 */
export interface Loop {
  /** Draw one frame soon, even if the loop is not running. */
  poke: () => void;
  /** Frames per second ceiling. Lower it when nothing is happening. */
  fps: number;
}

export const still = matchMedia('(prefers-reduced-motion: reduce)');

export function createLoop(el: Element, draw: (seconds: number, delta: number) => void, fps = 60): Loop {
  let raf = 0;
  let visible = false;
  let last = 0;
  let clock = 0;
  let poked = false;

  const frame = (now: number) => {
    raf = 0;
    const gap = now - last;
    const running = !still.matches;
    // The 4ms slack keeps a 60Hz screen from dropping every other frame at a 60fps ceiling.
    if (poked || gap >= 1000 / loop.fps - 4) {
      const delta = Math.min(gap, 100) / 1000;
      last = now;
      poked = false;
      if (running) clock += delta;
      draw(clock, delta);
    }
    if (running) schedule();
  };
  const schedule = () => {
    if (!raf && visible && !document.hidden) raf = requestAnimationFrame(frame);
  };
  const loop: Loop = {
    fps,
    poke() {
      poked = true;
      schedule();
    },
  };
  new IntersectionObserver(([entry]) => {
    visible = entry?.isIntersecting ?? false;
    if (visible) loop.poke();
    else if (raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
  }).observe(el);
  document.addEventListener('visibilitychange', () => loop.poke());
  still.addEventListener('change', () => loop.poke());
  return loop;
}

/** Sizes a canvas to its box at the screen's density and returns the scale used. */
export function fitCanvas(canvas: HTMLCanvasElement, w: number, h: number, maxDpr = 2): number {
  const dpr = Math.min(devicePixelRatio || 1, maxDpr);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  return dpr;
}
