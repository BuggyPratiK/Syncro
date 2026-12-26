/**
 * A single-quad WebGL2 renderer for the ray-marched scene.
 *
 * Every frame samples a slightly different point in each pixel. The previous
 * picture is carried along with the camera and blended with the new one, so
 * edges stay clean while the page scrolls and not only once it stops. The scene
 * can be drawn smaller when frames run late; the picture on screen always keeps
 * its full size, so sharpness never jumps.
 *
 * Where the scene cannot be drawn, or only far too slowly, it gives up and says
 * so; the page then shows its still picture. The camera maths keeps working.
 */

export type Vec3 = [number, number, number];
export type Uniforms = Record<string, number | readonly number[]>;

export interface Camera {
  /** Point the camera looks at. */
  at: Vec3;
  /** Turn around the vertical axis, height above the ground, both in degrees. */
  az: number;
  el: number;
  dist: number;
  /** Focal length; larger is a longer lens. */
  foc: number;
  /** Where the target sits, in units of half the viewport height. */
  sx: number;
  sy: number;
}

const VERT = `#version 300 es
in vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }`;

const RESOLVE = `#version 300 es
precision highp float;
uniform sampler2D uNow, uPast;
uniform vec2 uOut, uSrc, uJit, uShift, uShiftP;
uniform vec3 uRo, uF, uR, uU, uRoP, uFP, uRP, uUP;
uniform float uFoc, uFocP, uKeep, uRest;
out vec4 o;

// Catmull-Rom in five reads: carrying a picture forward with plain filtering would blur it a little every frame.
vec3 past(vec2 uv){
  vec2 p = uv * uOut, c = floor(p - .5) + .5, f = p - c;
  vec2 w0 = f * (-.5 + f * (1. - .5 * f)), w1 = 1. + f * f * (-2.5 + 1.5 * f);
  vec2 w2 = f * (.5 + f * (2. - 1.5 * f)), w3 = f * f * (-.5 + .5 * f);
  vec2 w12 = w1 + w2, t0 = (c - 1.) / uOut, t3 = (c + 2.) / uOut, t12 = (c + w2 / w12) / uOut;
  vec4 s = vec4(texture(uPast, vec2(t12.x, t0.y)).rgb, 1.) * w12.x * w0.y
    + vec4(texture(uPast, vec2(t0.x, t12.y)).rgb, 1.) * w0.x * w12.y
    + vec4(texture(uPast, t12).rgb, 1.) * w12.x * w12.y
    + vec4(texture(uPast, vec2(t3.x, t12.y)).rgb, 1.) * w3.x * w12.y
    + vec4(texture(uPast, vec2(t12.x, t3.y)).rgb, 1.) * w12.x * w3.y;
  return max(s.rgb / s.a, 0.);
}
void main(){
  vec2 uv = gl_FragCoord.xy / uOut;
  vec2 at = uv * uSrc;
  ivec2 mid = ivec2(at), top = ivec2(uSrc) - 1;
  vec3 sum = vec3(0.), m1 = vec3(0.), m2 = vec3(0.), lo = vec3(1e3), hi = vec3(-1e3);
  float w = 0., near = 1e9;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){
    ivec2 i = clamp(mid + ivec2(x, y), ivec2(0), top);
    vec4 s = texelFetch(uNow, i, 0);
    vec2 d = vec2(i) + uJit - at;
    float k = exp(-2.3 * dot(d, d));
    sum += s.rgb * k; w += k; near = min(near, s.a);
    m1 += s.rgb; m2 += s.rgb * s.rgb; lo = min(lo, s.rgb); hi = max(hi, s.rgb);
  }
  vec3 now = sum / w;
  // Where this point of the world was on the previous picture.
  vec2 q = (2. * gl_FragCoord.xy - uOut) / uOut.y - uShift;
  vec3 v = uRo + normalize(uF * uFoc + uR * q.x + uU * q.y) * near - uRoP;
  float z = dot(v, uFP);
  vec2 b = vec2(dot(v, uRP), dot(v, uUP)) / z * uFocP + uShiftP;
  vec2 pv = (b * uOut.y + uOut) * .5 / uOut;
  bool gone = z <= 0. || any(lessThan(pv, vec2(0.))) || any(greaterThan(pv, vec2(1.)));
  float keep = gone ? 0. : uKeep;
  vec3 old = keep > 0. ? past(pv) : now;
  if (uRest < .5){
    // Anything the new samples could not have produced is a trail, not detail.
    m1 /= 9.; vec3 sd = sqrt(max(m2 / 9. - m1 * m1, 0.)) * 1.25;
    old = clamp(old, max(lo, m1 - sd), min(hi, m1 + sd));
  }
  o = vec4(mix(now, old, keep), 1.);
}`;

const SHOW = `#version 300 es
precision highp float;
uniform sampler2D t; out vec4 o;
float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){
  ivec2 p = ivec2(gl_FragCoord.xy), top = textureSize(t, 0) - 1;
  vec3 c = texelFetch(t, p, 0).rgb;
  vec3 n = texelFetch(t, min(p + ivec2(1, 0), top), 0).rgb + texelFetch(t, max(p - ivec2(1, 0), ivec2(0)), 0).rgb
    + texelFetch(t, min(p + ivec2(0, 1), top), 0).rgb + texelFetch(t, max(p - ivec2(0, 1), ivec2(0)), 0).rgb;
  // Returns the edge contrast that blending over time takes away.
  c += clamp((c - n * .25) * .35, -.06, .06);
  // Half a step of noise hides banding in the long gradients.
  o = vec4(c + (h(gl_FragCoord.xy) - .5) / 200., 1.);
}`;

const REST_FRAMES = 28;
/** Steps the scene is drawn smaller by while frames run late. The picture on screen keeps its size and gathers its detail over time. */
const SIZES = [1, 0.85, 0.72, 0.6, 0.5, 0.42];
/** Pixels of the picture on screen, and of the scene at its first step. A phone's small, dense screen gets the first in full. */
const PICTURE = 2.6e6;
const SCENE = { wide: 2.2e6, narrow: 0.72e6 };

interface Basis {
  ro: Vec3;
  f: Vec3;
  r: Vec3;
  u: Vec3;
}

function basis(c: Camera): Basis {
  const az = (c.az * Math.PI) / 180;
  const el = (c.el * Math.PI) / 180;
  const f: Vec3 = [-Math.sin(az) * Math.cos(el), -Math.sin(el), -Math.cos(az) * Math.cos(el)];
  const ro: Vec3 = [c.at[0] - f[0] * c.dist, c.at[1] - f[1] * c.dist, c.at[2] - f[2] * c.dist];
  // Derived from the angles, not from a world-up cross product, so it holds at 90 degrees.
  const r: Vec3 = [Math.cos(az), 0, -Math.sin(az)];
  const u: Vec3 = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  return { ro, f, r, u };
}

/**
 * The last resort: frames this long (ms), one after the other for this long (ms),
 * at the smallest size. A busy computer has slow seconds, and must not lose the
 * scene for them.
 */
const HOPELESS = 350;
const PATIENCE = 12_000;
/** Drawing without a graphics card, which is always hopeless. */
const SOFTWARE = /swiftshader|llvmpipe|softpipe|basic render|software/i;

/** The graphics card's name. Chrome and Safari give it only through an extension, which Firefox has deprecated and does not need. */
function drawnBy(gl: WebGL2RenderingContext): string {
  const name = String(gl.getParameter(gl.RENDERER));
  if (!/^webkit webgl$/i.test(name)) return name;
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  return info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : name;
}

interface Texture {
  name: string;
  w: number;
  h: number;
  data: Float32Array;
  values: 1 | 4;
  tex: WebGLTexture | null;
}

export class Scene {
  /** Whether the scene is being drawn, or will be once it is built. */
  ok = false;
  private gl!: WebGL2RenderingContext;
  /** Counts the times everything was set up, so that work started before a lost context is dropped. */
  private era = 0;
  /** One program per thing that can stand in the scene, and the one in use. */
  private scenes: (WebGLProgram | undefined)[] = [];
  private which = 0;
  private resolve?: WebGLProgram;
  private show?: WebGLProgram;
  private now!: WebGLTexture;
  private nowFb!: WebGLFramebuffer;
  private past: WebGLTexture[] = [];
  private pastFb: WebGLFramebuffer[] = [];
  private flip = 0;
  private loc = new Map<WebGLProgram, Map<string, WebGLUniformLocation | null>>();
  private raf = 0;
  private frame = 0;
  /** Frames drawn since the picture last changed. */
  private rest = 0;
  private fresh = true;
  private first = true;
  /** How many samples the picture counts for when it comes to rest. */
  private worth = 5;
  private size = 0;
  /** The scene's share of the picture before any step of SIZES. */
  private scale = 1;
  private late = 0;
  private good = 0;
  private patience = 90;
  private last = 0;
  private slow = 0;
  private cam: Camera = { at: [0, 0, 0], az: 0, el: 60, dist: 12, foc: 2, sx: 0, sy: 0 };
  /** Whether it has been told what to show. A first frame from the camera above would be the wrong one. */
  private told = false;
  private maps: Texture[] = [];
  private before?: { b: Basis; cam: Camera };
  private uniforms: Uniforms = {};
  /** The canvas's size in the screen's own pixels, where the browser tells. */
  private exact: [number, number] | null = null;
  private visible = true;
  private dead = false;
  private ro: ResizeObserver;
  private io: IntersectionObserver;

  constructor(
    private canvas: HTMLCanvasElement,
    private frags: (() => string)[],
    /** needs: the pictures of distances (see addMap) without which there is nothing to draw yet. */
    private opts: { needs: string[]; onFirstFrame: () => void; onGone: () => void },
  ) {
    this.ro = new ResizeObserver(([e]) => {
      const box = e?.devicePixelContentBoxSize?.[0];
      this.exact = box ? [box.inlineSize, box.blockSize] : null;
      this.resize();
    });
    this.io = new IntersectionObserver(([e]) => {
      this.visible = e.isIntersecting;
      if (this.visible) this.wake();
    });
    const gl = canvas.getContext("webgl2", {
      antialias: false,
      alpha: false,
      powerPreference: "high-performance",
    });
    if (!gl) return;
    if (SOFTWARE.test(drawnBy(gl))) return;
    this.gl = gl;
    canvas.addEventListener("webglcontextlost", this.lost);
    canvas.addEventListener("webglcontextrestored", this.setUp);
    try {
      this.ro.observe(canvas, { box: "device-pixel-content-box" });
    } catch {
      // Safari does not know this box.
      this.ro.observe(canvas);
    }
    this.io.observe(canvas);
    this.setUp();
  }

  /** Makes everything that lives on the graphics card. Runs again after the browser has taken it back. */
  private setUp = () => {
    const { gl } = this;
    this.era++;
    this.ok = Boolean(gl.getExtension("EXT_color_buffer_float") ?? gl.getExtension("EXT_color_buffer_half_float"));
    if (!this.ok || this.dead) return;
    this.loc.clear();
    this.scenes = [];
    this.resolve = this.show = undefined;
    this.fresh = true;
    this.first = true;
    // The first thing to stand in the scene takes by far the longest, so nothing goes before it. The others wait for it.
    this.build(this.frags[0], (p) => {
      this.scenes[0] = p;
      this.buildRest(1);
    });
    this.build(() => RESOLVE, (p) => (this.resolve = p));
    this.build(() => SHOW, (p) => (this.show = p));
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.now = gl.createTexture();
    this.nowFb = gl.createFramebuffer();
    this.past = [gl.createTexture(), gl.createTexture()];
    this.pastFb = [gl.createFramebuffer(), gl.createFramebuffer()];
    this.maps.forEach((m) => this.upload(m));
    this.resize();
  };

  /** Phones take the graphics memory of a page in the background. Without this the browser would never give it back. */
  private lost = (e: Event) => {
    e.preventDefault();
    this.stop();
  };

  private stop() {
    this.ok = false;
    this.era++;
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    if (!this.dead) this.opts.onGone();
  }

  private start(frag: string): WebGLProgram {
    const gl = this.gl;
    const p = gl.createProgram();
    for (const [type, src] of [
      [gl.VERTEX_SHADER, VERT],
      [gl.FRAGMENT_SHADER, frag],
    ] as const) {
      const s = gl.createShader(type);
      if (!s) continue;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      gl.attachShader(p, s);
    }
    gl.bindAttribLocation(p, 0, "a");
    gl.linkProgram(p);
    return p;
  }

  private works(p: WebGLProgram): boolean {
    const gl = this.gl;
    if (gl.getProgramParameter(p, gl.LINK_STATUS)) return true;
    if (import.meta.env.DEV) {
      console.error(gl.getProgramInfoLog(p), ...(gl.getAttachedShaders(p) ?? []).map((s) => gl.getShaderInfoLog(s)));
    }
    return false;
  }

  private buildRest(i: number) {
    if (i >= this.frags.length) return;
    this.build(this.frags[i], (p) => {
      this.scenes[i] = p;
      this.buildRest(i + 1);
    });
  }

  /**
   * Builds a program without holding up the page: asking for its status makes the
   * browser wait for it, so this asks only once the browser says it is done.
   */
  private build(frag: () => string, onDone: (p: WebGLProgram) => void) {
    // One that failed has already ended it for all.
    if (!this.ok || this.dead) return;
    const { gl, era } = this;
    const ext = gl.getExtension("KHR_parallel_shader_compile");
    const p = this.start(frag());
    const poll = () => {
      if (this.dead || era !== this.era) return;
      if (ext && !gl.getProgramParameter(p, ext.COMPLETION_STATUS_KHR)) {
        setTimeout(poll, 30);
        return;
      }
      if (!this.works(p)) {
        this.stop();
        return;
      }
      onDone(p);
      this.wake();
    };
    poll();
  }

  private resize() {
    if (!this.ok) return;
    const { canvas, gl } = this;
    const area = Math.max(1, canvas.clientWidth * canvas.clientHeight);
    // Never coarser than the page's own pixels, however large the window.
    const px = Math.max(1, Math.min(devicePixelRatio, 3, Math.sqrt(PICTURE / area)));
    this.scale = Math.min(1, Math.sqrt((canvas.clientWidth < 800 ? SCENE.narrow : SCENE.wide) / (area * px * px)));
    // A picture one pixel off its place on screen would be stretched, and soft all over.
    const near = [canvas.clientWidth, canvas.clientHeight].map((n) => Math.max(2, Math.round(n * px)));
    // Only ever a correction of a pixel: an emulated or zoomed screen may report something else entirely.
    const [w, h] = this.exact?.every((n, i) => Math.abs(n - near[i]) <= 2) ? this.exact : near;
    if (canvas.width === w && canvas.height === h && !this.fresh) return;
    canvas.width = w;
    canvas.height = h;
    const target = (tex: WebGLTexture, fb: WebGLFramebuffer, filter: number) => {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    };
    target(this.now, this.nowFb, gl.NEAREST);
    this.past.forEach((t, i) => target(t, this.pastFb[i], gl.LINEAR));
    this.fresh = true;
    this.rest = 0;
    this.wake();
  }

  /** A picture of distances the scene can read, with one or four values per point. */
  addMap(name: string, w: number, h: number, data: Float32Array, values: 1 | 4 = 1) {
    const map: Texture = { name, w, h, data, values, tex: null };
    this.maps.push(map);
    if (this.ok) this.upload(map);
  }

  private upload(map: Texture) {
    const { gl } = this;
    const { w, h, data, values } = map;
    const tex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    if (values === 1) gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, w, h, 0, gl.RED, gl.FLOAT, data);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.FLOAT, data);
    for (const f of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, f, gl.LINEAR);
    for (const f of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, f, gl.CLAMP_TO_EDGE);
    gl.activeTexture(gl.TEXTURE0);
    map.tex = tex;
    this.wake();
  }

  /** cut: this picture does not follow from the last one, so nothing is carried over. */
  set(cam: Camera, uniforms: Uniforms, cut = false, which = 0) {
    this.which = which;
    this.cam = cam;
    this.told = true;
    this.uniforms = uniforms;
    this.rest = 0;
    if (cut) this.fresh = true;
    this.wake();
  }

  private wake() {
    if (this.ok) this.raf ||= requestAnimationFrame(this.draw);
  }

  private put(p: WebGLProgram, name: string, v: number | readonly number[]) {
    const gl = this.gl;
    let names = this.loc.get(p);
    if (!names) this.loc.set(p, (names = new Map()));
    if (!names.has(name)) names.set(name, gl.getUniformLocation(p, name));
    const l = names.get(name) ?? null;
    if (l === null) return;
    if (typeof v === "number") gl.uniform1f(l, v);
    else if (v.length === 2) gl.uniform2f(l, v[0], v[1]);
    else gl.uniform3f(l, v[0], v[1], v[2]);
  }

  /** Draws the scene smaller while frames run late, and tries a larger size again once they have been on time. */
  private pace(now: number) {
    const dt = now - this.last;
    this.last = now;
    // A gap of a second is a page that stood still, not a slow frame.
    if (this.rest > 0 || dt > 1000) return;
    this.slow = dt > HOPELESS && this.size === SIZES.length - 1 ? this.slow + dt : 0;
    if (this.slow > PATIENCE) {
      this.stop();
      return;
    }
    this.late = this.late * 0.9 + (dt > 24 ? 0.1 : 0);
    this.good = dt > 24 ? 0 : this.good + 1;
    if (this.late > 0.55 && this.size < SIZES.length - 1) {
      this.size++;
      this.late = 0;
      this.patience = Math.min(1800, this.patience * 2);
    } else if (this.good > this.patience && this.size > 0) {
      this.size--;
      this.good = 0;
    }
  }

  private draw = (now: number) => {
    this.raf = 0;
    const scene = this.scenes[this.which];
    const { resolve: p, show } = this;
    if (!this.told || !scene || !p || !show || !this.visible || document.hidden) return;
    if (!this.opts.needs.every((name) => this.maps.some((m) => m.name === name))) return;
    this.pace(now);
    if (!this.ok) return;
    const { gl, canvas, cam } = this;
    const [W, H] = [canvas.width, canvas.height];
    const b = basis(cam);
    const was = this.before ?? { b, cam };
    // A leap leaves nothing worth carrying over, whoever asked for it.
    if (Math.hypot(...b.ro.map((x, i) => x - was.b.ro[i])) > 2.5 || Math.abs(cam.az - was.cam.az) > 12) this.fresh = true;
    if (this.rest === 0) this.worth = this.fresh ? 1 : 5;
    const resting = this.rest > 0;
    // At rest the picture gathers many frames, so even a smaller scene ends up with every pixel of detail.
    // The word takes less work than the mark, and its thin serifs suffer in a small scene, so it starts at full size.
    const share = this.which ? 1 : this.scale;
    const k = resting ? Math.min(1, share * 1.25) : share * SIZES[this.size];
    const w = Math.round(W * k);
    const h = Math.round(H * k);
    // R2 low-discrepancy sequence: even coverage of the pixel at any sample count.
    this.frame = (this.frame + 1) % 4096;
    const jit = [(this.frame * 0.7548777) % 1, (this.frame * 0.5698403) % 1];

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.nowFb);
    gl.viewport(0, 0, w, h);
    gl.useProgram(scene);
    this.put(scene, "uRes", [w, h]);
    this.put(scene, "uJit", jit);
    for (const [name, v] of [
      ["uRo", b.ro],
      ["uF", b.f],
      ["uR", b.r],
      ["uU", b.u],
      ["uFoc", cam.foc],
      ["uShift", [cam.sx, cam.sy]],
    ] as const) {
      this.put(scene, name, v);
    }
    for (const [name, v] of Object.entries(this.uniforms)) this.put(scene, name, v);
    this.maps.forEach(({ name, tex }, i) => {
      gl.activeTexture(gl.TEXTURE2 + i);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform1i(gl.getUniformLocation(scene, name), 2 + i);
    });
    gl.activeTexture(gl.TEXTURE0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    const next = 1 - this.flip;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.pastFb[next]);
    gl.viewport(0, 0, W, H);
    gl.useProgram(p);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.past[this.flip]);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.now);
    gl.uniform1i(gl.getUniformLocation(p, "uPast"), 1);
    this.put(p, "uOut", [W, H]);
    this.put(p, "uSrc", [w, h]);
    this.put(p, "uJit", jit);
    for (const [s, x, c] of [
      ["", b, cam],
      ["P", was.b, was.cam],
    ] as const) {
      this.put(p, `uRo${s}`, x.ro);
      this.put(p, `uF${s}`, x.f);
      this.put(p, `uR${s}`, x.r);
      this.put(p, `uU${s}`, x.u);
      this.put(p, `uFoc${s}`, c.foc);
      this.put(p, `uShift${s}`, [c.sx, c.sy]);
    }
    // At rest the picture so far counts as a few samples, so it sharpens without a visible step.
    this.put(p, "uKeep", this.fresh ? 0 : resting ? 1 - 1 / (this.rest + this.worth) : 0.88);
    this.put(p, "uRest", resting ? 1 : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.flip = next;
    this.before = { b, cam };

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.useProgram(show);
    gl.bindTexture(gl.TEXTURE_2D, this.past[next]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    this.fresh = false;
    if (this.first) this.opts.onFirstFrame();
    this.first = false;
    this.rest++;
    if (this.rest <= REST_FRAMES) this.wake();
  };

  /** Direction of view through a page position (CSS pixels inside the canvas). */
  view(px: number, py: number): Vec3 {
    const b = basis(this.cam);
    const H = this.canvas.clientHeight / 2;
    const x = (px - this.canvas.clientWidth / 2) / H - this.cam.sx;
    const v = (H - py) / H - this.cam.sy;
    const d = [0, 1, 2].map((i) => b.f[i] * this.cam.foc + b.r[i] * x + b.u[i] * v);
    const l = Math.hypot(...d);
    return [d[0] / l, d[1] / l, d[2] / l];
  }

  /** World point at height y under a page position, if the view reaches it. */
  under(px: number, py: number, y: number): [number, number] | null {
    const d = this.view(px, py);
    if (d[1] > -0.01) return null;
    const { ro } = basis(this.cam);
    const t = (y - ro[1]) / d[1];
    return [ro[0] + d[0] * t, ro[2] + d[2] * t];
  }

  /** Point on the upright plane z that lies under a page position. */
  onWall(px: number, py: number, z: number): [number, number] | null {
    const d = this.view(px, py);
    const { ro } = basis(this.cam);
    const t = (z - ro[2]) / d[2];
    return t > 0 && t < 80 ? [ro[0] + d[0] * t, ro[1] + d[1] * t] : null;
  }

  /** Page position of a world point, for the present camera or another. */
  project(p: Vec3, cam = this.cam): [number, number] {
    const b = basis(cam);
    const d = [p[0] - b.ro[0], p[1] - b.ro[1], p[2] - b.ro[2]];
    const dot = (v: Vec3) => d[0] * v[0] + d[1] * v[1] + d[2] * v[2];
    const z = Math.max(0.001, dot(b.f));
    const H = this.canvas.clientHeight / 2;
    return [
      this.canvas.clientWidth / 2 + ((dot(b.r) / z) * cam.foc + cam.sx) * H,
      H - ((dot(b.u) / z) * cam.foc + cam.sy) * H,
    ];
  }

  destroy() {
    this.dead = true;
    this.ok = false;
    cancelAnimationFrame(this.raf);
    this.canvas.removeEventListener("webglcontextlost", this.lost);
    this.canvas.removeEventListener("webglcontextrestored", this.setUp);
    this.ro.disconnect();
    this.io.disconnect();
  }
}
