/**
 * The sky as a function of the time of day, and of nothing else. Sun, moon,
 * stars, colours, light and the lamp in the stone all come from the same minute
 * the clock shows, so they cannot drift apart.
 */
import type { Vec3 } from "./scene";
import { clamp, lerp, smooth, span, spline, type Key } from "./math";

export const SUNRISE = 6 * 60 + 10;
export const SUNSET = 18 * 60 + 20;
/** Degrees the sun gains per minute close to the horizon. */
const CLIMB = 0.2366;
/** Compass direction of sunrise, as the camera turn that faces it. Sunset is opposite. */
const EAST = 165;

/** Unit vector towards compass turn a and height e, both in degrees. A camera at turn a looks straight at it. */
export function towards(a: number, e: number): Vec3 {
  const ar = (a * Math.PI) / 180;
  const er = (e * Math.PI) / 180;
  return [-Math.sin(ar) * Math.cos(er), Math.sin(er), -Math.cos(ar) * Math.cos(er)];
}

export function sunHeight(min: number): number {
  if (min < SUNRISE) return -(SUNRISE - min) * CLIMB;
  if (min > SUNSET) return -(min - SUNSET) * CLIMB;
  const day = ((min - SUNRISE) / (SUNSET - SUNRISE)) * Math.PI;
  return (Math.asin(Math.sin(day) * Math.sin((55 * Math.PI) / 180)) * 180) / Math.PI;
}

/** The moon goes down in the west at about 02:33. */
export function moonHeight(min: number): number {
  const m = min > 720 ? min - 1440 : min;
  return Math.min(48, 3.7 - (m - 134) * 0.2);
}

/* Sun height, then linear colours: zenith, middle, horizon, and the warm band around the sun's bearing. */
const AIR: Key[] = [
  [-20, 0.0036, 0.0074, 0.0185, 0.0085, 0.0165, 0.037, 0.021, 0.036, 0.066, 0, 0, 0],
  [-13, 0.0042, 0.009, 0.025, 0.011, 0.022, 0.053, 0.027, 0.047, 0.085, 0.018, 0.013, 0.017],
  [-8, 0.007, 0.016, 0.045, 0.021, 0.042, 0.095, 0.056, 0.08, 0.125, 0.16, 0.075, 0.045],
  [-4, 0.018, 0.04, 0.095, 0.06, 0.1, 0.18, 0.15, 0.175, 0.225, 0.46, 0.2, 0.095],
  [-1, 0.04, 0.085, 0.175, 0.14, 0.2, 0.3, 0.31, 0.32, 0.36, 0.75, 0.35, 0.15],
  [2, 0.065, 0.135, 0.265, 0.23, 0.31, 0.43, 0.5, 0.48, 0.47, 0.8, 0.42, 0.2],
  [8, 0.09, 0.19, 0.37, 0.31, 0.43, 0.58, 0.66, 0.65, 0.62, 0.5, 0.31, 0.18],
  [20, 0.1, 0.24, 0.48, 0.35, 0.5, 0.67, 0.72, 0.76, 0.76, 0.18, 0.13, 0.08],
  [50, 0.1, 0.25, 0.52, 0.36, 0.53, 0.72, 0.74, 0.8, 0.83, 0, 0, 0],
];
/* Sun height, then the sunlight that reaches the stone. */
const SUNLIGHT: Key[] = [
  [-0.6, 0, 0, 0],
  [1, 0.7, 0.32, 0.12],
  [4, 1.5, 0.88, 0.46],
  [10, 2.3, 1.75, 1.18],
  [25, 3, 2.62, 2.1],
];

export interface Sky {
  zen: Vec3;
  mid: Vec3;
  hor: Vec3;
  warm: Vec3;
  sun: Vec3;
  moon: Vec3;
  moonOn: number;
  stars: number;
  /** The one light that casts shadows. Sun and moon never share it: it is dark when they change over. */
  key: Vec3;
  keyColour: Vec3;
  water: Vec3;
  /** The lamp in the stone switches itself off by day. */
  lamp: number;
  height: number;
}

export function skyAt(min: number): Sky {
  const h = sunHeight(min);
  const a = spline(h, AIR);
  const v3 = (i: number): Vec3 => [a[i], a[i + 1], a[i + 2]];
  const turn = EAST + (180 * (min - SUNRISE)) / (SUNSET - SUNRISE);
  const mh = moonHeight(min);
  const west = min > 720 ? min - 1440 : min;
  const moonTurn = -53 + (west - 134) * 0.2;
  const dark = 1 - smooth(span(h, -12, -4));
  const moonOn = smooth(span(mh, -0.8, 2.5)) * dark;
  const byDay = h > -4;
  const s = spline(h, SUNLIGHT) as Vec3;
  const day = smooth(span(h, -6, 14));
  return {
    zen: v3(0),
    mid: v3(3),
    hor: v3(6),
    warm: v3(9),
    sun: towards(turn, h),
    moon: towards(moonTurn, mh),
    moonOn,
    stars: 1 - smooth(span(h, -14, -5)),
    // Moonlight falls from a little higher than the disc, so the tops of the stone catch it.
    key: byDay ? towards(turn, Math.max(h, 1.5)) : towards(moonTurn, mh + 20),
    keyColour: byDay ? s : [0.36 * moonOn, 0.42 * moonOn, 0.54 * moonOn],
    water: [lerp(0.018, 0.085, day), lerp(0.03, 0.16, day), lerp(0.042, 0.19, day)],
    lamp: 1 - smooth(span(h, -3, 7)),
    height: h,
  };
}

const aces = (x: number) => clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14));

/** Relative luminance of a sky colour once it is on screen. */
export function shown(c: Vec3): number {
  return 0.2126 * aces(c[0]) + 0.7152 * aces(c[1]) + 0.0722 * aces(c[2]);
}

/** A sky colour as CSS writes it once it is on screen. */
export function css(c: Vec3, k = 1): string {
  const v = c.map((x) => {
    const l = aces(x * k);
    return Math.round(255 * (l <= 0.0031308 ? 12.92 * l : 1.055 * l ** (1 / 2.4) - 0.055));
  });
  return `rgb(${v.join(" ")})`;
}

/** The sky and the lake as a plain gradient, for the moments before the picture is ready and for browsers that cannot draw it. */
export function backdrop(s: Sky, horizon: number): string {
  const h = clamp(horizon, 0.05, 0.95) * 100;
  const deep = s.water.map((x, i) => x * s.hor[i] * 1.4 + s.zen[i] * 0.35) as Vec3;
  return `linear-gradient(${css(s.zen)}, ${css(s.mid)} ${(h * 0.6).toFixed(1)}%, ${css(s.hor)} ${h.toFixed(1)}%, ${css(s.hor, 0.8)} ${h.toFixed(1)}%, ${css(deep)})`;
}

/** The colour of the air along d. */
export function air(s: Sky, d: Vec3): Vec3 {
  const y = Math.max(Math.abs(d[1]), 0.001);
  const flat = Math.hypot(d[0], d[2]) || 1;
  const sunFlat = Math.hypot(s.sun[0], s.sun[2]) || 1;
  const facing = Math.max(0, (d[0] * s.sun[0] + d[2] * s.sun[2]) / flat / sunFlat) ** 3;
  const low = smooth(span(y, 0, 0.2));
  const high = smooth(span(y, 0.1, 0.7));
  return [0, 1, 2].map(
    (i) => lerp(lerp(s.hor[i], s.mid[i], low), s.zen[i], high) + s.warm[i] * facing * (Math.exp(-y * 9) * 0.85 + Math.exp(-y * 3.2) * 0.2),
  ) as Vec3;
}

/** Luminance on screen behind a point of the page, for a view along d: the sky, or the lake that mirrors it. */
export function behind(s: Sky, d: Vec3): number {
  const above = air(s, d);
  if (d[1] > 0) return shown(above);
  const y = Math.max(Math.abs(d[1]), 0.001);
  const mirror = clamp(0.11 + 0.95 * (1 - y) ** 3.4);
  const sunlit = Math.max(s.key[1], 0);
  return shown(
    [0, 1, 2].map((i) =>
      lerp(s.water[i] * (lerp(s.hor[i], s.zen[i], 0.6) * 0.75 + s.keyColour[i] * sunlit), above[i], mirror),
    ) as Vec3,
  );
}

/** Whether dark ink reads better than light type on this luminance (the 0.94 is the type plus its 0.05, the 0.063 the ink plus the same). */
export const wantsInk = (l: number) => (l + 0.05) / 0.063 > 0.94 / (l + 0.05);
