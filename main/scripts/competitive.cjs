/* Prasant Baral | Competitive rules and sourced builds */
const fs = require("node:fs"),
  path = require("node:path");
const { Dex, TeamValidator, Teams, toID } = require("./runtime.cjs");
const root = path.resolve(__dirname, "..");
const { generations, games, additionalFormats, excludedTiers, gameEraTiers, dataSources } = require("./registry.cjs");
const sources = generations.map(({ gen }) =>
  JSON.parse(fs.readFileSync(path.join(root, "competitive-data", dataSources.sets.filename(gen)))),
);
const generationById = new Map(generations.map((entry) => [entry.gen, entry]));
const notes = generations.map((entry) => entry.note);
const provenance = JSON.parse(
  fs.readFileSync(path.join(root, "competitive-data/provenance.json")),
);
const stats = ["hp", "atk", "def", "spa", "spd", "spe"];
const formats = [];
for (const { gen } of generations) {
  const extras = additionalFormats.filter((entry) => entry.gen == null || entry.gen === gen);
  const tiers = new Set(extras.map((entry) => entry.tier));
  Object.values(sources[gen - 1]).forEach((s) =>
    Object.keys(s).forEach((t) => tiers.add(t)),
  );
  for (const tier of tiers) {
    const id = `gen${gen}${tier}`,
      f = Dex.formats.get(id);
    if (
      f.exists &&
      f.effectType === "Format" &&
      !excludedTiers.test(tier)
    )
      formats.push({
        id,
        gen,
        tier,
        sourceTier: extras.find(entry => entry.tier === tier)?.sourceTier || tier,
        name: f.name,
        gameEra: gameEraTiers.has(tier),
        gameType: f.gameType || "singles",
      });
  }
}
function sourceFormats(gen, tiers) {
  return formats.filter(f => f.gen === gen && Object.hasOwn(tiers, f.sourceTier));
}
function context(id) {
  const f = formats.find((f) => f.id === id);
  if (!f) throw Error("Choose a supported format.");
  const validator = new TeamValidator(id);
  return { ...f, validator, dex: validator.dex };
}
const catalogCache = new Map();
function catalog(gen) {
  if (!generationById.has(gen))
    throw Error(`Generation must be ${generations[0].gen}–${generations.at(-1).gen}.`);
  if (catalogCache.has(gen)) return catalogCache.get(gen);
  const dex = Dex.mod(`gen${gen}`);
  const rows = dex.species
    .all()
    .filter(
      (s) =>
        s.exists &&
        s.num > 0 &&
        s.num <= generationById.get(gen).lastSpecies &&
        s.gen <= gen &&
        !["CAP", "Custom"].includes(s.isNonstandard) &&
        !s.isCosmeticForme,
    )
    .map((s) => ({
      id: s.id,
      name: s.name,
      num: s.num,
      types: s.types,
      stats: s.baseStats,
      tier: s.tier,
      availability: s.isNonstandard || "Standard",
      abilities: gen >= 3 ? Object.values(s.abilities) : [],
      formats: sourceFormats(gen, sources[gen - 1][s.name] || {}).map(f => f.id),
    }));
  rows.sort((a, b) => a.num - b.num || a.name.localeCompare(b.name));
  catalogCache.set(gen, rows);
  return rows;
}
const first = (v) => (Array.isArray(v) ? v[0] : v);
function normalize(raw, species, ctx) {
  const out = { species };
  for (const k of [
    "item",
    "ability",
    "nature",
    "evs",
    "ivs",
    "level",
    "gender",
    "teraType",
    "happiness",
    "shiny",
  ])
    if (raw[k] !== undefined) out[k] = structuredClone(first(raw[k]));
  if (ctx.gen >= 9 && !out.teraType && raw.teratypes) out.teraType = first(raw.teratypes);
  out.moves = (raw.moves || []).map(first);
  if (!out.ability && ctx.gen >= 3)
    out.ability = ctx.dex.species.get(species).abilities["0"];
  return out;
}
function exportSets(sets, gen) {
  const copy = structuredClone(sets);
  if (gen < 3)
    copy.forEach((s) => {
      delete s.ability;
      delete s.nature;
      if (gen === 1) delete s.item;
    });
  return Teams.export(copy);
}
function assertSetShape(set) {
  if (!set || typeof set !== "object" || typeof set.species !== "string" ||
      !Array.isArray(set.moves) || set.moves.some((move) => typeof move !== "string"))
    throw Error("A build needs a species and a list of move names.");
}
function checkSet(input, format) {
  const c = context(format);
  assertSetShape(input);
  const set = structuredClone(input);
  set.ivs = { ...Object.fromEntries(stats.map((k) => [k, 31])), ...set.ivs };
  set.evs = {
    ...Object.fromEntries(stats.map((k) => [k, c.gen <= 2 ? 252 : 0])),
    ...set.evs,
  };
  if (set.moves.length > 4)
    throw Error("A build needs a species and up to four moves.");
  const errors = c.validator.validateSet(set) || [];
  return {
    valid: errors.length === 0,
    errors,
    set,
    export: exportSets([set], c.gen),
    format,
  };
}
function moveInfo(name, ctx) {
  const m = ctx.dex.moves.get(name);
  return {
    name: m.name,
    type: m.type,
    category: m.category,
    power: m.basePower,
    accuracy: m.accuracy,
    pp: m.pp,
    priority: m.priority,
    description:
      m.shortDesc || m.desc || "No description in this rules snapshot.",
  };
}

// A saved team contains move names. Resolve them using the selected rules mod
// so imported moves and historical damage categories work without six profiles.
const analysisByMod = new Map();
function analysisRules(format) {
  const { dex, gen } = context(format);
  if (analysisByMod.has(dex.currentMod)) return analysisByMod.get(dex.currentMod);
  const moves = Object.create(null);
  for (const move of dex.moves.all()) {
    if (!move.exists || move.gen > gen || ["CAP", "Custom"].includes(move.isNonstandard)) continue;
    // Typed Hidden Power variants share an internal ID but have distinct names.
    moves[toID(move.name)] = {
      name: move.name,
      type: move.type,
      category: move.category,
      power: move.basePower,
      priority: move.priority,
      variableType: Boolean(move.onModifyType),
      fixedDamage: move.damage != null || Boolean(move.damageCallback || move.ohko) || move.id === "bide",
    };
  }
  for (const [alias, target] of dex.loadAliases()) {
    if (!moves[alias] && moves[target]) moves[alias] = moves[target];
  }
  const rules = { moves };
  analysisByMod.set(dex.currentMod, rules);
  return rules;
}
function profile(species, format) {
  const c = context(format),
    s = c.dex.species.get(species);
  if (!s.exists || s.gen > c.gen || s.num < 1)
    throw Error("This Pokémon did not exist in the selected generation.");
  const all = sources[c.gen - 1][s.name] || {};
  const builds = Object.entries(all[c.sourceTier] || {}).map(([name, raw]) => {
    const result = checkSet(normalize(raw, s.name, c), format);
    return { name, options: raw, ...result };
  });
  const learnsets = c.dex.species.getFullLearnset(s.id);
  const pool = new Set();
  for (const entry of learnsets)
    for (const [m, origins] of Object.entries(entry.learnset))
      if (origins.some((x) => Number(x[0]) <= c.gen)) pool.add(m);
  const moves = [...pool]
    .map((n) => c.dex.moves.get(n))
    .filter(
      (m) =>
        m.exists &&
        m.gen <= c.gen &&
        !["CAP", "Custom"].includes(m.isNonstandard),
    )
    .map((m) => moveInfo(m.id, c))
    .sort((a, b) => a.name.localeCompare(b.name));
  const types = c.dex.types
    .all()
    .filter(
      (t) =>
        t.exists && !t.isNonstandard && !["Stellar", "???"].includes(t.name),
    );
  const matchups = types.map((t) => ({
    type: t.name,
    multiplier: c.dex.getImmunity(t.name, s)
      ? 2 ** c.dex.getEffectiveness(t.name, s)
      : 0,
  }));
  return {
    species: {
      id: s.id,
      name: s.name,
      num: s.num,
      forme: s.forme || null,
      types: s.types,
      stats: s.baseStats,
      tier: s.tier,
      abilities: c.gen >= 3 ? Object.values(s.abilities) : [],
      availability: s.isNonstandard || "Standard",
    },
    builds,
    moves,
    matchups,
    alternatives: sourceFormats(c.gen, all),
    source: dataSources.sets.speciesUrl(generationById.get(c.gen).slug, s.id),
    note: notes[c.gen - 1],
    abilityDetails:
      c.gen >= 3
        ? Object.values(s.abilities).map((name) => ({
            name,
            description:
              c.dex.abilities.get(name).shortDesc ||
              c.dex.abilities.get(name).desc,
          }))
        : [],
    items:
      c.gen >= 2
        ? c.dex.items
            .all()
            .filter((i) => i.exists && i.gen <= c.gen && !i.isNonstandard)
            .map((i) => ({ name: i.name, description: i.shortDesc || i.desc }))
        : [],
    natures: c.gen >= 3 ? c.dex.natures.all().map((n) => n.name) : [],
    format: c.name,
  };
}
function checkTeam(team, format) {
  if (!Array.isArray(team) || team.length < 1 || team.length > 6)
    throw Error("A team needs 1–6 Pokémon.");
  const c = context(format),
    copy = structuredClone(team);
  copy.forEach((s) => {
    assertSetShape(s);
    s.ivs = { ...Object.fromEntries(stats.map((k) => [k, 31])), ...s.ivs };
    s.evs = {
      ...Object.fromEntries(stats.map((k) => [k, c.gen <= 2 ? 252 : 0])),
      ...s.evs,
    };
  });
  const errors = c.validator.validateTeam(copy) || [];
  return {
    valid: !errors.length,
    errors,
    team: copy,
    export: exportSets(copy, c.gen),
    format,
  };
}
const metadata = {
    generations,
    dataSources: Object.entries(dataSources).map(([id, { name, url }]) => ({ id, name, url })),
    formats,
    games,
    notes,
    provenance,
    engine: `Pokémon Showdown ${require("../package.json").dependencies["pokemon-showdown"]}`,
    species: generations.at(-1).lastSpecies,
    totalSets: sources.reduce(
      (n, g) =>
        n +
        Object.values(g).reduce(
          (n, s) =>
            n + Object.values(s).reduce((n, t) => n + Object.keys(t).length, 0),
          0,
        ),
      0,
    ),
    availableSets: sources.reduce(
      (n, g, i) =>
        n +
        Object.values(g).reduce(
          (n, s) =>
            n +
            Object.entries(s)
              .filter(([t]) => formats.some((f) => f.gen === i + 1 && f.sourceTier === t))
              .reduce((n, [, sets]) => n + Object.keys(sets).length, 0),
          0,
        ),
      0,
    ),
    supportedFormats: formats.length,
};
function meta() {
  return structuredClone(metadata);
}
module.exports = {
  meta,
  analysisRules,
  catalog,
  profile,
  checkSet,
  checkTeam,
  context,
  normalize,
  sources,
  Teams,
  stats,
};
