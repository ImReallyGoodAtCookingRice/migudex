/* Prasant Baral | Team analysis from selected moves and generation-specific base stats */
"use strict";

const MiguTeamAnalysis = (() => {
  /** @typedef {{name:string, type:string, category:string, fixedDamage?:boolean, variableType?:boolean}} Move */
  /** @typedef {{id:string, name:string, types:string[], stats:Record<string,number>}} Species */
  /** @typedef {{id:string, label:string, reason:string}} Role */
  /** @typedef {{type:string, weak:number, resist:number, immune:number, attackers:number}} CoverageRow */

  const introduced = { dark: 2, steel: 2, fairy: 6 };
  const historicRules = [
    { first: 1, last: 1, changes: { bug: {poison: 2}, ghost: {psychic: 0}, ice: {fire: 1}, poison: {bug: 2} } },
    { first: 2, last: 5, changes: { dark: {steel: 0.5}, ghost: {steel: 0.5} } },
  ];
  const idOf = (name) => String(name).normalize("NFKD").toLowerCase()
    .replace(/♀/g, "f").replace(/♂/g, "m").replace(/[^a-z0-9]/g, "");
  const title = (type) => type.charAt(0).toUpperCase() + type.slice(1);

  /** Build an attack × defense chart from data.js. Older eras override only changed cells. */
  function eraChart(damage, gen) {
    const types = Object.keys(damage).filter((type) => (introduced[type] || 1) <= gen);
    const patch = historicRules.find((rules) => gen >= rules.first && gen <= rules.last)?.changes;
    return Object.fromEntries(types.map((attack) => [attack, Object.fromEntries(
      types.map((defense) => [defense, patch?.[attack]?.[defense] ?? damage[attack][defense]]),
    )]));
  }

  function incomingMultiplier(chart, attack, types) {
    return types.reduce((value, type) => value * chart[attack][type.toLowerCase()], 1);
  }

  const speedControl = new Set([
    "tailwind", "trickroom", "icywind", "electroweb", "thunderwave", "glare",
    "stunspore", "stickyweb", "stringshot", "scaryface", "bulldoze", "rocktomb",
    "drumbeating", "lowsweep", "cottonspore", "nuzzle",
  ]);
  const utilityGroups = [
    [["stealthrock", "spikes", "toxicspikes", "stickyweb"], "puts pressure on opposing switch-ins"],
    [["lightscreen", "reflect", "auroraveil"], "can reduce incoming damage for the team"],
    [["followme", "ragepowder"], "can redirect an attack away from a partner"],
    [["helpinghand", "coaching"], "can increase a partner’s damage"],
    [["wideguard", "quickguard"], "can shield allies from incoming attacks"],
    [["healbell", "aromatherapy"], "can clear teammates’ status conditions"],
    [["wish", "lifedew", "healpulse", "pollenpuff"], "can restore a teammate’s HP"],
    [["haze", "encore", "taunt", "spore", "willowisp", "fakeout", "partingshot"], "can disrupt an opponent’s attack or setup"],
  ];
  const utility = new Map(utilityGroups.flatMap(([ids, reason]) => ids.map((id) => [id, reason])));
  const partnerSupport = new Set([
    "followme", "ragepowder", "helpinghand", "coaching", "wideguard", "quickguard",
    "lifedew", "healpulse", "pollenpuff",
  ]);
  const adaptiveCategory = new Set(["photongeyser", "lightthatburnsthesky", "shellsidearm", "terablast", "terastarstorm"]);
  const oldTypeless = new Set(["futuresight", "doomdesire", "beatup"]);
  const hazardRemoval = (id, gen) =>
    ["rapidspin", "mortalspin", "tidyup"].includes(id) || (gen >= 6 && id === "defog");

  function selectedMove(moves, name, set, species, gen) {
    const key = idOf(name);
    if (!Object.hasOwn(moves, key)) return null;
    const move = moves[key];
    const id = idOf(move.name);
    if (id === "hiddenpower" && set.hpType) {
      const typed = moves["hiddenpower" + idOf(set.hpType)];
      if (typed) return typed;
    }
    if (gen <= 4 && oldTypeless.has(id)) return {...move, type: "???"};
    if (!move.variableType || !species) return move;
    // Use stable natural form typing when a selected move's simulator hook depends on it.
    if (id === "revelationdance") return {...move, type: species.types[0], variableType: false};
    if (id === "ivycudgel" || id === "ragingbull") {
      const usesForm = id === "ivycudgel" ? species.id.startsWith("ogerpon") : species.id.startsWith("taurospaldea");
      return {...move, type: usesForm ? species.types.at(-1) : move.type, variableType: false};
    }
    return move;
  }

  // Fixed-damage, status and variable-type moves cannot establish reliable super-effective coverage.
  function isTypedAttack(move) {
    return move.category !== "Status" && !move.fixedDamage && !move.variableType;
  }

  function superEffective(move, defense, chart) {
    const attackType = move.type.toLowerCase();
    if (!isTypedAttack(move) || !chart[attackType]) return false;
    const id = idOf(move.name);
    if (id === "freezedry" && defense === "water") return true;
    if (id === "flyingpress") return chart[attackType][defense] * chart.flying[defense] > 1;
    return chart[attackType][defense] > 1;
  }

  /**
   * Roles describe evidence, not a validated set or battle outcome. An attacking stat of
   * 95+ needs a matching selected move. Bulk uses HP + the better defense (185+, or 165+
   * with at least four resistances/immunities). Named utility and speed-control moves
   * are separate signals. Speed alone can identify a fast option, never speed control.
   * @param {Species} species @param {Move[]} moves
   */
  function identifyRoles(species, moves, chart, gen, partnerBattle) {
    const stats = species.stats;
    const roles = [];
    const ownStatAttack = (category) => moves.find((move) =>
      move.category === category && !move.fixedDamage &&
      !["bodypress", "foulplay", "finalgambit", "bide"].includes(idOf(move.name)) &&
      !adaptiveCategory.has(idOf(move.name)) && !(gen <= 4 && idOf(move.name) === "beatup"));
    const physical = stats.atk >= 95 && ownStatAttack("Physical");
    const special = stats.spa >= 95 && ownStatAttack("Special");
    const specialStat = gen === 1 ? "Special" : "Sp. Atk";
    if (physical && special) {
      roles.push({id: "offensive", label: "Mixed attacker", reason: `Base Attack ${stats.atk} backs ${physical.name}. Base ${specialStat} ${stats.spa} backs ${special.name}.`});
    } else if (physical || special) {
      roles.push(physical
        ? {id: "offensive", label: "Physical attacker", reason: `${physical.name} uses base Attack ${stats.atk}.`}
        : {id: "offensive", label: "Special attacker", reason: `${special.name} uses base ${specialStat} ${stats.spa}.`});
    } else if (stats.def >= 95 && moves.some((move) => idOf(move.name) === "bodypress")) {
      roles.push({id: "offensive", label: "Body Press attacker", reason: `Body Press uses base Defense ${stats.def} to deal damage.`});
    } else if (Math.max(stats.atk, stats.spa) >= 95) {
      const adaptive = moves.find((move) => adaptiveCategory.has(idOf(move.name)));
      if (adaptive) roles.push({id: "offensive", label: "Adaptive attacker", reason: `${adaptive.name} can use a different damage category depending on battle conditions.`});
    }
    const resists = Object.keys(chart).filter((type) => incomingMultiplier(chart, type, species.types) < 1);
    const betterDefense = Math.max(stats.def, stats.spd);
    const bulk = stats.hp + betterDefense;
    if (bulk >= 185 || (bulk >= 165 && resists.length >= 4)) {
      const defenseLabel = stats.def >= stats.spd ? "Defense" : gen === 1 ? "Special" : "Sp. Def";
      roles.push({id: "defensive", label: "Defensive", reason: `Base HP ${stats.hp} and ${defenseLabel} ${betterDefense}. Its typing reduces damage from ${resists.length} attacking types.`});
    }
    for (const move of moves) {
      const id = idOf(move.name);
      if (!partnerBattle && partnerSupport.has(id)) continue;
      if (gen === 1 && ["lightscreen", "reflect"].includes(id)) continue;
      const reason = hazardRemoval(id, gen) ? "can clear entry hazards" : utility.get(id);
      if (reason) {
        roles.push({id: "support", label: "Support", reason: `${move.name} ${reason}.`});
        break;
      }
    }
    const speed = moves.find((move) => speedControl.has(idOf(move.name)));
    if (speed) roles.push({id: "speed-control", label: "Speed control", reason: `${speed.name} can change the order in which battlers move.`});
    if (!roles.length && stats.spe >= 100) {
      roles.push({id: "fast", label: "Fast option", reason: `Base Speed ${stats.spe} can help it move first.`});
    }
    if (!roles.length) roles.push({
      id: "flexible", label: "Unassigned",
      reason: "Its base stats and recognized moves do not identify a specialist role.",
    });
    return roles;
  }

  function formatAdvice({modeLabel, members, moveIds, coverage, chart, gen, gameName}) {
    const partnerMode = ["Doubles", "Triples"].includes(modeLabel);
    if (modeLabel === "Game era") {
      const gaps = coverage.filter((row) => !row.attackers);
      const options = Object.entries(chart).map(([type, row]) => ({
        type: title(type), targets: gaps.filter((gap) => row[gap.type.toLowerCase()] > 1),
      })).sort((a, b) => b.targets.length - a.targets.length);
      const best = options[0];
      const game = gameName || "your game";
      if (best?.targets.length) return {
        title: `Look for a ${best.type} attack`,
        detail: `It would add super-effective coverage against ${best.targets.map((row) => row.type).join(", ")}. Check move acquisition in ${game} to see when a party member can learn it.`,
      };
      return {title: "Check move access", detail: `Your selected attacks cover every single type. Review level, TM and tutor entries in ${game} to plan when each move comes online.`};
    }
    if (partnerMode) {
      const setter = members.find((member) => member.roles.some((role) => role.id === "speed-control"));
      return setter
        ? {title: "Plan the move order", detail: `${setter.name} carries speed control. Pair it with an attacker that benefits from the resulting turn order and check which partner acts first.`}
        : {title: "Plan speed control", detail: `In ${modeLabel.toLowerCase()}, two allies can coordinate on the same turn. A move that changes turn order can help a partner attack before an opponent.`};
    }
    if (modeLabel === "1v1") return {
      title: "Choose a self-sufficient lead",
      detail: "Only one Pokémon enters the battle. Review each slot’s own attacking moves and resistances against the opponent’s likely pick.",
    };
    if (gen >= 2 && ![...moveIds].some((id) => hazardRemoval(id, gen))) {
      return {title: "Plan for entry hazards", detail: "Singles teams often switch to cover bad matchups. Consider a legal hazard-removal move so repeated entries cost less HP."};
    }
    const answer = coverage.find((row) => row.weak && (row.resist || row.immune));
    if (answer) return {
      title: `Keep a ${answer.type} switch-in healthy`,
      detail: `One or more teammates are weak to ${answer.type}, and ${answer.resist + answer.immune} can resist or ignore it by typing. Preserve a switch-in for that matchup.`,
    };
    return {title: "Plan a safe switch", detail: "In singles, only one teammate acts each turn. Pair the lead with a teammate that resists an attack likely to force it out."};
  }

  /**
   * All counts represent team members, even when one member carries two similar moves.
   * Defensive counts use natural typing. Offensive counts use selected attacks against
   * single-type targets. Field state, ability effects and transformation are outside this model.
   * @param {{team: Array<{species:string,moves:string[],hpType?:string}>,catalog: Species[],
   * moves: Record<string,Move>,damage: Record<string,Record<string,number>>,gen:number,
   * mode?:string,gameType?:string,tier?:string,gameName?:string}} input
   */
  function analyzeTeam({team, catalog, moves, damage, gen, mode, gameType, tier, gameName}) {
    const chart = eraChart(damage, gen);
    const partnerBattle = ["doubles", "triples"].includes(gameType);
    const modeLabel = mode === "games" ? "Game era"
      : tier === "1v1" ? "1v1" : gameType === "doubles" ? "Doubles" : gameType === "triples" ? "Triples" : "Singles";
    const coverage = Object.keys(chart).map((type) => ({
      type: title(type), weak: 0, resist: 0, immune: 0, attackers: 0,
    }));
    const speciesById = new Map(catalog.map((species) => [species.id, species]));
    const severeWeakness = new Map();
    const unknownMoves = new Set(), moveIds = new Set(), unresolvedSpecies = [], members = [];
    for (const set of team.filter(Boolean)) {
      const species = speciesById.get(idOf(set.species));
      const selected = [];
      for (const name of set.moves.filter(Boolean)) {
        const move = selectedMove(moves, name, set, species, gen);
        if (move) {
          selected.push(move);
          moveIds.add(idOf(move.name));
        } else unknownMoves.add(name);
      }
      if (!species) unresolvedSpecies.push(set.species);
      members.push({
        name: species?.name || set.species,
        roles: species ? identifyRoles(species, selected, chart, gen, partnerBattle) : [],
      });
      for (const row of coverage) {
        const type = row.type.toLowerCase();
        if (species) {
          const incoming = incomingMultiplier(chart, type, species.types);
          if (incoming === 0) row.immune++;
          else if (incoming < 1) row.resist++;
          else if (incoming > 1) {
            row.weak++;
            if (incoming >= 4) severeWeakness.set(type, (severeWeakness.get(type) || 0) + 1);
          }
        }
        if (selected.some((move) => superEffective(move, type, chart))) row.attackers++;
      }
    }
    const advice = [];
    if (members.length && !unresolvedSpecies.length) {
      advice.push(formatAdvice({modeLabel, members, moveIds, coverage, chart, gen, gameName}));
      const exposure = coverage.filter((row) => row.weak >= 2 && !row.resist && !row.immune &&
        Object.values(chart[row.type.toLowerCase()]).some((value) => value < 1))
        .sort((a, b) => b.weak - a.weak ||
          (severeWeakness.get(b.type.toLowerCase()) || 0) - (severeWeakness.get(a.type.toLowerCase()) || 0))[0];
      if (exposure && modeLabel !== "1v1") {
        const answers = Object.entries(chart[exposure.type.toLowerCase()])
          .filter(([, multiplier]) => multiplier < 1).sort((a, b) => a[1] - b[1])
          .slice(0, 2).map(([type]) => title(type));
        advice.push({
          title: `Cover the shared ${exposure.type} weakness`,
          detail: `${exposure.weak} members are weak to ${exposure.type} and none resist it. Compare teammates with ${answers.join(" or ")} typing and check their second type for a safer matchup.`,
        });
      }
    }
    return {members, coverage, advice, modeLabel, unknownMoves: [...unknownMoves], unresolvedSpecies};
  }

  return {analyzeTeam, eraChart};
})();

if (typeof module !== "undefined" && module.exports) module.exports = MiguTeamAnalysis;
else globalThis.MiguTeamAnalysis = MiguTeamAnalysis;
