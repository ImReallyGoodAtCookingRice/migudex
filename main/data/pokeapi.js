/* Prasant Baral | Browser JSON sources */
(() => {
  "use strict";
  // Each adapter declares its own origin, deadline and browser cache policy.
  const sources = Object.freeze({
    pokeapi: { base: "https://pokeapi.co/api/v2/", prefix: "fielddex-api:", ttl: 7 * 86400000, timeout: 12000 },
    hub: { base: "/api/", ttl: 0, timeout: 12000 },
  });

  function createClient({ fetchJSON = fetch, storage, now = Date.now, registry = sources } = {}) {
    const pending = new Map();
    const memory = new Map();

    async function request(sourceName, path, accepts) {
      const source = registry[sourceName];
      if (!source) throw Error("Unknown data source.");
      const key = (source.prefix || source.base) + path;
      if (source.ttl) {
        let cached = memory.get(key);
        if (!cached) {
          try { cached = JSON.parse(storage?.getItem(key) || "null"); } catch {}
        }
        const age = now() - cached?.time;
        if (Number.isFinite(age) && age >= 0 && age < source.ttl && accepts(cached.value))
          return cached.value;
      }
      if (pending.has(key)) return pending.get(key);

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), source.timeout);
      const fetchValue = async () => {
        const response = await fetchJSON(source.base + path, { signal: controller.signal });
        if (!response.ok) throw Error("The data source is unavailable.");
        const value = await response.json();
        if (!accepts(value)) throw Error("The data source returned an incomplete record.");
        if (source.ttl) {
          const record = { time: now(), value };
          memory.delete(key);
          memory.set(key, record);
          // Raw move lists can be large. Keep a small fallback for browsers
          // where persistent storage is full or unavailable.
          if (memory.size > 16) memory.delete(memory.keys().next().value);
          try { storage?.setItem(key, JSON.stringify(record)); } catch {}
        }
        return value;
      };
      const work = fetchValue();
      pending.set(key, work);
      try { return await work; }
      finally { clearTimeout(timer); pending.delete(key); }
    }
    return { request };
  }

  const records = {
    pokemon: value => Array.isArray(value?.moves) && value.moves.every(m => typeof m?.move?.name === "string"),
    species: value => Array.isArray(value?.flavor_text_entries)
      && value.flavor_text_entries.every(entry => typeof entry?.language?.name === "string" && typeof entry.flavor_text === "string")
      && Array.isArray(value.varieties) && value.varieties.every(entry => typeof entry?.pokemon?.name === "string"),
    evolution: value => typeof value?.chain?.species?.url === "string" && Array.isArray(value.chain.evolves_to),
    meta: value => Number.isSafeInteger(value?.availableSets) && value.availableSets >= 0,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = { createClient, sources, records };
  else {
    let storage;
    try { storage = window.localStorage; } catch {}
    window.MiguData = { ...createClient({ storage }), records };
  }
})();
