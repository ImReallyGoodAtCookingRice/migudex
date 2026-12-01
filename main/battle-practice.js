/* Small legal practice rosters for starting a singles or doubles match immediately. */
(() => {
  const teams = [
    [
      {species:"Dragonite", ability:"Multiscale", item:"Heavy-Duty Boots", nature:"Adamant",
        teraType:"Normal", evs:{atk:252,spd:4,spe:252}, moves:["Dragon Dance","Extreme Speed","Earthquake","Ice Spinner"]},
      {species:"Rotom-Wash", ability:"Levitate", item:"Leftovers", nature:"Bold",
        teraType:"Steel", evs:{hp:252,def:252,spd:4}, moves:["Volt Switch","Hydro Pump","Will-O-Wisp","Pain Split"]},
    ], [
      {species:"Garchomp", ability:"Rough Skin", item:"Rocky Helmet", nature:"Jolly",
        teraType:"Ground", evs:{atk:252,def:4,spe:252}, moves:["Earthquake","Dragon Claw","Stealth Rock","Fire Fang"]},
      {species:"Corviknight", ability:"Pressure", item:"Leftovers", nature:"Impish",
        teraType:"Dragon", evs:{hp:252,def:252,spd:4}, moves:["Brave Bird","Body Press","Roost","U-turn"]},
    ],
  ];
  const formats = ["gen9ou","gen9doublesou"];
  const api = {teams, formats};
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else window.MiguPractice = api;
})();
