/* Prasant Baral | Local MIGUDEX server */
const http = require("node:http"),
  fs = require("node:fs"),
  path = require("node:path");
const hub = require("./scripts/competitive.cjs");
const game = require("./scripts/game-profile.cjs");
const root = __dirname,
  port = Number(process.env.PORT || 5502),
  host = process.env.HOST || "127.0.0.1";
function json(res, status, data) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(JSON.stringify(data));
}
async function body(req) {
  let text = "";
  req.setEncoding("utf8");
  for await (const chunk of req) {
    text += chunk;
    if (text.length > 60000) throw Error("Request too large.");
  }
  let data;
  try {
    data = JSON.parse(text || "{}");
  } catch {
    throw Error("The request must contain valid JSON.");
  }
  if (!data || typeof data !== "object" || Array.isArray(data))
    throw Error("Expected a JSON object.");
  return data;
}
const mime = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
};
// Only the two production browser entry points of the lockfile-pinned UI runtime are public.
const reactFiles = new Map([
  ["/vendor/react.js", ["react", "react.production.min.js"]],
  ["/vendor/react-dom.js", ["react-dom", "react-dom.production.min.js"]],
]);
function serveReact(req, res, pathname) {
  const entry = reactFiles.get(pathname);
  if (!entry || req.method !== "GET") return false;
  const runtime = process.env.MIGUDEX_RUNTIME || root;
  const manifest = require.resolve(entry[0] + "/package.json", { paths: [root, runtime] });
  const file = path.join(path.dirname(manifest), "umd", entry[1]);
  res.writeHead(200, { "Content-Type": "text/javascript; charset=utf-8", "X-Content-Type-Options": "nosniff" });
  fs.createReadStream(file).on("error", () => res.destroy()).pipe(res);
  return true;
}
function createServer() {
  return http.createServer(handleRequest);
}
async function handleRequest(req, res) {
  try {
    const url = new URL(req.url, "http://localhost");
    if (url.pathname.startsWith("/battle-engine/") && await require("./scripts/battle-assets.cjs").serveBattleAsset(req, res, url.pathname)) return;
    if (url.pathname.startsWith("/vendor/") && serveReact(req, res, url.pathname)) return;
    if (url.pathname.startsWith("/api/")) {
      if (req.method === "GET") {
        if (url.pathname === "/api/meta") return json(res, 200, hub.meta());
        if (url.pathname === "/api/analysis-rules")
          return json(res, 200, hub.analysisRules(url.searchParams.get("format")));
        if (url.pathname === "/api/catalog")
          return json(
            res,
            200,
            hub.catalog(Number(url.searchParams.get("gen"))),
          );
        if (url.pathname === "/api/profile") {
          const species = url.searchParams.get("species"),
            format = url.searchParams.get("format"),
            version = url.searchParams.get("version");
          return json(
            res,
            200,
            version
              ? game.gameProfile(species, format, version)
              : hub.profile(species, format),
          );
        }
      }
      if (req.method === "POST") {
        const origin = req.headers.origin;
        if (origin) {
          let originUrl;
          try {
            originUrl = new URL(origin);
          } catch {
            return json(res, 403, { error: "Cross-origin requests are not allowed." });
          }
          const forwardedProtocol = req.headers["x-forwarded-proto"];
          const protocol = String(
            forwardedProtocol || (req.socket.encrypted ? "https" : "http"),
          ).split(",")[0].trim().toLowerCase();
          const requestOrigin = req.headers.host
            ? `${protocol}://${req.headers.host}`
            : "";
          if (!["http", "https"].includes(protocol) || originUrl.origin !== requestOrigin)
            return json(res, 403, { error: "Cross-origin requests are not allowed." });
        }
        const data = await body(req);
        if (url.pathname === "/api/recommendations")
          return json(res, 200, require("./scripts/recommendations.cjs").recommend(data));
        if (url.pathname === "/api/acquisition")
          return json(
            res,
            200,
            game.acquisition(
              data.species,
              data.format,
              data.version,
              data.moves,
            ),
          );
        if (url.pathname === "/api/starter")
          return json(
            res,
            200,
            game.starter(data.species, data.format, data.version),
          );
        if (url.pathname === "/api/validate")
          return json(res, 200, hub.checkSet(data.set, data.format));
        if (url.pathname === "/api/team")
          return json(res, 200, hub.checkTeam(data.team, data.format));
        if (url.pathname === "/api/import") {
          if (typeof data.text !== "string" || data.text.length > 20000)
            throw Error("Paste a Showdown team export.");
          const team = hub.Teams.import(data.text);
          if (!team?.length) throw Error("No Pokémon found in that export.");
          return json(res, 200, hub.checkTeam(team, data.format));
        }
      }
      return json(res, 404, { error: "Unknown endpoint." });
    }
    let relative = decodeURIComponent(url.pathname).replace(/^\/+/, ""),
      file = path.resolve(root, relative || "index.html");
    if (
      !file.startsWith(root + path.sep) ||
      relative
        .split(/[\\/]/)
        .some(
          (s) =>
            s.startsWith(".") ||
            ["scripts", "tests", "competitive-data", "node_modules"].includes(
              s,
            ),
        ) ||
      !mime[path.extname(file)]
    )
      return json(res, 404, { error: "Not found" });
    if (!fs.existsSync(file) || !fs.statSync(file).isFile())
      return json(res, 404, { error: "Not found" });
    res.writeHead(200, {
      "Content-Type": mime[path.extname(file)] + "; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-cache",
    });
    fs.createReadStream(file).pipe(res);
  } catch (e) {
    json(res, 400, { error: e.message });
  }
}
function watchChanges(server) {
  const { checkpoint, differsFromLatest } = require("./scripts/backup.cjs");
  let timer;
  function save() {
    clearTimeout(timer);
    timer = null;
    try {
      if (differsFromLatest()) checkpoint("automatic saved changes");
    } catch (e) {
      console.error("Backup failed:", e.message);
    }
  }
  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(save, 10000);
  }
  const watcher = fs.watch(root, { recursive: true }, (_, name) => {
    if (
      name &&
      !name
        .split(/[\\/]/)
        .some((x) => [".git", ".cache", "node_modules"].includes(x))
    )
      schedule();
  });
  schedule();
  for (const signal of ["SIGINT", "SIGTERM"])
    process.once(signal, () => {
      watcher.close();
      if (timer) save();
      server.close(() => process.exit(0));
    });
  console.log(
    "Numbered backups check for changed files on startup, after edits settle, and before a normal stop.",
  );
}
async function startServer({
  port: listenPort = port,
  host: listenHost = host,
  watch = false,
} = {}) {
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(listenPort, listenHost, () => {
      server.removeListener("error", reject);
      resolve();
    });
  });
  if (watch) watchChanges(server);
  console.log(`MIGUDEX: http://127.0.0.1:${server.address().port}`);
  return server;
}
if (require.main === module) {
  startServer({ watch: process.argv.includes("--watch") }).catch((error) => {
    console.error(error.code === "EADDRINUSE"
      ? `Port ${port} is in use. Open the running server or choose another PORT.`
      : error.message);
    process.exitCode = 1;
  });
}
module.exports = { createServer, startServer };
