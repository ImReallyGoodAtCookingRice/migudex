/* Prasant Baral | Install the pinned local rules engine */
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const main = path.resolve(__dirname, "..");
const runtime = path.resolve(
  process.env.MIGUDEX_RUNTIME ||
    main,
);

function setup() {
  const blocked = [path.parse(runtime).root, os.homedir()];
  if (
    blocked.some((p) => path.resolve(p).toLowerCase() === runtime.toLowerCase())
  ) {
    throw new Error("Choose a dedicated MIGUDEX runtime folder.");
  }
  const pkg = JSON.parse(
    fs.readFileSync(path.join(main, "package.json"), "utf8"),
  );
  const lock = JSON.parse(
    fs.readFileSync(path.join(main, "package-lock.json"), "utf8"),
  );
  const locked = lock.packages[""];
  if (["dependencies", "devDependencies"].some(group =>
    Object.entries(pkg[group] || {}).some(([name, version]) => locked[group]?.[name] !== version)
  )) {
    throw new Error(
      "package.json and package-lock.json disagree. Restore matching files before setup.",
    );
  }
  const targetPackage = path.join(runtime, "package.json");
  if (fs.existsSync(targetPackage)) {
    const previous = JSON.parse(fs.readFileSync(targetPackage, "utf8"));
    if (previous.name !== "migudex")
      throw new Error("The runtime folder belongs to another project.");
  } else if (fs.existsSync(runtime) && fs.readdirSync(runtime).length) {
    throw new Error("Use an empty folder for a new external runtime.");
  }
  const nodeFolder = path.dirname(process.execPath);
  const candidates = [
    process.env.npm_execpath,
    path.join(nodeFolder, "node_modules/npm/bin/npm-cli.js"),
    path.resolve(nodeFolder, "../lib/node_modules/npm/bin/npm-cli.js"),
  ].filter(Boolean);
  const npmCli = candidates.find((p) => p.endsWith(".js") && fs.existsSync(p));
  if (!npmCli && process.platform === "win32")
    throw new Error("Install Node.js with npm, then run setup again.");
  if (process.argv.includes("--check")) {
    console.log(`Setup inputs verified. Runtime: ${runtime}`);
    return;
  }
  fs.mkdirSync(runtime, { recursive: true });
  if (runtime !== main) {
    for (const file of ["package.json", "package-lock.json"])
      fs.copyFileSync(path.join(main, file), path.join(runtime, file));
  }
  const args = ["ci", "--ignore-scripts", "--no-audit", "--no-fund"];
  const result = spawnSync(
    npmCli ? process.execPath : "npm",
    npmCli ? [npmCli, ...args] : args,
    { cwd: runtime, stdio: "inherit", windowsHide: true },
  );
  if (result.error) throw result.error;
  if (result.status !== 0)
    throw new Error(`npm ci failed (${result.status}). Re-run setup to retry.`);
  const { createRequire } = require("node:module");
  const engine = createRequire(targetPackage)("pokemon-showdown");
  if (!engine.Dex || !engine.TeamValidator)
    throw new Error("The installed rules engine could not be loaded.");
  console.log(`MIGUDEX is ready. Dependencies: ${runtime}`);
  console.log("Run npm start from main, then open http://127.0.0.1:5502");
}
try {
  setup();
} catch (error) {
  console.error(`Setup stopped: ${error.message}`);
  process.exitCode = 1;
}
/* github: ImReallyGoodAtCookingRice | discord: imreallygoodatcookingrice */
