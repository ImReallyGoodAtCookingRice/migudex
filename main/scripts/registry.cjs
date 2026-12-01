/* Catalog entries describe the supported inputs. Showdown supplies actual format rules. */
const generations = require("../domain/generations.js");
const games = [
  ["red", "Red", 1, "red-blue"],
  ["blue", "Blue", 1, "red-blue"],
  ["yellow", "Yellow", 1, "yellow"],
  ["gs", "Gold / Silver", 2, "gold-silver"],
  ["crystal", "Crystal", 2, "crystal"],
  ["rs", "Ruby / Sapphire", 3, "ruby-sapphire"],
  ["emerald", "Emerald", 3, "emerald"],
  ["frlg", "FireRed / LeafGreen", 3, "firered-leafgreen"],
  ["dp", "Diamond / Pearl", 4, "diamond-pearl"],
  ["pt", "Platinum", 4, "platinum"],
  ["hgss", "HeartGold / SoulSilver", 4, "heartgold-soulsilver"],
  ["bw", "Black / White", 5, "black-white"],
  ["b2w2", "Black 2 / White 2", 5, "black-2-white-2"],
  ["xy", "X / Y", 6, "x-y"],
  ["oras", "Omega Ruby / Alpha Sapphire", 6, "omega-ruby-alpha-sapphire"],
  ["sm", "Sun / Moon", 7, "sun-moon"],
  ["usum", "Ultra Sun / Ultra Moon", 7, "ultra-sun-ultra-moon"],
  ["ss", "Sword / Shield", 8, "sword-shield"],
  ["sv", "Scarlet / Violet", 9, "scarlet-violet"],
].map(([id, name, gen, version]) => ({ id, name, gen, version }));

const gameEraTiers = new Set([
  "ou", "ubers", "uu", "ru", "nu", "pu", "zu", "lc", "nfe",
  "doublesou", "doublesuu", "doublesubers", "monotype", "1v1",
]);

// Source tiers are discovered automatically. Additional entries can expose
// an engine-supported format even when the local library has no sample sets.
const additionalFormats = [
  { tier: "ou" }, { tier: "ubers" },
  { gen: 9, tier: "bssregi", sourceTier: "battlestadiumsingles" },
  { gen: 9, tier: "vgc2025regi", sourceTier: "vgc2025" },
  { gen: 9, tier: "vgc2023regc", sourceTier: "vgc2023" },
];
const excludedTiers = /letsgo|stadium|nc1997|cap|hackmons|mixandmega|partnersincrime|inheritance|godlygift|almostanyability|stabmons/;
const dataSources = {
  sets: {
    name: "Smogon sets via pkmn/smogon",
    url: "https://github.com/pkmn/smogon",
    revisionUrl: "https://api.github.com/repos/pkmn/smogon/commits/main",
    filename: (gen) => `gen${gen}.json`,
    snapshotUrl: (gen, revision) => `https://raw.githubusercontent.com/pkmn/smogon/${revision}/data/sets/gen${gen}.json`,
    speciesUrl: (slug, species) => `https://www.smogon.com/dex/${slug}/pokemon/${species}/`,
  },
  rules: { name: "Pokémon Showdown", url: "https://github.com/smogon/pokemon-showdown" },
  acquisition: { name: "PokéAPI version-group learnsets", url: "https://github.com/PokeAPI/pokeapi", index: "game-moves.json" },
};
module.exports = { generations, games, gameEraTiers, additionalFormats, excludedTiers, dataSources };
