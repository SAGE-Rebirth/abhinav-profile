export const VERTEX = `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

/**
 * Light paths around a non-rotating black hole, one ray per pixel. Lengths are in units of the
 * event horizon's radius. The thin disc is crossed several times by bent rays, which is what
 * draws the arch over the shadow and the bright ring at its edge.
 */
export const FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 uSize;
uniform vec2 uCentre;    // where the hole sits, in half-heights from the middle
uniform float uTime;
uniform float uDistance;
uniform float uTilt;     // camera height above the disc, radians
uniform float uRoll;
uniform float uZoom;
uniform float uReveal;   // 0 to 1: opens the shadow onto what is behind the canvas
uniform vec3 uSky;
uniform int uSteps;
uniform sampler2D uNoise;
out vec4 outColor;

const float INNER = 2.7;
const float OUTER = 9.5;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

vec3 stars(vec3 d) {
  vec2 uv = vec2(atan(d.z, d.x), asin(clamp(d.y, -1.0, 1.0))) * 22.0;
  vec2 cell = floor(uv);
  vec2 at = fract(uv) - 0.5;
  float r = hash(cell);
  if (r < 0.86) return vec3(0.0);
  vec2 off = (vec2(hash(cell + 7.1), hash(cell + 3.7)) - 0.5) * 0.7;
  float s = smoothstep(0.075, 0.0, length(at - off)) * (r - 0.86) * 6.0;
  return mix(vec3(0.75, 0.85, 1.0), vec3(1.0, 0.86, 0.7), hash(cell + 1.3)) * s * s;
}

// Gas streaks, sheared by orbital speed. Two copies fade in and out of phase so the
// shear never winds up into noise, however long the page stays open.
float gas(float r, float a) {
  float speed = 2.6 / pow(r, 1.5);
  float sum = 0.0;
  for (int i = 0; i < 2; i++) {
    float phase = fract(uTime / 46.0 + float(i) * 0.5);
    float turn = a / 6.2831853 - speed * (phase - 0.5) * 46.0 / 6.2831853;
    float n = texture(uNoise, vec2(turn * 2.0, r * 0.21 + float(i) * 0.37)).r * 0.6
            + texture(uNoise, vec2(turn * 5.0, r * 0.83 + float(i) * 0.11)).r * 0.4;
    sum += n * (1.0 - abs(phase * 2.0 - 1.0));
  }
  return sum;
}

vec4 disc(vec3 p, vec3 dir) {
  float r = length(p.xz);
  if (r < INNER || r > OUTER) return vec4(0.0);
  float a = atan(p.z, p.x);
  float n = gas(r, a);
  float edge = smoothstep(INNER, INNER + 0.35, r) * smoothstep(OUTER, OUTER - 5.0, r);
  float density = edge * smoothstep(0.18, 0.74, n + 0.34 * (1.0 - (r - INNER) / (OUTER - INNER)));
  // Gas moving towards the camera is brighter and whiter, gas moving away is dimmer and redder.
  vec3 orbit = normalize(vec3(-p.z, 0.0, p.x));
  float beta = sqrt(0.5 / (r - 1.0));
  float shift = sqrt(1.0 - beta * beta) / (1.0 + beta * dot(orbit, dir)) * sqrt(1.0 - 1.0 / r);
  float heat = pow(INNER / r, 0.75) * shift;
  vec3 tint = mix(vec3(0.78, 0.25, 0.08), vec3(1.0, 0.60, 0.29), smoothstep(0.20, 0.50, heat));
  tint = mix(tint, vec3(1.0, 0.88, 0.72), smoothstep(0.48, 0.95, heat));
  float glow = 2.1 * pow(heat, 2.0) * (0.45 + 0.95 * n);
  return vec4(tint * glow * density, clamp(density * 0.88, 0.0, 1.0));
}

void main() {
  vec2 uv = (gl_FragCoord.xy * 2.0 - uSize) / uSize.y - uCentre;
  float cr = cos(uRoll), sr = sin(uRoll);
  uv = mat2(cr, -sr, sr, cr) * uv;

  vec3 eye = uDistance * vec3(0.0, sin(uTilt), -cos(uTilt));
  vec3 fwd = -normalize(eye);
  vec3 right = vec3(1.0, 0.0, 0.0);
  vec3 up = cross(fwd, right);
  vec3 dir = normalize(fwd * uZoom + right * uv.x + up * uv.y);

  vec3 p = eye, v = dir;
  vec3 hv = cross(p, v);
  float h2 = dot(hv, hv);
  vec3 light = vec3(0.0);
  float through = 1.0;
  int crossings = 0;

  for (int i = 0; i < uSteps; i++) {
    float r = length(p);
    if (r < 1.02) break;
    if (r > uDistance + 1.0 && dot(p, v) > 0.0) break;
    float dt = clamp(0.16 * (r - 0.75), 0.03, 1.6);
    // Leapfrog: stable enough that the ring stays thin at these step sizes.
    vec3 acc = -1.5 * h2 * p / (r * r * r * r * r);
    vec3 half_ = v + acc * dt * 0.5;
    vec3 q = p + half_ * dt;
    float rq = length(q);
    v = half_ - 0.75 * h2 * q / (rq * rq * rq * rq * rq) * dt;
    // Third and later images are thinner than a pixel; the ring below stands in for them.
    if (p.y * q.y < 0.0 && ++crossings < 3) {
      vec3 hit = mix(p, q, p.y / (p.y - q.y));
      vec4 d = disc(hit, normalize(v));
      light += through * d.rgb;
      through *= 1.0 - d.a;
      if (through < 0.02) break;
    }
    p = q;
  }

  // Whether a ray falls in depends only on its impact parameter, so the boundary can be
  // drawn exactly and smoothly instead of from where the stepping happened to stop.
  float b = sqrt(h2 / max(1e-4, 1.0 - h2 / (uDistance * uDistance * uDistance)));
  float px = max(fwidth(b), 1e-4);
  float outside = smoothstep(-px, px, b - 2.598);
  float ring = outside * exp(-max(b - 2.598, 0.0) / max(0.03, px * 1.2));
  light += through * ring * vec3(1.0, 0.72, 0.46) * (1.1 - 0.5 * clamp(uv.x * uDistance / (2.6 * uZoom), -1.0, 1.0));

  vec3 behind = (uSky + stars(normalize(v)) * 0.8) * outside;
  vec3 lit = 1.0 - exp(-light * 1.25);
  vec3 color = behind * through + lit;
  color += (hash(gl_FragCoord.xy + fract(uTime)) - 0.5) / 255.0;

  // Falling in: the shadow itself becomes the opening.
  float d = length((gl_FragCoord.xy * 2.0 - uSize) / uSize.y);
  float reach = uReveal * (length(uSize / uSize.y) + 0.5);
  float alpha = uReveal <= 0.0 ? 1.0 : smoothstep(reach - 0.45, reach, d);
  outColor = vec4(color * alpha, alpha);
}`;
