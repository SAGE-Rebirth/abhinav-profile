import { DISTRICTS, TINT } from '../lib/districts.ts';
import { buildNetwork, noise } from '../lib/network.ts';
import { createProgram } from './gl.ts';
import { createLoop, still } from './loop.ts';
import {
  CELL_FRAGMENT,
  CELL_VERTEX,
  FIBRE_FRAGMENT,
  FIBRE_VERTEX,
  GRAIN_FRAGMENT,
  GRAIN_VERTEX,
} from './neural.glsl.ts';

type Rgb = readonly [number, number, number];
const VERTICES = 48;
const GRAINS = 7;
const FIBRE_FLOATS = 14;
const CORE: Rgb = [1, 0.86, 0.56];

export function mountNeural(root: HTMLElement) {
  const canvas = root.querySelector('canvas');
  if (!canvas) return;
  const labels = [...root.querySelectorAll<HTMLElement>('[data-cell]')];
  const left = labels.filter((l) => l.dataset.cell === 'left').length;
  const { cells, links } = buildNetwork(left, labels.length - left);
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    premultipliedAlpha: true,
    antialias: true,
    depth: false,
    powerPreference: 'low-power',
    failIfMajorPerformanceCaveat: true,
  });
  // Without a usable GPU the drawing underneath stays.
  if (!gl) return;

  // Each label's own district colours its cell. Hidden cells mix what flows into them.
  const own = (root.dataset.tint ?? 'cloud') as keyof typeof TINT;
  const unit = (d: string | undefined): Rgb => {
    const c = TINT[(DISTRICTS.find((x) => x === d) ?? own) as keyof typeof TINT];
    return [c[0] / 255, c[1] / 255, c[2] / 255];
  };
  const leaves = cells.flatMap((c, i) => (c.kind === 'leaf' ? [i] : []));
  const tints: Rgb[] = cells.map(() => CORE);
  leaves.forEach((c, i) => {
    tints[c] = unit(labels[i]?.dataset.district);
  });
  cells.forEach((c, i) => {
    if (c.kind !== 'hidden') return;
    const into = links.filter((l) => l.to === i).map((l) => tints[l.from] ?? CORE);
    const mix = (k: 0 | 1 | 2) => (into.length ? into.reduce((n, t) => n + t[k], 0) / into.length : CORE[k]);
    tints[i] = [mix(0), mix(1), mix(2)];
  });

  // A link from a hidden cell fires just after the charge reaches that cell.
  const beats = links.map((l, e) => {
    const inner = cells[l.from]?.kind === 'hidden';
    const group = inner ? l.from : l.to;
    const base = noise(group * 13.7);
    return [inner ? base - 0.66 / 1 : base + noise(e) * 0.05, 0.115] as const;
  });

  const fibres: number[] = [];
  links.forEach((l, e) => {
    const from = tints[l.from] ?? CORE;
    const to = tints[l.to] ?? CORE;
    const beat = beats[e] ?? [0, 0.1];
    for (let k = 0; k < l.fibres; k++) {
      const s = e * 61 + k;
      const side = (noise(s) + noise(s + 0.3) + noise(s + 0.7)) * 1.35 - 2;
      fibres.push(l.from, l.to, side, noise(s + 0.5) * 2 - 1, noise(s + 0.9), noise(s + 0.2));
      fibres.push(beat[0], beat[1], ...from, ...to);
    }
  });
  const count = fibres.length / FIBRE_FLOATS;
  const looks = cells.flatMap((c, i) => [
    i,
    c.size,
    noise(i * 4.1),
    c.kind === 'core' ? 1 : 0,
    0,
    ...(tints[i] ?? CORE),
  ]);

  type Part = {
    program: WebGLProgram;
    vao: WebGLVertexArrayObject | null;
    at: (n: string) => WebGLUniformLocation | null;
  };
  let parts: { fibre: Part; grain: Part; cell: Part };
  const part = (
    vertex: string,
    fragment: string,
    data: number[],
    stride: number,
    layout: [string, number][],
  ): Part => {
    const program = createProgram(gl, vertex, fragment);
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    let offset = 0;
    for (const [name, size] of layout) {
      const at = gl.getAttribLocation(program, name);
      if (at >= 0) {
        gl.enableVertexAttribArray(at);
        gl.vertexAttribPointer(at, size, gl.FLOAT, false, stride * 4, offset * 4);
        gl.vertexAttribDivisor(at, 1);
      }
      offset += size;
    }
    const found = new Map<string, WebGLUniformLocation | null>();
    const at = (name: string) => {
      if (!found.has(name)) found.set(name, gl.getUniformLocation(program, name));
      return found.get(name) ?? null;
    };
    return { program, vao, at };
  };
  const setup = () => {
    const strand: [string, number][] = [
      ['aEnds', 2],
      ['aSeed', 4],
      ['aBeat', 2],
      ['aFrom', 3],
      ['aTo', 3],
    ];
    parts = {
      fibre: part(FIBRE_VERTEX, FIBRE_FRAGMENT, fibres, FIBRE_FLOATS, strand),
      grain: part(GRAIN_VERTEX, GRAIN_FRAGMENT, fibres, FIBRE_FLOATS, strand),
      cell: part(CELL_VERTEX, CELL_FRAGMENT, looks, 8, [
        ['aIndex', 1],
        ['aLook', 4],
        ['aFrom', 3],
      ]),
    };
    gl.enable(gl.BLEND);
    // Light adds up. Only the bodies of cells cover what is behind them.
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  };
  setup();

  let w = 1;
  let h = 1;
  let dpr = 1;
  let focus = -1;
  const pointer = { x: 0, y: 0 };
  const lean = { x: 0, y: 0 };
  const extra = cells.map(() => 0);
  const state = new Float32Array(48 * 4);

  const place = (time: number) => {
    cells.forEach((c, i) => {
      const fixed = c.kind === 'leaf';
      const drift = fixed ? 0.25 : 1;
      const s = noise(i * 2.7) * 20;
      state[i * 4] =
        c.x + (Math.sin(time * 0.23 + s) * 0.012 + lean.x * 0.02 * (fixed ? 0 : 1 + c.z)) * drift;
      state[i * 4 + 1] =
        c.y + (Math.cos(time * 0.19 + s * 2) * 0.03 + lean.y * 0.04 * (fixed ? 0 : 1 + c.z)) * drift;
      state[i * 4 + 2] = c.z + Math.sin(time * 0.16 + s) * 0.14 * drift;
      let heat = extra[i] ?? 0;
      links.forEach((l, e) => {
        if (l.to !== i) return;
        const [offset, rate] = beats[e] ?? [0, 0.1];
        const head = (((time * rate + offset) % 1) + 1) % 1;
        const since = head - 0.667;
        if (since > 0) heat = Math.max(heat, Math.exp(-since * 9));
      });
      state[i * 4 + 3] = heat;
    });
  };

  const loop = createLoop(root, (time, delta) => {
    if (gl.isContextLost()) return;
    const ease = 1 - Math.exp(-delta * 3);
    lean.x += (pointer.x - lean.x) * ease;
    lean.y += (pointer.y - lean.y) * ease;
    extra.forEach((v, i) => {
      extra[i] = v + ((i === focus ? 1.1 : 0) - v) * Math.min(1, delta * 6);
    });
    const clock = time + 8;
    place(clock);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    for (const p of [parts.fibre, parts.grain, parts.cell]) {
      gl.useProgram(p.program);
      gl.bindVertexArray(p.vao);
      gl.uniform2f(p.at('uView'), w * dpr, h * dpr);
      gl.uniform1f(p.at('uTime'), clock);
      gl.uniform4fv(p.at('uCell'), state);
      gl.uniform1f(p.at('uFocus'), focus);
      gl.uniform1f(p.at('uDpr'), dpr);
      gl.uniform1f(p.at('uRadius'), Math.max(7, Math.min(17, w / 84)) * dpr);
      if (p === parts.fibre) gl.drawArraysInstanced(gl.LINE_STRIP, 0, VERTICES, count);
      else if (p === parts.grain) gl.drawArraysInstanced(gl.POINTS, 0, GRAINS, count);
      else gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, cells.length);
    }
    if (!root.classList.contains('live')) root.classList.add('live');
  });

  root.addEventListener(
    'pointermove',
    (e) => {
      const box = canvas.getBoundingClientRect();
      pointer.x = ((e.clientX - box.left) / box.width) * 2 - 1;
      pointer.y = ((e.clientY - box.top) / box.height) * 2 - 1;
      let best = -1;
      let nearest = 70;
      cells.forEach((_, i) => {
        const dx = (((state[i * 4] ?? 0) - pointer.x) * box.width) / 2;
        const dy = (((state[i * 4 + 1] ?? 0) - pointer.y) * box.height) / 2;
        const d = Math.hypot(dx, dy);
        if (d < nearest) {
          nearest = d;
          best = i;
        }
      });
      focus = best;
      loop.poke();
    },
    { passive: true },
  );
  root.addEventListener('pointerleave', () => {
    pointer.x = pointer.y = 0;
    focus = -1;
    loop.poke();
  });
  labels.forEach((l, i) => {
    l.addEventListener('focus', () => {
      focus = leaves[i] ?? -1;
      loop.poke();
    });
    l.addEventListener('blur', () => {
      focus = -1;
      loop.poke();
    });
  });
  canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
  canvas.addEventListener('webglcontextrestored', () => {
    setup();
    loop.poke();
  });
  new ResizeObserver(() => {
    w = canvas.clientWidth || 1;
    h = canvas.clientHeight || 1;
    dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
    if (still.matches) pointer.x = pointer.y = 0;
    loop.poke();
  }).observe(canvas);
}
