// Prasant Baral | Offline game learnsets
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { gunzipSync } = require("node:zlib");
const dataDirectory = path.join(__dirname, "..", "competitive-data");
const { dataSources } = require("./registry.cjs");
const index = require(path.join(dataDirectory, dataSources.acquisition.index));
const defaults = new Set(index.defaultSpecies);
const cached = new Map();
const types = new Set(
  "normal fighting flying poison ground rock bug ghost steel fire water grass electric psychic ice dragon dark fairy".split(
    " ",
  ),
);

function readGroup(versionGroup) {
  if (cached.has(versionGroup)) return cached.get(versionGroup);
  const meta = index.groups[versionGroup];
  const compressed = fs.readFileSync(path.join(dataDirectory, meta.file));
  if (
    crypto.createHash("sha256").update(compressed).digest("hex") !== meta.sha256
  ) {
    throw new Error(
      "Move acquisition data failed its checksum for " + versionGroup,
    );
  }
  const data = JSON.parse(gunzipSync(compressed).toString("utf8"));
  if (cached.size >= 3) cached.delete(cached.keys().next().value);
  cached.set(versionGroup, data);
  return data;
}

function context(speciesNum, version) {
  const number = Number(speciesNum);
  if (!Number.isInteger(number) || !defaults.has(number)) {
    throw new RangeError("Unknown national species number.");
  }
  if (typeof version !== "string")
    throw new TypeError("A game version is required.");
  const slug = version.trim().toLowerCase();
  const group = Object.hasOwn(index.versions, slug)
    ? index.versions[slug]
    : slug;
  if (!Object.hasOwn(index.groups, group))
    throw new RangeError("Unknown game version group.");
  return { number, group, rows: readGroup(group)[number] || [] };
}

function moveId(name) {
  let key = name
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
  if (
    key.startsWith("hiddenpower") &&
    types.has(key.slice("hiddenpower".length))
  )
    key = "hiddenpower";
  return Object.hasOwn(index.moveIds, key) ? index.moveIds[key] : null;
}

function availableMoves(speciesNum, version) {
  const { rows } = context(speciesNum, version);
  return Array.from(new Set(rows.map(([id]) => index.moveNames[id]))).sort();
}

function lookup(speciesNum, version, moves) {
  if (
    !Array.isArray(moves) ||
    moves.length > 24 ||
    moves.some(
      (move) => typeof move !== "string" || !move.trim() || move.length > 128,
    )
  ) {
    throw new TypeError("Expected up to 24 nonempty move names.");
  }
  const { number, group, rows } = context(speciesNum, version);
  const results = moves.map((move) => {
    const id = moveId(move);
    const methods = rows
      .filter((row) => row[0] === id)
      .map(([, method, level]) => ({
        method: index.methods[method],
        level,
      }));
    const status = methods.length
      ? "recorded"
      : id === null
        ? "unknown-move"
        : "no-record";
    return { move, status, methods };
  });
  return {
    speciesNum: number,
    versionGroup: group,
    scope: "default-form",
    revision: index.revision,
    source: index.source,
    speciesRecordCount: rows.length,
    versionRecordCount: index.groups[group].records,
    notes:
      "Records describe individual moves on the default form. Missing records can reflect gaps, evolution, trades, transfers or events. A complete build needs a separate legality check.",
    results,
  };
}

module.exports = { lookup, availableMoves };
