/* Prasant Baral | Rules-checked starting points for unlisted Pokémon */
const { context, checkSet } = require("./competitive.cjs");
const { toID } = require("./runtime.cjs");

const RECOVERY = new Set([
  "recover",
  "roost",
  "slackoff",
  "softboiled",
  "milkdrink",
  "shoreup",
  "strengthsap",
  "synthesis",
  "morningsun",
  "moonlight",
]);
const UTILITY = new Set([
  "stealthrock",
  "spikes",
  "toxicspikes",
  "rapidspin",
  "defog",
  "thunderwave",
  "willowisp",
  "toxic",
  "leechseed",
  "knockoff",
  "uturn",
  "voltswitch",
  "flipturn",
  "haze",
  "spore",
  "stunspore",
  "encore",
]);
const SETUP = {
  Physical: new Set(["swordsdance", "dragondance", "bulkup", "coil"]),
  Special: new Set(["nastyplot", "calmmind", "quiverdance", "tailglow"]),
};
const CONDITIONAL = new Set([
  "belch",
  "burnup",
  "lastresort",
  "dreameater",
  "focuspunch",
  "steelroller",
  "explosion",
  "selfdestruct",
  "mistyexplosion",
  "finalgambit",
  "counter",
  "mirrorcoat",
  "metalburst",
  "shelltrap",
  "gigaimpact",
  "hyperbeam",
  "frenzyplant",
  "blastburn",
  "hydrocannon",
  "solarbeam",
  "solarblade",
  "skullbash",
  "skyattack",
  "meteorbeam",
  "razorwind",
  "gigatonhammer",
  "steelbeam",
  "memento",
  "healingwish",
  "lunardance",
  "perishsong",
  "destinybond",
]);
const MAX_CHECKS = 160;

function unavailable(message, errors = []) {
  return {
    valid: false,
    set: null,
    export: "",
    errors,
    rationale: [message],
    message,
    origin: "generated",
  };
}

function chooseRole(species) {
  const stats = species.baseStats;
  const category = stats.atk >= stats.spa ? "Physical" : "Special";
  const defensive =
    species.id !== "ditto" &&
    stats.spe < 85 &&
    Math.max(stats.def, stats.spd) >= Math.max(stats.atk, stats.spa) + 12;
  const invest = category === "Physical" ? "atk" : "spa";
  const label =
    species.id === "ditto"
      ? "Transform utility"
      : defensive
        ? "Defensive utility"
        : `${category} attacker`;
  return { category, defensive, invest, label, fast: stats.spe >= 80 };
}

function equipment(species, ctx, role) {
  const { dex, gen } = ctx;
  const natures = {
    Physical: role.fast ? "Jolly" : "Adamant",
    Special: role.fast ? "Timid" : "Modest",
  };
  const set = { species: species.name, moves: [] };
  if (gen >= 3) {
    set.nature = role.defensive
      ? species.baseStats.def >= species.baseStats.spd
        ? "Bold"
        : "Calm"
      : natures[role.category];
    if (role.defensive && role.category === "Physical")
      set.nature = set.nature === "Bold" ? "Impish" : "Careful";
    set.evs = role.defensive
      ? {
          hp: 252,
          [species.baseStats.def >= species.baseStats.spd ? "def" : "spd"]: 252,
          [role.invest]: 4,
        }
      : {
          [role.invest]: 252,
          [role.fast ? "spe" : "hp"]: 252,
          [role.fast ? "hp" : "spd"]: 4,
        };
    if (species.id === "ditto") {
      set.nature = "Relaxed";
      set.evs = { hp: 252, def: 252, spd: 4 };
    }
    if (role.category === "Special") set.ivs = { atk: 0 };
  }
  const names =
    gen < 3
      ? [""]
      : [...new Set(Object.values(species.abilities))].sort(
          (a, b) => dex.abilities.get(b).rating - dex.abilities.get(a).rating,
        );
  const items =
    gen < 2
      ? [""]
      : [
          ...new Set(
            [
              ...(species.requiredItems || []),
              species.requiredItem,
              species.id === "ditto" && "Choice Scarf",
              species.nfe && "Eviolite",
              !role.defensive && role.fast && "Life Orb",
              "Leftovers",
              "Sitrus Berry",
              "",
            ].filter(
              (item) =>
                item === "" ||
                (item &&
                  dex.items.get(item).exists &&
                  dex.items.get(item).gen <= gen),
            ),
          ),
        ];
  return { set, abilities: names, items };
}

function learnable(species, ctx, allowedMoves) {
  const allowed =
    allowedMoves === undefined ? null : new Set(allowedMoves.map(toID));
  const candidates = new Map();
  for (const entry of ctx.dex.species.getFullLearnset(species.id)) {
    for (const [id, sources] of Object.entries(entry.learnset)) {
      if (allowed && !allowed.has(id)) continue;
      const origins = sources.filter((source) => Number(source[0]) <= ctx.gen);
      if (!origins.length) continue;
      const move = ctx.dex.moves.get(id);
      if (!move.exists || move.gen > ctx.gen || move.isZ || move.isMax)
        continue;
      const direct = origins.some(
        (source) => Number(source[0]) === ctx.gen && "LMT".includes(source[1]),
      );
      candidates.set(id, {
        move,
        direct: direct || candidates.get(id)?.direct || false,
      });
    }
  }
  return [...candidates.values()];
}

function score(candidate, species, role, chosen, gen) {
  const move = candidate.move;
  if (chosen.some((m) => m.id === move.id)) return -Infinity;
  if (species.id === "ditto" && move.id === "transform") return 200;
  const attacks = chosen.filter((m) => m.category !== "Status");
  const utility = chosen.filter((m) => m.category === "Status");
  let value = candidate.direct ? 8 : 0;
  if (move.category === "Status") {
    if (RECOVERY.has(move.id)) value += role.defensive ? 115 : 54;
    else if (UTILITY.has(move.id)) value += role.defensive ? 99 : 67;
    else if (SETUP[role.category].has(move.id))
      value += role.defensive ? 36 : 65;
    else value += 12;
    if (!attacks.length) value -= 32;
    if (utility.length) value -= 30 * utility.length;
  } else {
    const accuracy = move.accuracy === true ? 1 : move.accuracy / 100;
    let power = move.basePower;
    if (Array.isArray(move.multihit)) power *= 3;
    else if (typeof move.multihit === "number") power *= move.multihit;
    if (move.damage) power = 70;
    value += Math.min(power, 130) * accuracy * 0.67;
    if (move.category === role.category) value += 23;
    if (species.types.includes(move.type)) value += 27;
    if (UTILITY.has(move.id)) value += 23;
    if (move.type === "Normal" && !species.types.includes("Normal"))
      value -= 22;
    if (move.recoil) value -= 10;
    if (gen === 1 && move.id === "hyperbeam" && !attacks.length) value -= 30;
    if (move.priority > 0) value += 7;
    if (attacks.some((m) => m.type === move.type))
      value -= gen === 1 && move.id === "hyperbeam" ? 25 : 59;
    if (attacks.length >= 2 && !utility.length && role.defensive) value -= 70;
    if (attacks.length >= 3 && !utility.length) value -= 26;
  }
  if (CONDITIONAL.has(move.id) && !(gen === 1 && move.id === "hyperbeam"))
    value -= 72;
  return value;
}

function proposeStarter({ species, format, allowedMoves } = {}) {
  if (
    allowedMoves !== undefined &&
    (!Array.isArray(allowedMoves) ||
      allowedMoves.some((m) => typeof m !== "string"))
  )
    return unavailable(
      "The version-specific move list must contain move names.",
    );
  let ctx;
  try {
    ctx = context(format);
  } catch (error) {
    return unavailable(error.message);
  }
  const mon = ctx.dex.species.get(species);
  if (!mon.exists || mon.num < 1 || mon.gen > ctx.gen)
    return unavailable(
      "This Pokémon did not exist in the selected generation.",
    );
  const candidates = learnable(mon, ctx, allowedMoves);
  if (!candidates.length)
    return unavailable(
      "No learnable moves were found for this Pokémon in the selected move pool.",
    );
  const role = chooseRole(mon),
    equipmentOptions = equipment(mon, ctx, role);
  const chosen = [];
  let base = null,
    lastResult = null,
    attempts = 0,
    firstErrors = [];
  function validate(set) {
    if (++attempts > MAX_CHECKS) return null;
    const result = checkSet(set, format);
    if (!result.valid && !firstErrors.length) firstErrors = result.errors;
    return result;
  }
  // Try a legal starting move, then add coverage and utility one slot at a time.
  while (chosen.length < 4 && attempts < MAX_CHECKS) {
    const ranked = candidates
      .filter(({ move }) => !chosen.some((m) => m.id === move.id))
      .sort(
        (a, b) =>
          score(b, mon, role, chosen, ctx.gen) -
            score(a, mon, role, chosen, ctx.gen) ||
          a.move.name.localeCompare(b.move.name),
      );
    let found = false;
    for (const { move } of ranked) {
      const moves = [...chosen.map((m) => m.name), move.name];
      if (base) {
        const result = validate({ ...base, moves });
        if (result?.valid) {
          lastResult = result;
          chosen.push(move);
          found = true;
          break;
        }
      } else {
        for (const ability of equipmentOptions.abilities) {
          for (const item of equipmentOptions.items) {
            const seed = { ...equipmentOptions.set, ability, item, moves };
            const result = validate(seed);
            if (result?.valid) {
              base = seed;
              lastResult = result;
              chosen.push(move);
              found = true;
              break;
            }
            if (attempts >= MAX_CHECKS) break;
          }
          if (found || attempts >= MAX_CHECKS) break;
        }
        if (found) break;
      }
      if (attempts >= MAX_CHECKS) break;
    }
    if (!found) break;
  }
  if (!lastResult)
    return unavailable(
      "No legal starter was found within this format and move pool.",
      firstErrors,
    );
  const stab = chosen
    .filter((m) => m.category !== "Status" && mon.types.includes(m.type))
    .map((m) => m.name);
  const utility = chosen
    .filter((m) => m.category === "Status" || UTILITY.has(m.id))
    .map((m) => m.name);
  const rationale = [
    `${role.label}: selected from ${mon.name}’s generation-specific base stats and learnset.`,
    stab.length
      ? `Same-type attacks: ${stab.join(", ")}.`
      : "This movepool did not supply a selected same-type attack.",
    utility.length
      ? `Utility options: ${utility.join(", ")}.`
      : "Coverage uses different attack types where legal.",
    `${chosen.length} legal move${chosen.length === 1 ? "" : "s"} selected${allowedMoves === undefined ? "" : " from the supplied game-version move list"}. This generated starting point has not been battle-tested.`,
  ];
  return { ...lastResult, origin: "generated", role: role.label, rationale };
}
module.exports = { proposeStarter };
