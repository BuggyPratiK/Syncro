/** Recovery of failed webhooks: which deliveries are asked for again, when, and what stops a run. */

import { REDELIVERY, redeliverFailedWebhooks, type AppRequest } from "../../src/recovery/redeliver";
import { DEFAULT_LEASE_DURATION_MS } from "../../src/db/operations/delivery.ops";

const NOW = Date.parse("2026-12-23T12:00:00Z");
const MINUTE = 60_000;
const LIST = "GET /app/hook/deliveries";
const RETRY = "POST /app/hook/deliveries/{delivery_id}/attempts";

let nextId = 1;
/** One attempt, `minutesAgo` before now. */
const attempt = (guid: string, minutesAgo: number, status: number | null, redelivery = false) => ({
  id: nextId++,
  guid,
  delivered_at: new Date(NOW - minutesAgo * MINUTE).toISOString(),
  redelivery,
  status_code: status,
  event: "push",
});

/** A fake GitHub App client that serves `pages` and answers redelivery requests with `onRetry`. */
function github(pages: unknown[][], onRetry: (id: string) => unknown = () => ({})) {
  const cursors: unknown[] = [];
  const retried: string[] = [];
  const request: AppRequest = async (route, options) => {
    if (route === LIST) {
      cursors.push(options.cursor);
      const page = Number(options.cursor ?? 0);
      const link =
        page + 1 < pages.length
          ? `<https://api.github.com/app/hook/deliveries?per_page=100&cursor=${page + 1}>; rel="next"`
          : undefined;
      return { data: new Response(JSON.stringify(pages[page])).body, headers: { link } };
    }
    expect(route).toBe(RETRY);
    retried.push(String(options.delivery_id));
    return { data: await onRetry(String(options.delivery_id)), headers: {} };
  };
  return { request, cursors, retried };
}

const sleep = jest.fn(async () => undefined);
const run = (request: AppRequest, remainingMs = 180_000) =>
  redeliverFailedWebhooks(request, { now: () => NOW, sleep, deadline: { remainingMs: () => remainingMs } });

beforeEach(() => {
  sleep.mockClear();
  jest.spyOn(console, "log").mockImplementation(() => undefined);
});

describe("which deliveries are sent again", () => {
  it.each([
    ["a server error", 500],
    ["a refusal by API Gateway", 429],
    ["no answer at all", 0],
    ["a missing status", null],
  ])("asks again after %s", async (_label, status) => {
    const failed = attempt("a", 10, status);
    const gh = github([[failed]]);
    await expect(run(gh.request)).resolves.toEqual({ due: 1, requested: 1, rejected: 0 });
    expect(gh.retried).toEqual([String(failed.id)]);
  });

  it("leaves a delivery alone once any attempt succeeded", async () => {
    const gh = github([[attempt("a", 10, 200), attempt("b", 20, 200, true), attempt("b", 60, 500)]]);
    await run(gh.request);
    expect(gh.retried).toEqual([]);
  });

  it("waits longer after every attempt and then gives up", async () => {
    const delays = REDELIVERY.retryDelaysMs.map((ms) => ms / MINUTE);
    for (let made = 1; made <= delays.length + 1; made++) {
      const attemptsEnding = (minutesAgo: number) =>
        Array.from({ length: made }, (_, i) => attempt("a", minutesAgo + i, 500, i < made - 1));
      const delay = delays[made - 1];
      if (delay === undefined) {
        const gh = github([attemptsEnding(20 * 60)]);
        await run(gh.request);
        expect(gh.retried).toEqual([]);
        continue;
      }
      const early = github([attemptsEnding(delay - 1)]);
      const onTime = github([attemptsEnding(delay)]);
      await run(early.request);
      await run(onTime.request);
      expect([made, early.retried.length, onTime.retried.length]).toEqual([made, 0, 1]);
    }
  });

  it("gives up when the first attempt is out of sight, so nothing is retried forever", async () => {
    const gh = github([[attempt("a", 13 * 60, 500, true), attempt("a", 25 * 60, 500)]]);
    await run(gh.request);
    expect(gh.retried).toEqual([]);
  });

  it("asks for the least-tried deliveries first, then the oldest, up to the limit per run", async () => {
    const old = [attempt("tried", 40, 500, true), attempt("tried", 50, 500)];
    const fresh = Array.from({ length: 60 }, (_, i) => attempt(`f${i}`, 10 + i / 10, 500));
    const gh = github([[...fresh, ...old]]);

    await expect(run(gh.request)).resolves.toEqual({ due: 61, requested: REDELIVERY.maxPerRun, rejected: 0 });

    expect(gh.retried).toEqual([...fresh].reverse().slice(0, 50).map((d) => String(d.id)));
    expect(sleep).toHaveBeenCalledTimes(REDELIVERY.maxPerRun - 1);
  });

  it("takes turns between installations, so a busy one cannot hold up the others", async () => {
    const from = (installation_id: number | null, guid: string, minutesAgo: number) => ({
      ...attempt(guid, minutesAgo, 500),
      installation_id,
    });
    const busy = Array.from({ length: REDELIVERY.maxPerRun * 3 }, (_, i) => from(1, `busy${i}`, 500 - i));
    const others = [from(2, "x", 8), from(2, "y", 7), from(3, "z", 6), from(null, "n", 6)];
    const gh = github([[...busy, ...others]]);

    await run(gh.request);
    expect(gh.retried).toHaveLength(REDELIVERY.maxPerRun);
    expect(gh.retried).toEqual(expect.arrayContaining(others.map((d) => String(d.id))));
    expect(gh.retried[0]).toBe(String(busy[0].id));
  });

  it("keeps every digit of a 64-bit delivery ID", async () => {
    const json = JSON.stringify([attempt("a", 10, 500)]).replace(/"id":\d+/, '"id":9007199254740993123');
    const retried: unknown[] = [];
    await run(async (route, options) => {
      if (route === LIST) return { data: new Response(json).body, headers: {} };
      retried.push(options.delivery_id);
      return { data: {}, headers: {} };
    });
    expect(retried).toEqual(["9007199254740993123"]);
  });
});

describe("reading GitHub's list", () => {
  it("follows the pages until they are older than the window", async () => {
    const gh = github([[attempt("a", 10, 500)], [attempt("b", 60, 500), attempt("c", 25 * 60, 500)], [attempt("d", 26 * 60, 500)]]);
    await expect(run(gh.request)).resolves.toMatchObject({ requested: 2 });
    expect(gh.cursors).toEqual([undefined, "1"]);
  });

  it("stops at the page limit", async () => {
    const gh = github(Array.from({ length: REDELIVERY.maxPages + 5 }, () => [attempt("a", 1, 200)]));
    await run(gh.request);
    expect(gh.cursors).toHaveLength(REDELIVERY.maxPages);
  });

  it("fails the run when the list is unreadable", async () => {
    await expect(run(github([[{ id: "x" }]]).request)).rejects.toThrow();
  });
});

describe("what stops a run", () => {
  const three = () => [attempt("a", 12, 500), attempt("b", 11, 500), attempt("c", 10, 500)];
  const refuse = (status: number) => {
    throw Object.assign(new Error("refused"), { status });
  };

  it("one refused delivery does not hold up the others", async () => {
    const list = three();
    const gh = github([list], (id) => (id === String(list[0].id) ? refuse(422) : {}));
    await expect(run(gh.request)).resolves.toEqual({ due: 3, requested: 2, rejected: 1 });
  });

  it("fails the run when every request is refused", async () => {
    await expect(run(github([three()], () => refuse(500)).request)).rejects.toThrow("refused every");
  });

  it.each([401, 403, 429])("stops at once when GitHub answers %d", async (status) => {
    const gh = github([three()], () => refuse(status));
    await expect(run(gh.request)).rejects.toMatchObject({ status });
    expect(gh.retried).toHaveLength(1);
  });

  it("starts nothing without enough time left", async () => {
    const gh = github([three()]);
    await expect(run(gh.request, 5_000)).resolves.toMatchObject({ requested: 0 });
    expect(gh.cursors).toEqual([]);
  });
});

describe("timing", () => {
  it("fits all attempts in the window, allowing one schedule interval of delay for each", () => {
    const total = REDELIVERY.retryDelaysMs.reduce((sum, ms) => sum + ms + 10 * MINUTE, 0);
    expect(total).toBeLessThan(REDELIVERY.windowMs);
  });

  it("waits for the lease of an interrupted delivery to run out", () => {
    expect(REDELIVERY.retryDelaysMs[0]).toBeGreaterThan(DEFAULT_LEASE_DURATION_MS);
  });
});
