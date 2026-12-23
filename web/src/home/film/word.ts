/**
 * The word "Syncro" as a distance field: for every point, how far it is from
 * the edge of a letter. The scene turns it into standing letters with it, so
 * the word is set in the page's own typeface and stays sharp at any size.
 */
import type { Vec3 } from "./scene";

/** Width of the word in world units. */
export const WORD_W = 10;
const PX = 960;
const PAD = 32;

export interface Word {
  data: Float32Array;
  w: number;
  h: number;
  /** World width, world height, and height of the field's lower edge over the baseline. */
  box: Vec3;
  /** Height of the tallest letter over the baseline, and depth of the lowest one under it. */
  top: number;
  low: number;
  /** Where along the word its lowest point is: the tail of the y. */
  tail: number;
}

/** Squared distance to the nearest zero of f along one line (Felzenszwalb and Huttenlocher). */
function line(grid: Float64Array, from: number, step: number, n: number, f: Float64Array, v: Uint16Array, z: Float64Array) {
  for (let i = 0; i < n; i++) f[i] = grid[from + i * step];
  v[0] = 0;
  z[0] = -1e20;
  z[1] = 1e20;
  for (let i = 1, k = 0; i < n; i++) {
    let s: number;
    do {
      const r = v[k];
      s = (f[i] - f[r] + i * i - r * r) / (2 * (i - r));
    } while (s <= z[k] && --k > -1);
    k++;
    v[k] = i;
    z[k] = s;
    z[k + 1] = 1e20;
  }
  for (let i = 0, k = 0; i < n; i++) {
    while (z[k + 1] < i) k++;
    const r = v[k];
    grid[from + i * step] = f[r] + (i - r) * (i - r);
  }
}

/** Hands the page back to the browser whenever a slice of work has taken this long, so nothing on screen waits for the word. */
const SLICE = 5;
function pacer() {
  let since = performance.now();
  return async () => {
    if (performance.now() - since < SLICE) return;
    await new Promise((r) => setTimeout(r));
    since = performance.now();
  };
}

async function distances(grid: Float64Array, w: number, h: number, breathe: () => Promise<void>) {
  const n = Math.max(w, h);
  const f = new Float64Array(n);
  const v = new Uint16Array(n);
  const z = new Float64Array(n + 1);
  for (let x = 0; x < w; x++) {
    line(grid, x, w, h, f, v, z);
    if (x % 32 === 0) await breathe();
  }
  for (let y = 0; y < h; y++) {
    line(grid, y * w, 1, w, f, v, z);
    if (y % 16 === 0) await breathe();
  }
}

export async function buildWord(text: string, family: string, weight: number): Promise<Word | null> {
  const font = (px: number) => `${weight} ${px}px ${family}`;
  await document.fonts.load(font(200), text);
  const c = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  if (!c) return null;
  c.font = font(200);
  c.letterSpacing = "-4px";
  const size = (200 * PX) / c.measureText(text).width;
  c.font = font(size);
  c.letterSpacing = `${-0.02 * size}px`;
  const m = c.measureText(text);
  const up = Math.ceil(m.actualBoundingBoxAscent);
  const w = PX + PAD * 2;
  const down = Math.ceil(m.actualBoundingBoxDescent);
  const h = up + down + PAD * 2;
  c.canvas.width = w;
  c.canvas.height = h;
  c.font = font(size);
  c.letterSpacing = `${-0.02 * size}px`;
  c.fillText(text, PAD, up + PAD);
  const breathe = pacer();
  const px = c.getImageData(0, 0, w, h).data;
  // Browsers that guard against fingerprinting hand back made-up pixels. The margin is empty, so ink there gives them away.
  if (px[3] !== 0 || px[(w * h - 1) * 4 + 3] !== 0) return null;
  await breathe();
  const out = new Float64Array(w * h).fill(1e20);
  const inn = new Float64Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const a = px[i * 4 + 3] / 255;
    if (a === 1) {
      out[i] = 0;
      inn[i] = 1e20;
    } else if (a > 0) {
      // Edge pixels place the outline between pixel centres.
      const d = 0.5 - a;
      out[i] = d > 0 ? d * d : 0;
      inn[i] = d < 0 ? d * d : 0;
    }
  }
  await breathe();
  await distances(out, w, h, breathe);
  await distances(inn, w, h, breathe);
  const unit = WORD_W / PX;
  const data = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      data[(h - 1 - y) * w + x] = (Math.sqrt(out[i]) - Math.sqrt(inn[i])) * unit;
    }
    if (y % 32 === 0) await breathe();
  }
  // Two light passes of smoothing take the pixel steps out of the outline, which the sides of the letters would show as ridges.
  const soft = new Float32Array(data.length);
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < data.length; i++) soft[i] = (data[Math.max(0, i - 1)] + 2 * data[i] + data[Math.min(data.length - 1, i + 1)]) / 4;
    await breathe();
    for (let i = 0; i < data.length; i++) {
      data[i] = (soft[i - w < 0 ? i : i - w] + 2 * soft[i] + soft[i + w >= data.length ? i : i + w]) / 4;
    }
    await breathe();
  }
  let sum = 0;
  let n = 0;
  for (let x = 0; x < w; x++) {
    if (px[((up + PAD + down - 4) * w + x) * 4 + 3] > 127) {
      sum += x;
      n++;
    }
  }
  const tail = n ? (sum / n - w / 2) * unit : 0;
  return { data, w, h, box: [w * unit, h * unit, -(down + PAD) * unit], top: up * unit, low: down * unit, tail };
}
