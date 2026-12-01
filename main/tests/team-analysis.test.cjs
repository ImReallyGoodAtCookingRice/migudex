/* Prasant Baral | Team matchup, role and format guidance regressions */
const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const vm = require("node:vm");
const { analyzeTeam, eraChart } = require("../domain/team-analysis.js");
const { Dex } = require("../scripts/runtime.cjs");
const hub = require("../scripts/competitive.cjs");

const browser = { window: {} };
vm.runInNewContext(readFileSync(join(__dirname, "../data.js"), "utf8"), browser);
const { damage } = browser.window.POKEDEX_DATA;
const moves = {
  icebeam: { name: "Ice Beam", type: "Ice", category: "Special" },
  blizzard: { name: "Blizzard", type: "Ice", category: "Special" },
  surf: { name: "Surf", type: "Water", category: "Special" },
  psychic: { name: "Psychic", type: "Psychic", category: "Special" },
  tackle: { name: "Tackle", type: "Normal", category: "Physical" },
  tailwind: { name: "Tailwind", type: "Flying", category: "Status" },
  reflect: { name: "Reflect", type: "Psychic", category: "Status" },
  seismictoss: { name: "Seismic Toss", type: "Fighting", category: "Physical", fixedDamage: true },
  aurawheel: { name: "Aura Wheel", type: "Electric", category: "Physical", variableType: true },
  weatherball: { name: "Weather Ball", type: "Normal", category: "Special", variableType: true },
  freezedry: { name: "Freeze-Dry", type: "Ice", category: "Special" },
  flyingpress: { name: "Flying Press", type: "Fighting", category: "Physical" },
  hiddenpowerice: { name: "Hidden Power Ice", type: "Ice", category: "Special" },
};
const set = (species, ...moves) => ({ species, moves });

function analyze(team, options = {}) {
  const gen = options.gen || 9;
  const dex = Dex.mod(`gen${gen}`);
  const catalog = team.map((set) => dex.species.get(set.species))
    .filter((species) => species.exists)
    .map(({id, name, types, baseStats}) => ({id, name, types, stats: baseStats}));
  return analyzeTeam({ team, catalog, moves, gen, damage, mode: "showdown", gameType: "singles", ...options });
}
const row = (result, type) => result.coverage.find((row) => row.type === type);

test("each generation's single-type chart matches every pinned simulator matchup", () => {
  for (let gen = 1; gen <= 9; gen++) {
    const dex = Dex.mod(`gen${gen}`);
    const types = dex.types.all().filter((type) =>
      type.exists && !type.isNonstandard && !["Stellar", "???"].includes(type.name));
    const chart = eraChart(damage, gen);
    assert.equal(Object.keys(chart).length, types.length);
    for (const attack of types) {
      for (const defense of types) {
        const multiplier = dex.getImmunity(attack.name, defense.name)
          ? 2 ** dex.getEffectiveness(attack.name, defense.name) : 0;
        assert.equal(chart[attack.name.toLowerCase()][defense.name.toLowerCase()], multiplier,
          `Gen ${gen} ${attack.name} into ${defense.name}`);
      }
    }
  }
});

test("dual typing compounds damage, preserves immunity and counts members once", () => {
  const result = analyze([set("Gyarados", "Ice Beam", "Blizzard"), set("Swampert", "Surf"), set("Raichu", "Reflect")]);
  assert.deepEqual(row(result, "Electric"), {type: "Electric", weak: 1, resist: 1, immune: 1, attackers: 0});
  assert.equal(row(result, "Dragon").attackers, 1);
  assert.equal(row(result, "Ground").attackers, 2);
  assert.equal(row(result, "Flying").attackers, 1);
  assert.equal(row(result, "Fighting").attackers, 0, "a status move supplies no attacking coverage");
  assert.equal(row(result, "Fire").weak, 0);
  assert.equal(row(result, "Water").resist, 1, "ground weakness cancels water resistance on Swampert");
});

test("fixed and variable damage types do not add coverage; named exceptions use their actual matchups", () => {
  const fixed = analyze([set("Blissey", "Seismic Toss", "Weather Ball"), set("Morpeko", "Aura Wheel")]);
  assert.ok(fixed.coverage.every((row) => row.attackers === 0));
  assert.ok(!fixed.members[0].roles.some((role) => role.id === "offensive"));
  const result = analyze([set("Hawlucha", "Flying Press"), set("Articuno", "Freeze-Dry"),
    set("Raikou", "Hidden Power [Ice]")], {gen: 7});
  assert.equal(row(result, "Water").attackers, 1);
  assert.equal(row(result, "Grass").attackers, 3);
  assert.equal(row(result, "Rock").attackers, 0, "Flying Press also applies Flying's resistance");
  assert.equal(row(result, "Normal").attackers, 1);
});

test("roles require matching attacking stats and moves; fast Pokémon alone are not speed control", () => {
  const result = analyze([
    set("Alakazam", "Psychic"), set("Corviknight", "Tailwind", "Reflect"),
    set("Rampardos", "Tackle"), set("Jolteon", "Tackle"),
  ]);
  const roles = (name) => result.members.find((member) => member.name === name).roles;
  assert.equal(roles("Alakazam")[0].label, "Special attacker");
  assert.match(roles("Alakazam")[0].reason, /Psychic.*135/);
  assert.equal(roles("Rampardos")[0].label, "Physical attacker");
  assert.deepEqual(roles("Corviknight").map((role) => role.id), ["defensive", "support", "speed-control"]);
  assert.match(roles("Corviknight")[0].reason, /typing/);
  assert.deepEqual(roles("Jolteon").map((role) => role.id), ["fast"]);
});

test("the selected play mode changes advice for the same two-member team", () => {
  const team = [set("Gyarados", "Tackle"), set("Pelipper", "Surf")];
  const singles = analyze(team);
  assert.equal(singles.modeLabel, "Singles");
  assert.match(singles.advice[0].detail, /switch/);
  assert.match(singles.advice[1].title, /Electric/);
  assert.match(singles.advice[1].detail, /2 members.*Ground/);
  const doubles = analyze(team, {gameType: "doubles"});
  assert.equal(doubles.modeLabel, "Doubles");
  assert.match(doubles.advice[0].title, /speed control/);
  const partner = analyze([set("Pelipper", "Tailwind"), team[0]], {gameType: "doubles"});
  assert.match(partner.advice[0].detail, /Pelipper.*turn order/);
  assert.equal(analyze(team, {gameType: "triples"}).modeLabel, "Triples");
  const casual = analyze(team, {mode: "games", gameName: "Emerald", gen: 3});
  assert.match(casual.advice[0].detail, /coverage.*acquisition.*Emerald/);
  assert.match(analyze(team, {tier: "1v1"}).advice[0].detail, /Only one Pokémon/);
  assert.doesNotMatch(analyze([set("Tauros", "Tackle")], {gen: 1}).advice[0].detail, /hazard/);
});

test("empty, incomplete and unknown teams are explicit and retain input data", () => {
  const empty = analyze([]);
  assert.deepEqual(empty.advice, []);
  assert.deepEqual(empty.members, []);
  const team = [set("Raichu", "Lost move", "Lost move"), set("Missing species", "Reflect")];
  const original = structuredClone(team);
  const partial = analyze(team);
  assert.deepEqual(partial.unknownMoves, ["Lost move"]);
  assert.deepEqual(partial.unresolvedSpecies, ["Missing species"]);
  assert.deepEqual(partial.advice, []);
  assert.deepEqual(team, original);
});

function fromSavedTeam(format, team) {
  const {gen, gameType, tier} = hub.context(format);
  return analyzeTeam({
    team: JSON.parse(JSON.stringify(team)), catalog: hub.catalog(gen),
    moves: hub.analysisRules(format).moves, damage, gen, gameType, tier,
  });
}

test("analysis resolves aliases and Hidden Power on teams saved by Showdown validation", () => {
  const rotom = hub.Teams.import("Rotom-W\nAbility: Levitate\nEVs: 252 SpA / 252 Spe\n- wisp\n- volt switch\n- hpice\n- tbolt");
  const imported = hub.checkTeam(rotom, "gen7ou");
  assert.equal(imported.valid, true, imported.errors.join(" "));
  const result = fromSavedTeam("gen7ou", imported.team);
  assert.deepEqual(result.unknownMoves, []);
  assert.deepEqual(result.unresolvedSpecies, []);
  assert.ok(result.members[0].roles.some((role) => role.id === "support" && /Will-O-Wisp/.test(role.reason)));
  assert.equal(row(result, "Dragon").attackers, 1);
  assert.equal(row(result, "Water").attackers, 1);
  const raikou = hub.checkSet(set("Raikou", "Hidden Power"), "gen2ou");
  assert.equal(raikou.valid, true);
  assert.equal(raikou.set.hpType, "Dark");
  assert.equal(row(fromSavedTeam("gen2ou", [raikou.set]), "Psychic").attackers, 1);
});

test("older single Special, personal screens and typeless attacks use era mechanics", () => {
  const rby = fromSavedTeam("gen1ou", [set("Alakazam", "Psychic", "Reflect")]);
  const roles = rby.members[0].roles;
  assert.ok(roles.some((role) => role.reason.includes("base Special 135")));
  assert.ok(roles.every((role) => role.id !== "support"));
  for (const format of ["gen3ou", "gen4ou"]) {
    const old = fromSavedTeam(format, [set("Jirachi", "Doom Desire", "Future Sight"), set("Sneasel", "Beat Up")]);
    assert.ok(old.coverage.every((row) => !row.attackers));
  }
  const modern = fromSavedTeam("gen5ou", [set("Jirachi", "Doom Desire", "Future Sight"), set("Sneasel", "Beat Up")]);
  assert.equal(row(modern, "Fighting").attackers, 1);
  assert.equal(row(modern, "Ghost").attackers, 1);
});

test("form-determined moves, adaptive categories and Defense-based attacks use their own evidence", () => {
  const result = fromSavedTeam("gen9ou", [
    set("Ogerpon-Wellspring", "Ivy Cudgel"), set("Tauros-Paldea-Blaze", "Raging Bull"),
    set("Oricorio-Sensu", "Revelation Dance"), set("Corviknight", "Body Press"), set("Necrozma", "Photon Geyser"),
  ]);
  assert.equal(row(result, "Fire").attackers, 1, "Wellspring's Ivy Cudgel is Water-type");
  assert.equal(row(result, "Grass").attackers, 1, "Blaze's Raging Bull is Fire-type");
  assert.equal(row(result, "Ghost").attackers, 1, "Sensu's natural primary type is Ghost");
  assert.match(result.members[3].roles[0].reason, /base Defense/);
  assert.equal(result.members[4].roles[0].label, "Adaptive attacker");
  assert.equal(fromSavedTeam("gen9ou", [set("Nidoran♀", "Tackle")]).unresolvedSpecies.length, 0);
});
