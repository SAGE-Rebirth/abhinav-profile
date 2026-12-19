export const VERTEX = `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

/**
 * Light paths around a non-rotating black hole, one ray per pixel. Lengths are in units of the
 * event horizon's radius. The disc is drawn as hundreds of thin rings of hot gas. Bent light
 * lifts its far side into the arch over the shadow, so every ring becomes one of the fine lines
 * that wrap the hole.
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
uniform float uFloor;    // height of the horizon line, in half-heights from the middle
uniform float uDive;
uniform int uSteps;
uniform sampler2D uNoise;
out vec4 outColor;

const float INNER = 2.75;
const float OUTER = 14.5;
const float TAU = 6.2831853;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

vec3 stars(vec3 d, float scale) {
  vec2 uv = vec2(atan(d.z, d.x), asin(clamp(d.y, -1.0, 1.0))) * scale;
  vec2 cell = floor(uv);
  float r = hash(cell);
  if (r < 0.72) return vec3(0.0);
  vec2 off = (vec2(hash(cell + 7.1), hash(cell + 3.7)) - 0.5) * 0.7;
  float s = smoothstep(0.07, 0.0, length(fract(uv) - 0.5 - off)) * (r - 0.72) * 3.2;
  s *= 0.7 + 0.3 * sin(uTime * (0.6 + 2.0 * hash(cell + 9.0)) + r * 90.0);
  return mix(vec3(0.70, 0.82, 1.0), vec3(1.0, 0.90, 0.78), step(0.8, hash(cell + 1.3))) * s;
}

// Four-pointed stars that slowly brighten and fade.
vec3 sparkles(vec2 uv) {
  vec2 grid = uv * 2.3;
  vec2 cell = floor(grid);
  float r = hash(cell + 31.0);
  if (r < 0.80) return vec3(0.0);
  vec2 p = fract(grid) - 0.5 - (vec2(hash(cell + 2.0), hash(cell + 5.0)) - 0.5) * 0.6;
  float size = 0.028 + 0.03 * hash(cell + 11.0);
  vec2 q = abs(p) / size;
  float shape = smoothstep(1.0, 0.0, pow(q.x, 0.55) + pow(q.y, 0.55));
  float beat = 0.5 + 0.5 * sin(uTime * (0.7 + r) + r * 400.0);
  return vec3(0.82, 0.89, 1.0) * shape * (0.15 + beat * beat);
}

// Hot in the middle, ember at the rim.
vec3 fire(float x) {
  vec3 c = mix(vec3(1.0, 0.93, 0.70), vec3(1.0, 0.73, 0.33), smoothstep(0.0, 0.20, x));
  c = mix(c, vec3(1.0, 0.47, 0.15), smoothstep(0.16, 0.50, x));
  return mix(c, vec3(0.80, 0.21, 0.10), smoothstep(0.48, 1.0, x));
}

// p is where the ray meets the disc, pixel is how wide one pixel is at that distance.
vec4 disc(vec3 p, vec3 dir, float pixel) {
  float r = length(p.xz);
  if (r < INNER || r > OUTER) return vec4(0.0);
  float a = atan(p.z, p.x);
  float x = (r - INNER) / (OUTER - INNER);
  vec2 out_ = p.xz / r;

  // Rings are evenly spaced in log(r). Their spacing on screen depends on the viewing angle.
  float rings = 30.0;
  float u = log(r / INNER) * rings;
  float spread = pixel * (1.0 + abs(dot(out_, dir.xz)) / max(0.012, abs(dir.y))) * rings / r;
  float lines = 0.0;
  float dashes = 0.0;
  for (int k = 0; k < 3; k++) {
    float dense = k == 0 ? 1.0 : k == 1 ? 2.7 : 8.3;
    float v = u * dense;
    float w = spread * dense;
    float id = floor(v) + float(k) * 97.0;
    float h = hash(vec2(id, 3.0));
    // Every ring turns as a whole, inner ones faster, as in a real disc.
    float turn = a / TAU - uTime * (0.42 / pow(r, 1.15)) * (0.85 + 0.3 * h) / 1.6;
    float n = texture(uNoise, vec2(turn * 2.0 + h, h)).r;
    float d = abs(fract(v) - 0.5);
    float half_ = mix(0.10, 0.21, h);
    float line = 1.0 - smoothstep(half_ - 0.04, half_ + 0.04 + w, d);
    line = mix(line, half_ * 2.0, smoothstep(0.55, 1.5, w));
    lines += line * (0.30 + 0.95 * h * n * 1.5) * (k == 0 ? 1.0 - 0.6 * uDive : k == 1 ? 0.42 : 0.5 * uDive);
    if (k == 0 && h > 0.54) {
      // Knots of light racing along some of the rings.
      float count = 2.0 + floor(hash(vec2(id, 8.0)) * 3.0);
      float s = fract(turn * count * 1.0 + h * 7.0);
      float run = smoothstep(0.0, 0.10, s) * smoothstep(0.17, 0.155, s);
      dashes += run * line * smoothstep(1.2, 0.4, w);
    }
  }
  float gas = texture(uNoise, vec2(a / TAU * 3.0 - uTime * 0.012, r * 0.16)).r;
  float edge = smoothstep(0.0, 0.035, x) * pow(1.0 - x, 1.35);

  // The side turning towards the camera is brighter, held back so both arms stay visible.
  vec3 orbit = vec3(-out_.y, 0.0, out_.x);
  float beta = sqrt(0.5 / (r - 1.0));
  float shift = sqrt(1.0 - beta * beta) / (1.0 + beta * dot(orbit, dir)) * sqrt(1.0 - 1.0 / r);
  float boost = mix(1.0, shift * shift * 1.5, 0.5);

  vec3 tint = fire(clamp(x * 1.15 - (boost - 1.0) * 0.08, 0.0, 1.0));
  vec3 light = tint * (lines * 1.25 + 0.20 + 0.34 * gas) * (1.0 - 0.45 * uDive) * edge * boost * mix(1.5, 0.95, x);
  light += vec3(1.0, 0.95, 0.80) * dashes * 2.2 * edge;
  float cover = edge * clamp(0.30 + lines * 0.55 + gas * 0.2, 0.0, 0.92);
  return vec4(light, cover);
}

void main() {
  float aspect = uSize.x / uSize.y;
  vec2 screen = (gl_FragCoord.xy * 2.0 - uSize) / uSize.y;
  float px1 = 2.0 / uSize.y;
  vec2 uv = screen - uCentre;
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
  // Whether a ray falls in depends only on its impact parameter, so the boundary can be
  // drawn exactly and smoothly instead of from where the stepping happened to stop.
  float b = sqrt(h2 / max(1e-4, 1.0 - h2 / (uDistance * uDistance * uDistance)));
  float px = max(fwidth(b), 1e-4);
  float pixel = 2.0 / (uSize.y * uZoom);

  vec3 light = vec3(0.0);
  float through = 1.0;
  if (b < OUTER + 1.0) {
    // Space is nearly flat far out, so the trip to the edge of the disc takes one step.
    float start = OUTER + 3.0;
    float flown = 0.0;
    if (uDistance > start) {
      float m = dot(p, v);
      flown = -m - sqrt(max(0.0, m * m - uDistance * uDistance + start * start));
      p += v * flown;
    }
    int crossings = 0;
    for (int i = 0; i < uSteps; i++) {
      float r = length(p);
      if (r < 1.02) break;
      if (r > max(start, uDistance) + 1.0 && dot(p, v) > 0.0) break;
      float dt = clamp(0.16 * (r - 0.75), 0.03, 1.7);
      // Leapfrog: stable enough that the ring stays thin at these step sizes.
      vec3 acc = -1.5 * h2 * p / (r * r * r * r * r);
      vec3 mid = v + acc * dt * 0.5;
      vec3 q = p + mid * dt;
      float rq = length(q);
      v = mid - 0.75 * h2 * q / (rq * rq * rq * rq * rq) * dt;
      flown += dt;
      // Third and later images are thinner than a pixel; the ring below stands in for them.
      if (p.y * q.y < 0.0 && ++crossings < 3) {
        vec3 hit = mix(p, q, p.y / (p.y - q.y));
        vec4 d = disc(hit, normalize(v), pixel * flown);
        light += through * d.rgb;
        through *= 1.0 - d.a;
        if (through < 0.02) break;
      }
      p = q;
    }
  }

  float outside = smoothstep(-px, px, b - 2.598);
  float away = max(b - 2.598, 0.0);
  float ring = outside * exp(-away / max(0.035, px * 1.3));
  light += through * ring * vec3(1.0, 0.90, 0.66) * 1.7;

  // Light that circled the hole before escaping, as fine lines hugging the shadow.
  float hug = away * 9.0;
  float thin = 1.0 - smoothstep(0.10, 0.20 + px * 9.0, abs(fract(hug - uTime * 0.05) - 0.5));
  float halo = outside * exp(-away * 0.85) * smoothstep(0.0, 0.12, away);
  light += (1.0 - uDive) * through * halo * (0.05 + 0.42 * mix(thin, 0.3, smoothstep(0.08, 0.2, px))) * fire(0.12 + away * 0.16);
  light += through * outside * vec3(1.0, 0.42, 0.14) * 0.10 * exp(-away * 0.30);

  // Space, darkest at the top and blue where it meets the horizon.
  float height = screen.y - uFloor;
  float low = exp(-max(height, 0.0) * 2.3);
  vec3 sky = mix(vec3(0.012, 0.018, 0.062), vec3(0.085, 0.135, 0.345), low);
  sky += vec3(0.08, 0.05, 0.22) * exp(-dot(uv, uv) * 0.55) * 0.45;
  vec3 far = normalize(v);
  sky += (stars(far, 74.0) + stars(far.zxy, 46.0)) * 0.9;
  sky += sparkles(screen + 3.0) * (1.0 - uDive);

  // Debris in wide orbits: faint dashes turning around the hole.
  float rho = length(uv);
  float orbitId = floor(rho * 26.0);
  float oh = hash(vec2(orbitId, 71.0));
  if (oh > 0.45 && rho > 0.42 && rho < 1.15) {
    float od = abs(fract(rho * 26.0) - 0.5) / 26.0;
    float os = fract(atan(uv.y, uv.x) / TAU * (2.0 + floor(oh * 5.0)) - uTime * (0.012 + 0.018 * oh) + oh * 13.0);
    float arc = smoothstep(0.0, 0.03, os) * smoothstep(0.05 + 0.1 * oh, 0.03 + 0.1 * oh, os);
    sky += vec3(0.72, 0.82, 1.0) * arc * (1.0 - smoothstep(px1 * 0.5, px1 * 1.6, od)) * 0.5
      * smoothstep(1.15, 0.7, rho) * (1.0 - uDive);
  }

  if (height < 0.0) {
    // A grid of light running to the horizon, sliding towards the visitor.
    float depth = 0.16 / (-height + 0.004);
    vec2 g = vec2((screen.x - uCentre.x * 0.35) * depth * 2.6, depth * 2.2 + uTime * 0.16);
    vec2 w = vec2(depth * 2.6 * px1, depth * depth * 2.2 / 0.16 * px1);
    vec2 l = 1.0 - smoothstep(vec2(0.012), vec2(0.018) + w * 1.3, abs(fract(g) - 0.5));
    l = mix(l, vec2(0.10), smoothstep(vec2(0.30), vec2(0.9), w));
    float near = smoothstep(0.0, 0.5, -height);
    sky = mix(vec3(0.045, 0.075, 0.225), vec3(0.012, 0.018, 0.062), near);
    sky += vec3(0.33, 0.47, 1.0) * max(l.x, l.y) * mix(0.75, 0.16, near);
    // The hole's light on the floor.
    float under = exp(-pow((screen.x - uCentre.x) * 1.5, 2.0)) * exp(height * 5.0);
    sky += vec3(1.0, 0.46, 0.16) * under * 0.34 * (0.45 + max(l.x, l.y));
  }
  sky += vec3(0.42, 0.58, 1.0) * exp(-abs(height) * 150.0) * 0.95;
  sky += vec3(0.20, 0.32, 0.85) * exp(-abs(height) * 13.0) * 0.36;

  vec3 lit = 1.0 - exp(-light * 1.3);
  vec3 color = sky * outside * through + lit;
  color += (hash(gl_FragCoord.xy + fract(uTime)) - 0.5) / 255.0;

  // Falling in: the shadow itself becomes the opening.
  float d = length(screen);
  float reach = uReveal * (length(vec2(aspect, 1.0)) + 0.5);
  float alpha = uReveal <= 0.0 ? 1.0 : smoothstep(reach - 0.45, reach, d);
  outColor = vec4(color * alpha, alpha);
}`;
