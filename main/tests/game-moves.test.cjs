// Prasant Baral | Version-group acquisition checks
const test = require("node:test");
const assert = require("node:assert/strict");
const { lookup, availableMoves } = require("../scripts/game-moves.cjs");

test("Red and Blue share a group, while Yellow has its own Pikachu learnset", () => {
  const red = lookup(25, "red", ["Thunderbolt"]);
  const blue = lookup(25, "blue", ["Thunderbolt"]);
  const yellow = lookup(25, "yellow", ["Thunderbolt"]);
  assert.deepEqual(red, blue);
  assert.equal(red.versionGroup, "red-blue");
  assert.equal(yellow.versionGroup, "yellow");
  assert.deepEqual(red.results[0].methods, [
    { method: "machine", level: null },
  ]);
  assert.ok(
    yellow.results[0].methods.some(
      (x) => x.method === "level-up" && x.level === 26,
    ),
  );
});

test("Hidden Power variants use the Hidden Power acquisition record", () => {
  const { results } = lookup(196, "crystal", [
    "Hidden Power",
    "Hidden Power Ice",
    "Hidden Power [Ice]",
  ]);
  assert.equal(results[0].status, "recorded");
  assert.deepEqual(results[1].methods, results[0].methods);
  assert.deepEqual(results[2].methods, results[0].methods);
});

test("Missing move records and unknown names have different statuses", () => {
  const known = lookup(25, "red", ["V-create", "Made-Up Beam"]);
  assert.ok(known.speciesRecordCount > 0);
  assert.equal(known.results[0].status, "no-record");
  assert.equal(known.results[1].status, "unknown-move");
  const missing = lookup(494, "yellow", ["V-create"]);
  assert.equal(missing.speciesRecordCount, 0);
  assert.deepEqual(availableMoves(494, "yellow"), []);
  assert.ok(missing.versionRecordCount > 0);
});

test("Available moves are distinct and each has evidence in the same group", () => {
  const names = availableMoves(25, "yellow");
  assert.equal(names.length, new Set(names).size);
  assert.ok(names.includes("Thunderbolt"));
  for (let i = 0; i < names.length; i += 24) {
    const records = lookup(25, "yellow", names.slice(i, i + 24));
    assert.ok(records.results.every((x) => x.status === "recorded"));
  }
});

test("Invalid inputs do not masquerade as absent learnsets", () => {
  assert.throws(() => lookup(25, "constructor", []), RangeError);
  assert.throws(() => lookup(0, "yellow", []), RangeError);
  assert.throws(() => lookup(25, "yellow", [""]), TypeError);
});
