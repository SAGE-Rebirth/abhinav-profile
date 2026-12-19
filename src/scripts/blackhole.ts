import { FRAGMENT, VERTEX } from './blackhole.glsl.ts';
import { createProgram } from './gl.ts';
import { createLoop, still } from './loop.ts';

const UNIFORMS = [
  'uSize',
  'uCentre',
  'uTime',
  'uDistance',
  'uTilt',
  'uRoll',
  'uZoom',
  'uReveal',
  'uFloor',
  'uDive',
  'uSteps',
  'uNoise',
] as const;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const ease = (x: number) => x * x * (3 - 2 * x);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const span = (x: number, from: number, to: number) => ease(clamp01((x - from) / (to - from)));

/** Tiling cloud noise, made once here instead of downloading a texture. */
function noiseTexture(size = 256): Uint8Array {
  const out = new Float32Array(size * size);
  let seed = 11;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let cells = 4, amp = 0.5; cells <= 64; cells *= 2, amp *= 0.6) {
    const grid = Float32Array.from({ length: cells * cells }, random);
    const at = (x: number, y: number) => grid[(y % cells) * cells + (x % cells)] ?? 0;
    for (let y = 0; y < size; y++) {
      const gy = (y / size) * cells;
      const iy = Math.floor(gy);
      const fy = ease(gy - iy);
      for (let x = 0; x < size; x++) {
        const gx = (x / size) * cells;
        const ix = Math.floor(gx);
        const fx = ease(gx - ix);
        const i = y * size + x;
        out[i] =
          (out[i] ?? 0) +
          amp * mix(mix(at(ix, iy), at(ix + 1, iy), fx), mix(at(ix, iy + 1), at(ix + 1, iy + 1), fx), fy);
      }
    }
  }
  let low = Infinity;
  let high = -Infinity;
  for (const v of out) {
    if (v < low) low = v;
    if (v > high) high = v;
  }
  return Uint8Array.from(out, (v) => ((v - low) / (high - low)) * 255);
}

export function mountBlackHole(scene: HTMLElement) {
  const canvas = scene.querySelector<HTMLCanvasElement>('canvas.hole');
  const title = scene.querySelector<HTMLElement>('.intro');
  // Empty space after the stage. Scrolling past it is the fall.
  const fall = scene.querySelector<HTMLElement>('.fall');
  if (!canvas || !title) return;

  // A caveat means software rendering: those devices keep the still picture instead.
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    antialias: false,
    depth: false,
    powerPreference: 'low-power',
    failIfMajorPerformanceCaveat: true,
  });

  // Tabbing into the city from above jumps straight to it.
  scene.querySelector('.projects')?.addEventListener('focusin', () => {
    if (progress < 0.84 && !still.matches)
      scrollTo({ top: scene.offsetTop + (fall?.offsetHeight ?? 0), behavior: 'instant' });
  });

  let progress = 0;
  const readScroll = () => {
    const room = fall?.offsetHeight ?? 0;
    const gone = -scene.getBoundingClientRect().top;
    progress = still.matches || room < 10 ? 0 : clamp01(gone / room);
    scene.style.setProperty('--fall', progress.toFixed(4));
    // Once inside, the city takes over clicks and the keyboard.
    scene.classList.toggle('inside', progress > 0.84);
    scene.classList.toggle('falling', progress > 0.3);
    // While the stage is pinned nothing scrolls under the header, so it needs no backing.
    document.documentElement.classList.toggle('pinned', !still.matches && gone < room - 4);
    if (progress > 0.74) scene.dispatchEvent(new Event('arrive'));
  };

  const showPhotograph = () => {
    scene.classList.add('no-gl');
    readScroll();
    addEventListener('scroll', readScroll, { passive: true });
  };
  if (!gl) return showPhotograph();

  let uniforms = {} as Record<(typeof UNIFORMS)[number], WebGLUniformLocation | null>;
  const setup = () => {
    const program = createProgram(gl, VERTEX, FRAGMENT);
    gl.useProgram(program);
    uniforms = Object.fromEntries(
      UNIFORMS.map((u) => [u, gl.getUniformLocation(program, u)]),
    ) as typeof uniforms;
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 256, 256, 0, gl.RED, gl.UNSIGNED_BYTE, noiseTexture());
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.uniform1i(uniforms.uNoise, 0);
  };
  try {
    setup();
  } catch (error) {
    // A driver that can't compile the shader gets the photograph too.
    console.error(error);
    return showPhotograph();
  }

  const phone = matchMedia('(pointer: coarse)').matches;
  // Pixels traced per frame. Drops if the device can't keep up, so weak phones get a softer
  // picture and not a slow page.
  let budget = phone ? 620_000 : 2_200_000;
  let steps = phone ? 90 : 120;
  const resize = () => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const scale = Math.min(Math.min(devicePixelRatio || 1, 2), Math.sqrt(budget / Math.max(1, w * h)));
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    gl.viewport(0, 0, canvas.width, canvas.height);
  };

  const aim = { x: 0, y: 0 };
  const look = { x: 0, y: 0 };
  addEventListener(
    'pointermove',
    (e) => {
      aim.x = (e.clientX / innerWidth) * 2 - 1;
      aim.y = (e.clientY / innerHeight) * 2 - 1;
    },
    { passive: true },
  );

  let shown = 0; // scroll position with the steps of a mouse wheel smoothed out
  let slow = 0;
  let seen = 0;
  const loop = createLoop(scene, (time, delta) => {
    if (gl.isContextLost()) return;
    shown = still.matches ? progress : mix(shown, progress, 1 - Math.exp(-delta * 9));
    const moving = Math.abs(shown - progress) > 0.0005;
    loop.fps = moving || !phone ? 60 : 30;

    // Sustained slow frames while drawing at full rate mean the budget is too high.
    if (++seen > 20 && !still.matches) {
      slow = delta > 0.04 ? slow + 1 : Math.max(0, slow - 0.25);
      if (slow > 8 && budget > 120_000) {
        budget *= 0.6;
        steps = Math.max(60, Math.round(steps * 0.85));
        slow = 0;
        resize();
      }
    }

    const wide = canvas.clientWidth / canvas.clientHeight;
    look.x = mix(look.x, aim.x, 0.05);
    look.y = mix(look.y, aim.y, 0.05);
    const settle = span(shown, 0, 0.45);
    const dive = span(shown, 0.04, 0.8);
    gl.uniform2f(uniforms.uSize, canvas.width, canvas.height);
    gl.uniform2f(
      uniforms.uCentre,
      mix(wide > 1 ? 0.45 * wide : 0.04, 0, settle),
      mix(wide > 1 ? 0.14 : 0.36, 0, settle),
    );
    gl.uniform1f(uniforms.uTime, time + 20);
    gl.uniform1f(uniforms.uDistance, 34 * (2.1 / 34) ** dive);
    gl.uniform1f(uniforms.uTilt, 0.1 + dive * 0.32 + look.y * 0.05 * (1 - dive));
    gl.uniform1f(uniforms.uRoll, -0.17 + dive * 0.17 + look.x * 0.03 * (1 - dive));
    gl.uniform1f(uniforms.uZoom, wide > 1 ? 4.1 : 4.1 * Math.min(1, wide * 1.15));
    gl.uniform1f(uniforms.uReveal, span(shown, 0.7, 0.96));
    gl.uniform1f(uniforms.uFloor, (wide > 1 ? -0.66 : -0.74) - span(shown, 0.04, 0.5) * 1.6);
    gl.uniform1f(uniforms.uDive, span(shown, 0.03, 0.4));
    gl.uniform1i(uniforms.uSteps, steps);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!canvas.classList.contains('ready')) canvas.classList.add('ready');
  });

  new ResizeObserver(() => {
    resize();
    readScroll();
    loop.poke();
  }).observe(canvas);
  addEventListener(
    'scroll',
    () => {
      readScroll();
      loop.fps = 60;
    },
    { passive: true },
  );
  // The sky keeps its backing until the picture has faded in, so the city can't show through.
  // Dropping it then, and not during the fall, gives the browser time to paint the city.
  canvas.addEventListener('transitionend', () => scene.classList.add('deep'), { once: true });
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    scene.classList.remove('deep');
  });
  canvas.addEventListener('webglcontextrestored', () => {
    setup();
    resize();
    loop.poke();
    scene.classList.add('deep');
  });
  readScroll();
}
