/* Prasant Baral | Evidence of access on the player's selected cartridge. */
"use strict";
const { lookup } = require("./game-moves.cjs");
const { toID } = require("./runtime.cjs");

// These two Scarlet/Violet TMs are explicit requirements of the verified support fixture.
// Other machine records do not encode campaign progress or the DLC that unlocks a TM.
const dlcMachines = new Set(["scaleshot", "haze"]);
const statusCost = { "build-now": 0, unverified: 1, "upgrade-later": 2 };
const noCheck = () => ({ status: "not-checked", notes: [], results: [] });

function cartridge(mon, version, resources) {
  if (!version) return { move: () => null, report: noCheck };
  const moves = new Map();
  const ownedTMs = resources.tms && new Set(resources.tms.map(toID));
  const ownedItems = resources.items && new Set(resources.items.map(toID));
  let revision;
  function assess(row) {
    const id = toID(row.move);
    const level = row.methods.find((m) => m.method === "level-up");
    const machine = row.methods.some((m) => m.method === "machine");
    const isDlcTM = version === "scarlet-violet" && dlcMachines.has(id);
    if (level && resources.level != null && level.level <= resources.level)
      return { status: "build-now", detail: `${row.move} is in this species’ level/reminder pool at level ${level.level}.` };
    if (machine && ownedTMs?.has(id))
      return { status: "build-now", detail: `Your inventory includes the ${row.move} TM.` };
    const options = [];
    if (level) options.push(`level ${level.level} or the move reminder after that level`);
    if (machine) options.push(`the ${isDlcTM ? "DLC-era " : ""}${row.move} TM`);
    const other = row.methods.filter((m) => !["level-up", "machine"].includes(m.method));
    options.push(...new Set(other.map((m) => m.method)));
    if (!options.length) return { status: "unverified", detail: `No direct ${version} move record for ${row.move} on this form.` };
    const unknown = other.length || (level && resources.level == null) ||
      (machine && !ownedTMs && !(isDlcTM && resources.dlc === false));
    return { status: unknown ? "unverified" : "upgrade-later", detail: `${row.move} requires ${options.join(" or ")}.` };
  }
  function move(name) {
    const id = toID(name);
    if (!moves.has(id)) {
      const data = mon.forme ? null : lookup(mon.num, version, [name]);
      revision = data?.revision;
      const row = data?.results[0] || { move: name, status: "no-record", methods: [] };
      moves.set(id, { ...row, access: assess(row) });
    }
    return moves.get(id);
  }
  function report(set) {
    const results = set.moves.map(move);
    let status = "build-now";
    const notes = [];
    function include(state, detail) {
      if (statusCost[state] > statusCost[status]) status = state;
      if (detail) notes.push(detail);
    }
    results.forEach((r) => include(r.access.status, r.access.status === "build-now" ? null : r.access.detail));
    if (set.item && !ownedItems?.has(toID(set.item)))
      include(ownedItems ? "upgrade-later" : "unverified", `Confirm access to ${set.item}.`);
    for (const [field, label] of [["ability", "ability"], ["teraType", "Tera type"]]) {
      if (!set[field] || toID(set[field]) === "noability") continue;
      if (toID(set[field]) !== toID(resources[field]))
        include(resources[field] ? "upgrade-later" : "unverified", `The target ${label} is ${set[field]}.`);
    }
    if (resources.level && set.level && resources.level < set.level)
      include("upgrade-later", `This target uses level ${set.level}. Your Pokémon is level ${resources.level}.`);
    if (mon.forme) notes.unshift("The acquisition snapshot covers default forms only.");
    if (set.evs || set.nature) notes.push("Nature and EVs are optional training goals for this playthrough.");
    return { status, notes, results, revision: revision || null };
  }
  return { move, report };
}

module.exports = { cartridge };
