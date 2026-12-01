const fs = require("node:fs"),
  path = require("node:path");
const { createRequire } = require("node:module");
let ps;
try {
  ps = require("pokemon-showdown");
} catch {
  ps = createRequire(
    path.join(
      process.env.MIGUDEX_RUNTIME || "C:/Stuff/Study Support/runtimes/migudex",
      "package.json",
    ),
  )("pokemon-showdown");
}
module.exports = ps;
