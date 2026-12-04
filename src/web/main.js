// Entry point of the web build: gives the page the same window.api the
// desktop app gets from its preload. Loaded before app.js (both are modules,
// so they run in document order), and app.js only calls the api on a click.
import { createWebApi } from "./api.js";
import { VERSION } from "./version.js";

window.api = createWebApi({
  doc: document,
  win: window,
  urls: URL,
  info: { appName: "Pigeonslip (web)", version: VERSION, os: navigator.userAgent },
});
