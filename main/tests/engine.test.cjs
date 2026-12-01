/* Prasant Baral | Competitive rules regression checks */
const test = require("node:test");
const assert = require("node:assert/strict");
const hub = require("../scripts/competitive.cjs");
const tauros = () => ({
  species: "Tauros",
  moves: ["Body Slam", "Hyper Beam", "Blizzard", "Earthquake"],
});

test("generation catalog includes every base species and excludes future species", () => {
  const old = hub.catalog(1),
    modern = hub.catalog(9);
  assert.equal(new Set(old.map((p) => p.num)).size, 151);
  assert.equal(new Set(modern.map((p) => p.num)).size, 1025);
  assert.ok(old.every((p) => p.num <= 151));
  assert.throws(() => hub.profile("Victini", "gen1ou"), /did not exist/);
  const future = hub.checkSet(
    { species: "Victini", moves: ["Psychic"] },
    "gen1ou",
  );
  assert.equal(future.valid, false);
});

test("older type and damage category mechanics are retained", () => {
  assert.equal(
    hub.context("gen3ou").dex.moves.get("firepunch").category,
    "Special",
  );
  assert.equal(
    hub.context("gen4ou").dex.moves.get("firepunch").category,
    "Physical",
  );
  assert.deepEqual(hub.catalog(1).find((p) => p.id === "clefable").types, [
    "Normal",
  ]);
  assert.deepEqual(hub.catalog(9).find((p) => p.id === "clefable").types, [
    "Fairy",
  ]);
});

test("Gen 1 normalization omits modern mechanics and preserves caller input", () => {
  const input = tauros(),
    before = structuredClone(input);
  const result = hub.checkSet(input, "gen1ou");
  assert.equal(result.valid, true);
  assert.deepEqual(input, before);
  assert.equal(result.set.item, "");
  assert.equal(result.set.ability, "No Ability");
  assert.ok(
    Object.values(result.set.ivs).every((v) => Math.floor(v / 2) === 15),
  );
  assert.ok(Object.values(result.set.evs).every((v) => v === 252));
  assert.doesNotMatch(result.export, /Ability:|Nature| @ /);
});

test("Gen 2 Hidden Power normalizes linked DVs before export", () => {
  const p = hub.profile("Raikou", "gen2ou");
  const build = p.builds.find(
    (b) => b.valid && b.set.moves.some((m) => m.startsWith("Hidden Power")),
  );
  assert.ok(build, "Raikou has a valid Hidden Power build");
  const dv = Object.fromEntries(
    Object.entries(build.set.ivs).map(([k, v]) => [k, Math.floor(v / 2)]),
  );
  assert.equal(dv.spa, dv.spd);
  assert.equal(
    dv.hp,
    8 * (dv.atk % 2) + 4 * (dv.def % 2) + 2 * (dv.spe % 2) + (dv.spa % 2),
  );
  assert.equal(
    hub.checkSet(hub.Teams.import(build.export)[0], "gen2ou").valid,
    true,
  );
});

test("sourced builds export and import without changing moves or spreads", () => {
  for (const [pokemon, format] of [
    ["Tauros", "gen1ou"],
    ["Great Tusk", "gen9ou"],
    ["Victini", "gen8ou"],
  ]) {
    const build = hub.profile(pokemon, format).builds.find((b) => b.valid);
    assert.ok(build, `${pokemon} has a legal sourced build`);
    const imported = hub.Teams.import(build.export);
    const result = hub.checkSet(imported[0], format);
    assert.equal(result.valid, true, result.errors.join("\n"));
    assert.deepEqual(result.set.moves, build.set.moves);
    for (const stat of hub.stats)
      assert.equal(result.set.evs[stat] || 0, build.set.evs[stat] || 0);
    for (const stat of hub.stats)
      assert.equal(result.set.ivs[stat] ?? 31, build.set.ivs[stat] ?? 31);
  }
});

test("tier bans and impossible moves are not accepted", () => {
  const mewtwo = {
    species: "Mewtwo",
    moves: ["Psychic", "Recover", "Blizzard", "Thunderbolt"],
  };
  assert.equal(hub.checkSet(mewtwo, "gen1ou").valid, false);
  assert.equal(hub.checkSet(mewtwo, "gen1ubers").valid, true);
  assert.equal(
    hub.checkSet(
      { ...tauros(), moves: ["Spore", "Hyper Beam", "Blizzard", "Earthquake"] },
      "gen1ou",
    ).valid,
    false,
  );
});

test("whole-team validation catches duplicate species after individual checks pass", () => {
  const set = hub.checkSet(tauros(), "gen1ou").set;
  assert.equal(hub.checkSet(set, "gen1ou").valid, true);
  const result = hub.checkTeam([set, set], "gen1ou");
  assert.equal(result.valid, false);
  assert.ok(
    result.errors.some((e) => /species|one of each|duplicate/i.test(e)),
    result.errors.join("\n"),
  );
});

test("composite source choices resolve to concrete sets", () => {
  const input = {
    moves: [
      ["Thunderbolt", "Thunder"],
      ["Surf", "Hydro Pump"],
      "Ice Beam",
      "Recover",
    ],
    item: ["Leftovers", "Life Orb"],
    evs: [{ spa: 252, spe: 252, hp: 4 }, { hp: 252 }],
    nature: ["Timid", "Modest"],
  };
  const set = hub.normalize(input, "Starmie", hub.context("gen4ou"));
  assert.equal(set.item, "Leftovers");
  assert.equal(set.nature, "Timid");
  assert.deepEqual(set.moves, ["Thunderbolt", "Surf", "Ice Beam", "Recover"]);
  assert.equal(set.ability, "Illuminate");
  assert.deepEqual(set.evs, { spa: 252, spe: 252, hp: 4 });
});

test("unsupported contexts and invalid team sizes fail explicitly", () => {
  assert.throws(() => hub.context("gen9madeup"), /supported format/);
  assert.throws(() => hub.catalog(10), /1–9/);
  assert.throws(() => hub.checkTeam([], "gen9ou"), /1–6/);
  assert.throws(() => hub.checkTeam(Array(7).fill(tauros()), "gen1ou"), /1–6/);
});

test("source metadata pins its snapshot and references all generations", () => {
  const meta = hub.meta();
  assert.match(meta.provenance.revision, /^[a-f0-9]{40}$/);
  assert.equal(meta.provenance.sources.length, 9);
  assert.ok(
    meta.provenance.sources.every((url) =>
      url.includes(meta.provenance.revision),
    ),
  );
  assert.ok(Number.isFinite(Date.parse(meta.provenance.retrieved)));
  assert.ok(meta.totalSets > 10000);
  assert.ok(meta.formats.every((f) => hub.context(f.id).dex));
});

test("partial legacy IV and EV tables receive generation defaults before validation", () => {
  const diglett = hub
    .profile("Diglett", "gen1lc")
    .builds.find((b) => b.name === "Physical Sweeper");
  assert.ok(diglett);
  assert.equal(diglett.valid, true, diglett.errors.join("\n"));
  assert.equal(diglett.set.ivs.spe, 31);
  assert.equal(diglett.set.ivs.hp, 6);
  const raikou = hub
    .profile("Raikou", "gen2ou")
    .builds.find((b) => b.name === "Phazer");
  assert.equal(raikou.set.evs.spe, 216);
  assert.equal(raikou.set.evs.hp, 252);
});

test("historical matchups exclude types that did not yet exist", () => {
  const rby = hub.profile("Dragonite", "gen1ou").matchups;
  assert.ok(!rby.some((t) => ["Dark", "Steel", "Fairy"].includes(t.type)));
  const gsc = hub.profile("Dragonite", "gen2ou").matchups;
  assert.ok(gsc.some((t) => t.type === "Dark"));
  assert.ok(gsc.some((t) => t.type === "Steel"));
  assert.ok(!gsc.some((t) => t.type === "Fairy"));
  assert.equal(
    hub.profile("Dragonite", "gen6ou").matchups.find((t) => t.type === "Fairy")
      .multiplier,
    2,
  );
});

test("modern EV budgets and impossible abilities are rejected", () => {
  const valid = hub
    .profile("Great Tusk", "gen9ou")
    .builds.find((b) => b.valid).set;
  const overBudget = structuredClone(valid);
  overBudget.evs = { hp: 252, atk: 252, def: 252, spa: 0, spd: 0, spe: 252 };
  assert.equal(hub.checkSet(overBudget, "gen9ou").valid, false);
  const badAbility = structuredClone(valid);
  badAbility.ability = "Wonder Guard";
  assert.equal(hub.checkSet(badAbility, "gen9ou").valid, false);
});
