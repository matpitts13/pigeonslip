import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { OUTPUT_DIRS, buildWeb, webHtml } from "../scripts/build-web.js";
import { SUPPORT_EMAIL } from "../src/main/feedback.js";
import { createWebApi } from "../src/web/api.js";
import { withAfterPrint } from "../src/web/after-print.js";

const PDF = new TextEncoder().encode("%PDF-1.7\n%%EOF");

/** Fake browser pieces that record what the api did. */
function fakeEnv() {
  const log = { clicked: [], appended: 0, removed: 0, printed: 0, assigned: [], revoked: [], timers: [], cleared: [], listeners: [] };
  const anchor = {
    href: "",
    download: "",
    hidden: false,
    click() {
      log.clicked.push({ href: this.href, download: this.download });
    },
    remove() {
      log.removed++;
    },
  };
  const env = {
    doc: { createElement: () => anchor, body: { append: () => log.appended++ } },
    win: {
      // Like Chrome: print() blocks, then "afterprint" fires (unless a test turns that off).
      print: () => {
        log.printed++;
        if (env.firesAfterprint) for (const l of log.listeners.splice(0)) l.fn();
      },
      setTimeout: (fn, ms) => log.timers.push({ fn, ms }) - 1,
      clearTimeout: (id) => log.cleared.push(id),
      addEventListener: (type, fn, opts) => log.listeners.push({ type, fn, opts }),
      location: { assign: (u) => log.assigned.push(u) },
    },
    urls: { createObjectURL: () => "blob:test/1", revokeObjectURL: (u) => log.revoked.push(u) },
    info: { appName: "Pigeonslip (web)", version: "9.9.9", os: "TestBrowser/1.0" },
    firesAfterprint: true,
  };
  return { env, log };
}

describe("createWebApi", () => {
  it("saves the PDF as a browser download under a safe name, then frees the link later", async () => {
    const { env, log } = fakeEnv();
    const r = await createWebApi(env).savePdf("labels/../2026-12-03", PDF);
    expect(log.clicked).toEqual([{ href: "blob:test/1", download: "labels-..-2026-12-03.pdf" }]);
    expect(log.appended).toBe(1);
    expect(log.removed).toBe(1);
    expect(r).toEqual({ saved: true, path: "your Downloads folder (labels-..-2026-12-03.pdf)" });
    expect(log.revoked).toEqual([]);
    log.timers[0].fn();
    expect(log.revoked).toEqual(["blob:test/1"]);
  });

  it("refuses to save anything that isn't a PDF", async () => {
    const { env, log } = fakeEnv();
    await expect(createWebApi(env).savePdf("x", new TextEncoder().encode("<html>"))).rejects.toThrow("That isn't a PDF.");
    expect(log.clicked).toEqual([]);
  });

  it("opens the print dialog, waits for afterprint, and reports 'don't know' instead of a guess", async () => {
    const { env, log } = fakeEnv();
    expect(await createWebApi(env).print("letter")).toEqual({ printed: null, reason: "" });
    expect(log.printed).toBe(1);
    expect(log.cleared).toEqual([0]);
    await expect(createWebApi(env).print("tabloid")).rejects.toThrow("Unknown paper size.");
    expect(log.printed).toBe(1);
  });

  it("doesn't finish while Safari may still be drawing the page, and falls back to a timer", async () => {
    const { env, log } = fakeEnv();
    env.firesAfterprint = false;
    let done = false;
    const p = createWebApi(env).print("label4x6").then((r) => ((done = true), r));
    await Promise.resolve();
    expect(log.printed).toBe(1);
    expect(done).toBe(false);
    expect(log.listeners[0].type).toBe("afterprint");
    log.timers[0].fn();
    expect(await p).toEqual({ printed: null, reason: "" });
  });

  it("opens the same support email as the desktop app, marked as the web version", async () => {
    const { env, log } = fakeEnv();
    await createWebApi(env).feedback("bug");
    const u = new URL(log.assigned[0]);
    expect(u.pathname).toBe(SUPPORT_EMAIL);
    expect(u.searchParams.get("subject")).toBe("Problem report (Pigeonslip (web) 9.9.9)");
    expect(u.searchParams.get("body")).toContain("TestBrowser/1.0");
    await expect(createWebApi(env).feedback("javascript:alert(1)")).rejects.toThrow("Unknown feedback type.");
    expect(log.assigned).toHaveLength(1);
  });
});

describe("withAfterPrint", () => {
  it("runs the callback after printing and after a saved PDF, never after a failure or an unsaved PDF", async () => {
    let n = 0;
    const api = withAfterPrint(
      {
        print: async () => ({ printed: null, reason: "" }),
        savePdf: async (name) => (name === "no" ? { saved: false } : { saved: true, path: "x" }),
        feedback: async () => ({ opened: true }),
      },
      () => n++,
    );
    expect(await api.print("letter")).toEqual({ printed: null, reason: "" });
    expect(n).toBe(1);
    await api.savePdf("labels");
    expect(n).toBe(2);
    await api.savePdf("no");
    expect(n).toBe(2);
    await api.feedback("bug");
    expect(n).toBe(2);
    const failing = withAfterPrint({ print: async () => { throw new Error("nope"); }, savePdf: async () => ({}) }, () => n++);
    await expect(failing.print("letter")).rejects.toThrow("nope");
    expect(n).toBe(2);
  });
});

describe("webHtml", () => {
  it("adds the web-only pieces to the desktop page", async () => {
    const html = webHtml(await fs.readFile("src/renderer/index.html", "utf8"));
    expect(html).toContain('<meta name="viewport"');
    expect(html).toContain('<link rel="canonical" href="https://pigeonslip.ravenburst.com/app/" />');
    expect(html.indexOf('src="main.js"')).toBeLessThan(html.indexOf('src="app.js"'));
    expect(html).toContain('<a class="brand-link" href="/"');
    expect(html).toContain("Nothing is uploaded.");
    // Amazon supply links: web version only, tagged, marked sponsored, with the required disclosure.
    const amazon = html.match(/href="https:\/\/www\.amazon\.com\/s\?k=[^"]+&amp;tag=flockton-20" target="_blank" rel="sponsored noopener"/g);
    expect(amazon).toHaveLength(6);
    expect(html).toMatch(/<aside class="after-print" id="after-print"[^>]* hidden>/);
    expect(html).toContain("As an Amazon Associate I earn from qualifying purchases.");
    expect(html).toMatch(/<nav class="more-tools" aria-label="More free tools">/);
    expect(html.match(/href="https:\/\/[a-z]+\.ravenburst\.com\/" target="_blank" rel="noopener"/g)).toHaveLength(3);
    // The page's own security policy survives, plus exactly one outside script: Cloudflare's visit counter.
    expect(html).toContain("default-src 'none'; script-src 'self' 'wasm-unsafe-eval' https://static.cloudflareinsights.com; worker-src 'self';");
    expect(html).not.toContain("unsafe-inline");
  });

  it("fails loudly when the desktop page no longer matches", () => {
    expect(() => webHtml("<html><title>Something else</title></html>")).toThrow(/build-web: expected ".+" once in index.html, found it 0 times/);
  });
});

describe("buildWeb", () => {
  let out;
  beforeAll(async () => {
    out = await fs.mkdtemp(path.join(os.tmpdir(), "pigeonslip-web-"));
    await fs.writeFile(path.join(out, "keep.html"), "website file");
    await fs.mkdir(path.join(out, "vendor", "stale"), { recursive: true });
    await buildWeb({ out });
  });
  afterAll(() => fs.rm(out, { recursive: true, force: true }));

  it("writes every file the page imports, at the paths it imports them from", async () => {
    const need = [
      "app/index.html",
      "app/app.js",
      "app/loader.js",
      "app/styles.css",
      "app/web.css",
      "app/icon.svg",
      "app/main.js",
      "app/api.js",
      "app/after-print.js",
      "app/version.js",
      "shared/compose.js",
      "shared/layout.js",
      "shared/bounds.js",
      "main/feedback.js",
      "main/validate.js",
      "vendor/pdfjs/build/pdf.mjs",
      "vendor/pdfjs/build/pdf.worker.mjs",
      "vendor/pdfjs/standard_fonts",
      "vendor/pdfjs/cmaps",
      "vendor/pdfjs/wasm",
      "vendor/pdf-lib/pdf-lib.esm.min.js",
    ];
    for (const f of need) await expect(fs.stat(path.join(out, f)), f).resolves.toBeTruthy();
  });

  it("never copies the Electron side of the app", async () => {
    for (const f of ["main/main.js", "main/ipc.js", "main/serve.js", "app/preload.cjs"]) {
      await expect(fs.stat(path.join(out, f)), f).rejects.toThrow();
    }
  });

  it("only replaces its own folders and leaves the website alone", async () => {
    expect(await fs.readFile(path.join(out, "keep.html"), "utf8")).toBe("website file");
    await expect(fs.stat(path.join(out, "vendor", "stale"))).rejects.toThrow();
    expect(OUTPUT_DIRS).toEqual(["app", "shared", "main", "vendor"]);
  });

  it("stamps the package version", async () => {
    const { version } = JSON.parse(await fs.readFile("package.json", "utf8"));
    expect(await fs.readFile(path.join(out, "app", "version.js"), "utf8")).toContain(JSON.stringify(version));
  });
});
