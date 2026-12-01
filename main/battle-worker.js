/* MIGUDEX battle room. All hidden choices and Showdown turns live in this Worker. */
"use strict";
importScripts("battle-loader.js", "/battle-engine/0.11.11/core.js");
const {Battle, extractChannelMessages} = MiguModules.require("/sim/battle");
let battle, mode, cursor = 0, revision = 0;
function pending(side) {
  return side.requestState && !side.isChoiceDone();
}
function visible(pokemon) {
  return pokemon.illusion || pokemon;
}
function fieldCard(pokemon) {
  if (!pokemon) return null;
  const shown = visible(pokemon);
  const publicHp = /^(\d+)\/(\d+)/.exec(pokemon.getHealth().shared);
  return {name: shown.name, species: shown.species.name, num: shown.species.num, shiny: shown.shiny,
    hp: publicHp ? Math.round(100 * Number(publicHp[1]) / Number(publicHp[2])) : 0, status: pokemon.fainted ? "fnt" : pokemon.status,
    tera: pokemon.terastallized || "", level: pokemon.level};
}
function moveVariants(request, index) {
  const result = [];
  const add = (flag, title, move) => result.push({flag, title, move});
  const base = request.moves[index];
  if (!base.disabled) {
    add("", "Moves", base);
    if (request.canTerastallize) add("terastallize", "Tera " + request.canTerastallize, base);
    if (request.canMegaEvo) add("mega", "Mega Evolution", base);
    if (request.canMegaEvoX) add("megax", "Mega Evolution X", base);
    if (request.canMegaEvoY) add("megay", "Mega Evolution Y", base);
    if (request.canUltraBurst) add("ultra", "Ultra Burst", base);
  }
  if (request.canZMove?.[index]) add("zmove", "Z-Move", request.canZMove[index]);
  const max = request.maxMoves?.maxMoves?.[index];
  if (max && !max.disabled) {
    if (!request.canDynamax) result.length = 0;
    add(request.canDynamax ? "dynamax" : "", request.canDynamax ? "Dynamax" : "Max moves", max);
  }
  return result;
}
function targets(pokemon, targetType) {
  if (pokemon.side.active.length === 1 || !battle.actions.targetTypeChoices(targetType)) return [null];
  return battle.getAllActive().filter(target => target.hp && battle.validTarget(target, pokemon, targetType));
}
function attackScore(pokemon, move, foe) {
  if (!foe) return 0;
  if (foe.side === pokemon.side) return move.category === "Status" ? 1 : -100;
  if (move.category === "Status") return 2;
  const multiplier = battle.dex.getImmunity(move.type, foe) ? 2 ** battle.dex.getEffectiveness(move.type, foe) : 0;
  return (move.basePower || (move.damage ? 60 : 30)) * multiplier * (pokemon.hasType(move.type) ? 1.5 : 1) *
    (move.accuracy === true ? 1 : move.accuracy / 100);
}
function slotMenu(side, index, forCpu) {
  const pokemon = side.active[index];
  const options = [];
  const request = side.activeRequest.active?.[index];
  const force = side.activeRequest.forceSwitch;
  if ((force && !force[index]) || (!force && (!pokemon || pokemon.fainted || pokemon.volatiles.commanding))) {
    return {name: pokemon?.name || "Empty position", options: [{value: "pass", label: "Pass", group: "Position", score: 0}]};
  }
  if (request) {
    const foe = side.foe.active.find(p => p && !p.fainted);
    request.moves.forEach((base, i) => {
      for (const variant of moveVariants(request, i)) {
        const move = battle.dex.moves.get(variant.move.move);
        const targetType = variant.move.target || move.target;
        const available = targets(pokemon, targetType);
        for (const target of available) {
          const loc = target ? pokemon.getLocOf(target) : 0;
          const targetName = target ? ` → ${target.side === side ? "ally " : ""}${visible(target).name}` : "";
          const pp = Number.isInteger(base.pp) ? ` · ${base.pp} PP` : "";
          options.push({value: ["move", i + 1, loc || "", variant.flag].filter(Boolean).join(" "),
            group: variant.title, label: (move.name || base.move) + targetName + pp,
            ...(forCpu ? {score: attackScore(pokemon, move, target || foe) - (variant.flag ? 0.25 : 0)} : {})});
        }
      }
    });
  }
  if (request && battle.gameType === "triples" && index !== 1) {
    options.push({value: "shift", label: "Shift to the center", group: "Position", score: -5});
  }
  if (force || !request?.trapped) {
    side.pokemon.forEach((member, i) => {
      if (member.fainted || member.isActive) return;
      options.push({value: "switch " + (i + 1), label: member.name, group: "Switch in", score: -10});
    });
  }
  if (force && side.choice.forcedPassesLeft) options.push({value: "pass", label: "Pass this position", group: "Position", score: -20});
  // The engine can resolve an exceptional forced/locked request itself.
  if (!options.length) options.push({value: "default", label: "Use simulator choice", group: "Position", score: 0});
  return {name: pokemon?.name || "Empty position", options};
}
function menu(side, forCpu = false) {
  if (side.requestState === "teampreview") {
    return {kind: "preview", count: side.pickedTeamSize(), roster: side.pokemon.map(p => p.name),
      opponent: side.foe.pokemon.map(p => p.species.name)};
  }
  return {kind: side.requestState, slots: side.active.map((_, i) => slotMenu(side, i, forCpu))};
}
function cpu() {
  const side = battle.p2;
  if (side.requestState !== "move") return battle.choose(side.id, "default");
  const choices = menu(side, true).slots.map(slot => [...slot.options].sort((a, b) => b.score - a.score)[0].value);
  return battle.choose(side.id, choices.join(", ")) || battle.choose(side.id, "default");
}
function update() {
  // A pivot or faint can give the CPU several consecutive switches before the player acts.
  let turns = 0;
  while (mode === "cpu" && !battle.ended && pending(battle.p2) && !pending(battle.p1)) {
    if (++turns > 100 || !cpu()) throw Error("The CPU could not submit a legal choice. Start a new battle.");
  }
  const side = battle.sides.find(pending);
  if (!battle.ended && !side) throw Error("Both sides are waiting without an actionable request.");
  const newLog = extractChannelMessages(battle.log.slice(cursor).join("\n"), [0])[0];
  cursor = battle.log.length;
  return {type: "state", revision: ++revision, turn: battle.turn, gameType: battle.gameType, ended: battle.ended,
    winner: battle.winner || "", player: battle.ended ? null : side.id, prompt: battle.ended ? null : menu(side),
    sides: battle.sides.map(s => ({name: s.name, active: s.active.map(fieldCard), tailwind: Boolean(s.sideConditions.tailwind)})),
    weather: battle.field.weather, terrain: battle.field.terrain, newLog};
}
self.onmessage = ({data}) => {
  try {
    if (data.type === "start") {
      mode = data.mode;
      cursor = 0;
      battle = new Battle({formatid: data.format, ...(data.seed ? {seed: data.seed} : {}),
        p1: {name: "Player 1", team: data.teams[0]}, p2: {name: mode === "cpu" ? "CPU" : "Player 2", team: data.teams[1]}});
    } else if (data.type === "choose") {
      if (!battle || battle.ended || data.revision !== revision) throw Error("This turn has already changed.");
      const side = battle.sides.find(pending);
      if (!side || data.player !== side.id) throw Error("It is the other player's turn.");
      if (!battle.choose(side.id, data.choice)) {
        const error = side.choice.error || "Choose a legal move or switch.";
        // Showdown may update the request when an attempted switch reveals a trap.
        self.postMessage({type: "rejected", error, prompt: menu(side)});
        return;
      }
    } else throw Error("Unknown battle request.");
    self.postMessage(update());
  } catch (error) { self.postMessage({type: "error", error: error.message}); }
};
