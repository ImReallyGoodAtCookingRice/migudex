/* Serve the installed simulator as named CommonJS modules to the local Web Worker.
 * Modules and directory roots are selected here, never supplied by HTTP clients. */
"use strict";
const fs = require("node:fs/promises");
const path = require("node:path");
const { createRequire } = require("node:module");
const { gzip } = require("node:zlib");
const { promisify } = require("node:util");
const main = path.resolve(__dirname, "..");
const compress = promisify(gzip);
const version = "0.11.11";
const prefix = `/battle-engine/${version}/`;
const cache = new Map();
let inventory;

async function locate() {
  let resolve = require.resolve;
  try { resolve("pokemon-showdown/package.json"); }
  catch {
    resolve = createRequire(path.join(process.env.MIGUDEX_RUNTIME || main, "package.json")).resolve;
  }
  const pkg = resolve("pokemon-showdown/package.json");
  const metadata = JSON.parse(await fs.readFile(pkg, "utf8"));
  if (metadata.version !== version) throw Error(`Battle room requires Pokémon Showdown ${version}. Run npm run setup.`);
  const dist = path.join(path.dirname(pkg), "dist");
  const mods = (await fs.readdir(path.join(dist, "data/mods"), {withFileTypes: true}))
    .filter(entry => entry.isDirectory()).map(entry => entry.name);
  return {dist, pkg, mods, cipher: createRequire(pkg).resolve("ts-chacha20")};
}

const simFiles = ["battle", "battle-actions", "battle-queue", "dex", "dex-abilities", "dex-conditions", "dex-data", "dex-formats", "dex-items", "dex-moves", "dex-species", "field", "pokemon", "prng", "side", "state", "team-validator", "teams"];
const dataFiles = ["abilities", "aliases", "conditions", "formats-data", "items", "learnsets", "moves", "natures", "pokedex", "pokemongo", "rulesets", "scripts", "tags", "typechart"];
async function wrap(id, file) {
  const code = (await fs.readFile(file, "utf8")).replace(/^\/\/# sourceMappingURL=.*$/gm, "");
  return `MiguModules.define(${JSON.stringify(id)},function(require,module,exports,__dirname){\n${code}\n});\n`;
}
async function makeChunk(name, {dist, mods, cipher, pkg}) {
  if (name === "core") {
    const files = [...simFiles.map(file => "sim/" + file), ...dataFiles.map(file => "data/" + file),
      ...["abilities", "default", "items", "moves", "pokedex"].map(file => "data/text/" + file),
      "config/formats", "lib/utils"];
    const psLicense = await fs.readFile(path.join(path.dirname(pkg), "LICENSE"), "utf8");
    const cipherRoot = createRequire(pkg).resolve("ts-chacha20/package.json");
    const cipherLicense = await fs.readFile(path.join(path.dirname(cipherRoot), "LICENSE"), "utf8");
    const header = `/* Pokémon Showdown ${version}\n${psLicense}\nts-chacha20\n${cipherLicense}\n*/\nMiguModules.mods = ${JSON.stringify(mods)};\n`;
    return header + (await Promise.all(files.map(id => wrap("/" + id, path.join(dist, id + ".js"))))).join("") +
      await wrap("ts-chacha20", cipher);
  }
  const dir = path.join(dist, "data/mods", name);
  const entries = await fs.readdir(dir);
  return (await Promise.all(dataFiles.filter(file => entries.includes(file + ".js"))
    .map(file => wrap(`/data/mods/${name}/${file}`, path.join(dir, file + ".js"))))).join("");
}
async function serveBattleAsset(req, res, pathname) {
  if (!pathname.startsWith("/battle-engine/")) return false;
  const match = pathname.startsWith(prefix) && /^([a-z0-9]+)\.js$/.exec(pathname.slice(prefix.length));
  inventory ||= locate().catch(error => { inventory = null; throw error; });
  const files = await inventory;
  if (!match || !["GET", "HEAD"].includes(req.method) ||
      !(match[1] === "core" || files.mods.includes(match[1]))) {
    res.writeHead(404).end();
    return true;
  }
  const name = match[1];
  if (!cache.has(name)) cache.set(name, makeChunk(name, files).then(async code => {
    const raw = Buffer.from(code);
    return {raw, gzip: await compress(raw, {level: 3})};
  }).catch(error => { cache.delete(name); throw error; }));
  const data = await cache.get(name);
  const encoded = /\bgzip\b/.test(req.headers["accept-encoding"] || "");
  const body = encoded ? data.gzip : data.raw;
  res.writeHead(200, {"Content-Type": "text/javascript; charset=utf-8", "Content-Length": body.length,
    "X-Content-Type-Options": "nosniff", "Cache-Control": "private, max-age=86400", Vary: "Accept-Encoding",
    ...(encoded ? {"Content-Encoding": "gzip"} : {})});
  res.end(req.method === "HEAD" ? undefined : body);
  return true;
}
module.exports = {serveBattleAsset};
