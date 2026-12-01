/* Shared by the offline Pokédex and the Node rules service. */
(() => {
  const rows = [
    [1, "RBY", "Kanto", "rb", 151, "RBY: no items, abilities or natures. DVs and stat experience replace modern IV/EV training. One Special stat; damage category follows type."],
    [2, "GSC", "Johto", "gs", 251, "GSC: held items, DVs and stat experience. No abilities or natures. Special Attack and Defense share a DV. Crystal, events and trades can affect move access."],
    [3, "ADV", "Hoenn", "rs", 386, "ADV: abilities, natures and modern EVs/IVs. Physical or special damage still depends on the move type, not the individual move."],
    [4, "DPP", "Sinnoh", "dp", 493, "DPP: physical and special categories now belong to individual moves. Builds may require Platinum, HGSS, transfers or tutors."],
    [5, "BW", "Unova", "bw", 649, "BW: hidden abilities and team preview. BW2 tutors, transfers and events may be needed for these builds."],
    [6, "XY", "Kalos", "xy", 721, "XY: Fairy type and Mega Evolution. ORAS tutors and transfers may be needed. Mega stones change battle forms."],
    [7, "SM", "Alola", "sm", 809, "SM: Z-Moves and Mega Evolution. USUM tutors and transfers may be required; availability depends on format."],
    [8, "SS", "Galar", "ss", 905, "SS: restricted regional availability. Dynamax is banned in Smogon SS OU. These are Sword/Shield-era rules, not BDSP or Legends: Arceus rules."],
    [9, "SV", "Paldea", "sv", 1025, "SV: Terastallization and restricted species/move availability. DLC and HOME affect access. National Dex is a separate simulator format, not Scarlet/Violet cartridge legality."],
  ];
  const generations = rows.map(([gen, era, region, slug, lastSpecies, note]) =>
    Object.freeze({ gen, name: `Generation ${gen} · ${era}`, era, region, slug, lastSpecies, note }),
  );
  Object.freeze(generations);
  if (typeof module === "object" && module.exports) module.exports = generations;
  else window.MiguGenerations = generations;
})();
