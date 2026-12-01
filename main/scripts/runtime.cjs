const fs = require("node:fs"),
  path = require("node:path");
const { createRequire } = require("node:module");
const main = path.resolve(__dirname, "..");
let ps;
try {
  ps = require("pokemon-showdown");
} catch {
  ps = createRequire(
    path.join(
      process.env.MIGUDEX_RUNTIME || main,
      "package.json",
    ),
  )("pokemon-showdown");
}
module.exports = ps;
