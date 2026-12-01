/* Prasant Baral | Portable teams and the original browser bench store. */
(() => {
  "use strict";
  const storageKey = "migudex-benches-v2";
  const maxBytes = 60000;
  const stats = new Set(["hp", "atk", "def", "spa", "spd", "spe"]);
  const strings = new Set(["name", "species", "item", "ability", "nature", "gender", "teraType", "hpType", "pokeball"]);
  const numbers = { level: [1, 100], happiness: [0, 255], dynamaxLevel: [0, 10] };
  const flags = new Set(["shiny", "gigantamax"]);
  const object = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
  const safeText = (v) => typeof v === "string" && v.length <= 120 && !/[\u0000-\u001f\u007f]/.test(v);
  const integer = (v, min, max) => Number.isInteger(v) && min <= v && v <= max;

  /** Check structure without changing a spread or silently discarding set fields. */
  function validateTeam(team) {
    if (!Array.isArray(team) || team.length > 6) throw Error("A bench holds up to six Pokémon.");
    for (const [index, set] of team.entries()) {
      const bad = (part) => { throw Error(`Slot ${index + 1} has an invalid ${part}.`); };
      if (!object(set) || !safeText(set.species) || !set.species.trim()) bad("species");
      if (!Array.isArray(set.moves) || !set.moves.length || set.moves.length > 4 ||
          set.moves.some((move) => !safeText(move) || !move.trim())) bad("move list");
      for (const [key, value] of Object.entries(set)) {
        if (key === "moves") continue;
        if (strings.has(key) && safeText(value)) continue;
        if (Object.hasOwn(numbers, key) && integer(value, ...numbers[key])) continue;
        if (flags.has(key) && typeof value === "boolean") continue;
        if ((key === "evs" || key === "ivs") && object(value) &&
            Object.entries(value).every(([stat, n]) => stats.has(stat) && integer(n, 0, key === "evs" ? 255 : 31))) continue;
        bad(`${key} field`);
      }
    }
    return team;
  }
  function serialize(format, team) {
    return JSON.stringify({ kind: "migudex-team", version: 1, format, team: validateTeam(team) }, null, 2);
  }
  function parse(text, format) {
    if (typeof text !== "string" || new TextEncoder().encode(text).length > maxBytes) throw Error("Team backups must fit within 60 KB.");
    let file;
    try { file = JSON.parse(text); } catch { throw Error("This file contains invalid JSON."); }
    if (!object(file) || file.kind !== "migudex-team" || file.version !== 1) throw Error("Choose a MIGUDEX version 1 team backup.");
    if (file.format !== format) throw Error(`This backup belongs to ${safeText(file.format) ? file.format : "another format"}. Select its battle format first.`);
    return validateTeam(file.team);
  }
  function readStore(storage) {
    const all = JSON.parse(storage.getItem(storageKey) || "{}");
    if (!object(all)) throw Error("The browser team store is unreadable.");
    return all;
  }
  function writeBench(storage, format, team) {
    const all = readStore(storage);
    all[format] = validateTeam(team);
    storage.setItem(storageKey, JSON.stringify(all));
  }
  const api = { storageKey, maxBytes, validateTeam, serialize, parse, readStore, writeBench };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else window.MiguTeamBackup = api;
})();
