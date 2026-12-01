/* Prasant Baral | Reason-first recommendation cards and draft comparison. */
(() => {
  "use strict";
  const statKeys = ["hp","atk","def","spa","spd","spe"];
  const statLabels = ["HP","Atk","Def","SpA","SpD","Spe"];
  const lockLabels = { moves: "Moves", item: "Item", ability: "Ability", nature: "Nature", evs: "EV spread", teraType: "Tera type" };
  const availability = { "build-now": "✓ Build now", "upgrade-later": "↑ Upgrade later", unverified: "? Access unverified" };
  const $ = (id) => document.getElementById(id);
  const escape = (value) => String(value ?? "").replace(/[&<>"']/g, char => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" })[char]);
  const labelOption = (value,label) => `<option value="${escape(value)}">${escape(label)}</option>`;
  const listInput = (value) => value.trim().toLowerCase() === "none" ? [] : value.split(",").map(s => s.trim()).filter(Boolean);
  const spread = (evs) => statKeys.map((key,i) => evs?.[key] ? `${evs[key]} ${statLabels[i]}` : "").filter(Boolean).join(" / ") || "Uninvested";
  const pretty = (value) => Array.isArray(value) ? value.filter(Boolean).join(" · ") : value;
  function sourceLink(source) {
    if (!source) return "";
    const label = escape(source.label || "Source");
    const link = /^https?:\/\//i.test(source.url || "") ? `<a href="${escape(source.url)}" target="_blank" rel="noopener">${label} ↗</a>` : label;
    return `${link}${source.revision ? ` <span class="source-rev" title="${escape(source.revision)}">${escape(/^[0-9a-f]{40}$/i.test(source.revision) ? source.revision.slice(0,12) : source.revision)}</span>` : ""}`;
  }
  function create({ getContext, apply, notify }) {
    const cards = $("strategy-cards"), panel = $("strategy-panel"), compare = $("strategy-compare"), sheet = $("compare-sheet");
    const compact = matchMedia("(max-width: 1100px)");
    const cache = new Map();
    let requestedBuild = new URLSearchParams(location.search).get("build");
    let pending, timer, serial = 0, key = "", contextId = "", lastSpecies = "", lastVersion = "";
    let candidates = [], selected = "", baseline = "", opener, committing = false;
    const moveCompare = () => {
      if (!compact.matches && sheet.open) sheet.close();
      (compact.matches ? sheet : $("comparison-anchor")).append(compare);
    };
    compact.addEventListener("change", moveCompare);
    moveCompare();
    sheet.querySelector("button").addEventListener("click", () => sheet.close());
    sheet.addEventListener("close", () => {
      if (compact.matches && opener?.isConnected) opener.focus({preventScroll:true});
    });
    function invalidate() {
      clearTimeout(timer);
      pending?.abort();
      serial++;
    }
    function updateControls(c, identity) {
      const isNew = identity !== contextId;
      if (isNew) {
        const isNewGame = lastVersion !== c.version;
        if (isNewGame) {
          for (const name of ["items","tms","dlc"]) $("strategy-"+name).value = "";
          $("strategy-policy").value = "all";
        }
        if (isNewGame || lastSpecies !== c.species.id) {
          $("strategy-level").value = "";
          $("strategy-ability").innerHTML = labelOption("","Unknown") + c.species.abilities.map(a => labelOption(a,a)).join("");
          $("strategy-tera").innerHTML = labelOption("","Unknown") + ["Normal","Fire","Water","Electric","Grass","Ice","Fighting","Poison","Ground","Flying","Psychic","Bug","Rock","Ghost","Dragon","Dark","Steel","Fairy","Stellar"].map(t => labelOption(t,t)).join("");
        }
        const fields = ["moves", ...(c.gen >= 2 ? ["item"] : []), ...(c.gen >= 3 ? ["ability","nature","evs"] : []), ...(c.gen === 9 ? ["teraType"] : [])];
        $("strategy-locks").innerHTML = "<legend>Keep fields from your draft</legend>" + fields.map(key =>
          `<label><input type="checkbox" data-lock="${key}">${lockLabels[key]}</label>`).join("");
        $("campaign-inputs").hidden = c.mode !== "games";
        $("ability-resource").hidden = c.gen < 3;
        $("tera-resource").hidden = c.gen !== 9;
        $("dlc-resource").hidden = c.gen < 8;
        $("strategy-items").parentElement.hidden = c.gen < 2;
        selected = ""; baseline = ""; lastSpecies = c.species.id; lastVersion = c.version;
        if (sheet.open) sheet.close();
        contextId = identity;
      }
      for (const input of $("strategy-locks").querySelectorAll("[data-lock]")) {
        const field = input.dataset.lock;
        input.disabled = !c.draft || (field === "moves" ? !c.draft.moves?.some(Boolean) : field === "evs" ? !c.draft.evs : c.draft[field] == null);
        if (input.disabled) input.checked = false;
      }
    }
    function payload(c) {
      const locks = {};
      $("strategy-locks").querySelectorAll("input:checked").forEach(input => {
        const field = input.dataset.lock;
        locks[field] = field === "moves" ? c.draft.moves.filter(Boolean) : c.draft[field];
      });
      const body = {species:c.species.id,format:c.format,mode:c.mode,goal:$("strategy-goal").value,team:c.team,locks};
      if (c.mode === "games") {
        const resources = {policy:$("strategy-policy").value};
        if (!$("strategy-level").validity.valid) throw Error("Enter a whole level from 1 to 100.");
        for (const [id, field] of [["level","level"],["items","items"],["tms","tms"],["ability","ability"],["tera","teraType"],["dlc","dlc"]]) {
          const input = $("strategy-"+id);
          if (input.closest("[hidden]") || !input.value.trim()) continue;
          resources[field] = field === "level" ? Number(input.value) : field === "dlc" ? input.value === "yes" :
            ["items","tms"].includes(field) ? listInput(input.value) : input.value;
        }
        Object.assign(body,{ version:c.version,resources });
      }
      return body;
    }
    function clearResults(message) {
      candidates = [];
      $("strategy-status").textContent = message;
      cards.replaceChildren();
      compare.replaceChildren();
      if (sheet.open) sheet.close();
    }
    function details(candidate) {
      const {acquisition = {},source,validation = {},partners = [],caveats = [],rationale = []} = candidate;
      const methods = (acquisition.results || []).map(record => {
        if (!record.move || !Array.isArray(record.methods)) return "";
        const routes = record.methods.map(m => (m.method || "").replace(/-/g," ") + (m.level > 0 ? ` at Lv. ${m.level}` : ""));
        return `<li><b>${escape(record.move)}</b> · ${escape(routes.join(", ") || "No version record")}${record.access?.status ? ` · ${escape(availability[record.access.status])}` : ""}</li>`;
      }).join("");
      const notes = [...caveats.slice(1), ...(acquisition.notes || []), ...partners];
      return `<details class="strategy-evidence"><summary>Evidence and access</summary>
        ${notes.map(s => `<p>${escape(s)}</p>`).join("")}${methods ? `<ul>${methods}</ul>` : ""}
        <p>${validation.valid ? "✓ Set passed" : "Set needs checking"} · ${escape(getContext()?.formatName || validation.format)}</p>
        <p>${sourceLink(source)}</p>${acquisition.revision ? `<p>Move records · <code title="${escape(acquisition.revision)}">${escape(acquisition.revision.slice(0,12))}</code></p>` : ""}</details>`;
    }
    function buildFacts(candidate, gen) {
      const set = candidate.set;
      const fields = [["Level",set.level || 100]];
      if (gen >= 2) fields.push(["Item",set.item || "None"]);
      if (gen >= 3) fields.push(["Ability",set.ability],["Nature",set.nature],["EVs",spread(set.evs)]);
      if (gen === 9 && set.teraType) fields.push(["Tera",set.teraType]);
      return `<dl class="set-facts">${fields.filter(([,v]) => v != null).map(([name,v]) => `<div><dt>${name}</dt><dd>${escape(v)}</dd></div>`).join("")}</dl>`;
    }
    function render(data,c) {
      candidates = data.candidates || [];
      const linked = requestedBuild && candidates.find(x=>x.id===requestedBuild);
      if (linked) selected = linked.id;
      if (!candidates.some(x=>x.id===selected)) selected = candidates[0]?.id || "";
      if (!candidates.some(x=>x.id===baseline) || baseline === selected) baseline = "";
      $("strategy-status").textContent = `${candidates.length} ${candidates.length === 1 ? "strategy" : "strategies"} for ${c.species.name} · ${c.formatName}${data.shortfall ? ". "+data.shortfall : ""}`;
      if (!candidates.length) {
        cards.innerHTML = `<p class="strategy-empty">Try another goal, adjust your preferences or use the <a href="#build-area">custom workshop ↓</a>.</p>`;
        compare.replaceChildren();
        return;
      }
      const renderCard = (candidate) => {
        const index = candidates.indexOf(candidate);
        const {set,rationale,caveats,acquisition} = candidate;
        return `<article class="strategy-card" data-candidate="${escape(candidate.id)}">
          <p class="strategy-premise">${escape(rationale[0])}</p>
          ${caveats?.[0] ? `<p class="strategy-tradeoff">${escape(caveats[0])}</p>` : ""}
          ${rationale.length > 1 ? `<details class="strategy-fit"><summary>Why this fits</summary>${rationale.slice(1).map(text=>`<p>${escape(text)}</p>`).join("")}</details>` : ""}
          <div class="strategy-title"><span class="rank" aria-label="Rank ${index+1}">${String(index+1).padStart(2,"0")}</span><div><h3>${escape(candidate.title)}</h3>${candidate.role !== candidate.title ? `<span>${escape(candidate.role)}</span>` : ""}</div></div>
          <ul class="strategy-moves" aria-label="Moves">${set.moves.map(move=>`<li>${escape(move)}</li>`).join("")}</ul>
          ${buildFacts(candidate,c.gen)}
          <div class="card-actions"><button type="button" class="secondary" data-compare="${escape(candidate.id)}">Compare build ↗</button><span class="access-tag">${escape(availability[acquisition?.status] || "✓ Format checked")}</span></div>
          ${details(candidate)}</article>`;
      };
      if (c.mode === "games") {
        cards.innerHTML = ["build-now","upgrade-later","unverified"].map(status => {
          const group = candidates.filter(option=>option.acquisition?.status===status);
          return group.length ? `<section class="strategy-group"><h3>${escape(availability[status])}</h3>${group.map(renderCard).join("")}</section>` : "";
        }).join("");
      } else cards.innerHTML = candidates.map(renderCard).join("");
      renderComparison();
      if (linked) {
        requestedBuild = null;
        const card = [...cards.querySelectorAll("[data-candidate]")].find(el=>el.dataset.candidate===linked.id);
        card?.scrollIntoView({block:"start",behavior:"instant"});
      }
    }
    function renderComparison() {
      const c = getContext(), next = candidates.find(x=>x.id===selected);
      if (!next || !c) {compare.replaceChildren();return;}
      const old = candidates.find(x=>x.id===baseline)?.set || c.draft || {};
      const fields = [["Moves","moves"],["Level","level"], ...(c.gen >= 2 ? [["Item","item"]] : []),
        ...(c.gen >= 3 ? [["Ability","ability"],["Nature","nature"],["EVs","evs"]] : []), ...(c.gen === 9 ? [["Tera","teraType"]] : [])];
      function display(set,k) {
        if (!set.species) return "No draft";
        if (k === "evs") return spread(set.evs);
        return pretty(set[k]) || (k === "level" ? 100 : "None");
      }
      const wasFocus = compare.contains(document.activeElement) ? document.activeElement.id : null;
      compare.innerHTML = `<div class="compare-top"><h3>Compare builds</h3><p>${escape(next.title)}</p></div>
        <label class="baseline-label">Old build<select id="compare-baseline">${labelOption("","Current draft")}${candidates.filter(x=>x.id!==selected).map(x=>labelOption(x.id,x.title)).join("")}</select></label>
        <table class="change-table"><caption class="visually-clipped">Old and proposed set for ${escape(c.species.name)}</caption>
        <thead><tr><td></td><th scope="col">Old</th><th scope="col">Proposed</th></tr></thead>
        <tbody>${fields.map(([label,k])=>{
          const before=display(old,k), after=display(next.set,k);
          const same=k === "moves" ? [...(old.moves || [])].filter(Boolean).sort().join("|") === [...next.set.moves].sort().join("|") : before===after;
          return `<tr${same?"":' class="changed-field"'}><th scope="row">${label}</th><td>${escape(before)}</td><td>${same?"":'<span aria-label="Changed">↗ </span>'}${escape(after)}</td></tr>`;
        }).join("")}</tbody></table><button type="button" class="primary" id="strategy-apply"${committing?" disabled":""}>${committing?"Checking build…":"Apply to draft"}</button>
        <p class="compare-feedback" role="status"></p><a class="editor-jump" href="#build-area">Open build editor ↓</a>`;
      $("compare-baseline").value = baseline;
      if (wasFocus) $(wasFocus)?.focus({preventScroll:true});
      cards.querySelectorAll("[data-compare]").forEach(button => {
        button.setAttribute("aria-pressed", String(button.dataset.compare === selected));
      });
    }
    function refresh(force = false) {
      const c=getContext();
      panel.hidden=!c;
      $("strategy-mobile-context").hidden=!c;
      if (!c) {
        invalidate();key="";clearResults("");
        return;
      }
      const identity = [c.species.id,c.format,c.mode,c.version].join("|");
      updateControls(c,identity);
      // Keep this strip and the open sheet stable while the draft changes.
      const strip=$("strategy-mobile-context");
      if (strip.dataset.context !== identity) {
        strip.dataset.context=identity;
        strip.innerHTML=`<img src="assets/art/${Number(c.species.num)}.webp" width="38" height="38" alt=""><div><strong>${escape(c.species.name)}</strong><small>${escape(c.gameName || c.formatName)}${c.gameName ? ` · ${escape(c.formatName)}` : ""}</small></div><a href="#build-area">Editor ↓</a>`;
      }
      let body;
      try { body=payload(c); } catch(error) { invalidate();key="";clearResults(error.message);return; }
      const nextKey=JSON.stringify(body);
      if (nextKey===key && !force) { if(candidates.length) renderComparison(); return; }
      invalidate();
      const ticket=serial;
      key=nextKey;
      clearResults("Finding distinct builds and checking the selected rules…");
      if (!force && cache.has(key)) { render(cache.get(key),c); return; }
      timer=setTimeout(async()=>{
        pending=new AbortController();
        try {
          const data=await window.MiguWorkbenchApi.request("/api/recommendations",body,{signal:pending.signal});
          if (ticket!==serial) return;
          if(cache.size>=40) cache.delete(cache.keys().next().value);
          cache.set(nextKey,data);
          render(data,c);
        } catch(error) {
          if(ticket!==serial) return;
          clearResults(error.message);
          cards.innerHTML='<button type="button" class="secondary" data-strategy-retry>Retry recommendations</button>';
        }
      },180);
    }
    panel.addEventListener("input",event=>{
      if(event.target.closest(".strategy-options, .strategy-header")) refresh();
    });
    cards.addEventListener("click",event=>{
      const button=event.target.closest("button");
      if(!button)return;
      if(button.hasAttribute("data-strategy-retry")){refresh(true);return;}
      if(!button.dataset.compare)return;
      selected=button.dataset.compare;
      if(selected===baseline)baseline="";
      opener=button;
      renderComparison();
      if(compact.matches) sheet.showModal();
      else compare.focus({preventScroll:true});
    });
    compare.addEventListener("change",event=>{
      if(event.target.id==="compare-baseline"){baseline=event.target.value;renderComparison();}
    });
    compare.addEventListener("click",async event=>{
      if(event.target.id!=="strategy-apply" || committing)return;
      const candidate=candidates.find(x=>x.id===selected);
      if(!candidate)return;
      const ticket=serial, draft=getContext()?.draft;
      const stillCurrent=()=>ticket===serial && selected===candidate.id && getContext()?.draft===draft;
      committing=true;renderComparison();
      try {
        const ok=await apply(candidate,stillCurrent);
        if (!ok) {
          notify("The draft changed during the check. Compare the current version and apply again.");
          return;
        }
        if(sheet.open)sheet.close();
        notify(`${candidate.title} applied to the draft. Save it to a team slot in the editor.`);
      } catch(error) {
        if(stillCurrent()){
          const feedback=compare.querySelector(".compare-feedback");
          if(feedback)feedback.textContent=error.message;
          notify(error.message);
        }
      } finally {
        committing=false;
        const button=$("strategy-apply");
        if(button){button.disabled=false;button.textContent="Apply to draft";}
      }
    });
    sheet.addEventListener("click",event=>{
      if(event.target.closest(".editor-jump") && sheet.open)sheet.close();
    });
    return { refresh };
  }
  window.MiguStrategies={create};
})();

