/**
 * A still salt lake with one thing standing in it: the mark, cast in concrete, or
 * at the end of the page the word itself. There is no haze
 * and no bloom: the lamp is a thin strip set into the stone, and everything
 * else is stone, shadow, water and the sky of the moment.
 */
import { MARK_GLSL } from "./mark";

/** The same lake twice: one program knows the mark, the other the word. Each is quicker to build than one that knows both. */
export const lake = (thing: "mark" | "word") =>
  `#version 300 es\nprecision highp float;\n#define ${thing.toUpperCase()}\n${MARK_GLSL}${BODY}`;

const BODY = `
uniform vec3 uZen, uMid, uHor, uWarm, uSun, uMoon, uKey, uKeyC, uWater, uPtr;
uniform float uStars, uMoonOn, uSunUp, uLamp, uHead, uPulse;
// uObj is 0 while nothing stands in the lake. uRise lifts the word out of the water.
uniform float uObj, uRise, uWordTop, uWordLow, uTail;
uniform vec3 uWordBox;
uniform sampler2D uWord;
uniform vec2 uHeadXZ;
const vec3 LAMP = vec3(1., .56, .24);
const float W = .03;

// A loop start the compiler cannot see through: it then keeps the loops instead of writing out every pass,
// which is most of the time a browser needs to build this.
#define ZERO int(min(uSample, 0.))
#ifdef MARK
float map(vec3 p){
  vec3 d = plan(p.xz);
  float body = slab(d.x, p.y, .5 * uH, .014);
  body = min(body, slab(d.y, p.y, .78 * uH, .016));
  return min(body, slab(d.z, p.y, .95 * uH, .016));
}
vec3 nrm(vec3 p){
  vec3 n = vec3(0.);
  for (int i = ZERO; i < 4; i++){
    vec3 e = .5773 * (2. * vec3((((i + 3) >> 1) & 1), ((i >> 1) & 1), (i & 1)) - 1.);
    n += e * map(p + .002 * e);
  }
  return normalize(n);
}
float shadow(vec3 p, vec3 l){
  vec2 b = boxHit(p, l, vec3(0., .5 * uH, 0.), vec3(2.95, .52 * uH, 2.95));
  if (b.y < 0.) return 1.;
  float t = max(.02, b.x), s = 1.;
  for (int i = ZERO; i < 32; i++){
    float d = map(p + l * t);
    s = min(s, 26. * d / t + .02);
    t += clamp(d, .02, .4);
    if (s < .02 || t > b.y) break;
  }
  return smoothstep(0., 1., s);
}
float occ(vec3 p, vec3 n){
  float o = 0., k = 1.;
  for (int i = ZERO; i < 4; i++){ float h = .03 + .17 * float(i); o += (h - map(p + n * h)) * k; k *= .65; }
  return clamp(1. - .95 * o, 0., 1.);
}

#endif

// The air, without sun, moon or stars.
vec3 air(vec3 d){
  float y = max(d.y, 0.);
  vec3 c = mix(uHor, uMid, smoothstep(0., .2, y));
  c = mix(c, uZen, smoothstep(.1, .7, y));
  float a = max(dot(normalize(d.xz + 1e-5), normalize(uSun.xz)), 0.);
  return c + uWarm * a * a * a * (exp(-y * 9.) * .85 + exp(-y * 3.2) * .2);
}
vec3 sky(vec3 d, float px){
  vec3 c = air(d);
  float up = smoothstep(-px, px, d.y);
  // Both discs are measured on the picture plane, so the lens never stretches them near its edges.
  float fwd = dot(d, uF);
  if (uSunUp > 0. && dot(uSun, uF) > .2){
    float r = length(d / fwd - uSun / dot(uSun, uF));
    c += uKeyC * uSunUp * up * (smoothstep(.0215 + px, .0215 - px, r) * 1.5 + exp(-r * 26.) * .14);
  }
  if (uMoonOn > 0. && dot(uMoon, uF) > .2){
    vec3 v = d / fwd - uMoon / dot(uMoon, uF); float r = length(v), R = .027;
    if (r < R + px){
      // A gibbous moon: a sphere lit from one side, with a few dark seas.
      vec2 q = vec2(dot(v, uR), dot(v, uU)) / R;
      vec3 n = vec3(q, sqrt(max(1. - dot(q, q), 0.)));
      float l = smoothstep(-.05, .5, dot(n, normalize(vec3(-.75, .3, .55))));
      float sea = smoothstep(.42, .72, vnoise(q * 2.1 + 4.3)) * .4 + vnoise(q * 6. + 9.) * .12;
      // The unlit part is simply sky.
      c = mix(c, vec3(.92, .9, .84) * (1. - sea), l * smoothstep(R + px, R - px, r) * uMoonOn * up);
    }
    c += vec3(.1, .13, .18) * exp(-r * 30.) * .3 * uMoonOn * up * step(R, r);
  }
  if (uStars > .01 && d.y > 0.){
    vec2 g = vec2(atan(d.x, -d.z) * 52., asin(clamp(d.y, 0., 1.)) * 52.), i = floor(g), f = fract(g) - .5;
    vec2 o = (vec2(h21(i + 3.1), h21(i + 7.7)) - .5) * .7;
    float m = h21(i + 5.), st = smoothstep(.055 + .03 * m, .0, length(f - o)) * step(.8, h21(i));
    c += vec3(.86, .9, 1.) * st * uStars * (.12 + .88 * m * m * m) * smoothstep(.01, .22, d.y);
  }
  return c;
}
#ifdef MARK
// Light carried along the strip, and the light under the pointer. Both fall off within a stride.
vec3 near(vec3 p, vec3 n, float wrap){
  float top = .5 * uH;
  vec3 v = vec3(uHeadXZ.x, top + .05, uHeadXZ.y) - p; float d2 = dot(v, v);
  vec3 c = LAMP * uHead * uLamp * (max(dot(n, v) / sqrt(d2), 0.) * (1. - wrap) + wrap) / (1. + 26. * d2) * 1.5;
  v = vec3(uPtr.x, top + .75, uPtr.y) - p; d2 = dot(v, v);
  return c + vec3(1., .82, .62) * uPtr.z * (max(dot(n, v) / sqrt(d2), 0.) * (1. - wrap) + wrap) / (1. + 2.6 * d2) * .5;
}
float lit(float s){ return smoothstep(.02, -.02, s - uProg) * step(.001, uProg); }

// fw: how much of the world one pixel covers here, face on and along the flat top. Lines thinner than that fade; they never break up.
vec3 shade(vec3 p, vec3 n, float sh, float ao, vec2 fp){
  float fw = fp.x;
  vec2 q = p.xz; vec2 tr = travel(q);
  float side = step(abs(n.y), .5), top = .5 * uH;
  vec3 parts = plan(q); float dOut = parts.z, dIn = parts.y;
  bool block = dOut < .02;
  // Cast concrete: boards on the sides, a floated top.
  float u = (abs(n.x) > abs(n.z) ? p.z : p.x) + 11.;
  float row = floor(p.y / .15);
  float board = h21(vec2(row, floor(u / 1.6 + h21(vec2(row, 3.)))));
  float seam = smoothstep(.01 + fw, .0, abs(fract(p.y / .15 + .5) - .5) * .15) * min(1., .012 / fw);
  float grain = vnoise(vec2(u * 3., p.y * 60.)) * side + vnoise(q * 14.) * (1. - side);
  vec3 alb = vec3(.56, .55, .53) * (.9 + .1 * grain + .1 * (board - .5) * side - .16 * seam * side);
  // The lake has left a tide mark.
  alb *= mix(.66, 1., smoothstep(.03, .13, p.y + .03 * vnoise(vec2(u * 2., 1.))));
  if (block) alb = mix(alb, vec3(.66, .078, .028) * (.92 + .1 * grain - .1 * seam * side), .96);

  vec3 east = normalize(vec3(uSun.x, .0, uSun.z));
  vec3 amb = mix(uHor * .8 + uWater, uZen + uMid * .7, .5 + .5 * n.y) * mix(.95, .46, uSunUp) + uWarm * max(dot(n, east), 0.) * .3;
  vec3 c = alb * (amb * ao + uKeyC * max(dot(n, uKey), 0.) * sh);
  c += alb * near(p, n, .1) * mix(.55, 1., ao);

  // The strip itself, and the narrow band of stone it washes.
  float on = lit(tr.y) * uLamp;
  float inlay = step(.6, n.y) * step(abs(p.y - top), .03) * step(.0, dIn) * step(.0, dOut);
  float wide = mix(W, .06, uSunUp);
  float strip = smoothstep(wide + fp.y * .8, wide - fp.y * .8, tr.x) * min(1., 2. * wide / fp.y) * inlay;
  float run = exp(-pow((tr.y - uProg) * 3.4, 2.)) * uHead + exp(-pow((tr.y - uPulse) * 1.5, 2.)) * step(-.5, uPulse) * .7;
  // Set flush into the top of the stone; switched off, it is a line of dark glass.
  c *= 1. - .72 * strip;
  // Lamplight would vanish on sunlit stone, so by day the line is drawn in the mark's own red.
  c = mix(c, vec3(.8, .06, .015), strip * on * uSunUp);
  c += (1. - uSunUp) * vec3(1., .66, .36) * strip * on * (1.05 + 1.5 * run) + vec3(.5, .42, .32) * strip * on * run;
  float wash = exp(-max(tr.x - W, 0.) * 17.) * (1. - strip) * inlay * (1. - uSunUp);
  c += alb * LAMP * wash * on * (.3 + .8 * run);
  // The filled node answers with one lit joint around it.
  if (block){
    float joint = smoothstep(.011 + fw * .7, .011 - fw * .7, abs(p.y - top - .1)) * side;
    c = mix(c, c * .35, joint);
    c += vec3(1., .66, .36) * joint * uFill * uLamp * 1.1 + alb * LAMP * exp(-abs(p.y - top - .1) * 30.) * side * uFill * uLamp * .12;
  }
  return c;
}
float march(vec3 ro, vec3 rd, float tmax, int n){
  vec2 b = boxHit(ro, rd, vec3(0., .5 * uH, 0.), vec3(2.93, .52 * uH, 2.93));
  if (b.y < 0.) return -1.;
  float s = b.x;
  for (int i = ZERO; i < 96; i++){
    if (i >= n) break;
    float d = map(ro + rd * s);
    if (d < .0005 * s + .0002) return s;
    s += d * .95;
    if (s > min(b.y, tmax)) return -1.;
  }
  return -1.;
}
#endif

#ifdef WORD
// ---- The word ----
const float DEEP = .17;
// How far the edges are rounded off.
const float ROUND = .013;
float wordD(vec2 p){
  vec2 uv = vec2(p.x / uWordBox.x + .5, (p.y - uRise - uWordBox.z) / uWordBox.y), c = clamp(uv, .003, .997);
  return textureLod(uWord, c, 0.).r + length((uv - c) * uWordBox.xy);
}
float mapW(vec3 p){
  vec2 w = vec2(wordD(p.xy), abs(p.z) - DEEP) + ROUND;
  return min(max(w.x, w.y), 0.) + length(max(w, 0.)) - ROUND;
}
// Worked out from the letter's outline and its depth apart. Probing the whole shape would smear the edge between front and side.
vec3 nrmW(vec3 p){
  const vec2 e = vec2(.024, 0.);
  vec2 g = vec2(wordD(p.xy + e) - wordD(p.xy - e), wordD(p.xy + e.yx) - wordD(p.xy - e.yx));
  vec2 w = vec2(wordD(p.xy), abs(p.z) - DEEP) + ROUND, k = max(w, 0.);
  k = dot(k, k) > 1e-9 ? normalize(k) : vec2(step(w.y, w.x), step(w.x, w.y));
  return normalize(vec3(g / max(length(g), 1e-5) * k.x, (p.z < 0. ? -1. : 1.) * k.y));
}
vec3 shadeW(vec3 p, float full){
  vec3 n = nrmW(p);
  float face = smoothstep(.4, .9, n.z), h = max(p.y, 0.);
  vec3 alb = vec3(.74, .72, .675) * (.975 + .02 * vnoise(p.xy * vec2(9., 7.)) - .02 * vnoise(p.xy * 40.) * full);
  vec3 east = normalize(vec3(uSun.x, .0, uSun.z));
  float ao = mix(.7, 1., smoothstep(0., .9, h)) * mix(.62, 1., face);
  vec3 amb = mix(uHor * .8 + uWater, uZen + uMid * .7, .5 + .5 * n.y) * mix(.95, .5, uSunUp) + uWarm * max(dot(n, east), 0.) * .4;
  vec3 c = alb * (amb * ao + uKeyC * max(dot(n, uKey), 0.));
  // Lamps at the waterline wash up the front and the undersides, strongest at the foot.
  c += alb * vec3(1., .74, .48) * uLamp * (exp(-h * .62) * .95 + .045) * max(mix(.14, 1., face), smoothstep(.0, -.8, n.y) * .8);
  vec3 v = vec3(uPtr.xy, 1.25) - p; float d2 = dot(v, v);
  c += alb * vec3(1., .86, .7) * uPtr.z * max(dot(n, v) / sqrt(d2), 0.) / (1. + 1.5 * d2) * 1.7;
  return c * mix(.55, 1., smoothstep(.0, .05, h));
}
float marchW(vec3 ro, vec3 rd, float tmax){
  float top = uWordTop + uRise;
  if (top < .01) return -1.;
  float foot = max(uRise - uWordLow, 0.);
  vec2 b = boxHit(ro, rd, vec3(0., .5 * (top + foot), 0.), vec3(.5 * uWordBox.x, .5 * (top - foot) + .02, DEEP + .02));
  if (b.y < 0.) return -1.;
  float s = b.x;
  for (int i = ZERO; i < 72; i++){
    float d = mapW(ro + rd * s);
    if (d < .0006 * s + .0003) return s;
    s += d * .9;
    if (s > min(b.y, tmax)) return -1.;
  }
  return -1.;
}
#define hit(ro, rd, tmax, n) (uObj > .5 ? marchW(ro, rd, tmax) : -1.)
#else
#define hit(ro, rd, tmax, n) (uObj > .5 ? march(ro, rd, tmax, n) : -1.)
#endif

// A low sun or moon on rippled water draws a column towards the viewer, widest across the ripples' slope.
vec3 glade(vec3 r, vec3 l, vec3 c, float rough, float chop){
  float da = atan(r.x * l.z - r.z * l.x, dot(r.xz, l.xz)), de = asin(clamp(r.y, -1., 1.)) - asin(clamp(l.y, -1., 1.));
  float w = .016 + rough * .3 + max(de, 0.) * .22;
  return c * exp(-da * da / (w * w) - de * de / (rough * rough * 26. + .0009)) * chop;
}
// Slope of the water: a few long swells, bent so they never line up. Seen this low, a steeper or finer
// ripple tears what the lake mirrors into slabs, which jump about with every move of the camera.
vec2 ripple(vec2 p){
  p += .9 * vec2(vnoise(p * .45 + uTime * .03), vnoise(p * .45 + 7.3 - uTime * .025));
  vec2 g = vec2(.10, .995) * cos(dot(p, vec2(.10, .995)) * 1.7 + uTime * .55) * .25;
  g += vec2(-.42, .907) * cos(dot(p, vec2(-.42, .907)) * 2.9 + uTime * .8 + 1.3) * .12;
  g += vec2(.55, .835) * cos(dot(p, vec2(.55, .835)) * 4.7 - uTime * 1.05 + 4.1) * .045;
  return g + vec2(.93, .37) * cos(dot(p, vec2(.93, .37)) * 3.7 + uTime * .7 + 2.2) * .13;
}
// Where the crests catch the light, 0 to 1. deep: how much of the lake, front to back, one pixel covers here.
// The crests come in sizes, each twice as fine as the last, and every place shows the two that are a few pixels
// thick there. Finer ones crawl like static as soon as anything moves. All of them drift one way.
float crests(vec2 p, float size){
  float f = exp2(size);
  return vnoise(vec2(p.x * 3.0 * sqrt(f) + uTime * .05, (p.y + uTime * .045) * f) + size * 17.3);
}
float glint(vec2 p, float deep){
  float size = min(log2(.095 / deep), 2.3), whole = floor(size), k = smoothstep(0., 1., size - whole);
  // Blending two patterns evens them out; the last factor gives the contrast back.
  float n = mix(crests(p, whole), crests(p, whole + 1.), k) - .5;
  return smoothstep(-.17, .23, n / sqrt(1. - 2. * k * (1. - k)));
}
void main(){
  vec3 rd = ray(), ro = uRo;
  float px = 1.2 / (uRes.y * uFoc);
  float tg = rd.y < -.0005 ? -ro.y / rd.y : 1e5;
  float t = hit(ro, rd, tg, 96);
  vec3 c = vec3(0.), bed = vec3(0.), rc = vec3(0.), at = vec3(0.), lake = vec3(0.);
  float dist = 6e4, seen = 0., mirror = 0., full = 1., far = 0.; vec2 fp = vec2(px);
  bool solid = t > 0., water = !solid && tg < 9e4;
  if (solid){ dist = t; at = ro + rd * t; fp = t * px * vec2(1., 1. / max(-rd.y, .1)); }
  else if (water){
    dist = min(tg, 6e4);
    vec3 p = ro + rd * tg;
    // Ripples flatten with distance, where one pixel covers many of them.
    far = exp(-tg * .045);
    vec2 g = ripple(p.xz);
#ifdef WORD
    if (uRise > 0.){
      // Rings spread from the one place where the word touches the lake.
      vec2 v = p.xz - vec2(uTail, 0.); float r = length(v) + .001;
      g += v / r * sin(r * 5. - uTime * 1.5) * exp(-r * .7) * smoothstep(0., .5, uRise) * .3;
    }
#endif
    vec3 n = normalize(vec3(g.x * .03 * far, 1., g.y * .03 * far));
    vec3 r = reflect(rd, n); r.y = abs(r.y) + .001; r = normalize(r);
    float fr = .05 + .95 * pow(1. - max(dot(-rd, n), 0.), 3.4);
    mirror = clamp(fr + .06, 0., 1.);
    float tr = hit(p + n * .004, r, 60., 56);
    if (tr > 0.){
      // A mirrored thing seems to stand as far behind the water as it is in front of it, and moves on screen like that.
      seen = tg + tr;
      solid = true; full = 0.; at = p + r * tr; fp = vec2((tg + tr) * px);
#ifdef WORD
      // The mirrored word fades as it comes closer, which leaves dark water for the page's last links.
      mirror *= exp(-2.6 * r.y * tr);
#endif
    } else {
      rc = air(r);
      float chop = .35 + .65 * glint(p.xz, tg * tg / (ro.y * uFoc * 900.));
      if (uMoonOn > 0.) rc += glade(r, uMoon, vec3(.62, .64, .62) * uMoonOn, .035, chop);
      if (uSunUp > 0.) rc += glade(r, uSun, uKeyC * uSunUp * .8, .04, mix(chop, 1., .3));
    }
    lake = p;
  } else c = sky(rd, px);
  // Shadow and shade are worked out once per pixel, for the stone or the water it shows first, and the stone is
  // lit once, seen directly or mirrored. Writing any of these twice would double the time a browser needs to build this.
  float sh = 1., ao = 1.;
#ifdef MARK
  vec3 n = solid ? nrm(at) : vec3(0., 1., 0.);
  if (uObj > .5 && (solid || water)){
    vec3 from = water ? lake + vec3(0., .008, 0.) : at + n * .015, up = water ? vec3(0., 1., 0.) : n;
    sh = shadow(from, uKey);
    ao = occ(water ? lake : at, up);
  }
  if (solid) rc = shade(at, n, water ? 1. : sh, water ? .75 : ao, fp);
#else
  if (water && uObj > .5 && uWordTop + uRise > .05) ao = 1. - .5 * exp(-max(mapW(vec3(lake.x, .05, lake.z)), 0.) * 5.);
  if (solid) rc = shadeW(at, full);
#endif
  if (water){
    bed = uWater * (mix(uHor, uZen, .6) * .75 * ao + uKeyC * max(uKey.y, 0.) * mix(.1, 1., sh));
#ifdef MARK
    bed += uWater * near(lake, vec3(0., 1., 0.), .35);
#endif
  }
  if (water) c = mix(bed, rc, mirror);
  else if (solid) c = rc;
  // Distance fades into the horizon colour. Water stays a shade under it, so the horizon reads as a line.
  if (dist < 5.9e4){
    vec3 h = air(normalize(vec3(rd.x, .004, rd.z)));
    c = mix(c, h * (water ? .8 : 1.), 1. - exp(-max(dist - 14., 0.) * .009));
  }
  outColor = vec4(srgb(aces(c)), seen > 0. ? seen : dist);
}`;
