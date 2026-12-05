// Builds the browser version of Pigeonslip into site/, next to the website,
// so it is served at pigeonslip.ravenburst.com/app/. It copies the desktop
// app's own page and code; only the html gets a few web-only additions.
//
// Output layout mirrors src/ so every relative import keeps working:
//   site/app/     src/renderer/* + src/web/* (+ generated version.js)
//   site/shared/  src/shared/*
//   site/main/    src/main/feedback.js, src/main/validate.js (no Electron in them)
//   site/vendor/  pdf.js and pdf-lib, the same folders the desktop app serves
// These four folders are generated (gitignored) and wiped on every build.
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SITE_URL = "https://pigeonslip.ravenburst.com/app/";

/** Generated folders under site/; nothing else in site/ is ever touched. */
export const OUTPUT_DIRS = ["app", "shared", "main", "vendor"];

/**
 * Each edit must match exactly once, so a change to the desktop page that
 * breaks the web build fails here instead of shipping a half-edited page.
 * @type {[string, string][]}
 */
/** Other Flockton tools, linked from the app's side panel (new tab, so loaded labels stay). */
const MORE_TOOLS = [
  ["wrenslip", "Wrenslip", "prints packing slips"],
  ["thankfinch", "Thankfinch", "makes thank-you stickers"],
  ["sparrowtag", "Sparrowtag", "prints barcode labels"],
];

/** Amazon Associates tag. Links are Amazon searches, so they never point at a listing that's gone. */
export const AMAZON_TAG = "flockton-20";
const amazon = (q) => `https://www.amazon.com/s?k=${encodeURIComponent(q).replace(/%20/g, "+")}&amp;tag=${AMAZON_TAG}`;

/** Shipping supplies that fit Pigeonslip's layouts (web version only; never in the desktop app). */
const SUPPLIES = [
  ["half sheet shipping labels 8.5 x 5.5", "Half-sheet shipping labels", "one 4 × 6 label per half, nothing to cut"],
  ["4x6 direct thermal shipping labels", "4 × 6 thermal label rolls", "for thermal label printers"],
  ["4x6 thermal shipping label printer", "Thermal label printers", "no ink, fastest for lots of orders"],
  ["clear packing list envelopes", "Clear packing-list pouches", "keep a paper label dry"],
];

/** Supplies offered right after a print or saved PDF, when someone is most likely to need more. */
const AFTER_PRINT = SUPPLIES.slice(0, 2);

const HTML_EDITS = [
  [
    '<p class="summary" id="summary"></p>',
    [
      '<p class="summary" id="summary"></p>',
      '        <aside class="after-print" id="after-print" aria-label="Label supplies" hidden>',
      `          <p><strong>Labels done.</strong> Running low? ${AFTER_PRINT.map(([q, name]) => `<a href="${amazon(q)}" target="_blank" rel="sponsored noopener">${name}</a>`).join(" and ")} fit Pigeonslip's layouts. <span class="after-print-note">As an Amazon Associate I earn from qualifying purchases.</span></p>`,
      '          <button type="button" class="link-btn" id="after-print-close" aria-label="Dismiss">Dismiss</button>',
      '        </aside>',
    ].join("\n"),
  ],
  // Cloudflare adds its Web Analytics script to every page it serves (visit
  // counts, no cookies; see site/privacy.html). Allow only that one script.
  // Its reports go to /cdn-cgi/rum on this site, which connect-src 'self' covers.
  ["script-src 'self' 'wasm-unsafe-eval';", "script-src 'self' 'wasm-unsafe-eval' https://static.cloudflareinsights.com;"],
  [
    "<title>Pigeonslip</title>",
    [
      '<meta name="viewport" content="width=device-width, initial-scale=1" />',
      "    <title>Pigeonslip: print shipping labels at 4 × 6 in your browser</title>",
      '    <meta name="description" content="Free, in your browser: drop TikTok Shop, eBay, Etsy or Pirate Ship label PDFs, trim them to 4 × 6 in and print as many as fit on each sheet. Nothing is uploaded." />',
      `    <link rel="canonical" href="${SITE_URL}" />`,
      '    <link rel="icon" href="/favicon.svg" type="image/svg+xml" />',
      '    <meta property="og:title" content="Pigeonslip: print 4 × 6 shipping labels in your browser" />',
      `    <meta property="og:url" content="${SITE_URL}" />`,
      '    <meta property="og:image" content="https://pigeonslip.ravenburst.com/pigeon.jpg" />',
      '    <meta name="twitter:card" content="summary_large_image" />',
    ].join("\n"),
  ],
  ['<link rel="stylesheet" href="styles.css" />', '<link rel="stylesheet" href="styles.css" />\n    <link rel="stylesheet" href="web.css" />'],
  ['<script type="module" src="app.js"></script>', '<script type="module" src="main.js"></script>\n    <script type="module" src="app.js"></script>'],
  [
    '<h1 class="brand"><img class="brand-icon" src="icon.svg" alt="" width="36" height="36" />Pigeonslip</h1>',
    '<h1 class="brand"><a class="brand-link" href="/" title="About Pigeonslip"><img class="brand-icon" src="icon.svg" alt="" width="36" height="36" />Pigeonslip</a></h1>',
  ],
  [
    '<button type="button" class="btn" id="browse" title="Ctrl+O">Browse files…</button>',
    '<button type="button" class="btn" id="browse" title="Ctrl+O">Browse files…</button>\n          <p class="drop-note">Your labels stay on this computer. Nothing is uploaded.</p>',
  ],
  [
    '<p class="status" id="status" role="status" aria-live="polite"></p>',
    [
      '<p class="status" id="status" role="status" aria-live="polite"></p>',
      '        <section class="supplies" id="supplies" aria-labelledby="supplies-title">',
      '          <p class="more-tools-title" id="supplies-title">Supplies that fit</p>',
      '          <ul>',
      ...SUPPLIES.map(([q, name, what]) => `            <li><a href="${amazon(q)}" target="_blank" rel="sponsored noopener">${name}</a> ${what}</li>`),
      '          </ul>',
      '          <p class="supplies-note">As an Amazon Associate I earn from qualifying purchases.</p>',
      '        </section>',
      '        <nav class="more-tools" aria-label="More free tools">',
      '          <p class="more-tools-title">More free tools for sellers</p>',
      '          <ul>',
      ...MORE_TOOLS.map(([host, name, what]) => `            <li><a href="https://${host}.ravenburst.com/" target="_blank" rel="noopener">${name}</a> ${what}</li>`),
      '          </ul>',
      '        </nav>',
    ].join("\n"),
  ],
];

/**
 * Applies the web-only additions to the desktop page.
 * @param {string} html src/renderer/index.html
 * @returns {string}
 */
export function webHtml(html) {
  let out = html;
  for (const [find, replace] of HTML_EDITS) {
    const count = out.split(find).length - 1;
    if (count !== 1) throw new Error(`build-web: expected "${find}" once in index.html, found it ${count} times.`);
    out = out.replace(find, () => replace);
  }
  return out;
}

/**
 * Copies one file or folder, creating parent folders.
 * @param {string} from @param {string} to
 */
async function copy(from, to) {
  await fs.mkdir(path.dirname(to), { recursive: true });
  await fs.cp(from, to, { recursive: true, filter: (src) => !src.endsWith(".map") });
}

/**
 * Builds the web version.
 * @param {{root?: string, out?: string}} [opts] out defaults to <root>/site
 */
export async function buildWeb({ root = ROOT, out = path.join(root, "site") } = {}) {
  const src = path.join(root, "src");
  const pdfjs = path.join(root, "node_modules", "pdfjs-dist");
  const { version } = JSON.parse(await fs.readFile(path.join(root, "package.json"), "utf8"));

  await Promise.all(OUTPUT_DIRS.map((d) => fs.rm(path.join(out, d), { recursive: true, force: true })));

  const app = path.join(out, "app");
  for (const f of ["app.js", "loader.js", "styles.css", "icon.svg"]) await copy(path.join(src, "renderer", f), path.join(app, f));
  for (const f of ["api.js", "main.js", "after-print.js", "web.css"]) await copy(path.join(src, "web", f), path.join(app, f));
  await fs.writeFile(path.join(app, "version.js"), `// Generated by scripts/build-web.js.\nexport const VERSION = ${JSON.stringify(version)};\n`);
  await fs.writeFile(path.join(app, "index.html"), webHtml(await fs.readFile(path.join(src, "renderer", "index.html"), "utf8")));

  await copy(path.join(src, "shared"), path.join(out, "shared"));
  for (const f of ["feedback.js", "validate.js"]) await copy(path.join(src, "main", f), path.join(out, "main", f));

  // The minified pdf.js builds, under the names loader.js imports. Same module, a third of the size.
  const vendor = path.join(out, "vendor");
  await copy(path.join(pdfjs, "build", "pdf.min.mjs"), path.join(vendor, "pdfjs", "build", "pdf.mjs"));
  await copy(path.join(pdfjs, "build", "pdf.worker.min.mjs"), path.join(vendor, "pdfjs", "build", "pdf.worker.mjs"));
  for (const d of ["cmaps", "standard_fonts", "wasm", "iccs"]) await copy(path.join(pdfjs, d), path.join(vendor, "pdfjs", d));
  await copy(path.join(root, "node_modules", "pdf-lib", "dist", "pdf-lib.esm.min.js"), path.join(vendor, "pdf-lib", "pdf-lib.esm.min.js"));

  return { out, version };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { out, version } = await buildWeb();
  console.log(`Built Pigeonslip ${version} for the web into ${path.relative(ROOT, out)}/app/`);
}
