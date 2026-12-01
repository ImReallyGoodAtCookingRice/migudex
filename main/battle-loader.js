/* A small, worker-only CommonJS host for Showdown's compiled distribution. */
"use strict";
self.global = self;
const MiguModules = (() => {
  const definitions = new Map(), cache = new Map(), chunks = new Set();
  const resolve = (...parts) => {
    const normalized = [];
    for (const part of parts) {
      if (part.startsWith("/")) normalized.length = 0;
      for (const piece of part.split("/")) {
        if (piece === "..") normalized.pop();
        else if (piece && piece !== ".") normalized.push(piece);
      }
    }
    return "/" + normalized.join("/");
  };
  const host = {
    mods: [],
    define(id, factory) { definitions.set(id, factory); },
    require(id, dir = "/") {
      const full = id.startsWith(".") || id.startsWith("/") ? resolve(dir, id) : id;
      if (cache.has(full)) return cache.get(full).exports;
      const mod = /^\/data\/mods\/([^/]+)\//.exec(full)?.[1];
      if (mod && host.mods.includes(mod) && !chunks.has(mod)) {
        importScripts("/battle-engine/0.11.11/" + mod + ".js");
        chunks.add(mod);
      }
      if (!definitions.has(full)) {
        const error = Error("Simulator module unavailable: " + full);
        error.code = "MODULE_NOT_FOUND";
        throw error;
      }
      const module = {exports: {}};
      cache.set(full, module);
      const parent = full.slice(0, full.lastIndexOf("/"));
      try { definitions.get(full)(next => host.require(next, parent), module, module.exports, parent); }
      catch (error) { cache.delete(full); throw error; }
      return module.exports;
    },
  };
  host.define("fs", (_, module) => { module.exports = {readdirSync: () => host.mods}; });
  host.define("path", (_, module) => { module.exports = {resolve}; });
  // In Showdown 0.11.11 this hook only deduplicates identical cached species.
  // Conservatively keep independently constructed species objects in the Worker.
  host.define("node:util", (_, module) => { module.exports = {isDeepStrictEqual: Object.is}; });
  return host;
})();
