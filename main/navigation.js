/* Register before first render: pagereveal can run before deferred scripts. */
(() => {
  function prefersStill() {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return true;
    if (window.MiguExperience) return !window.MiguExperience.enabled();
    try {
      const settings = JSON.parse(localStorage.getItem("migudex-settings") || "{}");
      return settings?.disableAnimations ?? JSON.parse(localStorage.getItem("migudex-effects-v1") || "{}")?.disabled;
    } catch { return false; }
  }
  function navigation(event) {
    const transition = event.viewTransition;
    if (!transition) return;
    // Cross-document transitions can be aborted by the browser during navigation.
    transition.ready.catch(() => {});
    transition.finished.catch(() => {});
    if (prefersStill()) transition.skipTransition();
  }
  window.addEventListener("pageswap", navigation);
  window.addEventListener("pagereveal", navigation);
})();
