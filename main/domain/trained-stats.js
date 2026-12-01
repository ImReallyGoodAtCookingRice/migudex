/* Prasant Baral | Unmodified stats on the summary screen for generations 3–9. */
(() => {
  "use strict";
  const modifiers = {
    Lonely: ["atk","def"], Brave: ["atk","spe"], Adamant: ["atk","spa"], Naughty: ["atk","spd"],
    Bold: ["def","atk"], Relaxed: ["def","spe"], Impish: ["def","spa"], Lax: ["def","spd"],
    Timid: ["spe","atk"], Hasty: ["spe","def"], Jolly: ["spe","spa"], Naive: ["spe","spd"],
    Modest: ["spa","atk"], Mild: ["spa","def"], Quiet: ["spa","spe"], Rash: ["spa","spd"],
    Calm: ["spd","atk"], Gentle: ["spd","def"], Sassy: ["spd","spe"], Careful: ["spd","spa"],
  };
  function trainedStat(species, set, stat) {
    const level = Number(set.level ?? 100), iv = Number(set.ivs?.[stat] ?? 31), ev = Number(set.evs?.[stat] ?? 0);
    if (!Number.isInteger(level) || level < 1 || level > 100 || !Number.isInteger(iv) || iv < 0 || iv > 31
        || !Number.isInteger(ev) || ev < 0 || ev > 252 || !Number.isFinite(species.stats?.[stat])) return null;
    if (stat === "hp" && species.stats.hp === 1) return 1;
    const points = Math.floor((2 * species.stats[stat] + iv + Math.floor(ev / 4)) * level / 100);
    if (stat === "hp") return points + level + 10;
    const [up, down] = modifiers[set.nature] || [];
    return Math.floor((points + 5) * (stat === up ? 110 : stat === down ? 90 : 100) / 100);
  }
  if (typeof module !== "undefined" && module.exports) module.exports = { trainedStat };
  else window.MiguTrainedStats = { trainedStat };
})();

