/* Prasant Baral | Battle plans must have a learnable move that performs their job. */
"use strict";
const { toID } = require("./runtime.cjs");

const plans = [
  ["trap", "Trapping and disruption", "defense", ["firespin", "infestation", "magmastorm", "whirlpool"], "keeps a target in while residual damage accumulates"],
  ["fakeout", "Doubles Fake Out lead", "support", ["fakeout"], "can flinch an eligible target on the user’s first turn on the field, opening a turn for its partner"],
  ["guard", "Doubles team guard", "support", ["wideguard", "quickguard"], "shields your side from the matching class of incoming moves"],
  ["redirect", "Partner protection", "support", ["followme", "ragepowder"], "redirects eligible single-target attacks away from the partner"],
  ["tailwind", "Tailwind speed control", "speed", ["tailwind"], "helps teammates act earlier for the next several turns"],
  ["room", "Trick Room setter", "speed", ["trickroom"], "reverses Speed order within each priority bracket, giving slow teammates an opening"],
  ["hazards", "Entry hazard setter", "support", ["stealthrock", "spikes", "toxicspikes", "stickyweb"], "punishes opponents that switch in"],
  ["removal", "Hazard removal", "support", ["rapidspin", "mortalspin", "defog", "tidyup"], "clears entry hazards so teammates can switch more safely"],
  ["screens", "Team screens", "support", ["auroraveil", "reflect", "lightscreen"], "reduces damage for teammates while the screen is active"],
  ["phaze", "Phazing and control", "defense", ["whirlwind", "roar", "dragontail", "circlethrow"], "forces out an eligible target and removes its boosts"],
  ["setup", "Setup cleaner", "offense", ["dragondance", "quiverdance", "swordsdance", "nastyplot", "shellsmash", "calmmind", "bulkup", "coil", "victorydance", "bellydrum"], "trades an immediate attack for stronger follow-up attacks"],
  ["pivot", "Switching pivot", "support", ["uturn", "voltswitch", "flipturn", "partingshot", "chillyreception", "teleport"], "switches the user out, letting you bring a teammate into the matchup"],
  ["recovery", "Sustained attacker", "defense", ["recover", "roost", "slackoff", "softboiled", "milkdrink", "shoreup", "synthesis", "morningsun", "moonlight", "strengthsap"], "restores HP so this Pokémon can contribute across several turns"],
  ["status", "Status control", "support", ["spore", "willowisp", "thunderwave", "glare", "nuzzle", "stunspore", "toxic"], "disrupts a susceptible opponent and creates an opening for a teammate"],
];
const choice = {
  choiceband: ["physical-breaker", "Choice Band wallbreaker", "offense"],
  choicespecs: ["special-breaker", "Choice Specs wallbreaker", "offense"],
  choicescarf: ["scarf", "Choice Scarf revenge killer", "speed"],
};
const ids = (set) => set.moves.map(toID);
const fieldMove = (id, gen) => !(id === "defog" && gen < 6 || id === "teleport" && gen < 8);
function classify(set, ctx) {
  const moves = ids(set);
  if (moves.includes("transform")) return { key: "transform", role: "Transform utility", goal: "support", reason: "Transform copies the target’s form and moves, so the matchup determines this Pokémon’s job." };
  const item = choice[toID(set.item)];
  if (item && moves.filter((name) => ctx.dex.moves.get(name).category !== "Status").length > 1) {
    const effect = item[0] === "scarf" ? "Speed" : item[0] === "special-breaker" ? "Special Attack" : "Attack";
    return { key: item[0], role: item[1], goal: item[2], reason: `${set.item} increases ${effect} and locks the selected move until switching. Choose the opening move with the opponent’s switch-in in mind.` };
  }
  for (const [key, role, goal, anchors, text] of plans) {
    const index = moves.findIndex((id) => anchors.includes(id) && fieldMove(id, ctx.gen));
    if (index >= 0) return { key: key === "setup" && categorySetups.Special.includes(moves[index]) ? "special-setup" : key, role, goal, reason: `${set.moves[index]} ${text}.` };
  }
  const categories = set.moves.map((name) => ctx.dex.moves.get(name).category);
  const physical = categories.filter((x) => x === "Physical").length;
  const special = categories.filter((x) => x === "Special").length;
  const role = physical && special ? "Mixed attacker" : physical ? "Physical attacker" : special ? "Special attacker" : "Utility";
  return { key: toID(role), role, goal: role === "Utility" ? "support" : "offense", reason: `${set.moves.join(" / ")} gives this set its ${role.toLowerCase()} role.` };
}

// Explain the cost of the role the player actually sees. Generated recipes may
// share attacks with several archetypes, so use their assigned role first.
function drawback(set, key, ctx) {
  const moves = set.moves.map(name => ctx.dex.moves.get(name));
  const planKey = key === "special-setup" ? "setup" : key;
  const plan = plans.find(([id]) => id === planKey);
  const anchor = plan && moves.find(move => plan[3].includes(move.id) && fieldMove(move.id, ctx.gen));
  if (anchor) {
    switch (planKey) {
    case "phaze":
      return anchor.priority < 0
        ? `${anchor.name} has negative priority. Keep enough HP to take the opponent’s hit before forcing a switch.`
        : `${anchor.name} needs an eligible opposing reserve to force a switch. It cannot dislodge the last Pokémon.`;
    case "trap":
      return `Switching out cuts short the pressure from ${anchor.name}. Check that the target cannot force you to leave.`;
    case "fakeout":
      return `After your first turn on the field, ${anchor.name} fails until you switch out and return.`;
    case "guard":
      return anchor.id === "wideguard"
        ? "Wide Guard leaves your partner exposed to single-target attacks."
        : "Quick Guard leaves your partner exposed to attacks at ordinary priority.";
    case "redirect":
      return `${anchor.name} cannot redirect spread moves. Both active Pokémon can still take damage.`;
    case "tailwind":
      return "Tailwind has a limited duration. Protect and defensive switches can use up your team’s attacking turns.";
    case "room":
      return "Trick Room has negative priority. A knockout or flinch can interrupt the setter before turn order changes.";
    case "hazards":
      return `${anchor.name} rewards future switches. Clicking it gives the active foe a turn to attack or set up.`;
    case "removal":
      return anchor.category === "Status"
        ? `Spending a turn on ${anchor.name} gives the opposing hazard setter a chance to attack or lay hazards again.`
        : `${anchor.name} needs to connect to clear hazards. An immune switch-in can keep them on the field.`;
    case "screens":
      return `${anchor.name} costs a turn to set. A critical hit can bypass its damage reduction.`;
    case "setup":
      return anchor.id === "bellydrum"
        ? "Belly Drum costs half your maximum HP. Check that you can survive the next hit."
        : `Using ${anchor.name} leaves the opponent a turn to attack. A forced switch can erase the boosts.`;
    case "pivot":
      return `Check which teammate can safely enter after ${anchor.name}. A fast pivot can pass the incoming hit to that teammate.`;
    case "recovery":
      return `Using ${anchor.name} leaves the opponent free to switch or set up that turn.`;
    case "status":
      return `An opponent that already has a major status condition usually gives ${anchor.name} no new status to inflict.`;
    }
  }
  if (key === "transform") return "Transform keeps your own HP. Copying a bulky target can still leave you easier to knock out.";
  if (choice[toID(set.item)]) return `${set.item} normally locks you into your first move. A resistant switch-in can force you to give up a turn switching out.`;
  if (toID(set.ability) === "multiscale") return "Multiscale needs full HP. Entry hazards or residual damage can remove that buffer before the next attack.";
  const recoil = moves.find(move => move.recoil);
  if (recoil && !["rockhead", "magicguard"].includes(toID(set.ability))) return `${recoil.name} costs HP through recoil. Repeated attacks shorten the time you can stay in.`;
  if (toID(set.item) === "lifeorb" && !["magicguard", "sheerforce"].includes(toID(set.ability))) return "Life Orb chip accumulates on damaging hits. Reserve enough HP for a second attack or a later switch-in.";
  const attack = moves.find(move => move.category !== "Status");
  return attack
    ? `If ${attack.name} falls short of a knockout, the opposing attacker can retaliate. Check the damage range before staying in.`
    : "A utility turn gives the opponent an opportunity to attack. Preserve a teammate that can exploit the opening.";
}

function movePool(mon, ctx) {
  const result = new Map();
  for (const entry of ctx.dex.species.getFullLearnset(mon.id)) {
    for (const [id, origins] of Object.entries(entry.learnset)) {
      if (result.has(id) || !origins.some((x) => Number(x[0]) >= ctx.validator.minSourceGen && Number(x[0]) <= ctx.gen && "LMTE".includes(x[1]))) continue;
      const m = ctx.dex.moves.get(id);
      if (m.exists && m.gen <= ctx.gen && !m.isZ && !m.isMax && !m.isNonstandard) result.set(id, m);
    }
  }
  return result;
}

// Prefer accurate, immediately usable attacks. One-turn effects and unique move
// dependencies belong to curated/source sets unless explicitly supported here.
const conditional = new Set(("belch burnup lastresort dreameater focuspunch steelroller explosion selfdestruct mistyexplosion finalgambit " +
  "gigaimpact hyperbeam frenzyplant blastburn hydrocannon solarbeam solarblade skullbash skyattack meteorbeam " +
  "steelbeam outrage petaldance thrash shelltrap synchronoise terrainpulse terablast " +
  "poltergeist dreameater futuresight doomdesire suckerpunch fakeout firstimpression superpower overheat dracometeor leafstorm fleurcannon naturalgift fling foulplay bodypress").split(" "));
const categorySetups = {
  Special: ["quiverdance", "nastyplot", "calmmind", "shellsmash"],
  Physical: ["bellydrum", "dragondance", "swordsdance", "victorydance", "bulkup", "coil", "shellsmash"],
};
function recipes(mon, ctx, input, access) {
  const { gen, gameType, dex } = ctx;
  const game = input.mode === "games";
  const pair = gameType !== "singles";
  const pool = movePool(mon, ctx);
  const stats = mon.baseStats;

  const bulky = stats.hp + Math.max(stats.def, stats.spd) >= 155;
  const candidates = [];
  const level = input.resources.level;
  const locks = input.locks;
  const required = (locks.moves || []).map((name) => pool.get(toID(name)));
  if (required.some((m) => !m)) return [];
  const available = (id) => {
    const evidence = game && access.move(id);
    if (!evidence) return 0;
    if (evidence.access.status === "build-now") return 35;
    if (input.resources.policy === "now") return -Infinity;
    return evidence.status === "recorded" ? 0 : -65;
  };
  const attacks = [...pool.values()].filter((m) => m.category !== "Status" && (m.basePower >= 35 || m.multihit) &&
    !conditional.has(m.id) && !m.flags.charge && !m.flags.recharge && !m.selfdestruct && m.target !== "allySide" &&
    !(m.id === "aurawheel" && !mon.id.startsWith("morpeko")));
  function attackScore(m, selected, attackCategory, equipment) {
    const power = Math.min(125, m.basePower * (Array.isArray(m.multihit) ? 3 : m.multihit || 1));
    const accuracy = m.accuracy === true ? 1 : m.accuracy / 100;
    const hasType = selected.some((n) => n.category !== "Status" && n.type === m.type);
    return power * accuracy + (m.category === attackCategory ? 40 : 0) + (mon.types.includes(m.type) ? 33 : 0) +
      (m.priority > 0 ? (equipment === "Choice Scarf" ? -20 : 12) : 0) - (m.recoil ? 26 : 0) - (m.type === "Normal" && !mon.types.includes("Normal") && m.priority <= 0 ? 25 : 0) - (accuracy < 0.85 ? 18 : 0) - (hasType ? 58 : 0) +
      (pair && m.target === "allAdjacentFoes" ? 12 : 0) - (pair && m.target === "allAdjacent" ? 14 : 0) +
      available(m.name);
  }
  const abilityOptions = Object.values(mon.abilities).filter(Boolean);
  const ownedAbility = abilityOptions.find((a) => toID(a) === toID(input.resources.ability));
  const ability = locks.ability || ownedAbility || (game ? abilityOptions[0] : abilityOptions.sort((a,b) => dex.abilities.get(b).rating - dex.abilities.get(a).rating)[0]);
  // Huge Power and Pure Power double the actual Attack stat; at level 50 this
  // gives even low-base-Attack species such as Azumarill a physical role.
  const physicalPower = stats.atk * (["hugepower","purepower"].includes(toID(ability)) ? 2 : toID(ability) === "hustle" ? 1.5 : 1) +
    (["hugepower","purepower"].includes(toID(ability)) ? 30 : 0);
  const category = physicalPower >= stats.spa ? "Physical" : "Special";
  function create(key, anchor, goal, label, attackCategory = category, equipment) {
    const stat = attackCategory === "Physical" ? "atk" : "spa";
    if (equipment && (gen < 2 || dex.items.get(equipment).gen > gen || mon.requiredItem || mon.requiredItems?.length ||
      (locks.item !== undefined && toID(locks.item) !== toID(equipment)))) return;
    if (anchor && available(anchor.name) === -Infinity) return;
    const selected = [...required];
    function add(m) { if (m && selected.length < 4 && !selected.includes(m)) selected.push(m); }
    add(anchor);
    if (anchor && !selected.includes(anchor)) return;
    if (key === "trap") add(pool.get("encore"));
    if (key === "screens") add(pool.get(anchor.id === "reflect" ? "lightscreen" : "reflect"));
    if (["tailwind", "redirect", "guard", "fakeout", "room"].includes(key) || key === "screens" && pair) add(pool.get("protect"));
    if (key === "status" || key === "trap" || key === "hazards" || key === "phaze") {
      const recovery = plans.find(([k]) => k === "recovery")[3];
      add(recovery.map((id) => pool.get(id)).find((m) => m && available(m.name) !== -Infinity));
    }
    while (selected.length < 4) {
      const specialized = ["setup","physical-breaker","special-breaker","scarf"].includes(key);
      const ranked = attacks.filter((m) => !selected.includes(m) && (!specialized || m.category === attackCategory))
        .map((m) => ({m, score: attackScore(m, selected, attackCategory, equipment)}));
      ranked.sort((a,b) => b.score - a.score || a.m.id.localeCompare(b.m.id));
      if (!Number.isFinite(ranked[0]?.score)) break;
      add(ranked[0].m);
    }
    if (!selected.some((m) => m.category !== "Status") || selected.length < 2) return;
    if ((equipment || key === "setup") && selected.filter((m) => m.category === attackCategory).length < 2) return;
    const set = { species: mon.name, moves: selected.map((m) => m.name) };
    if (game && level) set.level = level;
    const defensive = ["defense","support"].includes(goal) || key === "room";
    if (gen >= 3) {
      const bulk = stats.def >= stats.spd ? "def" : "spd";
      set.nature = locks.nature || (defensive ? (attackCategory === "Physical" ? (bulk === "def" ? "Impish" : "Careful") : (bulk === "def" ? "Bold" : "Calm")) :
        (attackCategory === "Physical" ? (stats.spe >= 85 ? "Jolly" : "Adamant") : (stats.spe >= 85 ? "Timid" : "Modest")));
      const fast = stats.spe >= 70 && key !== "room";
      set.evs = locks.evs || (defensive ? { hp: 252, [bulk]: 252, [stat]: 4 } : { [stat]: 252, [fast ? "spe" : "hp"]: 252, [fast ? "hp" : "spd"]: 4 });
      set.ability = ability;
    }
    if (gen >= 2) {
      const signatureItem = mon.id === "pikachu" ? "Light Ball" : toID(ability) === "poisonheal" ? "Toxic Orb" :
        toID(ability) === "guts" && attackCategory === "Physical" ? "Flame Orb" : anchor?.id === "bellydrum" ? "Sitrus Berry" : null;
      const wanted = mon.requiredItem || mon.requiredItems?.[0] || equipment || signatureItem || (mon.nfe ? "Eviolite" :
        key === "screens" ? "Light Clay" : defensive ? "Leftovers" : game ? "Sitrus Berry" : "Life Orb");
      set.item = locks.item ?? (dex.items.get(wanted).gen <= gen ? wanted : "Leftovers");
      if (game && !mon.requiredItem && !mon.requiredItems && locks.item == null && input.resources.items &&
          !input.resources.items.some((i) => toID(i) === toID(set.item))) {
        set.item = ["Leftovers", "Sitrus Berry", "Oran Berry"].find((item) =>
          dex.items.get(item).gen <= gen && input.resources.items.some((i) => toID(i) === toID(item))) || "";
      }
    }
    if (choice[toID(set.item)] && selected.some((m) => m.category === "Status")) return;
    if (toID(set.item) === "assaultvest" && selected.some((m) => m.category === "Status")) return;
    if (gen >= 9) set.teraType = locks.teraType || input.resources.teraType || mon.types[0];
    const actual = classify(set, ctx);
    if (anchor && !ids(set).includes(anchor.id)) return;
    if (equipment && toID(set.item) !== toID(equipment)) return;
    const recipe = plans.find(([k]) => k === key);
    const reason = recipe ? `${anchor.name} ${recipe[4]}.` : actual.reason;
    const rationale = [reason];
    if (selected.some((m) => m.id === "gigatonhammer")) rationale.push("Gigaton Hammer provides a strong Steel attack. Alternate it with another move before using it again.");
    candidates.push({ set, title: label || actual.role, rationale, kind: "generated", key: key === "setup" && attackCategory === "Special" ? "special-setup" : recipe ? key : actual.key, goal, role: label || actual.role });
  }
  create("attack", null, "offense");
  if (!game && mon.id !== "pikachu" && !["poisonheal","guts"].includes(toID(ability))) {
    if (physicalPower >= 85) create("physical-breaker",null,"offense","Choice Band wallbreaker","Physical","Choice Band");
    if (stats.spa >= 85) create("special-breaker",null,"offense","Choice Specs wallbreaker","Special","Choice Specs");
    if (stats.spe >= 65 && Math.max(physicalPower,stats.spa) >= 90) create("scarf",null,"speed","Choice Scarf revenge killer",category,"Choice Scarf");
  }
  for (const [key, label, goal, anchors] of plans) {
    if (["redirect", "guard", "fakeout", "tailwind", "room"].includes(key) && !pair) continue;
    if (game && ["hazards", "phaze", "trap", "removal"].includes(key)) continue;
    if (pair && ["hazards", "phaze", "trap", "removal"].includes(key)) continue;
    if (["recovery", "trap", "phaze"].includes(key) && !bulky) continue;
    if (key === "room" && stats.spe > 65 || key === "setup" && Math.max(stats.atk, stats.spa) < 70) continue;
    const options = anchors.filter((id) => fieldMove(id, gen) && (key !== "setup" || categorySetups[category].includes(id)) &&
      (id !== "auroraveil" || ["snowwarning"].includes(toID(ability)) || input.team.some((s) => toID(s.ability) === "snowwarning")));
    const eligible = options.map((id) => pool.get(id)).filter(Boolean).sort((a,b) => available(b.name) - available(a.name));
    if (eligible[0]) create(key, eligible[0], goal, label);
    if (key === "setup" && Math.min(physicalPower,stats.spa) >= 85) {
      const alternate = category === "Physical" ? "Special" : "Physical";
      const anchor = categorySetups[alternate].map((id) => pool.get(id)).find((m) => m && available(m.name) !== -Infinity);
      if (anchor) create(key,anchor,goal,`${alternate} setup cleaner`,alternate);
    }
  }
  return candidates;
}
module.exports = { recipes, classify, drawback };
