/* Prasant Baral | Local competitive API client. */
(() => {
  "use strict";
  const rules = new Map();
  async function request(url, data, { signal } = {}) {
    const controller = new AbortController();
    const abort = () => controller.abort();
    if (signal?.aborted) abort();
    else signal?.addEventListener("abort", abort, { once: true });
    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const options = { signal: controller.signal };
      if (data !== undefined) Object.assign(options, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
      });
      const response = await fetch(url, options);
      let result;
      try { result = await response.json(); }
      catch { throw Error("Start the MIGUDEX rules server with npm start, then retry."); }
      if (!response.ok) throw Error(result.error || `The rules server returned HTTP ${response.status}.`);
      return result;
    } catch (error) {
      if (signal?.aborted) throw new DOMException("Request superseded", "AbortError");
      if (controller.signal.aborted) throw Error("The local rules server took longer than 12 seconds. Retry the request.");
      if (error instanceof TypeError) throw Error("Could not reach the local rules server. Start MIGUDEX and retry.");
      throw error;
    } finally { clearTimeout(timeout); signal?.removeEventListener("abort", abort); }
  }
  function analysisRules(format) {
    if (!rules.has(format)) rules.set(format, request("/api/analysis-rules?format=" + encodeURIComponent(format)).catch((error) => {
      rules.delete(format);
      throw error;
    }));
    return rules.get(format);
  }
  window.MiguWorkbenchApi = { request, analysisRules };
})();
