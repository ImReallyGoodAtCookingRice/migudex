/* Prasant Baral | MIGUDEX */
"use strict";
const $ = (selector) => document.querySelector(selector);
const data = window.POKEDEX_DATA;
const pokemon = data.pokemon;
const byId = new Map(pokemon.map((p) => [p.id, p]));
const colors = {
  grass: "#91b990",
  fire: "#e9a47d",
  water: "#8fbed1",
  electric: "#e2ca6a",
  poison: "#bb9bc8",
  normal: "#b9b9a8",
  ice: "#99d3cf",
  fighting: "#d99c92",
  ground: "#c3ac83",
  flying: "#b5b5d9",
  psychic: "#d995b5",
  bug: "#b3bf75",
  rock: "#bfb083",
  ghost: "#a89fcb",
  dragon: "#9f9acf",
  dark: "#aaa3a3",
  steel: "#a3bdc4",
  fairy: "#d9acc4",
};
const generations = new Map(window.MiguGenerations.map(entry => [entry.gen, entry]));
const statNames = [
  "HP",
  "Attack",
  "Defense",
  "Sp. Attack",
  "Sp. Defense",
  "Speed",
];
const collection = window.MiguCollection;
const storageKey = collection.storageKey;
const state = {
  view: "all",
  types: [],
  query: "",
  generation: 0,
  sort: "number",
  legendary: false,
  shiny: false,
  disableAnimations: false,
  limit: 24,
  compare: [],
};
let saved = { favorites: [], team: [] };
let activeId = null,
  activeTab = "overview",
  toastTimer;
let activeLive;

const esc = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const title = (name) =>
  name.replaceAll("-", " ").replace(/\b\w/g, (c) => c.toUpperCase());
const number = (id) => "#" + String(id).padStart(4, "0");
const total = (p) => p.stats.reduce((a, b) => a + b, 0);
const normalized = (text) =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "");

try {
  const stored = localStorage.getItem(storageKey);
  if (stored) saved = collection.read(stored, byId);
} catch {
  // A damaged collection never prevents access to the local guide.
}
function toast(message) {
  $("#toast").textContent = message;
  $("#toast").classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $("#toast").classList.remove("show"), 3000);
}
function persist() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(saved));
    return true;
  } catch {
    toast("Browser storage is unavailable. Export your collection to keep it.");
    return false;
  }
}
function imageSource(p, animated = false) {
  const kind =
    animated &&
    !state.disableAnimations &&
    !matchMedia("(prefers-reduced-motion: reduce)").matches
      ? state.shiny && p["animated-shiny"]
        ? "animated-shiny"
        : "animated"
      : state.shiny && p.shiny
        ? "shiny"
        : "art";
  const actual = p[kind] ? kind : state.shiny && p.shiny ? "shiny" : "art";
  return `assets/${actual}/${p.id}.${actual.startsWith("animated") ? "gif" : "webp"}`;
}
function artwork(p, animated = false) {
  const source = imageSource(p, animated);
  return `<img data-pokemon="${p.id}" src="${source}" alt="${esc(p.name)}${state.shiny ? " shiny variant" : ""}" loading="lazy" class="${source.endsWith(".gif") ? "pixel" : ""}">`;
}
function tags(p) {
  return p.types
    .map((t) => `<span class="tag ${state.types.includes(t) ? "type-match" : ""}" style="--type:${colors[t]}">${t}</span>`)
    .join("");
}
function card(p) {
  const favorite = saved.favorites.includes(p.id),
    team = saved.team.includes(p.id),
    compare = state.compare.includes(p.id);
  return `<article class="pokemon-card" style="--wash:${colors[p.types[0]]}"><div class="card-stage"><span class="number">${number(p.id)}</span><button class="favorite ${favorite ? "saved" : ""}" data-favorite="${p.id}" aria-label="${favorite ? "Unfavorite" : "Favorite"} ${esc(p.name)}" aria-pressed="${favorite}">${favorite ? "♥" : "♡"}</button><button class="art-open" data-open="${p.id}" aria-label="View ${esc(p.name)}">${artwork(p)}</button></div><div class="card-body"><div class="card-title"><button data-open="${p.id}">${esc(p.name)}</button><span>GEN ${p.generation}</span></div><div class="tags">${tags(p)}</div><div class="card-bottom"><button data-team="${p.id}" class="${team ? "selected" : ""}" aria-label="${team ? "Remove" : "Add"} ${esc(p.name)} ${team ? "from" : "to"} team">${team ? "✓ On team" : "+ Add to team"}</button><button data-compare="${p.id}" class="${compare ? "selected" : ""}" aria-label="Compare ${esc(p.name)}" aria-pressed="${compare}">${compare ? "✓ Selected" : "⇄ Compare"}</button></div></div></article>`;
}
function matches() {
  const query = normalized(state.query.replace(/^#/, ""));
  const result = pokemon.filter(
    (p) =>
      (!query ||
        normalized(p.name).includes(query) ||
        normalized(p.slug).includes(query) ||
        String(p.id) === String(Number(query))) &&
      (!state.types.length ||
        state.types.every((type) => p.types.includes(type))) &&
      (!state.generation || p.generation === state.generation) &&
      (!state.legendary || p.legendary || p.mythical) &&
      (state.view === "all" || saved[state.view].includes(p.id)),
  );
  const sorts = {
    number: (a, b) => a.id - b.id,
    name: (a, b) => a.name.localeCompare(b.name),
    total: (a, b) => total(b) - total(a),
    weight: (a, b) => b.weight - a.weight,
    height: (a, b) => b.height - a.height,
  };
  return result.sort(sorts[state.sort]);
}
function weaknesses(p) {
  return Object.entries(data.damage).map(([type, matchups]) => ({
    type,
    value: p.types.reduce((n, t) => n * (matchups[t] ?? 1), 1),
  }));
}
function render() {
  const previous = document.activeElement;
  const grid = $("#grid");
  const action = grid.contains(previous) && Object.entries(previous.dataset)[0];
  const list = matches();
  $("#grid").innerHTML = list.slice(0, state.limit).map(card).join("");
  if (action) {
    const [key, id] = action;
    const target = grid.querySelector('button[data-' + key + '="' + CSS.escape(id) + '"]') || grid.querySelector("button") || $("#empty-reset");
    if (target === $("#empty-reset")) $("#empty").hidden = false;
    target.focus({ preventScroll: true });
  }
  $("#result-count").innerHTML =
    `<strong>${list.length.toLocaleString()}</strong> Pokémon ${state.view === "all" ? "found" : `in your ${state.view}`}`;
  $("#page-count").textContent = list.length
    ? `Showing ${Math.min(state.limit, list.length)} of ${list.length.toLocaleString()} Pokémon`
    : "";
  $("#load-more").hidden = state.limit >= list.length;
  $("#empty").hidden = list.length > 0;
  $("#favorite-count").textContent = saved.favorites.length;
  $("#team-count").textContent = `${saved.team.length}/6`;
  $("#collection-title").textContent =
    state.view === "team"
      ? "Your team"
      : state.view === "favorites"
        ? "Your favorites"
        : "Explore MIGUDEX!";
  document.querySelectorAll("[data-view]").forEach((button) => {
    button.classList.toggle("active", button.dataset.view === state.view);
    button.setAttribute("aria-pressed", button.dataset.view === state.view);
  });
  document.querySelectorAll("[data-type]").forEach((button) => {
    button.classList.toggle(
      "active",
      button.dataset.type
        ? state.types.includes(button.dataset.type)
        : !state.types.length,
    );
    button.setAttribute(
      "aria-pressed",
      button.dataset.type
        ? state.types.includes(button.dataset.type)
        : !state.types.length,
    );
  });
  $("#compare-bar").hidden = !state.compare.length;
  $("#compare-label").textContent =
    state.compare.map((id) => byId.get(id).name).join(" vs. ") || "";
  $("#compare-open").disabled = state.compare.length !== 2;
  $("#team-summary").hidden = state.view !== "team" || !saved.team.length;
  if (state.view === "team" && saved.team.length) {
    const team = saved.team.map((id) => byId.get(id));
    const weak = Object.keys(colors)
      .map((type) => ({
        type,
        count: team.filter(
          (p) => weaknesses(p).find((w) => w.type === type)?.value > 1,
        ).length,
      }))
      .filter((w) => w.count >= 2)
      .sort((a, b) => b.count - a.count);
    $("#team-summary").innerHTML =
      `<strong>${team.length} / 6 team slots filled</strong> · Average base stat total: <strong>${Math.round(team.reduce((n, p) => n + total(p), 0) / team.length)}</strong><br>${weak.length ? `Shared weaknesses: ${weak.map((w) => `${title(w.type)} (${w.count})`).join(" · ")}` : "No shared type weaknesses across two or more teammates."}<br><small>Type matchups only; abilities, moves and battle conditions can change the result.</small>`;
  }
}
function toggleCollection(key, id) {
  const list = saved[key],
    index = list.indexOf(id);
  if (index >= 0) list.splice(index, 1);
  else {
    if (key === "team" && list.length >= 6)
      return toast("Your team is full. Remove a Pokémon to free a slot.");
    list.push(id);
  }
  const stored = persist();
  render();
  if ($("#detail").open) {
    renderDetail();
    $("#detail").querySelector(key === "team" ? "[data-team]" : "[data-favorite]")?.focus({ preventScroll: true });
  }
  if (stored) toast(
    `${byId.get(id).name} ${index >= 0 ? "removed from" : "added to"} your ${key}.`,
  );
}
function reset() {
  Object.assign(state, {
    query: "",
    types: [],
    generation: 0,
    sort: "number",
    legendary: false,
    limit: 24,
  });
  $("#search").value = "";
  $("#generation").value = "";
  $("#sort").value = "number";
  $("#legendary").checked = false;
  render();
}
function showView(view) {
  state.view = view;
  reset();
  $("#collection").scrollIntoView({ behavior: window.MiguExperience.enabled() ? "smooth" : "instant" });
}

function evolutionRows(chain) {
  const rows = [];
  function visit(node) {
    const id = Number(node.species.url.split("/").filter(Boolean).pop());
    const conditions = node.evolution_details.map(
      (d) =>
        [
          d.min_level ? `Level ${d.min_level}` : "",
          d.item ? title(d.item.name) : "",
          d.trigger?.name === "trade" ? "Trade" : "",
          d.min_happiness ? "High friendship" : "",
          d.time_of_day ? title(d.time_of_day) : "",
          d.held_item ? `Hold ${title(d.held_item.name)}` : "",
          d.known_move ? `Know ${title(d.known_move.name)}` : "",
          d.location ? title(d.location.name) : "",
          d.min_affection ? "High affection" : "",
          d.min_beauty ? "High beauty" : "",
        ]
          .filter(Boolean)
          .join(" · ") || title(d.trigger?.name || "Special condition"),
    );
    rows.push({ id, condition: conditions.join(" / ") });
    node.evolves_to.forEach(visit);
  }
  visit(chain);
  return rows;
}

// Each tab can finish independently. An earlier request may warm the cache,
// but only the current species and request may update the open dialog.
async function loadLive(p) {
  const live = { moves: [], forms: [], evolution: [], movesState: "loading", speciesState: "loading", evolutionState: "loading" };
  const { request, records } = window.MiguData;
  activeLive = live;
  function repaint(affectedTabs) {
    if (activeId !== p.id || activeLive !== live || !$("#detail").open) return;
    syncCry(live);
    if (affectedTabs.includes(activeTab)) renderPanel();
  }
  repaint(["overview", "moves", "evolution"]);
  async function moves() {
    try {
      const details = await request("pokeapi", "pokemon/" + p.pid, records.pokemon);
      live.moves = details.moves.map(m => m.move.name).sort();
      live.cry = details.cries?.latest || details.cries?.legacy;
      live.movesState = "ready";
    } catch { live.movesState = "error"; }
    repaint(["moves"]);
  }
  async function notes() {
    try {
      const species = await request("pokeapi", "pokemon-species/" + p.id, records.species);
      live.flavor = species.flavor_text_entries.find(e => e.language.name === "en")?.flavor_text.replace(/[\n\f]/g, " ");
      live.forms = species.varieties.map(v => v.pokemon.name);
      live.speciesState = "ready";
      repaint(["overview"]);
      if (species.evolution_chain?.url) {
        const id = species.evolution_chain.url.split("/").filter(Boolean).pop();
        const chain = await request("pokeapi", "evolution-chain/" + id, records.evolution);
        live.evolution = evolutionRows(chain.chain);
      }
      live.evolutionState = "ready";
    } catch {
      live.evolutionState = "error";
      if (live.speciesState === "loading") live.speciesState = "error";
    }
    repaint(["evolution"]);
    if (live.speciesState === "error") repaint(["overview"]);
  }
  await Promise.all([moves(), notes()]);
}
function syncCry(live) {
  const button = $("#cry");
  if (!button) return;
  const waiting = !live || live.movesState === "loading";
  button.disabled = !live?.cry;
  button.textContent = waiting ? "Loading cry…" : live.cry ? "♫ Hear cry" : "Cry unavailable";
}
function openDetail(id) {
  if (!byId.has(id)) return;
  activeId = id;
  activeTab = "overview";
  activeLive = null;
  renderDetail();
  if (!$("#detail").open) $("#detail").showModal();
  $("#detail").scrollTop = 0;
  loadLive(byId.get(id));
}
function renderDetail() {
  const p = byId.get(activeId),
    favorite = saved.favorites.includes(p.id),
    team = saved.team.includes(p.id);
  const speciesId = normalized(p.slug === "nidoran-f" || p.slug === "nidoran-m" ? p.slug : p.name);
  const labLink = "competitive.html?species=" + encodeURIComponent(speciesId);
  const campaignLink = labLink + "&amp;mode=games&amp;gen=" + p.generation;
  $("#detail-content").innerHTML =
    `<div class="detail-hero" style="--wash:${colors[p.types[0]]}"><div class="detail-art">${artwork(p)}</div><div class="detail-heading"><p class="eyebrow">${number(p.id)} / ${(generations.get(p.generation)?.region || ("Generation " + p.generation)).toUpperCase()} ${p.legendary ? " / LEGENDARY" : p.mythical ? " / MYTHICAL" : ""}</p><h2>${esc(p.name)}</h2><p>${esc(p.genus)}</p><div class="tags">${tags(p)}</div><div class="detail-actions"><button data-favorite="${p.id}" class="${favorite ? "selected" : ""}">${favorite ? "♥ Favorited" : "♡ Favorite"}</button><button data-team="${p.id}" class="${team ? "selected" : ""}">${team ? "✓ On team" : "+ Add to team"}</button><button id="detail-shiny" class="${state.shiny ? "selected" : ""}">✦ ${state.shiny ? "Shiny" : "Normal"}</button><button id="cry" disabled>Loading cry…</button><a class="dex-lab-link" href="${labLink}">Competitive builds ↗</a><a class="dex-lab-link" href="${campaignLink}">Playthrough builds ↗</a></div></div></div><div class="detail-tabs" role="tablist" aria-label="Pokémon information">${["overview", "stats", "evolution", "moves"].map((tab) => `<button role="tab" id="tab-${tab}" aria-controls="detail-panel" data-tab="${tab}" aria-selected="${activeTab === tab}" tabindex="${activeTab === tab ? "0" : "-1"}" class="${activeTab === tab ? "active" : ""}">${title(tab)}</button>`).join("")}</div><div id="detail-panel" class="detail-panel" role="tabpanel" aria-labelledby="tab-${activeTab}"></div><div class="detail-nav"><button data-open="${p.id - 1}" ${byId.has(p.id - 1) ? "" : "disabled"}>← ${byId.get(p.id - 1)?.name || "First entry"}</button><button data-open="${p.id + 1}" ${byId.has(p.id + 1) ? "" : "disabled"}>${byId.get(p.id + 1)?.name || "Last entry"} →</button></div>`;
  syncCry(activeLive);
  renderPanel();
}
function renderPanel() {
  const p = byId.get(activeId),
    live = activeLive;
  const key = activeTab === "moves" ? "movesState" : activeTab === "evolution" ? "evolutionState" : "speciesState";
  const phase = live?.[key] || "loading";
  const status = phase === "ready"
    ? '<p class="live-status">PokéAPI · seven-day browser cache</p>'
    : phase === "error"
      ? '<div class="live-error" role="status">PokéAPI is unavailable. Showing the local field guide. <button id="retry-live" class="text-button">Retry ↻</button></div>'
      : '<p class="live-status" role="status">Loading PokéAPI details…</p>';
  let content = "";
  if (activeTab === "overview") {
    content = `<p>${esc(live?.flavor || `${p.name} is a ${p.types.map(title).join(" / ")}-type ${p.genus.toLowerCase()}, introduced in Generation ${p.generation}.`)}</p><div class="measurements">${[
      ["HEIGHT", p.height + " m"],
      ["WEIGHT", p.weight + " kg"],
      ["CAPTURE RATE", p.capture + " / 255"],
      ["BASE FRIENDSHIP", p.happiness],
    ]
      .map(
        ([label, value]) =>
          `<div class="measurement"><span>${label}</span><strong>${value}</strong></div>`,
      )
      .join(
        "",
      )}</div><h3>Abilities</h3>${p.abilities.map((a) => `<span class="ability">${esc(title(a.name))}${a.hidden ? " <small>HIDDEN</small>" : ""}</span>`).join("")}<h3>Type weaknesses</h3><div class="tags">${
      weaknesses(p)
        .filter((w) => w.value > 1)
        .map(
          (w) =>
            `<span class="tag" style="--type:${colors[w.type]}">${w.type} ×${w.value}</span>`,
        )
        .join("") || "<span>No type weaknesses.</span>"
    }</div><p class="live-status">Based on types only; abilities and battle conditions are not included.</p>${live?.forms.length > 1 ? `<h3>Known varieties</h3><p>${live.forms.map((n) => esc(title(n))).join(" · ")}</p>` : ""}${status}`;
  } else if (activeTab === "stats") {
    content = `<p>Base stats — the starting point before levels, training and nature.</p>${p.stats.map((value, i) => `<div class="stat-row"><span>${statNames[i]}</span><strong>${value}</strong><div class="stat-track" role="meter" aria-label="${statNames[i]}" aria-valuemin="0" aria-valuemax="255" aria-valuenow="${value}"><div class="stat-fill" style="width:${(value / 255) * 100}%"></div></div></div>`).join("")}<div class="total-stat"><span>Base stat total</span><strong>${total(p)}</strong></div><button data-compare="${p.id}" class="button outline">⇄ Add to comparison</button>`;
  } else if (activeTab === "evolution") {
    const family = pokemon.filter((other) => other.chain === p.chain);
    content = `<p>${family.length === 1 ? "This Pokémon has no other species in its evolution family." : "Explore this evolution family. Branches share a family; they are not all sequential stages."}</p><div class="evolution-list">${family.map((other) => `<button data-open="${other.id}" class="evolution-item ${other.id === p.id ? "current" : ""}">${artwork(other, false)}<small>${number(other.id)}</small><strong>${esc(other.name)}</strong><small>${other.parent ? "From " + esc(byId.get(other.parent)?.name || "previous form") : "Base form"}</small><small>${esc(live?.evolution.find((e) => e.id === other.id)?.condition || "")}</small></button>`).join("")}</div><p class="live-status">Evolution requirements may vary by game and form.</p>${status}`;
  } else {
    content = `<p>Moves recorded across games. Availability and learn methods vary by version.</p>${
      phase === "ready" && live.moves.length
        ? `<h3>${live.moves.length} recorded moves</h3><div class="move-list">${live.moves
            .map((move) => `<span>${esc(title(move))}</span>`)
            .join("")}</div>`
        : phase === "ready" ? "<p>No moves are recorded for this Pokémon.</p>" : ""
    }${status}`;
  }
  const panel = $("#detail-panel");
  const wasRetry = panel.contains(document.activeElement) && document.activeElement.id === "retry-live";
  panel.innerHTML = content;
  if (wasRetry) $("#tab-" + activeTab).focus({ preventScroll: true });
  $("#detail-panel").setAttribute("aria-labelledby", "tab-" + activeTab);
}
function compare() {
  if (state.compare.length !== 2) return;
  const [a, b] = state.compare.map((id) => byId.get(id));
  $("#comparison-content").innerHTML =
    `<div class="compare-content"><p class="eyebrow">SIDE BY SIDE</p><h2>Compare base stats</h2><div class="compare-head">${[a, b].map((p) => `<div>${artwork(p, false)}<h3>${esc(p.name)}</h3><div class="tags" style="justify-content:center">${tags(p)}</div></div>`).join("")}</div>${[
      ...statNames,
      "Total",
    ]
      .map((name, i) => {
        const av = i === 6 ? total(a) : a.stats[i],
          bv = i === 6 ? total(b) : b.stats[i];
        const values = [av, bv].map((value, side) => {
          const winner = value > (side ? av : bv) ? " winner" : "";
          const length = i < statNames.length ? (100 * value / 255) : 0;
          return '<span class="compare-value' + winner + '" style="--stat-length:' + length + '%">' + value + '</span>';
        });
        return '<div class="compare-row">' + values[0] + '<small>' + name + '</small>' + values[1] + '</div>';
      })
      .join(
        "",
      )}<p class="compare-note">Each bar uses the same 0–255 scale. The higher stat in each pair is highlighted.</p></div>`;
  $("#comparison").showModal();
}

// One listener handles cards, panels and dynamic controls.
document.addEventListener("click", async (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  if (button.dataset.open) return openDetail(Number(button.dataset.open));
  if (button.dataset.favorite)
    return toggleCollection("favorites", Number(button.dataset.favorite));
  if (button.dataset.team)
    return toggleCollection("team", Number(button.dataset.team));
  if (button.dataset.view) return showView(button.dataset.view);
  if (button.hasAttribute("data-type")) {
    const type = button.dataset.type;
    if (!type) state.types = [];
    else
      state.types = state.types.includes(type)
        ? state.types.filter((t) => t !== type)
        : [...state.types, type];
    state.limit = 24;
    return render();
  }
  if (button.dataset.compare) {
    const id = Number(button.dataset.compare),
      index = state.compare.indexOf(id);
    if (index >= 0) state.compare.splice(index, 1);
    else if (state.compare.length < 2) state.compare.push(id);
    else return toast("Choose up to two Pokémon. Clear one selection first.");
    render();
    return toast(
      state.compare.length === 2
        ? "Two Pokémon selected. Open Compare stats below."
        : "Choose one more Pokémon to compare.",
    );
  }
  if (button.dataset.tab) {
    activeTab = button.dataset.tab;
    document.querySelectorAll("[data-tab]").forEach((b) => {
      b.classList.toggle("active", b === button);
      b.setAttribute("aria-selected", b === button);
      b.tabIndex = b === button ? 0 : -1;
    });
    return renderPanel();
  }
  if (button.classList.contains("dialog-close"))
    return button.closest("dialog").close();
  switch (button.id) {
    case "reset":
      return reset();
    case "empty-reset":
      return showView("all");
    case "load-more": {
      const addedAt = state.limit;
      state.limit += 24;
      render();
      $("#grid").children[addedAt]?.querySelector("[data-open]")?.focus();
      return;
    }
    case "compare-clear":
      state.compare = [];
      return render();
    case "compare-open":
      return compare();
    case "detail-shiny":
      state.shiny = !state.shiny;
      $("#shiny").checked = state.shiny;
      render();
      renderDetail();
      return $("#detail-shiny").focus({ preventScroll: true });
    case "retry-live":
      return loadLive(byId.get(activeId));
    case "cry": {
      const cry = activeLive?.cry;
      if (!cry)
        return toast("The cry needs live data. Try again once connected.");
      try {
        await new Audio(cry).play();
      } catch {
        toast(
          "Audio could not play. Check your connection or browser audio settings.",
        );
      }
      return;
    }
    case "export": {
      const url = URL.createObjectURL(
        new Blob([collection.write(saved, byId)], {
          type: "application/json",
        }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = "migudex-collection.json";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      return;
    }
    case "import":
      return $("#import-file").click();
  }
});
$("#import-file").addEventListener("change", async (event) => {
  const file = event.target.files[0];
  if (!file) return;
  try {
    if (file.size > collection.maxBytes) throw Error("Choose a collection file smaller than 1 MB.");
    const incoming = collection.read(await file.text(), byId);
    const merged = collection.merge(saved, incoming);
    saved = merged.collection;
    const stored = persist();
    render();
    if (stored) toast(merged.omitted
      ? "Collection merged. Your six slots are full (" + merged.omitted + " omitted)."
      : "Collection imported and merged.");
  } catch (error) {
    toast(error.message || "The collection file could not be read.");
  }
  event.target.value = "";
});
$("#search").addEventListener("input", (event) => {
  state.query = event.target.value;
  state.limit = 24;
  render();
});
$("#generation").addEventListener("change", (event) => {
  state.generation = Number(event.target.value);
  state.limit = 24;
  render();
});
$("#sort").addEventListener("change", (event) => {
  state.sort = event.target.value;
  state.limit = 24;
  render();
});
for (const name of ["legendary", "shiny"])
  $("#" + name).addEventListener("change", (event) => {
    state[name] = event.target.checked;
    state.limit = 24;
    render();
  });
document.addEventListener("keydown", (event) => {
  if (
    event.key === "/" &&
    !event.target.matches("input,textarea,select") &&
    !document.querySelector("dialog[open]")
  ) {
    event.preventDefault();
    $("#search").focus();
    $("#collection").scrollIntoView();
  }
  if (
    event.target.matches("[data-tab]") &&
    ["ArrowLeft", "ArrowRight"].includes(event.key)
  ) {
    event.preventDefault();
    const tabs = [...document.querySelectorAll("[data-tab]")],
      next =
        (tabs.indexOf(event.target) + (event.key === "ArrowRight" ? 1 : 3)) % 4;
    tabs[next].click();
    tabs[next].focus();
  }
});
document.querySelectorAll("dialog").forEach((dialog) =>
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) {
      const r = dialog.getBoundingClientRect();
      if (
        event.clientX < r.left ||
        event.clientX > r.right ||
        event.clientY < r.top ||
        event.clientY > r.bottom
      )
        dialog.close();
    }
  }),
);
$("#species-count").textContent = pokemon.length.toLocaleString();
$("#generation-count").textContent = new Set(
  pokemon.map((p) => p.generation),
).size;
$("#generation").insertAdjacentHTML(
  "beforeend",
  [...generations.values()].map(({ gen, region }) =>
    '<option value="' + gen + '">' + esc(region) + ' · Gen ' + gen + '</option>')
    .join(""),
);
$("#types").innerHTML =
  `<button class="type-filter active" data-type="" aria-pressed="true">All types</button>` +
  Object.entries(colors)
    .map(
      ([type, color]) =>
        `<button class="type-filter" data-type="${type}" aria-pressed="false"><span class="type-dot" style="--type:${color}"></span>${title(type)}</button>`,
    )
    .join("");
render();
/* github: ImReallyGoodAtCookingRice | discord: imreallygoodatcookingrice */
