/* Prasant Baral | Local doubles field study, rendered inside the existing workbench. */
(() => {
  "use strict";
  const mount = document.querySelector("#field-preview");
  if (!mount) return;
  if (!window.React || !window.ReactDOM) {
    mount.textContent = "Field preview unavailable. Run npm run setup and refresh to load the local React files.";
    return;
  }
  const h = React.createElement;
  const guides = [
    ["Story attacker", "gen9ou", "games", "story"],
    ["Setup cleaner", "gen9bssregi", "showdown", "setup"],
    ["Tailwind support", "gen9vgc2025regi", "showdown", "doubles-support"],
    ["Defensive trapper", "gen9bssregi", "showdown", "singles-control"],
    ["EUIC wallbreaker", "gen9vgc2023regc", "showdown", "tournament-offense"],
  ];
  function fieldGuide() {
    return h("nav", { className: "field-guides", "aria-label": "Dragonite build field notes" },
      h("strong", null, "Try Dragonite in another role"),
      ...guides.map(([name, format, mode, build]) => h("a", {
        key: name, href: "competitive.html?" + new URLSearchParams({gen:"9",game:"sv",species:"dragonite",format,mode,build}) + "#strategy-panel",
      }, name + " ↗")));
  }

  function FieldStudy() {
    const [tailwind, setTailwind] = React.useState(false);
    const [hazed, setHazed] = React.useState(false);
    const [announcement, announce] = React.useState("");
    const wind = React.useRef(null), fog = React.useRef(null);
    function toggleWind() {
      const next = !tailwind;
      setTailwind(next);
      if (next) window.MiguExperience?.preview(wind.current,
        [{transform:"translateX(-15%)",opacity:0}, {transform:"translateX(0)",opacity:1}], {duration:260});
      announce(next ? "Tailwind doubles Dragonite’s Speed to 214. Dragonite moves first at equal priority." : "Tailwind removed. Dragapult moves first.");
    }
    function clearBoosts() {
      setHazed(true);
      window.MiguExperience?.preview(fog.current,
        [{opacity:0,transform:"translateY(12%)"}, {opacity:.8,offset:.35}, {opacity:0,transform:"translateY(-15%)"}], {duration:450});
      announce("Haze cleared the Attack stages on both sides." + (tailwind ? " Tailwind remains active." : ""));
    }
    const order = tailwind ? [["Dragonite",214],["Dragapult",213]] : [["Dragapult",213],["Dragonite",107]];
    const fighter = (name, num, stage) => h("div", { className:"field-fighter" },
      h("img", {src:"assets/art/" + num + ".webp",width:144,height:128,alt:"",loading:"lazy"}),
      h("strong",null,name), h("small",null,"Attack stage " + (hazed ? "0" : stage)));
    return h("section",{className:"field-study","aria-labelledby":"field-title"},
      h("div",{className:"field-study-head"},h("span",{className:"eyebrow"},"Doubles · Level 50"),h("h2",{id:"field-title"},"Who moves first?"),
        h("p",null,"Dragonite has 107 Speed. Dragapult has 213. Try Tailwind, then use Haze to see which changes survive.")),
      h("div",{className:"field-study-layout"},
        h("div",{className:"field-pitch"},
          h("div",{ref:wind,className:"field-wind","data-active":tailwind,"aria-hidden":"true"},h("i"),h("i"),h("i")),
          fighter("Dragonite",149,"+1"),fighter("Dragapult",887,"+2"),
          h("div",{className:"field-haze",ref:fog,"aria-hidden":"true"})),
        h("div",{className:"field-readout"},
          h("strong",null,"Turn order"),h("small",null,"Same move priority · no other Speed effects"),
          h("ol",null,...order.map(([name,speed])=>h("li",{key:name},h("span",null,name),h("b",null,speed)))),
          h("p",null,tailwind ? "Tailwind active · 4 turns at setup" : "Tailwind inactive"),
          h("small",null,"Haze clears stat stages on both sides. Tailwind is a field condition. Each control changes this example without advancing a turn."))),
      h("div",{className:"field-actions"},
        h("button",{type:"button","aria-pressed":tailwind,onClick:toggleWind},tailwind ? "Remove Tailwind" : "Add Tailwind"),
        h("button",{type:"button",onClick:clearBoosts,disabled:hazed},"Use Haze"),
        h("button",{type:"button",disabled:!tailwind && !hazed,onClick:()=>{setHazed(false);setTailwind(false);announce("Example reset.");}},"Reset example")),
      h("span",{className:"field-sr",role:"status"},announcement),fieldGuide());
  }
  ReactDOM.createRoot(mount).render(h(FieldStudy));
})();
