/* Prasant Baral | Local battle setup, private turn handoffs and public battle record. */
(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const api = window.MiguWorkbenchApi, backups = window.MiguTeamBackup, practice = window.MiguPractice;
  const teams = [null, null];
  let bench = [], worker, timer, state, setupId = 0, mode, formats = [], health = new Map();
  function el(tag, text, className) {
    const element = document.createElement(tag);
    if (text !== undefined) element.textContent = text;
    if (className) element.className = className;
    return element;
  }
  function button(text, action) {
    const element = el("button", text, "primary");
    element.type = "button";
    element.onclick = action;
    return element;
  }
  function option(select, value, text, disabled = false) {
    const opt = new Option(text, value);
    opt.disabled = disabled;
    select.append(opt);
    return opt;
  }
  function readiness() {
    $("start-battle").disabled = !teams.every(team => team?.length);
  }
  function configureTeams() {
    ++setupId;
    const format = $("battle-format").value;
    const sample = practice.formats.includes(format);
    let storageProblem = "";
    try { bench = backups.validateTeam(backups.readStore(localStorage)[format] || []); }
    catch (error) { bench = []; storageProblem = " " + error.message; }
    $("setup-status").textContent = (sample ? "Practice rosters are ready. You can also load a saved team." :
      "Choose a saved bench or a team backup for each side.") + storageProblem;
    $("team-sources").replaceChildren();
    for (let i = 0; i < 2; i++) {
      const panel = el("div", undefined, "room-team"), label = el("label", i ? "Opponent’s team" : "Player 1 team");
      const select = el("select"), fileLabel = el("label", "Team backup (.json)"), file = el("input"), info = el("p");
      select.id = "source-" + i;
      file.type = "file"; file.accept = ".json,application/json"; fileLabel.append(file); info.setAttribute("role", "status");
      option(select, "practice", "Practice roster", !sample);
      option(select, "bench", "Saved format bench", !bench.length);
      option(select, "file", "Import team backup");
      select.value = sample ? "practice" : bench.length ? "bench" : "file";
      if (i === 0 && bench.length) select.value = "bench";
      function sync() {
        teams[i] = select.value === "bench" ? bench : select.value === "practice" ? practice.teams[i] : null;
        fileLabel.hidden = select.value !== "file";
        file.value = "";
        info.textContent = teams[i] ? teams[i].map(row => row.species).join(" · ") : "Choose a MIGUDEX team file for this format.";
        readiness();
      }
      select.onchange = sync;
      let fileRead = 0;
      file.onchange = async () => {
        const ticket = ++fileRead, current = setupId, selected = file.files[0];
        teams[i] = null; readiness();
        if (!selected) { sync(); return; }
        info.textContent = "Reading team backup…";
        try {
          if (selected.size > backups.maxBytes) throw Error("Team backups must fit within 60 KB.");
          const parsed = backups.parse(await selected.text(), format);
          if (ticket !== fileRead || current !== setupId || select.value !== "file" || file.files[0] !== selected) return;
          if (!parsed.length) throw Error("This backup has no Pokémon.");
          teams[i] = parsed; info.textContent = parsed.map(row => row.species).join(" · ");
        } catch (error) {
          if (ticket === fileRead && current === setupId && select.value === "file") info.textContent = error.message;
        }
        readiness();
      };
      label.append(select); panel.append(label, fileLabel, info); $("team-sources").append(panel);
      sync();
    }
  }
  async function loadFormats() {
    $("retry-setup").hidden = true;
    $("setup-status").textContent = "Loading battle formats…";
    try {
      const metadata = await api.request("/api/meta");
      formats = metadata.formats.filter(f => ["singles", "doubles", "triples"].includes(f.gameType));
      if (!formats.length) throw Error("No supported battle formats are installed.");
      const select = $("battle-format");
      select.replaceChildren();
      const groups = new Map();
      for (const format of [...formats].sort((a, b) => b.gen - a.gen || a.name.localeCompare(b.name))) {
        if (!groups.has(format.gen)) {
          const group = el("optgroup"); group.label = "Generation " + format.gen; select.append(group); groups.set(format.gen, group);
        }
        option(groups.get(format.gen), format.id, format.name);
      }
      const selected = new URLSearchParams(location.search).get("format");
      select.value = [selected, "gen9ou", formats[0].id].find(id => formats.some(f => f.id === id));
      select.disabled = false; configureTeams();
    } catch (error) { $("setup-status").textContent = error.message; $("retry-setup").hidden = false; }
  }
  function stop() {
    clearTimeout(timer);
    worker?.terminate(); worker = null;
  }
  function enableSetup() {
    $("battle-format").disabled = false; $("battle-mode").disabled = false;
    for (const node of $("team-sources").querySelectorAll("select,input")) node.disabled = false;
    readiness();
  }
  function failure(message) {
    stop(); state = null;
    $("setup").hidden = false; $("arena").hidden = true;
    $("setup-status").textContent = message; enableSetup(); $("start-battle").focus();
  }
  function send(data) {
    clearTimeout(timer);
    timer = setTimeout(() => failure("The simulator took too long to reply. Start the battle again."), 30000);
    worker.postMessage(data);
  }
  async function start() {
    stop(); state = null; health.clear(); $("events").replaceChildren();
    const selected = $("battle-format").value;
    mode = $("battle-mode").value;
    $("start-battle").disabled = true; $("battle-format").disabled = true; $("battle-mode").disabled = true;
    for (const node of $("team-sources").querySelectorAll("select,input")) node.disabled = true;
    $("setup-status").textContent = "Checking both teams against the selected rules…";
    try {
      const checked = await Promise.all(teams.map(team => api.request("/api/team", {format: selected, team})));
      const errors = checked.flatMap((r, i) => r.valid ? [] : r.errors.map(error => (i ? "Opponent: " : "Player 1: ") + error));
      if (errors.length) throw Error(errors.join("\n"));
      $("setup-status").textContent = "Loading the simulator on this device…";
      $("rules-label").textContent = formats.find(f => f.id === selected).name + (mode === "cpu" ? " · CPU practice" : " · Pass and play");
      worker = new Worker("battle-worker.js");
      worker.onerror = () => failure("The local simulator could not load. Check that the MIGUDEX server is running and start again.");
      worker.onmessageerror = () => failure("The browser could not read this battle turn. Start the battle again.");
      worker.onmessage = ({data}) => {
        clearTimeout(timer);
        if (data.type === "error") { failure("Battle stopped. " + data.error); return; }
        if (data.type === "rejected") {
          state.prompt = data.prompt; showChoices(); $("battle-status").textContent = data.error; return;
        }
        $("setup").hidden = true; $("arena").hidden = false;
        const differentPlayer = state?.player !== data.player;
        state = data; renderBattle(mode === "local" && differentPlayer);
      };
      send({type:"start", format:selected, teams:checked.map(r => r.team), mode});
    } catch (error) { failure(error.message); }
  }
  const plain = text => (text || "").replace(/^p[1-4][a-f]?: /, "").replace(/^(move|ability|item): /, "");
  function describe(line) {
    const [, event, actor, detail, extra] = line.split("|");
    const name = plain(actor), value = plain(detail);
    switch (event) {
      case "turn": return "Turn " + actor;
      case "switch": case "drag": return name + " enters the field.";
      case "move": return name + " used " + detail + (extra ? " → " + plain(extra) : "") + ".";
      case "faint": return name + " fainted.";
      case "-damage": case "-heal": return name + " · " + detail + " HP" + (extra ? " · " + plain(extra.replace("[from] ", "")) : "");
      case "-status": case "-curestatus": return name + (event === "-status" ? " gained " : " recovered from ") + detail + ".";
      case "-boost": case "-unboost": return name + " · " + detail + (event === "-boost" ? " +" : " −") + extra;
      case "-ability": case "-item": case "-enditem": case "-activate": case "-start": case "-end": case "-immune":
        return [name, value, plain(extra)].filter(Boolean).join(" · ") + (event === "-end" ? " ended" : "");
      case "-weather": case "-fieldstart": case "-fieldend": return [name, value].filter(Boolean).join(" · ");
      case "-sidestart": case "-sideend": return name + " · " + value + (event === "-sideend" ? " ended" : "");
      case "-terastallize": return name + " Terastallized into " + detail + ".";
      case "win": return actor + " won the battle.";
      case "tie": return "The battle ended in a tie.";
      default: return "";
    }
  }
  function drawField() {
    const field = $("field"); field.replaceChildren();
    const transitions = [];
    state.sides.forEach((side, s) => {
      const team = el("article", undefined, "room-side"); team.append(el("h2", side.name));
      if (!side.active.some(Boolean)) team.append(el("small", "Choosing a lead"));
      side.active.forEach((mon, index) => {
        if (!mon) return;
        const row = el("div", undefined, "room-member"), img = el("img");
        img.width = 88; img.height = 88; img.alt = ""; img.src = "assets/" + (mon.shiny ? "shiny/" : "art/") + mon.num + ".webp";
        img.onerror = () => { img.hidden = true; };
        const values = el("div"), track = el("div", undefined, "room-health"), fill = el("i");
        track.setAttribute("aria-hidden","true");
        const key = s + ":" + index, old = health.get(key);
        const end = `scaleX(${mon.hp / 100})`; fill.style.transform = end; track.append(fill);
        values.append(el("strong", mon.name), track, el("small", [`Lv. ${mon.level}`, mon.hp + "% HP", mon.status.toUpperCase(), mon.tera && "Tera " + mon.tera].filter(Boolean).join(" · ")));
        row.append(img, values); team.append(row);
        if (old?.name === mon.name && old.hp !== mon.hp) transitions.push({fill, end, old});
        health.set(key, mon);
      });
      field.append(team);
    });
    for (const {fill, end, old} of transitions) {
      window.MiguExperience.preview(fill, [{transform:`scaleX(${old.hp / 100})`}, {transform:end}], {duration:180,easing:"ease-out"});
    }
    $("conditions").textContent = [state.weather && "Weather · " + state.weather, state.terrain && "Terrain · " + state.terrain,
      ...state.sides.filter(s => s.tailwind).map(s => s.name + " · Tailwind")].filter(Boolean).join("   ");
  }
  function showChoices() {
    const host = $("choices"); host.replaceChildren();
    const prompt = state.prompt, player = state.player === "p1" ? "Player 1" : "Player 2";
    $("battle-status").textContent = "";
    const verbs = {preview:"choose your lineup", switch:"choose a replacement", move:"choose your turn"};
    $("decision-title").textContent = player + " · " + verbs[prompt.kind];
    const inputs = [];
    if (prompt.kind === "preview") {
      host.append(el("p", "Across the field: " + prompt.opponent.join(" · ")));
      for (let i = 0; i < prompt.count; i++) {
        const label = el("label", (i === 0 ? "Lead" : "Position " + (i + 1))), select = el("select");
        prompt.roster.forEach((member, j) => option(select, j + 1, member));
        select.selectedIndex = i; inputs.push(select); label.append(select); host.append(label);
      }
    } else {
      for (const slot of prompt.slots) {
        const label = el("label", slot.name), select = el("select"), groups = new Map();
        for (const action of slot.options) {
          if (!groups.has(action.group)) {
            const group = el("optgroup"); group.label = action.group; select.append(group); groups.set(action.group, group);
          }
          option(groups.get(action.group), action.value, action.label);
        }
        inputs.push(select); label.append(select); host.append(label);
      }
    }
    host.append(button("Commit choice", () => {
      const selections = inputs.map(input => input.value);
      if (prompt.kind === "preview" && new Set(selections).size !== selections.length) {
        $("battle-status").textContent = "Choose each team member once."; return;
      }
      const choice = prompt.kind === "preview" ? "team " + selections.join("") : selections.join(", ");
      host.replaceChildren(); $("battle-status").textContent = "Resolving choice…";
      send({type:"choose", revision:state.revision, player:state.player, choice});
    }));
    $("decision-title").focus({preventScroll:true});
  }
  function renderBattle(handoff) {
    drawField();
    $("battle-heading").textContent = state.ended ? "Battle complete" : state.turn ? "Turn " + state.turn : "Team preview";
    const events = $("events");
    state.newLog.map(describe).filter(Boolean).forEach(text => events.prepend(el("li", text)));
    while (events.childElementCount > 240) events.lastElementChild.remove();
    if (state.ended) {
      $("choices").replaceChildren(); $("battle-status").textContent = "Both teams passed the rules check. This practice match is complete.";
      $("decision-title").textContent = state.winner ? state.winner + " wins" : "The battle ended in a tie";
      $("decision-title").focus({preventScroll:true}); stop(); return;
    }
    if (handoff) {
      $("decision-title").textContent = "Pass the device to " + (state.player === "p1" ? "Player 1" : "Player 2");
      $("choices").replaceChildren(button("Reveal my choices", showChoices));
      $("battle-status").textContent = "Only the active trainer should reveal this turn.";
      $("decision-title").focus({preventScroll:true});
    } else showChoices();
  }
  $("back-setup").onclick = () => {
    if (state && !state.ended && !confirm("Leave this unfinished battle and return to setup?")) return;
    stop(); state = null; $("arena").hidden = true; $("setup").hidden = false; enableSetup();
    $("setup-status").textContent = "Choose your teams for another battle."; $("start-battle").focus();
  };
  $("battle-format").onchange = configureTeams;
  $("start-battle").onclick = start;
  $("retry-setup").onclick = loadFormats;
  window.addEventListener("pagehide", stop);
  window.addEventListener("pageshow", event => {
    if (event.persisted && state && !state.ended) failure("The browser paused this battle. Your saved teams are ready for a new match.");
  });
  loadFormats();
})();
