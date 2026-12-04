// The browser version of window.api, for the web build of Pigeonslip.
// It has the same three calls as the desktop preload (src/preload.cjs), but
// everything happens inside the page: nothing is uploaded anywhere. It reuses
// the desktop app's own checks, so both versions accept the same things.
import { checkFeedbackPayload, feedbackMailto } from "../main/feedback.js";
import { checkPrintPayload, checkSavePayload } from "../main/validate.js";

/** How long a saved PDF's blob: link stays valid; the download starts well before this. */
const REVOKE_AFTER_MS = 60_000;
/** Longest wait for the browser's "afterprint" event before carrying on anyway. */
const AFTERPRINT_FALLBACK_MS = 60_000;

/**
 * Builds the api object the page calls. The browser pieces are passed in, so
 * the tests can use fakes.
 * @param {{
 *   doc: Pick<Document, "createElement" | "body">,
 *   win: {
 *     print: () => void,
 *     setTimeout: (fn: () => void, ms: number) => unknown,
 *     clearTimeout: (id: unknown) => void,
 *     addEventListener: (type: "afterprint", fn: () => void, opts: { once: boolean }) => void,
 *     location: { assign: (url: string) => void },
 *   },
 *   urls: { createObjectURL: (b: Blob) => string, revokeObjectURL: (u: string) => void },
 *   info: { appName: string, version: string, os: string },
 * }} env
 */
export function createWebApi({ doc, win, urls, info }) {
  return {
    /**
     * Saves the finished PDF through the browser's own download, under a safe name.
     * @param {string} name suggested file name, without .pdf
     * @param {Uint8Array} bytes the PDF
     */
    async savePdf(name, bytes) {
      const p = checkSavePayload({ name, bytes });
      const url = urls.createObjectURL(new Blob([p.bytes], { type: "application/pdf" }));
      const a = /** @type {HTMLAnchorElement} */ (doc.createElement("a"));
      a.href = url;
      a.download = p.name;
      a.hidden = true;
      doc.body.append(a);
      a.click();
      a.remove();
      // Revoking right away can cancel the download in some browsers, so wait.
      win.setTimeout(() => urls.revokeObjectURL(url), REVOKE_AFTER_MS);
      return { saved: true, path: `your Downloads folder (${p.name})` };
    },

    /**
     * Opens the browser's print dialog. The page has already set the paper
     * size with an @page rule. Browsers don't say whether the user printed or
     * cancelled, so printed is null ("don't know"), not true or false.
     * @param {string} paper
     */
    async print(paper) {
      checkPrintPayload({ paper });
      // Chrome and Firefox block inside print(), but Safari (iPhone/iPad) may
      // return before it has drawn the page. The caller removes the print-only
      // sheets as soon as this resolves, so wait for "afterprint", with a
      // fallback in case a browser never sends it.
      const finished = new Promise((resolve) => {
        const timer = win.setTimeout(resolve, AFTERPRINT_FALLBACK_MS);
        win.addEventListener(
          "afterprint",
          () => {
            win.clearTimeout(timer);
            resolve(undefined);
          },
          { once: true },
        );
      });
      win.print();
      await finished;
      return { printed: null, reason: "" };
    },

    /**
     * Opens the ready-made "Report a problem" or "Send feedback" email.
     * @param {string} kind
     */
    async feedback(kind) {
      const p = checkFeedbackPayload({ kind });
      win.location.assign(feedbackMailto(p.kind, info));
      return { opened: true };
    },
  };
}
