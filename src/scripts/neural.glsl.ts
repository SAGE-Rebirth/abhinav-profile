/** One curve for fibres and the light that runs along them, so they always agree. */
const CURVE = `
uniform vec2 uView;      // pixels
uniform float uTime;
uniform vec4 uCell[48];  // x, y, z, heat
uniform float uFocus;    // cell under the pointer, or -1
in vec2 aEnds;           // from, to
in vec4 aSeed;           // sideways offset, depth offset, phase, shade
in vec2 aBeat;           // when this link fires, and how often
in vec3 aFrom;
in vec3 aTo;

float ease(float t) { return t * t * (3.0 - 2.0 * t); }

vec3 along(float t) {
  vec3 a = uCell[int(aEnds.x)].xyz;
  vec3 b = uCell[int(aEnds.y)].xyz;
  float s = ease(t);
  vec3 p = vec3(mix(a.x, b.x, t), mix(a.y, b.y, s), mix(a.z, b.z, t));
  // The bundle fans out halfway and closes again at both cells.
  float open = pow(sin(3.14159 * clamp(t, 0.0, 1.0)), 0.8);
  float sway = sin(uTime * 0.35 + aSeed.z * 6.28 + t * 4.0) * 0.35
             + sin(uTime * 0.21 + aSeed.z * 17.0 - t * 7.0) * 0.25;
  p.y += open * (aSeed.x + sway * 0.16) * 0.19;
  p.x += open * aSeed.y * 0.02;
  p.z += open * aSeed.y * 0.9;
  return p;
}
float linkHeat() {
  float f = (abs(aEnds.x - uFocus) < 0.5 || abs(aEnds.y - uFocus) < 0.5) ? 1.0 : 0.0;
  return f;
}
`;

export const FIBRE_VERTEX = `#version 300 es
precision highp float;
${CURVE}
const float STEPS = 47.0;
out vec4 vColor;
void main() {
  float t = float(gl_VertexID) / STEPS;
  vec3 p = along(t);
  gl_Position = vec4(p.x * (1.0 + p.z * 0.035), -p.y * (1.0 + p.z * 0.05), 0.0, 1.0);
  // A wave of charge runs down each link, with a long fading tail.
  float head = fract(uTime * aBeat.y + aBeat.x) * 1.5;
  // Fibres fire a little apart, so the charge arrives as a shower and not as a wall.
  float d = head - aSeed.z * 0.34 - t;
  float wave = d > 0.0 ? exp(-d * 7.0) : exp(d * 60.0);
  wave *= smoothstep(1.5, 1.2, head);
  float near = 0.65 + 0.5 * clamp(p.z * 0.6 + 0.5, 0.0, 1.0);
  float base = 0.085 + 0.10 * aSeed.w;
  float alpha = (base + wave * 0.42 + linkHeat() * 0.16) * near;
  vec3 c = mix(aFrom, aTo, t);
  vColor = vec4(mix(c, vec3(1.0), wave * 0.35) * alpha, 0.0);
}`;

export const FIBRE_FRAGMENT = `#version 300 es
precision mediump float;
in vec4 vColor;
out vec4 outColor;
// Browsers drop light that has no opacity, so it carries as much as it is bright.
void main() { outColor = vec4(vColor.rgb, max(vColor.r, max(vColor.g, vColor.b))); }`;

/** Grains of light that flow along the fibres the whole time. */
export const GRAIN_VERTEX = `#version 300 es
precision highp float;
${CURVE}
uniform float uDpr;
out vec4 vColor;
void main() {
  float n = fract(aSeed.z * 7.13 + float(gl_VertexID) * 0.618);
  float t = fract(n + uTime * (0.030 + 0.035 * aSeed.w));
  vec3 p = along(t);
  gl_Position = vec4(p.x * (1.0 + p.z * 0.035), -p.y * (1.0 + p.z * 0.05), 0.0, 1.0);
  float depth = clamp(p.z * 0.6 + 0.5, 0.0, 1.0);
  float head = fract(uTime * aBeat.y + aBeat.x) * 1.5;
  // Fibres fire a little apart, so the charge arrives as a shower and not as a wall.
  float d = head - aSeed.z * 0.34 - t;
  float wave = (d > 0.0 ? exp(-d * 9.0) : exp(d * 60.0)) * smoothstep(1.5, 1.2, head);
  float ends = smoothstep(0.0, 0.08, t) * smoothstep(1.0, 0.93, t);
  // Narrow screens pack the same fibres closer, so the light is finer there.
  gl_PointSize = uDpr * (1.5 + (2.6 * n * depth + wave * 7.0) * clamp(uView.x / uDpr / 1100.0, 0.45, 1.0));
  float alpha = ends * (0.22 + 0.5 * n * depth + wave + linkHeat() * 0.4);
  vColor = vec4(mix(mix(aFrom, aTo, t), vec3(1.0), 0.25 + wave * 0.5) * alpha, 0.0);
}`;

export const GRAIN_FRAGMENT = `#version 300 es
precision mediump float;
in vec4 vColor;
out vec4 outColor;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  float a = exp(-r * r * 4.5) - 0.011;
  vec3 c = vColor.rgb * max(a, 0.0);
  outColor = vec4(c, max(c.r, max(c.g, c.b)));
}`;

export const CELL_VERTEX = `#version 300 es
precision highp float;
uniform vec2 uView;
uniform vec4 uCell[48];
uniform float uRadius;   // pixels
in float aIndex;
in vec4 aLook;           // size, seed, is core, unused
in vec3 aFrom;
out vec2 vUv;
out vec3 vTint;
out vec4 vLook;          // heat, seed, core, pixel size
void main() {
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  vec4 c = uCell[int(aIndex)];
  float r = uRadius * aLook.x * (1.0 + c.z * 0.16);
  vec2 at = vec2(c.x * (1.0 + c.z * 0.035), -c.y * (1.0 + c.z * 0.05));
  // The quad is five times the body, which leaves room for dendrites and glow.
  gl_Position = vec4(at + corner * r * 5.0 * 2.0 / uView, 0.0, 1.0);
  vUv = corner * 5.0;
  vTint = aFrom;
  vLook = vec4(c.w, aLook.y, aLook.z, 1.0 / r);
}`;

/** A living cell: lit membrane, churning charge inside, and thin dendrites reaching out. */
export const CELL_FRAGMENT = `#version 300 es
precision highp float;
uniform float uTime;
in vec2 vUv;
in vec3 vTint;
in vec4 vLook;
out vec4 outColor;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  return noise(p) * 0.55 + noise(p * 2.1 + 7.0) * 0.28 + noise(p * 4.3 + 3.0) * 0.17;
}

void main() {
  float heat = vLook.x, seed = vLook.y, core = vLook.z, px = vLook.w;
  float r = length(vUv);
  if (r > 5.0) discard;
  float a = atan(vUv.y, vUv.x);
  vec2 around = vec2(cos(a), sin(a));

  // The membrane is never a perfect circle.
  float edge = 1.0 + (fbm(around * 1.7 + seed * 40.0 + uTime * 0.10) - 0.5) * mix(0.34, 0.10, core);
  float body = smoothstep(edge + px, edge - px, r);

  vec3 n = vec3(vUv / edge, sqrt(max(0.0, 1.0 - dot(vUv, vUv) / (edge * edge))));
  float rim = pow(1.0 - n.z, 2.4);
  float lit = max(0.0, dot(n, normalize(vec3(-0.5, 0.6, 0.65))));
  vec2 flow = n.xy / (0.55 + n.z) * 2.6 + seed * 20.0;
  float churn = fbm(flow + fbm(flow + uTime * 0.16) * 2.2 - uTime * 0.05);
  float veins = pow(1.0 - abs(churn * 2.0 - 1.0), 5.0);
  vec3 hot = mix(vec3(1.0, 0.97, 0.92), vec3(1.0, 0.90, 0.66), core);
  vec3 deep = vTint * 0.16 + vec3(0.012, 0.018, 0.05);
  vec3 inside = deep + vTint * (0.16 * lit + 0.30 * churn) + mix(vTint, hot, 0.55) * veins * (0.75 + heat * 1.2);
  float nucleus = exp(-dot(vUv - vec2(-0.08, 0.06), vUv - vec2(-0.08, 0.06)) * 7.0);
  inside += hot * nucleus * (0.55 + heat * 0.9);
  inside += mix(vTint, hot, 0.3) * rim * (1.0 + heat);
  inside += vec3(1.0) * pow(lit, 26.0) * 0.5;

  // Dendrites: thin filaments that branch and fade with distance.
  float out_ = max(0.0, r - edge);
  float bend = (noise(vec2(r * 1.6, seed * 50.0) + a) - 0.5) * 0.5 + sin(uTime * 0.2 + seed * 30.0 + r) * 0.05;
  float arms = 0.0;
  for (int k = 0; k < 2; k++) {
    float count = k == 0 ? 7.0 : 13.0;
    float s = fract((a + bend * (1.0 + float(k))) / 6.2831853 * count + seed * 9.0);
    float id = floor((a + bend * (1.0 + float(k))) / 6.2831853 * count + seed * 9.0);
    float reach = 0.8 + 1.9 * hash(vec2(mod(id, count), seed * 77.0 + float(k)));
    float wide = abs(s - 0.5) / count * 6.2831853 * r;
    arms += smoothstep(0.075 + px, 0.0, wide * (1.0 + out_ * 0.8)) * smoothstep(reach, 0.0, out_) * (k == 0 ? 0.6 : 0.3);
  }
  arms *= step(0.5, 1.0 - core);

  float glow = exp(-out_ * 1.5) * 0.36 + exp(-out_ * 4.5) * 0.45;
  vec3 halo = vTint * glow * (0.55 + heat * 0.95) + mix(vTint, vec3(1.0), 0.35) * arms * (0.5 + heat * 0.7);

  if (core > 0.5) {
    // Rings of charge tilted around the centre, like a gyroscope.
    for (int k = 0; k < 3; k++) {
      float turn = uTime * (0.10 + 0.05 * float(k)) * (k == 1 ? -1.0 : 1.0) + float(k) * 1.05;
      mat2 m = mat2(cos(turn), -sin(turn), sin(turn), cos(turn));
      vec2 q = m * vUv;
      q.y /= 0.30 + 0.12 * sin(uTime * 0.13 + float(k) * 2.0);
      float d = abs(length(q) - (1.75 + 0.32 * float(k)));
      float front = q.y < 0.0 ? 1.0 : 1.0 - body;
      float run = pow(0.5 + 0.5 * cos(atan(q.y, q.x) - uTime * (0.9 + 0.3 * float(k))), 10.0);
      float lineRing = exp(-d * d * 900.0) * 0.30 + exp(-d * d * 260.0) * run;
      vec3 rc = mix(vTint, hot, 0.4 + 0.6 * run) * lineRing * front;
      inside += rc;
      halo += rc;
    }
  }
  halo *= smoothstep(5.0, 3.2, r);
  float veil = min(1.0, max(halo.r, max(halo.g, halo.b)));
  outColor = vec4(inside * body + halo * (1.0 - body), body + veil * (1.0 - body));
}`;
