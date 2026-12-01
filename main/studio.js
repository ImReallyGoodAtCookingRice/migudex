/* Prasant Baral | Miku studio */
const sceneNames = ["classic", "sakura", "snow", "night"];
if (!sceneNames.includes(miguSettings.scene)) delete miguSettings.scene;
let encoreTimer;

function syncStudio() {
  const scene = miguSettings.scene || "classic";
  document.body.dataset.scene = scene;
  document.body.style.setProperty(
    "--miku-scene",
    `url("assets/miku/stage-${scene}.webp")`,
  );
  document.querySelectorAll(".studio-scenes [data-scene]").forEach((button) => {
    button.setAttribute("aria-pressed", button.dataset.scene === scene);
  });
  if (!motionAllowed()) {
    document.querySelectorAll(".sticker-image").forEach((img) => {
      playSticker(img, false);
    });
  }
}
function playSticker(img, active) {
  if (!img) return;
  const src = active && motionAllowed() ? img.dataset.motion : img.dataset.still;
  if (img.getAttribute("src") !== src) img.src = src;
}
function sparkBurst(element, count = 9) {
  if (!motionAllowed()) return;
  for (let i = 0; i < count; i++) {
    const spark = document.createElement("span");
    spark.className = "hover-spark";
    spark.textContent = i % 2 ? "✧" : "✦";
    spark.setAttribute("aria-hidden", "true");
    spark.style.left = `${10 + Math.random() * 80}%`;
    spark.style.top = `${10 + Math.random() * 75}%`;
    element.append(spark);
    const x = (Math.random() - 0.5) * 100,
      y = -25 - Math.random() * 65;
    const effect = window.MiguExperience.animate(spark,
        [
          { opacity: 0, transform: "translate(0,0) scale(.2) rotate(0deg)" },
          { opacity: 1, offset: 0.25 },
          {
            opacity: 0,
            transform: `translate(${x}px,${y}px) scale(1.2) rotate(90deg)`,
          },
        ],
        { duration: 900, delay: i * 35, easing: "ease-out" },
      );
    if (effect) effect.finished.catch(() => {}).finally(() => spark.remove());
    else spark.remove();
  }
}
for (const element of document.querySelectorAll(
  ".brand, .feature-label, h1 em, #collection-title, .installation-core",
)) {
  element.addEventListener("pointerenter", () => sparkBurst(element));
  element.addEventListener("focus", () => sparkBurst(element));
}
$("#studio-open").addEventListener("click", () => {
  syncStudio();
  $("#miku-studio").showModal();
  document
    .querySelectorAll("#miku-studio .sticker-image")
    .forEach((img) => playSticker(img, true));
  sparkBurst($(".studio-heading"), 14);
});
$("#miku-studio").addEventListener("close", () => {
  document
    .querySelectorAll("#miku-studio .sticker-image")
    .forEach((img) => playSticker(img, false));
  clearTimeout(encoreTimer);
  $("#miku-encore img").dataset.motion = "assets/miku/dance.gif";
});
document.querySelectorAll(".studio-scenes [data-scene]").forEach((button) => {
  button.addEventListener("click", () => {
    miguSettings.scene = button.dataset.scene;
    miguSettings.miku = true;
    applyTheme();
    syncStudio();
    saveMiguSettings();
    sparkBurst(button, 12);
    toast(`${title(miguSettings.scene)} Miku look applied.`);
  });
});
$("#miku-encore").addEventListener("click", () => {
  sparkBurst($(".studio-dance"), 24);
  const img = $("#miku-encore img");
  img.dataset.motion = "assets/miku/party.gif";
  playSticker(img, true);
  clearTimeout(encoreTimer);
  encoreTimer = setTimeout(() => {
    img.dataset.motion = "assets/miku/dance.gif";
    playSticker(img, $("#miku-studio").open);
  }, 3500);
});
document.addEventListener("migu:motion", () => {
  syncStudio();
  playSticker($("#miku-encore img"), $("#miku-studio").open);
});
syncStudio();
/* github: ImReallyGoodAtCookingRice | discord: imreallygoodatcookingrice */
