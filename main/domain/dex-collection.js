/* Prasant Baral | Portable Pokédex collection, version 1 */
(() => {
  "use strict";
  const storageKey = "prasant-fielddex-v1";
  const maxBytes = 1_000_000;

  /** Accept both the original unversioned browser value and v1 export files. */
  function validate(value, speciesById) {
    if (!value || typeof value !== "object" || Array.isArray(value))
      throw Error("Choose a Pokédex collection JSON file.");
    if ("version" in value && value.version !== 1)
      throw Error("This collection version is unsupported.");
    for (const key of ["favorites", "team"]) {
      if (!Array.isArray(value[key]) || !value[key].every(id => Number.isInteger(id) && speciesById.has(id)))
        throw Error(`The ${key} list must contain known Pokédex numbers.`);
    }
    if (value.team.length > 6) throw Error("A Pokédex team can contain up to six Pokémon.");
    return { favorites: [...new Set(value.favorites)], team: [...new Set(value.team)] };
  }

  function read(text, speciesById) {
    if (text.length > maxBytes) throw Error("Choose a collection file smaller than 1 MB.");
    let value;
    try { value = JSON.parse(text); }
    catch { throw Error("The selected file contains invalid JSON."); }
    return validate(value, speciesById);
  }

  function write(collection, speciesById) {
    return JSON.stringify({ version: 1, ...validate(collection, speciesById) }, null, 2);
  }

  function merge(current, incoming) {
    const favorites = [...new Set([...current.favorites, ...incoming.favorites])];
    const team = [...new Set([...current.team, ...incoming.team])];
    return { collection: { favorites, team: team.slice(0, 6) }, omitted: Math.max(0, team.length - 6) };
  }

  const collection = { storageKey, maxBytes, read, write, merge };
  if (typeof module !== "undefined" && module.exports) module.exports = collection;
  else window.MiguCollection = collection;
})();
