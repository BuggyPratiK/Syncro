/** The scene's ways out: it must say so whenever it cannot be drawn, and come back when it can. */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Scene, type Camera } from "./scene";

const CAMERA: Camera = { at: [0, 0, 0], az: 0, el: 20, dist: 10, foc: 2, sx: 0, sy: 0 };

/** Stands in for a graphics card: every call works and does nothing. */
function fakeGl({ builds = true, floats = true, renderer = "A graphics card", masked = false } = {}) {
  const calls = { drawArrays: vi.fn(), createProgram: vi.fn(() => ({})), texImage2D: vi.fn() };
  const known: Record<string, unknown> = {
    ...calls,
    getExtension: (name: string) =>
      name.startsWith("EXT_color") ? (floats ? {} : null) : name === "WEBGL_debug_renderer_info" ? { UNMASKED_RENDERER_WEBGL: 37446 } : null,
    getProgramParameter: () => builds,
    getAttachedShaders: () => [],
    LINK_STATUS: 1,
    // Chrome and Safari say "WebKit WebGL" unless asked through the extension.
    getParameter: (what: number) => (masked && what !== 37446 ? "WebKit WebGL" : renderer),
  };
  const gl = new Proxy(known, { get: (t, k: string) => t[k] ?? (/^[A-Z0-9_]+$/.test(k) ? 0 : () => ({})) });
  return { gl, calls };
}

function open(gl: unknown, needs: string[] = []) {
  const canvas = document.createElement("canvas");
  canvas.getContext = (() => gl) as never;
  // Elements have no size in this test environment.
  Object.defineProperties(canvas, { clientWidth: { value: 800 }, clientHeight: { value: 600 } });
  const said = { needs, onFirstFrame: vi.fn(), onGone: vi.fn() };
  const scene = new Scene(canvas, [() => "mark", () => "word"], said);
  scene.set(CAMERA, {});
  return { canvas, scene, ...said };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  vi.stubGlobal("IntersectionObserver", class { observe() {} disconnect() {} });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("scene", () => {
  it("draws, and says when the first picture is there", () => {
    const { scene, onFirstFrame, onGone } = open(fakeGl().gl);
    vi.advanceTimersByTime(100);
    expect(scene.ok).toBe(true);
    expect(onFirstFrame).toHaveBeenCalledTimes(1);
    expect(onGone).not.toHaveBeenCalled();
  });

  it("draws only once all it needs is built, in whatever order that happens", () => {
    const { gl, calls } = fakeGl();
    const built = new Set<unknown>();
    const programs: object[] = [];
    calls.createProgram.mockImplementation(() => programs[programs.push({}) - 1]);
    const slow = new Proxy(gl, {
      get: (t, k: string) =>
        k === "getExtension"
          ? (name: string) => (name === "KHR_parallel_shader_compile" ? { COMPLETION_STATUS_KHR: 2 } : (t[k] as (n: string) => unknown)(name))
          : k === "getProgramParameter"
            ? (p: unknown, what: number) => what !== 2 || built.has(p)
            : t[k],
    });
    const { onFirstFrame } = open(slow);
    // The thing in the scene and the two steps every picture goes through. What is not needed yet waits.
    expect(programs).toHaveLength(3);
    for (const p of [...programs]) {
      vi.advanceTimersByTime(100);
      expect(onFirstFrame).not.toHaveBeenCalled();
      built.add(p);
    }
    vi.advanceTimersByTime(100);
    expect(onFirstFrame).toHaveBeenCalledTimes(1);
    expect(programs).toHaveLength(4);
  });

  it("waits for the shapes it cannot do without", () => {
    const { scene, onFirstFrame } = open(fakeGl().gl, ["uMark"]);
    vi.advanceTimersByTime(100);
    expect(onFirstFrame).not.toHaveBeenCalled();
    scene.addMap("uMark", 2, 2, new Float32Array(4));
    vi.advanceTimersByTime(100);
    expect(onFirstFrame).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["without WebGL 2", null],
    ["without the picture format it needs", fakeGl({ floats: false }).gl],
    ["without a graphics card", fakeGl({ renderer: "llvmpipe" }).gl],
    ["without a graphics card in Chrome", fakeGl({ renderer: "Google SwiftShader", masked: true }).gl],
  ])("is not drawn %s, but still answers where things are", (_name, gl) => {
    const { scene, onFirstFrame } = open(gl);
    vi.advanceTimersByTime(100);
    expect(scene.ok).toBe(false);
    expect(onFirstFrame).not.toHaveBeenCalled();
    expect(scene.view(0, 0).every(Number.isFinite)).toBe(true);
    expect(scene.project([0, 0, 0]).every(Number.isFinite)).toBe(true);
  });

  it("gives up when a program cannot be built", () => {
    const { scene, onFirstFrame, onGone } = open(fakeGl({ builds: false }).gl);
    vi.advanceTimersByTime(100);
    expect(scene.ok).toBe(false);
    expect(onGone).toHaveBeenCalledTimes(1);
    expect(onFirstFrame).not.toHaveBeenCalled();
  });

  // A busy laptop once lost the whole scene to a rule that was too strict.
  it.each([
    ["stays on through half a minute of slow frames", 150, 200, true],
    ["gives up only when it is hopeless for many seconds", 500, 80, false],
  ])("%s", (_name, gap, frames, on) => {
    let next: FrameRequestCallback | undefined;
    vi.stubGlobal("requestAnimationFrame", (f: FrameRequestCallback) => ((next = f), 1));
    vi.stubGlobal("cancelAnimationFrame", () => (next = undefined));
    const { scene, onGone } = open(fakeGl().gl);
    for (let i = 1; i <= frames && next; i++) {
      const frame = next;
      next = undefined;
      frame(i * gap);
      scene.set(CAMERA, {});
    }
    expect(onGone).toHaveBeenCalledTimes(on ? 0 : 1);
    expect(scene.ok).toBe(on);
  });

  it("comes back, shapes included, after the browser took its memory", () => {
    const { gl, calls } = fakeGl();
    const { canvas, scene, onFirstFrame, onGone } = open(gl);
    const shape = new Float32Array(4);
    scene.addMap("uMark", 2, 2, shape);
    vi.advanceTimersByTime(100);

    const lost = new Event("webglcontextlost", { cancelable: true });
    canvas.dispatchEvent(lost);
    // Without this the browser never gives the memory back.
    expect(lost.defaultPrevented).toBe(true);
    expect(onGone).toHaveBeenCalledTimes(1);
    calls.drawArrays.mockClear();
    scene.set(CAMERA, {});
    vi.advanceTimersByTime(100);
    expect(calls.drawArrays).not.toHaveBeenCalled();

    calls.texImage2D.mockClear();
    canvas.dispatchEvent(new Event("webglcontextrestored"));
    vi.advanceTimersByTime(100);
    expect(calls.texImage2D.mock.calls.some((args) => args.includes(shape))).toBe(true);
    expect(onFirstFrame).toHaveBeenCalledTimes(2);
    expect(scene.ok).toBe(true);
  });

  it("does nothing after it is destroyed", () => {
    const { gl, calls } = fakeGl();
    const { canvas, scene, onGone } = open(gl);
    scene.destroy();
    calls.drawArrays.mockClear();
    canvas.dispatchEvent(new Event("webglcontextlost"));
    scene.set(CAMERA, {});
    vi.advanceTimersByTime(100);
    expect(onGone).not.toHaveBeenCalled();
    expect(calls.drawArrays).not.toHaveBeenCalled();
  });
});
