const { createRequire } = require("node:module");
const path = require("node:path");
const { startServer } = require("../../server.cjs");

async function openBrowser() {
  const runtime = process.env.MIGUDEX_RUNTIME || path.resolve(__dirname, "../..");
  const { chromium } = createRequire(path.join(runtime, "package.json"))("playwright-core");
  const browser = await chromium.launch({ headless: true, executablePath: process.env.MIGUDEX_BROWSER || undefined });
  try {
    const server = await startServer({ port: 0 });
    return {
      browser, base: "http://127.0.0.1:" + server.address().port,
      async close() {
        try { await browser.close(); }
        finally {
          await new Promise(resolve => { server.close(resolve); server.closeAllConnections(); });
        }
      },
    };
  } catch (error) { await browser.close(); throw error; }
}
module.exports = { openBrowser };
