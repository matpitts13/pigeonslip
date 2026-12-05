// Entry point of the web build: gives the page the same window.api the
// desktop app gets from its preload. Loaded before app.js (both are modules,
// so they run in document order), and app.js only calls the api on a click.
import { createWebApi } from "./api.js";
import { VERSION } from "./version.js";
import { withAfterPrint } from "./after-print.js";

const api = createWebApi({
  doc: document,
  win: window,
  urls: URL,
  info: { appName: "Pigeonslip (web)", version: VERSION, os: navigator.userAgent },
});

// After a print or a saved PDF, show the supplies note once per visit (screen only; print CSS hides the app).
const note = document.getElementById("after-print");
let dismissed = false;
document.getElementById("after-print-close")?.addEventListener("click", () => {
  dismissed = true;
  if (note) note.hidden = true;
});
window.api = withAfterPrint(api, () => {
  if (note && !dismissed) note.hidden = false;
});
