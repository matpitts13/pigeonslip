/**
 * Wraps the web api so `onDone` runs after the print dialog closes or a PDF is saved.
 * Failures still throw to app.js untouched, and onDone never runs for them.
 * @template {{ print: Function, savePdf: Function }} T
 * @param {T} api
 * @param {() => void} onDone
 * @returns {T}
 */
export function withAfterPrint(api, onDone) {
  return {
    ...api,
    async print(...args) {
      const r = await api.print(...args);
      onDone();
      return r;
    },
    async savePdf(...args) {
      const r = await api.savePdf(...args);
      if (r?.saved) onDone();
      return r;
    },
  };
}
