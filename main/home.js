/* Prasant Baral | Shared theme selection and home counts */
(() => {
  "use strict";
  const toggle = document.querySelector(".theme-button");
  function storedTheme() {
    try {
      const settings = JSON.parse(localStorage.getItem("migudex-settings") || "{}");
      if (typeof settings?.miku === "boolean") return settings.miku;
    } catch {}
    try { return localStorage.getItem("migudex-hub-theme") === "miku"; }
    catch { return false; }
  }

  function apply(miku, save = false) {
    document.body.classList.toggle("miku-colors", miku);
    const art = document.querySelector(".home-art");
    if (art) art.setAttribute("aria-label", miku ? "Hatsune Miku" : "Victini, Prasant’s favorite Pokémon");
    if (toggle) {
      toggle.setAttribute("aria-pressed", String(miku));
      toggle.setAttribute("aria-label", miku ? "Switch to Victini theme" : "Switch to Miku theme");
      toggle.textContent = miku ? "✦ Victini mode" : "✦ Miku mode";
    }
    if (save) {
      try {
        localStorage.setItem("migudex-hub-theme", miku ? "miku" : "victini");
        const settings = JSON.parse(localStorage.getItem("migudex-settings") || "{}");
        localStorage.setItem("migudex-settings", JSON.stringify({ ...settings, miku }));
      } catch {}
    }
  }

  apply(storedTheme());
  toggle?.addEventListener("click", async () => {
    toggle.disabled = true;
    const next = !document.body.classList.contains("miku-colors");
    try { await window.MiguExperience.theme(() => apply(next, true)); }
    finally { toggle.disabled = false; }
  });

  const generationCount = document.querySelector("#home-generations");
  if (generationCount) generationCount.textContent = String(window.MiguGenerations.length).padStart(2, "0");
  const count = document.querySelector("#set-count");
  const retry = document.querySelector("#retry-build-count");
  async function loadCount() {
    retry.hidden = true;
    count.dataset.state = "loading";
    count.textContent = "Loading…";
    try {
      const meta = await window.MiguData.request("hub", "meta", window.MiguData.records.meta);
      count.dataset.state = meta.availableSets ? "ready" : "empty";
      count.textContent = meta.availableSets.toLocaleString();
    } catch {
      count.dataset.state = "error";
      count.textContent = "Unavailable";
      retry.hidden = false;
    }
  }
  if (count) {
    retry.addEventListener("click", loadCount);
    loadCount();
  }
})();
