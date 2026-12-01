/* Prasant Baral | Shared motion preferences and cinematic interactions */
(() => {
  "use strict";
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const fine = matchMedia("(hover: hover) and (pointer: fine)");
  const body = document.body;
  const root = document.documentElement;
  const effects = new Set();
  let transition;
  let lastEnabled;

  function settings(key) {
    try { return JSON.parse(localStorage.getItem(key) || "{}") || {}; }
    catch { return {}; }
  }
  const initial = settings("migudex-settings").disableAnimations;
  let disabled = typeof initial === "boolean" ? initial : settings("migudex-effects-v1").disabled === true;
  const enabled = () => !disabled && !reduced.matches && !body.classList.contains("motion-off");
  const header = document.querySelector(".hub-header, .topbar");
  const tools = document.createElement("div");
  tools.className = "experience-tools";
  tools.innerHTML = '<button class="experience-motion" type="button"><span class="motion-symbol" aria-hidden="true"></span><span class="motion-label">Motion</span></button>';
  header?.append(tools);
  const motionButton = tools.querySelector("button");
  const box = document.querySelector("#disable-animations");
  const atmosphere = document.createElement("div");
  atmosphere.className = "experience-atmosphere";
  atmosphere.setAttribute("aria-hidden", "true");
  body.prepend(atmosphere);

  function animate(element, frames, options) {
    if (!enabled() || !element?.animate) return null;
    const animation = element.animate(frames, options);
    effects.add(animation);
    animation.finished.catch(() => {}).finally(() => effects.delete(animation));
    return animation;
  }

  // A field preview owns one animation per element. Offscreen and background tabs
  // freeze the timeline; the DOM always contains the committed final values.
  const previews = new Map();
  function updatePreview(element, record) {
    if (document.hidden || !record.visible) record.animation.pause();
    else record.animation.play();
  }
  const visibility = window.IntersectionObserver && new IntersectionObserver(entries => {
    for (const entry of entries) {
      const record = previews.get(entry.target);
      if (record && !entry.target.isConnected) { record.animation.cancel(); continue; }
      if (record) {
        record.visible = entry.isIntersecting;
        updatePreview(entry.target, record);
      }
    }
  });
  document.addEventListener("visibilitychange", () => {
    for (const [element, record] of previews) updatePreview(element, record);
  });
  function preview(element, frames, options) {
    for (const [target, record] of previews) if (!target.isConnected) record.animation.cancel();
    previews.get(element)?.animation.cancel();
    const animation = animate(element, frames, options);
    if (!animation) return null;
    const record = { animation, visible: true };
    previews.set(element, record);
    visibility?.observe(element);
    if (document.hidden) animation.pause();
    animation.finished.catch(() => {}).finally(() => {
      if (previews.get(element) === record) {
        visibility?.unobserve(element);
        previews.delete(element);
      }
    });
    return animation;
  }

  function sync() {
    const on = enabled();
    root.classList.toggle("experience-still", !on);
    motionButton.setAttribute("aria-pressed", String(on));
    motionButton.disabled = reduced.matches;
    motionButton.title = reduced.matches ? "System reduced motion is on" : on ? "Turn motion off" : "Turn motion on";
    motionButton.setAttribute("aria-label", motionButton.title);
    if (box) box.checked = disabled;
    if (lastEnabled !== on) {
      lastEnabled = on;
      if (!on) {
        transition?.skipTransition();
        effects.forEach(animation => animation.cancel());
      }
      document.dispatchEvent(new CustomEvent("migu:motion", { detail: { enabled: on, disabled } }));
    }
  }
  function setMotion(value) {
    disabled = value;
    body.classList.toggle("motion-off", disabled);
    try {
      localStorage.setItem("migudex-effects-v1", JSON.stringify({ disabled }));
      localStorage.setItem("migudex-settings", JSON.stringify({ ...settings("migudex-settings"), disableAnimations: disabled }));
    } catch {}
    sync();
  }
  body.classList.toggle("motion-off", disabled || body.classList.contains("motion-off"));
  motionButton.addEventListener("click", () => setMotion(enabled()));
  box?.addEventListener("change", () => setMotion(box.checked));
  reduced.addEventListener("change", sync);
  new MutationObserver(sync).observe(body, { attributes: true, attributeFilter: ["class"] });

  async function theme(change) {
    if (!enabled() || !document.startViewTransition) { change(); return; }
    let current;
    try { current = document.startViewTransition(change); }
    catch { change(); return; }
    current.ready.catch(() => {});
    transition = current;
    try { await current.finished; }
    finally { if (transition === current) transition = null; }
  }

  const progress = document.createElement("div");
  progress.className = "experience-progress";
  progress.setAttribute("aria-hidden", "true");
  body.append(progress);
  let scrollFrame = 0, maxScroll = 0;
  function updateScroll() {
    scrollFrame = 0;
    progress.style.scale = `${maxScroll > 0 ? Math.min(1, scrollY / maxScroll) : 0} 1`;
    body.classList.toggle("has-scrolled", scrollY > 18);
  }
  function measure() {
    maxScroll = root.scrollHeight - innerHeight;
    surface = null;
    updateScroll();
  }
  let surface = null, rect, x, y, pointerFrame = 0;
  const pointerSelector = "[data-depth], .dex-installation, #collection-title, .profile-card";
  document.addEventListener("pointermove", event => {
    if (!enabled() || !fine.matches || event.pointerType === "touch") return;
    const next = event.target.closest?.(pointerSelector);
    if (surface !== next) {
      if (surface) { surface.style.removeProperty("--art-tilt-x"); surface.style.removeProperty("--art-tilt-y"); }
      surface = next;
      rect = next?.getBoundingClientRect();
    }
    if (!surface || !rect.width || !rect.height) return;
    x = (event.clientX - rect.left) / rect.width;
    y = (event.clientY - rect.top) / rect.height;
    if (!pointerFrame) pointerFrame = requestAnimationFrame(() => {
      pointerFrame = 0;
      if (!surface || !enabled()) return;
      surface.style.setProperty("--mx", `${x * 100}%`);
      surface.style.setProperty("--my", `${y * 100}%`);
      surface.style.setProperty("--art-tilt-x", `${(y - .5) * -6}deg`);
      surface.style.setProperty("--art-tilt-y", `${(x - .5) * 7}deg`);
    });
  }, { passive: true });
  window.addEventListener("scroll", () => {
    surface = null;
    if (!scrollFrame) scrollFrame = requestAnimationFrame(updateScroll);
  }, { passive: true });
  window.addEventListener("resize", measure, { passive: true });
  if (window.ResizeObserver) new ResizeObserver(measure).observe(body);

  function burst(x, y) {
    if (!enabled()) return;
    const ring = document.createElement("i");
    ring.className = "experience-ripple";
    ring.setAttribute("aria-hidden", "true");
    ring.style.left = x + "px";
    ring.style.top = y + "px";
    body.append(ring);
    const ripple = animate(ring, [{ opacity: .65, scale: .4 }, { opacity: 0, scale: 2 }], { duration: 300, easing: "ease-out" });
    if (ripple) ripple.finished.catch(() => {}).finally(() => ring.remove());
    else ring.remove();
  }
  document.addEventListener("click", event => {
    if (event.detail && event.target.closest?.("button:not(:disabled), a[href], summary") && !tools.contains(event.target))
      burst(event.clientX, event.clientY);
  });
  document.addEventListener("toggle", event => {
    if (event.target instanceof HTMLDialogElement && event.target.open)
      animate(event.target, [{ opacity: .4, translate: "0 8px" }, { opacity: 1, translate: "0 0" }], { duration: 180 });
  }, true);

  window.MiguExperience = { enabled, animate, preview, theme, burst, get disabled() { return disabled; } };
  measure();
  sync();
})();
/* github: ImReallyGoodAtCookingRice | discord: imreallygoodatcookingrice */
