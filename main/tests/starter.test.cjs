/* Prasant Baral | Generated starter checks */
const test = require("node:test");
const assert = require("node:assert/strict");
const { proposeStarter } = require("../scripts/starter.cjs");
const { checkSet, Teams } = require("../scripts/competitive.cjs");

function usable(options) {
  const result = proposeStarter(options);
  assert.equal(result.valid, true, result.errors.join("\n"));
  assert.equal(result.origin, "generated");
  assert.ok(Array.isArray(result.rationale) && result.rationale.length);
  assert.equal(
    checkSet(Teams.import(result.export)[0], options.format).valid,
    true,
  );
  return result;
}

test("RBY starter uses era mechanics and a concrete legal set", () => {
  const result = usable({ species: "Tauros", format: "gen1ou" });
  assert.equal(result.set.moves.length, 4);
  assert.ok(
    result.set.moves.includes("Body Slam") ||
      result.set.moves.includes("Hyper Beam"),
  );
  assert.doesNotMatch(result.export, /Nature|Ability:| @ /);
});

test("modern starter selects an ability, item, spread and role", () => {
  const result = usable({ species: "Great Tusk", format: "gen9ou" });
  assert.equal(result.set.ability, "Protosynthesis");
  assert.ok(result.set.item);
  assert.equal(result.set.moves.length, 4);
  assert.equal(result.set.evs.atk, 252);
  assert.ok(
    result.set.moves.some((m) =>
      ["Close Combat", "Headlong Rush", "Earthquake"].includes(m),
    ),
  );
  assert.equal(result.role, "Physical attacker");
});

test("game move lists restrict proposals including empty or incompatible pools", () => {
  const allowed = ["Quick Attack", "Thunderbolt"];
  const result = usable({
    species: "Pikachu",
    format: "gen1ou",
    allowedMoves: allowed,
  });
  assert.equal(result.set.moves.length, 2);
  assert.ok(result.set.moves.every((m) => allowed.includes(m)));
  assert.equal(
    proposeStarter({ species: "Pikachu", format: "gen1ou", allowedMoves: [] })
      .valid,
    false,
  );
  assert.equal(
    proposeStarter({
      species: "Magikarp",
      format: "gen1ou",
      allowedMoves: ["Spore"],
    }).valid,
    false,
  );
});

test("narrow movepools preserve actual options, including only one move", () => {
  const ditto = usable({ species: "Ditto", format: "gen9ou" });
  assert.deepEqual(ditto.set.moves, ["Transform"]);
  assert.equal(ditto.set.ability, "Imposter");
  assert.equal(ditto.set.item, "Choice Scarf");
  const karp = usable({ species: "Magikarp", format: "gen1ou" });
  assert.ok(karp.set.moves.length < 4);
  assert.ok(karp.set.moves.every((m) => ["Splash", "Tackle"].includes(m)));
});

test("species bans and nonexistent species never produce a recommended build", () => {
  const banned = proposeStarter({ species: "Mewtwo", format: "gen1ou" });
  assert.equal(banned.valid, false);
  assert.equal(banned.set, null);
  assert.ok(banned.errors.some((e) => /Uber|banned/i.test(e)));
  assert.equal(
    proposeStarter({ species: "Victini", format: "gen1ou" }).valid,
    false,
  );
  assert.equal(
    proposeStarter({ species: "Tauros", format: "gen1fake" }).valid,
    false,
  );
});
