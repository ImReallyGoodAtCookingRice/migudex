/* Prasant Baral | Competitive hub interactions */
"use strict";
const $ = (s) => document.querySelector(s),
  $$ = (s) => [...document.querySelectorAll(s)];
const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const statKeys = ["hp", "atk", "def", "spa", "spd", "spe"],
  statNames = ["HP", "Atk", "Def", "SpA", "SpD", "Spe"];
const query = new URLSearchParams(location.search);
const state = {
  meta: null,
  gen: Number(query.get("gen")) || null,
  mode: query.get("mode") === "games" ? "games" : "showdown",
  format: "",
  species: query.get("species") || "dragonite",
  rows: [],
  profile: null,
  buildIndex: 0,
  working: null,
  result: null,
  limit: 45,
  load: 0,
  check: 0,
  benches: {},
  storageError: "",
  rules: null,
  rulesError: "",
  catalogError: "",
  context: 0,
  teamRevision: 0,
  editSlot: null,
};
const { request: api, analysisRules } = window.MiguWorkbenchApi;
const backups = window.MiguTeamBackup;
const strategies = window.MiguStrategies.create({
  getContext: () => state.profile ? {
    species: state.profile.species, draft: state.working, gen: state.gen, mode: state.mode,
    format: state.format, formatName: state.profile.format,
    version: state.mode === "games" ? activeGame()?.version : undefined,
    gameName: state.mode === "games" ? activeGame()?.name : undefined,
    team: savedBench().filter((_, i) => i !== state.editSlot),
  } : null,
  apply: async (candidate, stillCurrent) => {
    const check = state.check, load = state.load, revision = state.teamRevision;
    const result = await api("/api/validate", { set: candidate.set, format: state.format });
    if (!stillCurrent() || check !== state.check || load !== state.load || revision !== state.teamRevision) return false;
    if (!result.valid) throw Error(result.errors?.join(" ") || "This set did not pass the selected rules.");
    state.check++;
    state.buildIndex = -1;
    state.starterNote = "";
    state.draftTitle = candidate.title;
    state.working = structuredClone(result.set);
    state.result = result;
    $$("[data-build]").forEach(button => button.setAttribute("aria-pressed", button.dataset.build === "-1"));
    renderEditor();
    return true;
  },
  notify: toast,
});
const opts = (v) => (Array.isArray(v) ? v : [v]);
try {
  state.benches = backups.readStore(localStorage);
} catch {
  state.storageError = "The browser team store could not be read. Teams can still be backed up with Save JSON.";
}
let toastTimer;
function toast(msg) {
  $("#hub-toast").textContent = msg;
  $("#hub-toast").classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(
    () => $("#hub-toast").classList.remove("visible"),
    3200,
  );
}
function savedBench() {
  try { return structuredClone(backups.validateTeam(state.benches[state.format] ?? [])); }
  catch {
    state.storageError = "The saved team for this format could not be read. Import a team backup to recover it.";
    return [];
  }
}
function saveBench(team) {
  const format = state.format;
  state.benches[format] = team;
  try {
    backups.writeBench(localStorage, format, team);
    state.storageError = "";
  } catch {
    state.storageError = "This team is in memory. Browser storage is unavailable or unreadable. Use Save JSON before leaving.";
  }
  state.teamRevision++;
  state.editSlot = null;
  if ($("#add-build")) $("#add-build").textContent = "＋ Add to team";
  renderBench();
}
function formatChoices() {
  return state.meta.formats.filter((f) => f.gen === state.gen && (state.mode !== "games" || f.gameEra));
}
function activeFormat() {
  return state.meta?.formats.find((f) => f.id === state.format);
}
function syncContext() {
  const choices = formatChoices();
  if (!choices.some((f) => f.id === state.format))
    state.format = (choices.find((f) => f.tier === "ou") || choices[0])?.id || "";
  $("#generation").value = state.gen;
  $("#format").innerHTML = choices
    .map((f) => `<option value="${esc(f.id)}">${esc(f.name)}</option>`)
    .join("");
  $("#format").value = state.format;
  $("#game-field").hidden = state.mode !== "games";
  $("#gen-field").hidden = state.mode === "games";
  $("#game-note").hidden = state.mode !== "games";
  $("#games-mode").disabled = !state.meta.games.some((g) => g.gen === state.gen);
  $("#games-mode").setAttribute("aria-pressed", state.mode === "games");
  $("#showdown-mode").setAttribute("aria-pressed", state.mode === "showdown");
  if (Number($("#game").selectedOptions[0]?.dataset.gen) !== state.gen)
    $("#game").value = state.meta.games.find((g) => g.gen === state.gen)?.id || "";
  $$("[data-battle-link]").forEach(link => { link.href = "battle.html?format=" + encodeURIComponent(state.format); });
  $("#era-note").textContent = state.meta.generations.find((g) => g.gen === state.gen)?.note || "";
  $("#team-result").textContent = "";
  renderBench();
}
async function loadContext() {
  const token = ++state.load;
  state.check++;
  state.context++;
  state.teamRevision++;
  state.editSlot = null;
  state.rows = [];
  state.rules = null;
  state.rulesError = "";
  state.catalogError = "";
  state.profile = null;
  state.working = null;
  state.result = null;
  strategies.refresh();
  syncContext();
  $("#pokemon-list").innerHTML = '<p class="no-results" role="status">Loading Pokémon…</p>';
  $("#roster-count").textContent = "";
  $("#load-more").hidden = true;
  if (!state.format) return showLoadError(Error("No formats are available for this generation and mode."));
  loadRules();
  $("#build-area").innerHTML = "";
  $("#pokemon-profile").innerHTML =
    '<div class="profile-loading">Loading this generation…</div>';
  $("#app-status").textContent = "Loading generation rules…";
  $("#retry").hidden = true;
  try {
    const rows = await api(`/api/catalog?gen=${state.gen}`);
    if (token !== state.load) return;
    state.rows = rows;
    state.limit = 45;
    renderRoster();
    const found =
      rows.find((p) => p.id === state.species) ||
      rows.find((p) => p.formats.includes(state.format)) ||
      rows[0];
    if (!found) {
      $("#pokemon-profile").textContent = "No Pokémon in this generation’s catalog.";
      $("#app-status").textContent = "The catalog is empty.";
      state.catalogError = "No catalog data is available for this generation.";
      renderBench();
      return;
    }
    renderBench();
    await loadProfile(found.id, token);
  } catch (e) {
    if (token !== state.load) return;
    state.catalogError = e.message;
    $("#pokemon-list").textContent = "The Pokémon catalog could not load.";
    renderBench();
    showLoadError(e);
  }
}
async function loadRules() {
  const context = state.context;
  state.rulesError = "";
  renderBench();
  try {
    const rules = await analysisRules(state.format);
    if (state.context !== context) return;
    state.rules = rules;
  } catch (error) {
    if (state.context !== context) return;
    state.rulesError = error.message;
  }
  renderBench();
}
function showLoadError(e) {
  $("#app-status").textContent = e.message;
  $("#retry").hidden = false;
  $("#pokemon-profile").innerHTML =
    '<div class="empty-state">The local hub could not load. Use Retry after starting the server.</div>';
}
function renderRoster() {
  const focusedSpecies = document.activeElement?.closest(".pokemon-option")?.dataset.species;
  const q = $("#pokemon-search").value.trim().toLowerCase().replace(/^#/, "");
  const only = $("#only-builds").checked;
  const rows = state.rows.filter(
    (p) =>
      (p.name.toLowerCase().includes(q) ||
        String(p.num) === q ||
        (window.MiguTeamView.speciesId(q) && p.id.includes(window.MiguTeamView.speciesId(q)))) &&
      (!only || p.formats.includes(state.format)),
  );
  $("#roster-count").textContent = rows.length;
  $("#pokemon-list").innerHTML =
    rows
      .slice(0, state.limit)
      .map(
        (p) =>
          `<button class="pokemon-option" data-species="${esc(p.id)}" aria-pressed="${p.id === state.species}"><img src="assets/art/${p.num}.webp" alt="" loading="lazy"><span><strong>${esc(p.name)}</strong><small>#${String(p.num).padStart(4, "0")} · ${esc(p.types.join(" / "))}</small></span>${p.formats.includes(state.format) ? '<i class="set-dot" title="Sourced build available"></i>' : ""}</button>`,
      )
      .join("") ||
    '<p class="no-results">No Pokémon match. Try a name, number or clear the build filter.</p>';
  $("#load-more").hidden = rows.length <= state.limit;
  if (focusedSpecies) {
    const same = [...$("#pokemon-list").children].find(button => button.dataset.species === focusedSpecies);
    (same || $("#pokemon-search")).focus({preventScroll:true});
  }
}
function activeGame() {
  return state.meta?.games.find((g) => g.id === $("#game").value);
}
async function loadProfile(id, parentToken, editSlot = null) {
  const token = parentToken ?? ++state.load;
  state.check++;
  state.editSlot = editSlot;
  state.profile = null;
  state.species = id;
  state.result = null;
  state.working = null;
  strategies.refresh();
  renderRoster();
  $("#build-area").innerHTML = "";
  if ($("#pokemon-profile .profile-card")) $("#pokemon-profile").setAttribute("aria-busy", "true");
  else $("#pokemon-profile").innerHTML = '<div class="profile-loading">Checking sourced builds…</div>';
  $("#app-status").textContent = "Loading Pokémon and build data…";
  try {
    const p = await api(
      `/api/profile?species=${encodeURIComponent(id)}&format=${state.format}${state.mode === "games" ? "&version=" + encodeURIComponent(activeGame().version) : ""}`,
    );
    if (token !== state.load) return;
    state.profile = p;
    state.buildIndex = 0;
    state.starterNote = "";
    renderBench();
    renderProfile();
    renderBuildTabs();
    if (editSlot !== null && state.editSlot === editSlot) {
      chooseBuild(-1);
      state.working = structuredClone(savedBench()[editSlot]);
      state.result = null;
      renderEditor();
      $("#active-build h3")?.scrollIntoView({block: "center"});
      $("#check-build")?.focus({preventScroll: true});
    } else chooseBuild(p.builds.length ? 0 : -1, false);
    $("#app-status").textContent =
      `${p.format} · ${state.meta.engine} · ${p.builds.length} sourced build${p.builds.length === 1 ? "" : "s"} for ${p.species.name}`;
    const url = new URL(location);
    url.searchParams.set("gen", state.gen);
    url.searchParams.set("species", id);
    url.searchParams.set("mode", state.mode);
    url.searchParams.set("format", state.format);
    if (state.mode === "games") url.searchParams.set("game", activeGame().id);
    else url.searchParams.delete("game");
    history.replaceState(null, "", url);
  } catch (e) {
    if (token === state.load) { $("#pokemon-profile").removeAttribute("aria-busy"); showLoadError(e); }
  }
}
function renderProfile() {
  const profile = $("#pokemon-profile");
  const oldPortrait = profile.querySelector(".portrait")?.cloneNode();
  const oldTitle = profile.querySelector("h2")?.cloneNode(true);
  profile.className = "";
  profile.removeAttribute("aria-busy");
  const p = state.profile,
    s = p.species;
  const keys = state.gen === 1 ? ["hp", "atk", "def", "spa", "spe"] : statKeys;
  $("#pokemon-profile").innerHTML =
    `<article class="profile-card"><div class="profile-text"><span class="eyebrow">#${String(s.num).padStart(4, "0")} / GEN ${state.gen} / ${esc(s.tier || "Unranked")}</span><h2>${esc(s.name)}</h2><div class="tags">${s.types.map((t) => `<span class="tag" data-type="${esc(t.toLowerCase())}">${esc(t)}</span>`).join("")}</div><p class="profile-meta">${state.gen >= 3 ? esc(s.abilities.join(" · ")) : "Abilities did not exist in this generation."}</p><a class="profile-source" href="${esc(p.source)}" target="_blank" rel="noopener">Read Smogon analysis ↗</a></div><div class="battle-portrait"><div class="battle-ground" aria-hidden="true"><i></i><i></i></div><img class="portrait" src="assets/art/${s.num}.webp" alt="${esc(s.name)}">${s.forme ? '<span class="portrait-note">Base species portrait</span>' : ""}<button id="toggle-shiny" type="button" aria-pressed="false" aria-label="Show shiny artwork">✦ Shiny art</button></div><div class="base-stats" style="grid-template-columns:repeat(${keys.length},1fr)">${keys.map((k) => `<div class="base-stat">${state.gen === 1 && k === "spa" ? "Special" : statNames[statKeys.indexOf(k)]}<strong>${s.stats[k]}</strong><div class="stat-track"><i style="width:${Math.min(100, (s.stats[k] / 255) * 100)}%"></i></div></div>`).join("")}</div>${s.availability !== "Standard" ? `<p class="availability-warning">${esc(s.availability)} availability in this generation. A National Dex or special format may be required; the validator decides legality.</p>` : ""}</article>`;
  const animate = window.MiguExperience?.preview || window.MiguExperience?.animate;
  if (animate && oldPortrait && oldTitle && oldTitle.textContent !== s.name) {
    const crossfade = (current, previous) => {
      const shell = document.createElement("span");
      shell.className = "profile-swap";
      current.replaceWith(shell);
      shell.append(current,previous);
      previous.setAttribute("aria-hidden", "true");
      previous.classList.add("outgoing");
      const motion = animate(previous, [{opacity:1},{opacity:0}], {duration:200,easing:"ease-out"});
      animate(current,[{opacity:0},{opacity:1}],{duration:200,easing:"ease-out"});
      const finish = () => { if (shell.isConnected) shell.replaceWith(current); };
      if (motion) motion.finished.catch(() => {}).finally(finish);
      else finish();
    };
    crossfade(profile.querySelector(".portrait"),oldPortrait);
    crossfade(profile.querySelector("h2"),oldTitle);
  }
  $("#toggle-shiny").addEventListener("click", event => {
    const button = event.currentTarget, shiny = button.getAttribute("aria-pressed") === "false";
    button.setAttribute("aria-pressed", String(shiny));
    button.setAttribute("aria-label", shiny ? "Show ordinary artwork" : "Show shiny artwork");
    const art = profile.querySelector(".portrait");
    art.src = "assets/" + (shiny ? "shiny/" : "art/") + s.num + ".webp";
    art.alt = (shiny ? "Shiny " : "") + s.name;
  });
}
function renderBuildTabs() {
  const p = state.profile;
  $("#build-area").innerHTML =
    `<div class="build-toolbar"><h3>${p.builds.length ? "Sourced builds" : "Build workshop"}</h3><small>${state.mode === "games" ? "Ordered by legality and move records" : p.builds.length ? "Source order" : "No curated set in this format"}</small></div>${p.versionNote ? `<p class="mechanics-note">${esc(p.versionNote)}</p>` : ""}<div class="build-tabs">${p.builds.map((b, i) => `<button data-build="${i}" aria-pressed="false">${esc(b.name)}${b.recorded != null ? ` · ${b.recorded}/${b.set.moves.length} moves` : ""}</button>`).join("")}<button data-build="-1" aria-pressed="false">＋ Custom build</button></div><div id="active-build"></div><section class="type-panel"><h3>Defensive type matchups · Gen ${state.gen}</h3><div class="matchups">${p.matchups
      .filter((t) => t.multiplier !== 1)
      .map(
        (t) =>
          `<span class="${t.multiplier > 1 ? "weak" : "resist"}">${esc(t.type)} <b>${t.multiplier}×</b></span>`,
      )
      .join(
        "",
      )}</div><p>Type-only matchups. Abilities, items, weather, Tera and battle forms can change these.</p></section>`;
}
function chooseBuild(index, explicit = true) {
  state.starterNote = "";
  state.buildIndex = index;
  state.draftTitle = "";
  state.check++;
  const p = state.profile;
  $$("[data-build]").forEach((b) =>
    b.setAttribute("aria-pressed", Number(b.dataset.build) === index),
  );
  if (index === -1 && !explicit && !p.builds.length) {
    state.working = null;
    state.result = null;
    $("#active-build").innerHTML =
      `<div class="empty-state"><h3>No sourced set for this pairing.</h3><p>That does not mean ${esc(p.species.name)} is unusable. Explore another format or create a custom build and check its legality.</p><div class="alternative-formats">${p.alternatives
        .filter((f) => formatChoices().some((c) => c.id === f.id))
        .map(
          (f) =>
            `<button data-alt-format="${esc(f.id)}">${esc(f.name)}</button>`,
        )
        .join(
          "",
        )}</div><button class="primary" id="suggest-starter">Suggest a legal starter</button> <button class="secondary" id="start-custom">Edit manually</button></div>`;
    strategies.refresh();
    return;
  }
  if (index === -1) {
    state.working = {
      species: p.species.name,
      moves: ["", "", "", ""],
      ability: state.gen >= 3 ? p.species.abilities[0] : "",
      item: "",
      nature: state.gen >= 3 ? "Serious" : "",
      level: 100,
      evs: Object.fromEntries(
        statKeys.map((k) => [k, state.gen <= 2 ? 252 : 0]),
      ),
      ivs: Object.fromEntries(statKeys.map((k) => [k, 31])),
    };
    state.result = null;
  } else {
    state.working = structuredClone(p.builds[index].set);
    state.result = structuredClone(p.builds[index]);
  }
  renderEditor();
}
function field(label, key, values, listId) {
  const selected = state.working[key] ?? "";
  if (values && values.length)
    return `<label>${label}<select data-field="${key}">${[...new Set([...values, selected])].map((v) => `<option ${v === selected ? "selected" : ""}>${esc(v)}</option>`).join("")}</select></label>`;
  return `<label>${label}<input data-field="${key}" value="${esc(selected)}" ${listId ? `list="${listId}"` : ""}></label>`;
}
function renderEditor() {
  const p = state.profile,
    s = state.working,
    raw = state.buildIndex >= 0 ? p.builds[state.buildIndex].options : null;
  const modern = state.gen >= 3;
  $("#active-build").innerHTML =
    `<article class="build-card"><div class="build-heading"><h3>${raw ? esc(p.builds[state.buildIndex].name) : state.draftTitle ? esc(state.draftTitle) : state.starterNote ? "Suggested starter" : "Your custom build"}</h3><span id="build-validation" class="validation-badge">Not checked</span></div><div class="build-fields">${state.gen >= 2 ? field("HELD ITEM", "item", raw ? opts(raw.item || "") : null, "item-options") : ""}${modern ? field("ABILITY", "ability", raw ? opts(raw.ability || s.ability) : p.species.abilities) : ""}${modern ? field("NATURE", "nature", raw ? opts(raw.nature || "Serious") : p.natures) : ""}<label>LEVEL<input id="build-level" type="number" min="1" max="100" value="${s.level || 100}"></label>${state.gen === 9 ? field("TERA TYPE", "teraType", raw ? opts(raw.teratypes || raw.teraType || s.teraType || p.species.types[0]) : ["Normal", "Fire", "Water", "Electric", "Grass", "Ice", "Fighting", "Poison", "Ground", "Flying", "Psychic", "Bug", "Rock", "Ghost", "Dragon", "Dark", "Steel", "Fairy", "Stellar"]) : ""}</div><datalist id="item-options">${p.items.map((i) => `<option value="${esc(i.name)}">${esc(i.description)}</option>`).join("")}</datalist><datalist id="move-options">${p.moves.map((m) => `<option value="${esc(m.name)}">${esc(m.type + " / " + m.category)}</option>`).join("")}</datalist><div id="build-explanation" class="build-explanation"></div><div class="move-grid">${[
      0, 1, 2, 3,
    ]
      .map(
        (i) =>
          `<label class="move-field">MOVE ${i + 1}${
            raw
              ? `<select data-move="${i}">${opts(raw.moves[i] || "")
                  .map(
                    (m) =>
                      `<option ${m === s.moves[i] ? "selected" : ""}>${esc(m)}</option>`,
                  )
                  .join("")}</select>`
              : `<input data-move="${i}" list="move-options" value="${esc(s.moves[i] || "")}" placeholder="Choose a move">`
          }<div class="move-info" id="move-info-${i}"></div></label>`,
      )
      .join("")}</div>
 <div class="spread-box"><div class="spread-header"><h4>${modern ? "EV investment" : "Stat experience"}</h4>${modern ? `<span id="ev-total"></span>` : "<span>Gen 1–2: maximize stat experience in each stat.</span>"}${
   raw && Array.isArray(raw.evs)
     ? `<select id="spread-choice" aria-label="Source EV spread">${raw.evs
         .map(
           (ev, i) =>
             `<option value="${i}">${statKeys
               .filter((k) => ev[k])
               .map((k) => `${ev[k]} ${statNames[statKeys.indexOf(k)]}`)
               .join(" / ")}</option>`,
         )
         .join("")}</select>`
     : ""
 }</div>${modern ? `<div class="trained-stats">${statKeys.map((k, i) => `<div class="trained-row">
<strong>${statNames[i]}</strong><label><span class="visually-clipped">${statNames[i]} EV slider</span><input type="range" min="0" max="252" step="1" data-ev-slider="${k}" value="${s.evs?.[k] || 0}"></label>
<label><span class="visually-clipped">${statNames[i]} EV value</span><input type="number" min="0" max="252" step="1" data-ev="${k}" value="${s.evs?.[k] || 0}"></label><span class="trained-value" data-stat-value="${k}"></span><div aria-hidden="true" class="training-track"><i data-training="${k}"></i></div></div>`).join("")}</div><p class="training-note">Stat at this set’s level with the selected nature and IVs, before battle modifiers.</p>` : '<p class="muted">Showdown represents maximum training as 252 in every stat. It is not a modern 510-point EV budget.</p>'}</div>
 <div class="spread-box"><div class="spread-header"><h4>${modern ? "Individual values / IVs" : "Determinant values / DVs"}</h4><span>${modern ? "0–31 per stat" : "0–15 · HP is derived from other DVs"}</span></div><div class="spread-grid">${statKeys.map((k, i) => `<label>${state.gen === 1 && (k === "spa" || k === "spd") ? "Special" : statNames[i]}<input type="number" min="0" max="${modern ? 31 : 15}" data-iv="${k}" value="${modern ? (s.ivs?.[k] ?? 31) : Math.floor((s.ivs?.[k] ?? 31) / 2)}" ${!modern && (k === "hp" || k === "spd") ? "disabled" : ""}></label>`).join("")}</div></div>
 <p class="mechanics-note">${raw ? "Source alternatives can change legality. Recheck after edits. Builds are checked against this exact format, not simulated for win rate." : "Workshop move suggestions span historical learn sources. The final validator checks combinations, generation availability and bans."}</p>${state.starterNote ? `<p class="mechanics-note">${esc(state.starterNote)}</p>` : ""}<div class="build-actions">${!raw ? '<button id="suggest-starter" class="secondary">Suggest a starter</button>' : ""}<button id="check-build" class="primary">Check legality ✓</button><button id="add-build" class="secondary">${state.editSlot === null ? "＋ Add to team" : `Save to slot ${state.editSlot + 1}`}</button><button id="export-build" class="secondary">Export ↗</button><a href="#team" class="profile-source">View team ↓</a></div><div id="validation-result" class="validation-result" role="status"></div>${state.mode === "games" ? '<details class="acquisition"><summary>Check move learn methods for this game</summary><p>Local PokéAPI records show learn methods for the selected game version. Trades and events may add other routes.</p><button id="load-acquisition" class="secondary">Look up these moves</button><div id="acquisition-result" role="status"></div></details>' : ""}</article>`;
  updateMoveInfo();
  updateValidation();
  updateEVTotal();
  strategies.refresh();
}
function updateMoveInfo() {
  if (!state.working) return;
  const ability = state.profile.abilityDetails.find(
      (a) => a.name === state.working.ability,
    ),
    item = state.profile.items.find((i) => i.name === state.working.item);
  if ($("#build-explanation"))
    $("#build-explanation").innerHTML = [ability, item]
      .filter(Boolean)
      .map((x) => `<p><b>${esc(x.name)}</b> ${esc(x.description || "")}</p>`)
      .join("");
  state.working.moves.forEach((name, i) => {
    const m = state.profile.moves.find(
      (m) => m.name.toLowerCase() === String(name).toLowerCase(),
    );
    const target = $(`#move-info-${i}`);
    if (target) {
      const field = target.closest(".move-field");
      if (m) field.dataset.type = m.type.toLowerCase();
      else delete field.dataset.type;
      target.innerHTML = m
        ? `<b>${esc(m.type)} / ${esc(m.category)}</b> · ${m.power || "—"} power · ${m.accuracy === true ? "Always" : m.accuracy + "%"} accuracy · ${m.pp} PP<div class="move-description">${esc(m.description)}</div>`
        : name
          ? "Move details unavailable; validate before using."
          : "Select a move.";
    }
  });
}
function updateEVTotal() {
  if ($("#ev-total")) {
    const total = Object.values(state.working.evs || {}).reduce(
      (a, b) => a + Number(b),
      0,
    );
    $("#ev-total").textContent = `${total} / 510 EVs`;
    $("#ev-total").style.color = total > 510 ? "var(--red)" : "";
  }
  for (const key of statKeys) {
    const target = $(`[data-stat-value="${key}"]`);
    if (!target || !state.working) continue;
    const bar = $(`[data-training="${key}"]`);
    const next = window.MiguTrainedStats.trainedStat(state.profile.species,state.working,key);
    const before = target.dataset.stat === undefined ? next : Number(target.dataset.stat);
    const oldFill = Number(bar.dataset.fill || 0);
    const fill = Math.min(1,Math.max(0,(state.working.evs?.[key] || 0) / 252));
    bar.style.transform = `scaleX(${fill})`;
    if (oldFill !== fill && bar.dataset.fill !== undefined)
      (window.MiguExperience?.preview || window.MiguExperience?.animate)?.(bar,[{transform:`scaleX(${oldFill})`},{transform:`scaleX(${fill})`}],{duration:180,easing:"ease-out"});
    bar.dataset.fill = fill;
    if (next === null) { target.textContent = "—"; delete target.dataset.stat; continue; }
    if (before !== next || !target.textContent) target.textContent = before === next ? String(next) : `${before} → ${next} (${next > before ? "+" : ""}${next-before})`;
    target.dataset.stat = next;
  }
}
function updateValidation() {
  if (!$("#build-validation")) return;
  const r = state.result;
  $("#build-validation").textContent = r
    ? r.valid
      ? "✓ Legal in this format"
      : "Needs changes"
    : "Edited · recheck";
  $("#build-validation").className =
    `validation-badge ${r ? (r.valid ? "valid" : "invalid") : ""}`;
  $("#validation-result").innerHTML = r
    ? r.valid
      ? '<p class="success">✓ This concrete build passes the selected rules snapshot.</p>'
      : `<ul>${r.errors.map((e) => `<li>${esc(e)}</li>`).join("")}</ul>`
    : "Edits are not validated yet.";
  $("#add-build").disabled = !r?.valid;
  $("#export-build").disabled = !r?.valid;
}
function changed() {
  if ($("#acquisition-result")) $("#acquisition-result").textContent = "";
  state.check++;
  state.result = null;
  updateValidation();
  updateEVTotal();
  updateMoveInfo();
  strategies.refresh();
}
async function checkBuild() {
  const token = ++state.check;
  const format = state.format;
  const button = $("#check-build");
  button.disabled = true;
  $("#validation-result").textContent = "Checking this set against the selected format…";
  try {
    const r = await api("/api/validate", { set: state.working, format });
    if (token !== state.check || format !== state.format) return;
    state.result = r;
    state.working = structuredClone(r.set);
    renderEditor();
  } catch (e) {
    if (token === state.check) $("#validation-result").textContent = e.message;
  } finally {
    if (button.isConnected) button.disabled = false;
  }
}
function renderBench() {
  const team = savedBench(), format = activeFormat();
  $("#bench-count").textContent = `${team.length} / 6`;
  $("#team-context").textContent = format?.name || "Select a format";
  $("#team-slots").innerHTML = window.MiguTeamView.slots(team, state.rows);
  $("#storage-status").hidden = !state.storageError;
  $("#storage-status").textContent = state.storageError;
  $("#import-team").disabled = !format;
  $("#backup-team").disabled = !format;
  $("#validate-team").disabled = !format || !team.length;
  $("#export-team").disabled = !format || !team.length;
  const panel = $("#team-analysis");
  const open = [...panel.querySelectorAll("details[open]")].map((el) => el.dataset.detail);
  panel.innerHTML = window.MiguTeamView.analysis({ team, format, catalog: state.rows, rules: state.rules,
    error: state.catalogError || state.rulesError, gen: state.gen, mode: state.mode, gameName: activeGame()?.name });
  strategies.refresh();
  panel.querySelectorAll("details").forEach((el) => { el.open = open.includes(el.dataset.detail); });
}
function exportText(text, title) {
  $("#export-heading").textContent = title;
  $("#export-text").value = text;
  $("#export-dialog").showModal();
}
async function validateBench(exportAfter = false) {
  const format = state.format, revision = ++state.teamRevision;
  $("#team-result").textContent = "Checking all members against this format’s team rules…";
  try {
    const r = await api("/api/team", { team: savedBench(), format });
    if (revision !== state.teamRevision) return;
    $("#team-result").innerHTML = r.valid
      ? '<p class="success">✓ Team passes this format’s team rules. This is a legality check, not a synergy rating.</p>'
      : `<ul class="error-list">${r.errors.map((e) => `<li>${esc(e)}</li>`).join("")}</ul>`;
    if (exportAfter && r.valid)
      exportText(
        r.export,
        `${state.meta.formats.find((f) => f.id === format).name} team`,
      );
    else if (exportAfter)
      toast("Resolve team validation issues before export.");
  } catch (e) {
    if (revision === state.teamRevision) $("#team-result").textContent = e.message;
  }
}
async function acquisition() {
  const token = state.check,
    target = $("#acquisition-result");
  target.textContent = "Checking local version records…";
  try {
    const data = await api("/api/acquisition", {
      species: state.species,
      format: state.format,
      version: activeGame().version,
      moves: state.working.moves.filter(Boolean),
    });
    if (token !== state.check || !target.isConnected) return;
    target.innerHTML = `<ul>${data.results.map((r) => `<li><b>${esc(r.move)}</b> · ${r.methods.length ? r.methods.map((m) => esc(m.method.replace(/-/g, " ")) + (m.level != null ? ` (level ${m.level})` : "")).join(", ") : "No matching record in this version group."}</li>`).join("")}</ul><p class="muted">${esc(data.versionGroup)} · default form · <a href="${esc(data.source)}" target="_blank" rel="noopener">PokéAPI source ↗</a></p>`;
  } catch (e) {
    if (token === state.check && target.isConnected)
      target.textContent = e.message;
  }
}
async function suggestStarter(button) {
  const token = state.load,
    check = ++state.check;
  button.disabled = true;
  const oldLabel = button.textContent;
  button.textContent = "Building a starter…";
  try {
    const r = await api("/api/starter", {
      species: state.species,
      format: state.format,
      version: state.mode === "games" ? activeGame().version : null,
    });
    if (token !== state.load || check !== state.check) return;
    if (!r.valid) {
      toast(r.errors?.[0] || "A valid starter could not be assembled.");
      return;
    }
    chooseBuild(-1);
    state.working = structuredClone(r.set);
    state.result = r;
    state.starterNote =
      "MIGUDEX generated this starting point. " +
      (Array.isArray(r.rationale) ? r.rationale.join(" ") : r.rationale || "");
    renderEditor();
  } catch (e) {
    if (token === state.load && check === state.check) toast(e.message);
  } finally {
    if (button.isConnected) { button.disabled = false; button.textContent = oldLabel; }
  }
}
$("#pokemon-search").addEventListener("input", () => {
  state.limit = 45;
  renderRoster();
});
$("#only-builds").addEventListener("change", renderRoster);
$("#load-more").addEventListener("click", () => {
  state.limit += 45;
  renderRoster();
});
$("#pokemon-list").addEventListener("click", (e) => {
  const b = e.target.closest("[data-species]");
  if (b) loadProfile(b.dataset.species);
});
$("#generation").addEventListener("change", () => {
  state.gen = Number($("#generation").value);
  state.format = "";
  loadContext();
});
$("#format").addEventListener("change", () => {
  state.format = $("#format").value;
  loadContext();
});
$("#game").addEventListener("change", () => {
  if (!state.meta) return;
  state.gen = Number($("#game").selectedOptions[0].dataset.gen);
  state.format = "";
  loadContext();
});
for (const mode of ["showdown", "games"])
  $(`#${mode}-mode`).addEventListener("click", () => {
    if (!state.meta) return;
    state.mode = mode;
    loadContext();
  });
$("#build-area").addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  if (b.dataset.build) chooseBuild(Number(b.dataset.build));
  if (b.dataset.altFormat) {
    state.format = b.dataset.altFormat;
    loadContext();
  }
  if (b.id === "start-custom") chooseBuild(-1);
  if (b.id === "suggest-starter") suggestStarter(b);
  if (b.id === "check-build") checkBuild();
  if (b.id === "export-build" && state.result?.valid)
    exportText(
      state.result.export,
      `${state.working.species} · Gen ${state.gen}`,
    );
  if (b.id === "add-build" && state.result?.valid) {
    const team = savedBench();
    const editing = state.editSlot !== null;
    if (editing) team[state.editSlot] = structuredClone(state.result.set);
    else {
      if (team.length === 6) return toast("Your team already has six Pokémon. Edit or remove a member first.");
      team.push(structuredClone(state.result.set));
    }
    saveBench(team);
    $("#team-result").textContent =
      "Bench changed. Check the whole team for clauses.";
    toast(`${state.working.species} ${editing ? "updated" : "added to your team"}.`);
  }
  if (b.id === "load-acquisition") acquisition();
});
$("#build-area").addEventListener("input", (e) => {
  if (!state.working) return;
  const t = e.target,
    s = state.working;
  if (t.dataset.field) s[t.dataset.field] = t.value;
  else if (t.dataset.move !== undefined)
    s.moves[Number(t.dataset.move)] = t.value;
  else if (t.dataset.ev || t.dataset.evSlider) {
    const key = t.dataset.ev || t.dataset.evSlider;
    s.evs ||= {};
    s.evs[key] = Number(t.value);
    $(`[data-${t.dataset.ev ? "ev-slider" : "ev"}="${key}"]`).value = t.value;
  } else if (t.dataset.iv) {
    s.ivs ||= {};
    s.ivs[t.dataset.iv] =
      state.gen <= 2 ? Number(t.value) * 2 + 1 : Number(t.value);
    if (state.gen <= 2) {
      s.ivs.spd = s.ivs.spa;
      const dv = (k) => Math.floor(s.ivs[k] / 2);
      const hp =
        (dv("atk") % 2) * 8 +
        (dv("def") % 2) * 4 +
        (dv("spe") % 2) * 2 +
        (dv("spa") % 2);
      s.ivs.hp = hp * 2 + 1;
      $('[data-iv="hp"]').value = hp;
      $('[data-iv="spd"]').value = dv("spa");
    }
  } else if (t.id === "build-level") s.level = Number(t.value);
  else if (t.id === "spread-choice") {
    s.evs = structuredClone(
      state.profile.builds[state.buildIndex].options.evs[Number(t.value)],
    );
    $$("[data-ev], [data-ev-slider]").forEach(
      (input) => (input.value = s.evs[input.dataset.ev || input.dataset.evSlider] || 0),
    );
  } else return;
  changed();
});
$("#team-slots").addEventListener("click", (e) => {
  if (e.target.closest("[data-find-member]")) {
    $("#pokemon-search").scrollIntoView({block: "center"});
    $("#pokemon-search").focus({preventScroll: true});
    return;
  }
  const edit = e.target.closest("[data-edit]");
  if (edit) {
    const i = Number(edit.dataset.edit);
    const set = savedBench()[i];
    if (set) loadProfile(window.MiguTeamView.speciesId(set.species), undefined, i);
    return;
  }
  const b = e.target.closest("[data-remove]");
  if (b) {
    const team = savedBench();
    team.splice(Number(b.dataset.remove), 1);
    saveBench(team);
    $("#team-result").textContent = "Bench changed. Recheck the team.";
  }
});
$("#team-analysis").addEventListener("click", (event) => {
  if (event.target.closest("[data-retry-analysis]")) state.catalogError ? loadContext() : loadRules();
});
window.addEventListener("storage", (event) => {
  if (event.key !== null && event.key !== backups.storageKey) return;
  try { state.benches = backups.readStore(localStorage); state.storageError = ""; }
  catch { state.storageError = "The browser team store could not be read."; }
  state.teamRevision++;
  state.editSlot = null;
  if ($("#add-build")) $("#add-build").textContent = "＋ Add to team";
  $("#team-result").textContent = "The saved benches changed in another tab.";
  renderBench();
});
$("#validate-team").addEventListener("click", () => validateBench());
$("#export-team").addEventListener("click", () => validateBench(true));
$("#import-team").addEventListener("click", () => {
  $("#import-error").textContent = "";
  $("#import-dialog").showModal();
});
let importAttempt = 0;
$("#import-dialog").addEventListener("close", () => { importAttempt++; $("#confirm-import").disabled = false; });
$("#import-text").addEventListener("input", () => { importAttempt++; $("#confirm-import").disabled = false; $("#import-error").textContent = ""; });
$("#import-file").addEventListener("change", async (event) => {
  const file = event.target.files[0], attempt = ++importAttempt;
  if (!file) return;
  $("#confirm-import").disabled = true;
  try {
    if (file.size > backups.maxBytes) throw Error("Team files must fit within 60 KB.");
    const text = await file.text();
    if (attempt === importAttempt) { $("#import-text").value = text; $("#import-error").textContent = ""; }
  } catch (error) {
    if (attempt === importAttempt) $("#import-error").textContent = error.message;
  } finally {
    if (attempt === importAttempt) $("#confirm-import").disabled = false;
    event.target.value = "";
  }
});
$("#confirm-import").addEventListener("click", async () => {
  const format = state.format, revision = state.teamRevision, attempt = ++importAttempt;
  $("#confirm-import").disabled = true;
  $("#import-error").textContent = "Checking imported team…";
  try {
    const text = $("#import-text").value.trim();
    if (!text) throw Error("Paste a Showdown team or load a JSON backup first.");
    const json = text.startsWith("{") || text.startsWith("[");
    let team, result;
    if (json) {
      team = backups.parse(text, format);
      if (team.length) {
        result = await api("/api/team", { team, format });
        // Preserve backups of individually legal members which conflict under a team clause.
        if (!result.valid) {
          const members = await Promise.all(team.map((set) => api("/api/validate", {set, format})));
          const index = members.findIndex((member) => !member.valid);
          if (index >= 0) throw Error(`Slot ${index + 1}: ${members[index].errors.join(" ")}`);
        }
      }
    } else {
      result = await api("/api/import", { text, format });
      if (!result.valid) throw Error(result.errors.join(" "));
      team = backups.validateTeam(result.team);
    }
    if (attempt !== importAttempt) return;
    if (revision !== state.teamRevision) throw Error("The team changed while importing. Review it and try again.");
    saveBench(team);
    $("#team-result").textContent = result ? (result.valid ? "Team passes this format’s team rules." : "Restored draft. " + result.errors.join(" ")) : "Empty team restored.";
    $("#import-dialog").close();
    $("#import-text").value = "";
    toast(json ? "Team backup restored." : "Showdown team imported.");
  } catch (e) {
    if (attempt === importAttempt) $("#import-error").textContent = e.message;
  } finally {
    if (attempt === importAttempt) $("#confirm-import").disabled = false;
  }
});
$$(".close-dialog").forEach((b) =>
  b.addEventListener("click", () => b.closest("dialog").close()),
);
$("#copy-export").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText($("#export-text").value);
    $("#copy-export").textContent = "Copied ✓";
    setTimeout(() => ($("#copy-export").textContent = "Copy text"), 1800);
  } catch {
    $("#export-text").select();
    toast("Select the text and press Ctrl+C.");
  }
});
function download(text, extension, mime) {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `migudex-${state.format}.${extension}`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
$("#download-export").addEventListener("click", () => download($("#export-text").value, "txt", "text/plain"));
$("#backup-team").addEventListener("click", () => {
  try { download(backups.serialize(state.format, savedBench()), "json", "application/json"); }
  catch (e) { toast(e.message); }
});
$("#retry").addEventListener("click", () =>
  state.meta ? loadContext() : init(),
);
let metaRequest = 0;
async function init() {
  const token = ++metaRequest;
  $("#retry").hidden = true;
  $("#app-status").textContent = "Loading rules and set library…";
  try {
    const meta = await api("/api/meta");
    if (token !== metaRequest) return;
    state.meta = meta;
    const generations = state.meta.generations;
    if (!generations.length) throw Error("The rules server returned no supported generations.");
    if (!generations.some((g) => g.gen === state.gen)) state.gen = generations.at(-1).gen;
    if (!state.meta.games.some((g) => g.gen === state.gen)) state.mode = "showdown";
    $("#generation").innerHTML = generations.map((g) => `<option value="${g.gen}">${esc(g.name)}</option>`).join("");
    $("#game").innerHTML = state.meta.games
      .map(
        (g) =>
          `<option value="${g.id}" data-gen="${g.gen}">${esc(g.name)}</option>`,
      )
      .join("");
    if (
      state.meta.games.some(
        (g) => g.gen === state.gen && g.id === query.get("game"),
      )
    )
      $("#game").value = query.get("game");
    state.format = query.get("format") || `gen${state.gen}ou`;
    const m = state.meta;
    $("#source-details").innerHTML =
      `${m.availableSets.toLocaleString()} selectable source builds / ${m.totalSets.toLocaleString()} total source sets · ${m.supportedFormats} supported formats · ${esc(m.engine)}<br>Snapshot retrieved: ${esc(new Date(m.provenance.retrieved).toLocaleString())} · <a href="https://github.com/pkmn/smogon/tree/${esc(m.provenance.revision)}" target="_blank" rel="noopener">Pinned source revision ↗</a><br>${esc(m.provenance.copyright)} · <a href="https://github.com/smogon/pokemon-showdown" target="_blank" rel="noopener">Pokémon Showdown rules ↗</a><br>Not affiliated with Smogon, Pokémon Showdown, The Pokémon Company or Crypton. Alternate forms currently share their species artwork.`;
    await loadContext();
  } catch (e) {
    if (token === metaRequest) showLoadError(e);
  }
}
init();
/* github: ImReallyGoodAtCookingRice | discord: imreallygoodatcookingrice */
