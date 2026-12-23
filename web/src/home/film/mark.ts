/**
 * The mark as a solid, in metres-like world units: the logo's 576-unit box
 * divided by 100 and centred. x runs right, z runs towards the viewer, y is up.
 */
import type { Vec3 } from "./scene";
import { clamp, pacer } from "./math";

/** The logo's line, from the outlined node (a push arrives) to the filled one (it is posted). */
const ROUTE = [
  [179, 486.5],
  [516.5, 486.5],
  [516.5, 280],
  [75.5, 280],
  [75.5, 73.5],
  [429, 73.5],
].map(([x, y]) => [(x - 288) / 100, (y - 288) / 100] as const);
const LEN = ROUTE.slice(1).map((b, i) => Math.hypot(b[0] - ROUTE[i][0], b[1] - ROUTE[i][1]));
export const LENGTH = LEN.reduce((a, b) => a + b, 0);

/** Point on the route after travelling s units. */
export function along(s: number, y = 0): Vec3 {
  let rest = clamp(s, 0, LENGTH);
  for (let i = 0; i < LEN.length; i++) {
    if (rest <= LEN[i] || i === LEN.length - 1) {
      const t = rest / LEN[i];
      const [ax, az] = ROUTE[i];
      const [bx, bz] = ROUTE[i + 1];
      return [ax + (bx - ax) * t, y, az + (bz - az) * t];
    }
    rest -= LEN[i];
  }
  return [0, y, 0];
}

/** The same point averaged over a short stretch, so a camera rounds the corners. */
export function alongSoft(s: number, y = 0, reach = 0.9): Vec3 {
  const out: Vec3 = [0, 0, 0];
  const n = 9;
  for (let i = 0; i < n; i++) {
    const q = along(s + (i / (n - 1) - 0.5) * 2 * reach, y);
    out[0] += q[0] / n;
    out[1] += q[1] / n;
    out[2] += q[2] / n;
  }
  return out;
}

/** Half the width of the square the field covers, and its size in pixels. */
const REACH = 3.3;
const FIELD = 512;

/**
 * The plan of the mark as distances: to the route, the hollow node and the
 * filled node. Read from a picture, the shape costs one look-up per step. Spelled
 * out in the shader it took browsers seconds to build.
 */
export async function markField(): Promise<{ size: number; data: Float32Array }> {
  const box = (x: number, y: number, cx: number, cy: number, hx: number, hy: number) => {
    const qx = Math.abs(x - cx) - hx;
    const qy = Math.abs(y - cy) - hy;
    const inside = Math.min(Math.max(qx, qy), 0);
    return inside < 0 ? inside : qx <= 0 ? qy : qy <= 0 ? qx : Math.sqrt(qx * qx + qy * qy);
  };
  const data = new Float32Array(FIELD * FIELD * 4);
  const breathe = pacer();
  for (let j = 0, k = 0; j < FIELD; j++) {
    if (j % 16 === 0) await breathe();
    const y = ((j + 0.5) / FIELD - 0.5) * 2 * REACH;
    for (let i = 0; i < FIELD; i++, k += 4) {
      const x = ((i + 0.5) / FIELD - 0.5) * 2 * REACH;
      data[k] = Math.min(
        box(x, y, 0.71, 1.985, 1.8, 0.225),
        box(x, y, 2.285, 0.9525, 0.225, 1.2575),
        box(x, y, 0.08, -0.08, 2.43, 0.225),
        box(x, y, -2.125, -1.1125, 0.225, 1.2575),
        box(x, y, -0.47, -2.145, 1.88, 0.225),
      );
      data[k + 1] = Math.max(box(x, y, -1.985, 1.985, 0.895, 0.895), -box(x, y, -1.985, 1.985, 0.445, 0.445));
      data[k + 2] = box(x, y, 2.145, -2.145, 0.735, 0.735);
    }
  }
  return { size: FIELD, data };
}

/** GLSL for the solid, to follow the version and precision lines: distance, position along the route, box bounds and helpers. */
export const MARK_GLSL = `uniform vec2 uRes, uShift, uJit;
uniform vec3 uRo, uF, uR, uU;
uniform float uFoc, uSample, uProg, uFill, uH, uTime;
out vec4 outColor;

const float LEN = 15.45;
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + 1.), f.x), f.y);
}
uniform sampler2D uMark;
// Distances to the route, the hollow node and the filled node. A fixed level, because these are read inside loops.
vec3 plan(vec2 p){ vec2 c = clamp(p, -3.29, 3.29); return textureLod(uMark, c / 6.6 + .5, 0.).xyz + length(p - c); }

// x: distance to the centre line, y: travel along it.
vec2 seg(vec2 p, vec2 a, vec2 b, float s0, vec2 best){
  vec2 d = b - a; float l = length(d); float t = clamp(dot(p - a, d) / (l * l), 0., 1.);
  float r = length(p - a - d * t);
  return r < best.x ? vec2(r, s0 + t * l) : best;
}
vec2 travel(vec2 p){
  vec2 b = vec2(1e3, 0.);
  b = seg(p, vec2(-1.09, 1.985), vec2(2.285, 1.985), 0., b);
  b = seg(p, vec2(2.285, 1.985), vec2(2.285, -.08), 3.375, b);
  b = seg(p, vec2(2.285, -.08), vec2(-2.125, -.08), 5.44, b);
  b = seg(p, vec2(-2.125, -.08), vec2(-2.125, -2.145), 9.85, b);
  return seg(p, vec2(-2.125, -2.145), vec2(1.41, -2.145), 11.915, b);
}
float slab(float d, float y, float h, float r){
  vec2 w = vec2(d, abs(y - h * .5) - h * .5) + r;
  return min(max(w.x, w.y), 0.) + length(max(w, 0.)) - r;
}
vec2 boxHit(vec3 ro, vec3 rd, vec3 c, vec3 h){
  vec3 m = 1. / rd, n = m * (ro - c), k = abs(m) * h, a = -n - k, b = -n + k;
  float tn = max(max(a.x, a.y), a.z), tf = min(min(b.x, b.y), b.z);
  return tn > tf || tf < 0. ? vec2(-1.) : vec2(max(tn, 0.), tf);
}
vec3 ray(){
  vec2 uv = (2. * (gl_FragCoord.xy - .5 + uJit) - uRes) / uRes.y - uShift;
  return normalize(uF * uFoc + uR * uv.x + uU * uv.y);
}
vec3 aces(vec3 x){ return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
vec3 srgb(vec3 c){ return mix(12.92 * c, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c)); }
vec3 lin(vec3 c){ return pow(c, vec3(2.2)); }
`;
