/* Prasant Baral | Team bench and scouting readout. */
(() => {
  "use strict";
  const escape = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[c]);
  const id = (name) => String(name).normalize("NFKD").toLowerCase().replace(/♀/g, "f").replace(/♂/g, "m").replace(/[^a-z0-9]/g, "");

  function slots(team, catalog) {
    return Array.from({ length: 6 }, (_, i) => {
      const set = team[i];
      const n = String(i + 1).padStart(2, "0");
      if (!set) return `<button class="team-slot empty" data-find-member aria-label="Open slot ${i + 1}. Find a Pokémon to add">
        <span class="slot-number">${n}</span><span class="slot-plus" aria-hidden="true">+</span><span>Add Pokémon</span></button>`;
      const species = catalog.find((row) => row.id === id(set.species));
      return `<div class="team-slot filled">
        <span class="slot-number">${n}</span>
        <button class="slot-remove" data-remove="${i}" aria-label="Remove ${escape(set.species)}">×</button>
        <button class="slot-edit" data-edit="${i}" ${species ? "" : "disabled"} aria-label="Edit ${escape(set.species)} in slot ${i + 1}">
          ${species ? `<img src="assets/art/${species.num}.webp" alt="">` : ""}
          <strong>${escape(set.species)}</strong><small>${escape(set.item || "No item")}</small>
        </button></div>`;
    }).join("");
  }
  function adviceView(advice) {
    return `<div class="strategy-notes">${advice.map((note) => `<article><h4>${escape(note.title)}</h4><p>${escape(note.detail)}</p></article>`).join("")}</div>`;
  }
  function roleView(members) {
    return `<div class="role-list">${members.map((member) => `<article><h4>${escape(member.name)}</h4>
      ${member.roles.length ? member.roles.map((role) => `<p><strong>${escape(role.label)}</strong> · ${escape(role.reason)}</p>`).join("") : "<p>More set information is needed to identify a role.</p>"}</article>`).join("")}</div>`;
  }
  function coverageView(coverage) {
    return `<div class="coverage-wrap"><table class="coverage-table"><caption>Number of teammates per type. Attacks count selected damaging moves with a known, super-effective matchup against a single type.</caption>
      <thead><tr><th scope="col">Type</th><th scope="col">Weak</th><th scope="col">Resist</th><th scope="col">Immune</th><th scope="col">Attackers</th></tr></thead>
      <tbody>${coverage.map((row) => `<tr><th scope="row" data-type="${escape(row.type.toLowerCase())}">${escape(row.type)}</th>${["weak", "resist", "immune", "attackers"].map((key) => `<td class="${row[key] > 0 ? key : "zero"}">${row[key]}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }
  function analysis({ team, catalog, rules, error, format, gen, mode, gameName }) {
    if (!team.length) return '<p class="empty-analysis">Choose a Pokémon in the workbench and add a checked build to see type coverage and roles.</p>';
    if (error) return `<p class="analysis-status">${escape(error)} <button class="secondary" data-retry-analysis>Retry analysis</button></p>`;
    if (!rules || !catalog.length) return '<p class="analysis-status" role="status">Loading team matchups and move data…</p>';
    const report = window.MiguTeamAnalysis.analyzeTeam({ team, catalog, moves: rules.moves,
      damage: window.POKEDEX_DATA.damage, gen, mode, tier: format.tier, gameType: format.gameType, gameName });
    const unknown = [
      report.unknownMoves.length ? `Unrecognized moves: ${report.unknownMoves.join(", ")}.` : "",
      report.unresolvedSpecies.length ? `Missing species data: ${report.unresolvedSpecies.join(", ")}.` : "",
    ].filter(Boolean).join(" ");
    return `<div class="analysis-head"><h3>Team analysis</h3><span>${escape(report.modeLabel)}</span></div>
      ${adviceView(report.advice)}${unknown ? `<p class="mechanics-note">${escape(unknown)}</p>` : ""}
      <details class="analysis-detail" data-detail="coverage"><summary>Type coverage <span>${report.coverage.length} types</span></summary>
      <p>Defense uses base typing. Abilities, items, weather and Terastallization can change a matchup.</p>${coverageView(report.coverage)}</details>
      <details class="analysis-detail" data-detail="roles"><summary>Team roles <span>${team.length} ${team.length === 1 ? "member" : "members"}</span></summary>${roleView(report.members)}</details>`;
  }
  window.MiguTeamView = { slots, analysis, speciesId: id };
})();
