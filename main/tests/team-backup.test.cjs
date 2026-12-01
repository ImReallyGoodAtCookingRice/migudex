const test = require("node:test");
const assert = require("node:assert/strict");
const { validateTeam, parse, serialize, writeBench, readStore, storageKey } = require("../domain/team-backup.js");
const hub = require("../scripts/competitive.cjs");

function browserStore() {
  const values = new Map();
  return { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, String(value)) };
}
const sample = { species: "Pikachu", moves: ["Thunderbolt"], ivs: { atk: 0 }, shiny: true, item: "Light Ball" };
test("portable JSON preserves every set field, format, zero IVs and empty teams", () => {
  const team = [sample, {species: "Snorlax", moves: ["Rest"]}];
  assert.deepEqual(parse(serialize("gen9ou", team), "gen9ou"), team);
  assert.deepEqual(parse(serialize("gen9ou", []), "gen9ou"), []);
  assert.throws(() => parse(serialize("gen9ou", team), "gen9uu"), /gen9ou/);
  assert.throws(() => parse("{}", "gen9ou"), /version/);
  assert.throws(() => parse("not JSON", "gen9ou"), /invalid JSON/);
  assert.throws(() => parse(" ".repeat(60001), "gen9ou"), /60 KB/);
  assert.throws(() => parse(serialize("gen9ou", team).replace('"version": 1', '"version": 2'), "gen9ou"), /version/);
});
test("malformed or oversized teams and unexpected set fields are rejected atomically", () => {
  const store = browserStore();
  writeBench(store, "gen9ou", [sample]);
  for (const team of [null, {}, Array(7).fill(sample), [null], [{}], [{...sample, species: ""}],
    [{...sample, moves: []}], [{...sample, moves: [42]}], [{...sample, moves: Array(5).fill("Rest")}],
    [{...sample, item: {}}], [{...sample, ivs: {speed: 31}}], [{...sample, ivs: {atk: 32}}],
    [{...sample, evs: {hp: -1}}], [{...sample, level: 100.5}], [{...sample, ability: "a\nb"}],
    [{...sample, extra: true}], [{...sample, shiny: "false"}], [JSON.parse('{"species":"A","moves":["B"],"__proto__":{}}')]]) {
    assert.throws(() => writeBench(store, "gen9ou", team));
    assert.deepEqual(readStore(store), {gen9ou: [sample]});
  }
});
test("original v2 format benches load in place and saving preserves other formats", () => {
  const store = browserStore();
  store.setItem(storageKey, JSON.stringify({gen1ou: [sample]}));
  assert.deepEqual(validateTeam(readStore(store).gen1ou), [sample]);
  writeBench(store, "gen9ou", [sample]);
  writeBench(store, "gen1ou", []);
  assert.deepEqual(readStore(store), {gen1ou: [], gen9ou: [sample]});
  store.setItem(storageKey, "broken");
  assert.throws(() => writeBench(store, "gen9ou", []));
  assert.equal(store.getItem(storageKey), "broken");
});
test("Showdown text → legality → browser JSON backup → restore preserves the legal team", () => {
  for (const [format, species] of [["gen1ou", "tauros"], ["gen9ou", "greattusk"]]) {
    const set = hub.profile(species, format).builds.find((build) => build.valid);
    const validated = hub.checkTeam(hub.Teams.import(set.export), format);
    assert.equal(validated.valid, true);
    const restored = parse(serialize(format, validated.team), format);
    const store = browserStore();
    writeBench(store, format, restored);
    assert.deepEqual(readStore(store)[format], validated.team);
    assert.equal(hub.checkTeam(restored, format).export, validated.export);
  }
});
test("JSON preserves separately legal slots that conflict under Species Clause", () => {
  const set = hub.profile("greattusk", "gen9ou").builds.find((b) => b.valid).set;
  const team = [set, structuredClone(set)];
  assert.equal(hub.checkTeam(team, "gen9ou").valid, false);
  assert.deepEqual(parse(serialize("gen9ou", team), "gen9ou"), team);
});
