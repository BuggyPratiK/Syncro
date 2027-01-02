// @vitest-environment node
/**
 * Tests for the CI guards: the bundle secret check and the lint rule that
 * keeps backend code (other than the API contract) out of the web app, the
 * landing page and the static pages kept free of inline code and of the dashboard app,
 * what they tell search engines and link previews, the redirect of signed-in
 * visitors, and which visits are counted.
 */

import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ESLint } from "eslint";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { scan } from "./check-bundle.mjs";
import { checkVercelConfig, parseCsp } from "./check-deploy-config.mjs";
import { addressTags, fillPage, fillStatic, findInlineCode, missingFiles } from "./fill-page.mjs";
import { robots, sitemap } from "./search-files.mjs";

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function bundle(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), "syncro-bundle-"));
  dirs.push(dir);
  mkdirSync(join(dir, "assets"));
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
  return dir;
}

describe("bundle secret check", () => {
  it("passes a clean bundle", () => {
    expect(scan(bundle({ "assets/index.js": "const a=1;", "index.html": "<html></html>" }))).toEqual([]);
  });

  it("ignores the toolbar endpoint variable name copied from a local env file", () => {
    const env = 'x={VITE_AGENTATION_ENDPOINT:"http://localhost:4747"}';
    expect(scan(bundle({ "assets/index.js": env }))).toEqual([]);
  });

  it.each([
    ["PEM block", "-----BEGIN RSA PRIVATE KEY-----"],
    ["Discord webhook URL", "https://discord.com/api/webhooks/1/abc"],
    ["Discord webhook URL (legacy host)", "https://discordapp.com/api/webhooks/1/abc"],
    ["GitHub token prefix", "ghp_abc"],
    ["GitHub token prefix", "token=gho_x"],
    ["GitHub token prefix", "ghu_"],
    ["GitHub token prefix", "ghs_"],
    ["GitHub token prefix", "ghr_"],
    ["Development feedback toolbar", "agentation.com"],
  ])("flags %s", (name, text) => {
    const findings = scan(bundle({ "assets/index.js": `x="${text}"` }));
    expect(findings).toEqual([{ file: join("assets", "index.js"), name }]);
  });
});

describe("backend import rule", () => {
  const eslint = new ESLint({ cwd: join(import.meta.dirname, "..") });

  async function messages(code: string, folder = "pages"): Promise<string[]> {
    const [result] = await eslint.lintText(code, { filePath: join(import.meta.dirname, "..", "src", folder, "x.ts") });
    return result.messages.map((m) => m.ruleId ?? m.message);
  }

  // The first lint loads the config and parser, which is slow on some file
  // systems (for example a Windows drive mounted in WSL). Pay that cost once
  // here so each case below keeps the default per-test timeout.
  beforeAll(async () => {
    await messages("export {};");
  }, 60_000);

  it.each([
    'import { ddb } from "../../../src/db/client";',
    'import { logger } from "../../../src/utils/logger";',
    'export * from "../../../src/secrets/destination-secrets";',
    'import x from "../../../src/contracts-extra/thing";',
  ])("rejects %s", async (code) => {
    expect(await messages(code)).toContain("no-restricted-imports");
  });

  it.each([
    'import { ROUTES } from "../../../src/contracts";',
    'import { ROUTES } from "../../../src/contracts/routes";',
    'import { ROUTES } from "@contracts";',
    'import { PATHS } from "../paths";',
  ])("allows %s", async (code) => {
    expect(await messages(`${code}\nexport const y = 1;`)).not.toContain("no-restricted-imports");
  });
});

describe.each(["home", "docs", "site"])("import rule of src/%s", (folder) => {
  const eslint = new ESLint({ cwd: join(import.meta.dirname, "..") });

  async function rules(code: string): Promise<(string | null)[]> {
    const [result] = await eslint.lintText(code, { filePath: join(import.meta.dirname, "..", "src", folder, "x.ts") });
    return result.messages.map((m) => m.ruleId);
  }

  it.each([
    'import { useLogto } from "@logto/react";',
    'import { useQuery } from "@tanstack/react-query";',
    'import { Link } from "react-router";',
    'import { App } from "../App";',
    'import { useAuth } from "../auth/auth-context";',
    'import { useRepos } from "../api/queries";',
    'import { ddb } from "../../../src/db/client";',
  ])("rejects %s", async (code) => {
    expect(await rules(code)).toContain("no-restricted-imports");
  });

  it.each(['import { PATHS } from "../paths";', 'import { StatusMark } from "../components/StatusMark";'])("allows %s", async (code) => {
    expect(await rules(`${code}\nexport const y = 1;`)).not.toContain("no-restricted-imports");
  });
});

describe("landing page HTML", () => {
  const template = '<head><script src="/boot.js"></script></head><div id="root"><!--home--></div>';

  it.each([
    ["style attribute", '<p class="a" style="color:red">x</p>'],
    ["<style> element", "<style>p{}</style>"],
    ["inline <script>", "<script>1</script>"],
    ["inline <script>", '<script type="module">1</script>'],
    ["event handler attribute", '<a href="/" onclick="x()">x</a>'],
  ])("finds a %s", (name, html) => {
    expect(findInlineCode(html)).toEqual([name]);
    expect(() => fillPage(template, `<h1>x</h1>${html}`)).toThrow(name);
  });

  it("fills the marked place and keeps the text as it is", () => {
    expect(fillPage(template, "<h1>A $& style b</h1>")).toContain('<div id="root"><h1>A $& style b</h1></div>');
  });

  it("notices a picture the build does not have", () => {
    const html = '<source srcSet="/assets/a.webp"/><img src="/assets/b.webp"/><img src="/assets/b.webp"/><img src="data:x"/>';
    expect(missingFiles(html, (path: string) => path === "/assets/a.webp")).toEqual(["/assets/b.webp"]);
    expect(missingFiles(html, () => true)).toEqual([]);
  });

  it("fails without the marked place or without a heading", () => {
    expect(() => fillPage("<div></div>", "<h1>x</h1>")).toThrow("exactly once");
    expect(() => fillPage(template, "")).toThrow("no heading");
  });
});

describe("static page HTML", () => {
  const template = readFileSync(join(import.meta.dirname, "..", "page.html"), "utf8");
  const page = { path: "/docs/limits", tab: 'A "b" & <c> · Syncro docs', title: 'A "b" & <c>', description: "What $& it is.", html: "<h1>x</h1>" };

  it("names the page for search engines and link previews", () => {
    const html = fillStatic(template, page, "syncro.example.com");
    expect(html).toContain("<title>A &quot;b&quot; &amp; &lt;c> · Syncro docs</title>");
    expect(html).toContain('<meta name="description" content="What $&amp; it is." />');
    expect(html).toContain('<link rel="canonical" href="https://syncro.example.com/docs/limits" />');
    expect(html).toContain('<meta property="og:image" content="https://syncro.example.com/share.jpg" />');
    expect(html).not.toContain("<!--");
    expect(html).not.toContain("noindex");
  });

  it("keeps a hidden page out of search results and without an address", () => {
    const html = fillStatic(template, { ...page, hidden: true }, "syncro.example.com");
    expect(html).toContain('<meta name="robots" content="noindex" />');
    expect(html).not.toMatch(/canonical|og:url/);
  });

  it("links its styles, so that it never shows without them", () => {
    const linked = [...template.matchAll(/<link rel="stylesheet" href="\/([^"]+)"/g)].map((m) => m[1]);
    expect(linked).toEqual(["src/styles.css", "src/docs/docs.css"]);
    for (const file of linked) expect(existsSync(join(import.meta.dirname, "..", file))).toBe(true);
  });

  it("does not send signed-in visitors away", () => {
    expect(template).not.toContain("boot.js");
  });

  it("refuses inline code and a template without its places", () => {
    expect(() => fillStatic(template, { ...page, html: '<p style="color:red">x</p>' })).toThrow("/docs/limits contains code");
    expect(() => fillStatic("<body></body>", page)).toThrow("exactly once");
  });
});

describe("search and sharing", () => {
  const web = join(import.meta.dirname, "..");
  const page = readFileSync(join(web, "index.html"), "utf8");
  const app = readFileSync(join(web, "app.html"), "utf8");
  const meta = (name: string) => page.match(new RegExp(`(?:name|property)="${name}" content="([^"]+)"`))?.[1] ?? "";

  it("describes the page within the lengths search engines show", () => {
    expect(page.match(/<title>(.+)<\/title>/)![1].length).toBeLessThanOrEqual(60);
    expect(meta("description").length).toBeGreaterThan(110);
    expect(meta("description").length).toBeLessThanOrEqual(160);
    expect(meta("og:title")).not.toBe("");
    expect(meta("twitter:card")).toBe("summary_large_image");
  });

  it("keeps the app out of search results, and only the app", () => {
    expect(app).toContain('<meta name="robots" content="noindex" />');
    expect(page).not.toContain("noindex");
  });

  it("fills in the full address of the page and its picture", () => {
    const html = fillPage(`${page}`, "<h1>x</h1>", "Syncro.Example.com");
    expect(html).toContain('<link rel="canonical" href="https://syncro.example.com/" />');
    expect(html).toContain('<meta property="og:image" content="https://syncro.example.com/share.jpg" />');
    expect(html).not.toContain("<!--");
  });

  it("leaves those tags out when the address is not known", () => {
    expect(fillPage(page, "<h1>x</h1>", undefined)).not.toMatch(/canonical|og:url|og:image/);
  });

  it.each(['x.com"><script>', "https://syncro.example.com", "syncro.example.com/path", "localhost"])("refuses %s as an address", (host) => {
    expect(() => addressTags(host)).toThrow("not a host name");
  });

  it("lists every findable page in the sitemap, with its date where one is known", () => {
    const pages = [{ path: "/" }, { path: "/docs/limits", updated: "2026-12-28" }, { path: "/404", hidden: true }];
    expect(sitemap(pages, "Syncro.Example.com").split("\n")).toEqual([
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      "  <url><loc>https://syncro.example.com/</loc></url>",
      "  <url><loc>https://syncro.example.com/docs/limits</loc><lastmod>2026-12-28</lastmod></url>",
      "</urlset>",
      "",
    ]);
    expect(() => sitemap(pages, "example.com/<x>")).toThrow("not a host name");
  });

  it("blocks nothing in robots.txt, so that search engines can read the app's noindex", () => {
    expect(robots("syncro.example.com")).toBe(
      "User-agent: *\nAllow: /\n\nSitemap: https://syncro.example.com/sitemap.xml\n",
    );
    expect(robots()).not.toMatch(/Disallow|Sitemap/);
  });

  it("has every font the landing page names", () => {
    const css = readFileSync(join(web, "src", "home", "home.css"), "utf8");
    const named = [...`${page}${css}`.matchAll(/\/fonts\/([\w-]+\.woff2)/g)].map((m) => m[1]);
    expect(named.length).toBeGreaterThan(3);
    for (const file of named) expect(readFileSync(join(web, "public", "fonts", file)).length).toBeGreaterThan(0);
  });

  it("has the picture and icons the pages name", () => {
    const share = readFileSync(join(web, "public", "share.jpg"));
    // Width and height as the JPEG file itself records them.
    let at = 2;
    while (![0xc0, 0xc2].includes(share[at + 1])) at += 2 + share.readUInt16BE(at + 2);
    expect([share.readUInt16BE(at + 7), share.readUInt16BE(at + 5)]).toEqual([1200, 630]);
    // Some link previews skip larger pictures.
    expect(share.length).toBeLessThan(300_000);
    for (const html of [page, app]) {
      for (const [, file] of html.matchAll(/rel="(?:icon|apple-touch-icon)" href="\/([^"]+)"/g)) {
        expect(readFileSync(join(web, "public", file)).length).toBeGreaterThan(0);
      }
    }
  });
});

describe("boot script", () => {
  const code = readFileSync(join(import.meta.dirname, "..", "public", "boot.js"), "utf8");

  /** Runs the committed file with stand-ins for the browser objects it uses. */
  function run(scope: object) {
    new Function("scope", `with (scope) { ${code} }`)(scope);
  }

  function boot(storage: () => object) {
    const replace = vi.fn();
    run(Object.defineProperty({ location: { replace }, addEventListener: vi.fn() }, "localStorage", { get: storage }));
    return replace;
  }

  it.each([
    ["makes the page readable when its script never started", false, ["data-plain", "data-static"]],
    ["leaves a page that started as it is", true, []],
  ])("%s", (_name, started, marks) => {
    const page = { setAttribute: vi.fn() };
    const root = { hasAttribute: (name: string) => started && name === "data-started", firstElementChild: page };
    const addEventListener = vi.fn();
    run({ localStorage: {}, location: {}, addEventListener, document: { getElementById: () => root } });
    expect(page.setAttribute).not.toHaveBeenCalled();
    const [event, onLoad] = addEventListener.mock.lastCall!;
    expect(event).toBe("load");
    onLoad();
    expect(page.setAttribute.mock.calls.map(([name]) => name)).toEqual(marks);
  });

  it("sends a visitor with a session to the app", () => {
    expect(boot(() => ({ "logto:app1:idToken": "x" }))).toHaveBeenCalledWith("/app");
  });

  it.each([[{}], [{ "syncro.theme": "dark" }], [{ "logto:app1:refreshToken": "x" }], [{ "logto_cache:x:app1": "x" }]])(
    "leaves others on the landing page: %j",
    (entries) => {
      expect(boot(() => entries)).not.toHaveBeenCalled();
    },
  );

  it("leaves the page alone when storage is blocked", () => {
    const blocked = () => {
      throw new Error("denied");
    };
    expect(boot(blocked)).not.toHaveBeenCalled();
  });
});

describe("vercel.json check", () => {
  const committed = JSON.parse(readFileSync(join(import.meta.dirname, "..", "..", "vercel.json"), "utf8"));

  const committedHost: string = committed.headers.find((r: { has?: unknown }) => r.has).has[0].value;

  /** The committed file with example addresses, whichever real ones it already holds. */
  function filled(): typeof committed {
    const config = JSON.parse(JSON.stringify(committed).replaceAll(committedHost, "syncro.example.com"));
    config.redirects[0].has[0].value = "syncro-app.vercel.app";
    const allow = (rule: { headers: { value: string }[] }, api: string, logto: string) => {
      rule.headers[0].value = rule.headers[0].value
        .replace(/connect-src [^;]*/, `connect-src 'self' ${api} ${logto}`)
        .replace(/form-action [^;]*/, `form-action 'self' ${logto}`);
    };
    allow(
      config.headers.find((r: { has?: unknown }) => r.has),
      "https://prod.execute-api.ap-southeast-2.amazonaws.com",
      "https://prodtenant.logto.app",
    );
    allow(
      config.headers.find((r: { missing?: unknown }) => r.missing),
      "https://dev.execute-api.ap-southeast-2.amazonaws.com",
      "https://devtenant.logto.app",
    );
    return config;
  }

  it("accepts the committed file outside Vercel", () => {
    expect(checkVercelConfig(committed, {})).toEqual([]);
  });

  it("names the same site and Logto tenant as the API's deployment", () => {
    // Different values would only show up as a blocked API or a failing sign-in.
    const workflow = readFileSync(join(import.meta.dirname, "..", "..", ".github", "workflows", "deploy.yml"), "utf8");
    const setting = (name: string) => new RegExp(`^ +${name}: (\\S+)$`, "m").exec(workflow)?.[1] ?? "";
    const csp = parseCsp(committed.headers.find((r: { has?: unknown }) => r.has).headers[0].value);
    expect(setting("CORS_ORIGIN")).toBe(`https://${committedHost}`);
    const logto = ["LOGTO_ISSUER", "LOGTO_ALTERNATE_ISSUER"].map((name) => new URL(setting(name)).origin);
    expect(csp["form-action"]).toEqual(["'self'", ...logto]);
    expect(csp["connect-src"]).toEqual(expect.arrayContaining(logto));
  });

  it("has the required CSP directives for production", () => {
    const rule = committed.headers.find((r: { has?: unknown }) => r.has);
    const csp = parseCsp(rule.headers[0].value);
    expect(csp["default-src"]).toEqual(["'self'"]);
    expect(csp["script-src"]).toEqual(["'self'"]);
    expect(csp["frame-ancestors"]).toEqual(["'none'"]);
    expect(csp["base-uri"]).toEqual(["'self'"]);
  });

  it.each([
    ["every address", [{ source: "/(.*)", destination: "/app.html" }]],
    ["nothing", []],
    ["the app's addresses, one missing", committed.rewrites.slice(1)],
    ["one address more", [...committed.rewrites, { source: "/nope", destination: "/app.html" }]],
    ["the landing page", committed.rewrites.map((r: object) => ({ ...r, destination: "/index.html" }))],
  ])("rejects rewrites of %s", (_name, rewrites) => {
    expect(checkVercelConfig({ ...committed, rewrites }, {})[0]).toMatch(/must send exactly the app's addresses/);
  });

  it("wants one address per page", () => {
    expect(checkVercelConfig({ ...committed, trailingSlash: undefined }, {})).toEqual([
      "trailingSlash must be false, or every page has two addresses",
    ]);
  });

  it("wants the vercel.app address to lead to the site's own domain, if it has one", () => {
    const problem = "the only redirect must send the vercel.app address to the production host";
    expect(checkVercelConfig({ ...committed, redirects: [] }, {})).toEqual([problem]);
    const elsewhere = [{ ...committed.redirects[0], destination: "https://other.example/:path*" }];
    expect(checkVercelConfig({ ...committed, redirects: elsewhere }, {})).toEqual([problem]);
    const withoutHomePage = [{ ...committed.redirects[0], source: "/:path*" }];
    expect(checkVercelConfig({ ...committed, redirects: withoutHomePage }, {})).toEqual([problem]);

    const without = JSON.parse(JSON.stringify(committed).replaceAll(committedHost, "syncro-app.vercel.app"));
    expect(checkVercelConfig(without, {})).toEqual([problem]);
    expect(checkVercelConfig({ ...without, redirects: [] }, {})).toEqual([]);
  });

  describe("placeholders", () => {
    const preview = {
      VERCEL_ENV: "preview",
      VITE_API_BASE: "https://dev.execute-api.ap-southeast-2.amazonaws.com",
      VITE_LOGTO_ENDPOINT: "https://devtenant.logto.app",
    };
    const production = {
      VERCEL_ENV: "production",
      VERCEL_PROJECT_PRODUCTION_URL: "syncro.example.com",
      VITE_API_BASE: "https://prod.execute-api.ap-southeast-2.amazonaws.com",
      VITE_LOGTO_ENDPOINT: "https://prodtenant.logto.app",
    };
    /** The filled file with one value put back to its placeholder. */
    const without = (value: string, placeholder: string) =>
      JSON.parse(JSON.stringify(filled()).replaceAll(value, placeholder));

    it.each([
      ["production host", "syncro.example.com", "__PRODUCTION_HOST__"],
      ["vercel.app host", "syncro-app.vercel.app", "__VERCEL_APP_HOST__"],
      ["production API", production.VITE_API_BASE, "__PROD_API_ORIGIN__"],
      ["production Logto tenant", production.VITE_LOGTO_ENDPOINT, "__PROD_LOGTO_ORIGIN__"],
    ])("stop a production build, but not a preview, without the %s", (_name, value, placeholder) => {
      const config = without(value, placeholder);
      expect(checkVercelConfig(config, production)).toContain(
        "vercel.json still contains __PLACEHOLDER__ values that a production build needs",
      );
      expect(checkVercelConfig(config, preview)).toEqual([]);
    });

    it.each([
      ["API", preview.VITE_API_BASE, "__PREVIEW_API_ORIGIN__"],
      ["Logto tenant", preview.VITE_LOGTO_ENDPOINT, "__DEV_LOGTO_ORIGIN__"],
    ])("stop both without the preview %s", (_name, value, placeholder) => {
      const config = without(value, placeholder);
      expect(checkVercelConfig(config, preview)).toContain(
        "vercel.json still contains __PLACEHOLDER__ values that a preview build needs",
      );
      expect(checkVercelConfig(config, production)).toContain(
        "vercel.json still contains __PLACEHOLDER__ values that a production build needs",
      );
    });
  });

  it("accepts a filled file whose CSP matches the build settings", () => {
    expect(
      checkVercelConfig(filled(), {
        VERCEL_ENV: "production",
        VERCEL_PROJECT_PRODUCTION_URL: "syncro.example.com",
        VITE_API_BASE: "https://prod.execute-api.ap-southeast-2.amazonaws.com/",
        VITE_LOGTO_ENDPOINT: "https://prodtenant.logto.app",
      }),
    ).toEqual([]);
    expect(
      checkVercelConfig(filled(), {
        VERCEL_ENV: "preview",
        VITE_API_BASE: "https://dev.execute-api.ap-southeast-2.amazonaws.com",
        VITE_LOGTO_ENDPOINT: "https://devtenant.logto.app",
      }),
    ).toEqual([]);
  });

  it("rejects a production build pointed at the dev tenant", () => {
    const problems = checkVercelConfig(filled(), {
      VERCEL_ENV: "production",
      VITE_API_BASE: "https://prod.execute-api.ap-southeast-2.amazonaws.com",
      VITE_LOGTO_ENDPOINT: "https://devtenant.logto.app",
    });
    expect(problems).toContain("CSP connect-src does not allow VITE_LOGTO_ENDPOINT");
  });

  it("rejects relaxed policies", () => {
    const relaxed = JSON.parse(JSON.stringify(committed).replace("script-src 'self'", "script-src 'self' 'unsafe-inline'"));
    const problems = checkVercelConfig(relaxed, {});
    expect(problems.some((p: string) => p.includes("script-src must be exactly"))).toBe(true);
    expect(problems.some((p: string) => p.includes("forbidden source 'unsafe-inline'"))).toBe(true);
  });
});

describe("visit counting", () => {
  const web = join(import.meta.dirname, "..");
  const code = readFileSync(join(web, "public", "visits.js"), "utf8");

  /** Runs the committed file at an address; returns the scripts it added and its queue for Vercel's script. */
  function visit(address: string) {
    const { hostname, pathname } = new URL(address);
    const added: { src?: string }[] = [];
    const window: { vaq?: [string, (event: object) => object][] } = {};
    const document = { createElement: () => ({}), head: { append: (script: object) => added.push(script) } };
    new Function("window", "document", "location", code)(window, document, { hostname, pathname });
    return { added, queue: window.vaq };
  }

  it.each(["/", "/docs", "/docs/limits"])("counts %s", (path) => {
    expect(visit(`https://syncro.pratikdev.me${path}`).added).toMatchObject([{ src: "/_vercel/insights/script.js" }]);
  });

  it.each([
    "https://syncro.pratikdev.me/privacy",
    "https://syncro.pratikdev.me/terms",
    "https://syncro.pratikdev.me/docsx",
    "https://syncro-git-main.vercel.app/",
    "http://localhost:5173/docs",
  ])("does not count %s", (address) => {
    expect(visit(address)).toEqual({ added: [], queue: undefined });
  });

  it("sends the address without its query and fragment", () => {
    const [name, beforeSend] = visit("https://syncro.pratikdev.me/").queue![0];
    expect(name).toBe("beforeSend");
    const sent = beforeSend({ type: "pageview", url: "https://syncro.pratikdev.me/docs?code=x#y" });
    expect(sent).toEqual({ type: "pageview", url: "https://syncro.pratikdev.me/docs" });
  });

  it("is on the landing page and the docs, and never in the app", () => {
    for (const file of ["index.html", "page.html"]) expect(readFileSync(join(web, file), "utf8")).toContain('src="/visits.js"');
    expect(readFileSync(join(web, "app.html"), "utf8")).not.toContain("visits.js");
  });
});
