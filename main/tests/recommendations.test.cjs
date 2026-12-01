/* Prasant Baral | Strategy, rule and cartridge evidence fixtures. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { recommend, selectDistinct } = require("../scripts/recommendations.cjs");
const { cartridge } = require("../scripts/recommendation-access.cjs");
const { checkSet, context } = require("../scripts/competitive.cjs");
const { lookup } = require("../scripts/game-moves.cjs");
const examples = require("../competitive-data/dragonite-strategies.json");
const story = { species:"Dragonite", format:"gen9ou", mode:"games", version:"scarlet-violet" };
const ready = { level:55, items:["Sitrus Berry"], ability:"Inner Focus", teraType:"Dragon", tms:["Dragon Claw"], dlc:false };

test("all five documented Dragonite examples pass the exact validator, match the returned sets and have four SV acquisition records", () => {
  assert.equal(examples.length,5);
  for (const example of examples) {
    const check = checkSet(example.set,example.format);
    assert.deepEqual(check.errors,[]);
    const evidence = lookup(149,example.version,check.set.moves);
    assert.equal(evidence.results.filter((r)=>r.status === "recorded").length,4);
    assert.ok(evidence.revision);
    const response = recommend({ ...story, format:example.format,mode:example.mode,resources:ready });
    const match = response.candidates.find((c) => c.id === example.id);
    assert.ok(match,example.id);
    for (const field of ["moves","evs","nature","ability","level","teraType","item"])
      assert.deepEqual(match.set[field],check.set[field],field);
    assert.equal(match.validation.format,example.format);
    assert.ok(match.rationale[0] && match.source.url && match.source.revision && match.caveats.length);
  }
});

test("cartridge ownership changes the top story build and distinguishes unknown from unavailable access", () => {
  const before = recommend({...story,resources:{...ready,tms:[],policy:"now"}});
  assert.equal(before.candidates[0].id,"story-before-tm");
  assert.equal(before.candidates[0].set.moves[0],"Wing Attack");
  assert.ok(before.candidates.every((c) => c.acquisition.status === "build-now"));
  const after = recommend({...story,resources:{...ready,policy:"now"}});
  assert.equal(after.candidates[0].id,"story");
  assert.equal(after.candidates[0].set.moves[0],"Dragon Claw");
  const unknown = recommend({...story,resources:{level:55}});
  const storyTarget = unknown.candidates.find((c) => c.id === "story");
  assert.equal(storyTarget.acquisition.status,"unverified");
  assert.match(storyTarget.acquisition.notes.join(" "),/TM/);
  const strict = recommend({...story,resources:{policy:"now"}});
  assert.ok(strict.candidates.every((c) => c.acquisition.status === "build-now"));
  assert.match(strict.shortfall,/missing or unconfirmed/);
});
test("unknown forms and version-specific missing records remain unverified", () => {
  const {dex} = context("gen9ou");
  const form = cartridge(dex.species.get("Rotom-Wash"),"scarlet-violet",ready).report({moves:["Hydro Pump"]});
  assert.equal(form.status,"unverified"); assert.match(form.notes[0],/default forms/);
  const dragon = dex.species.get("Dragonite");
  assert.equal(cartridge(dragon,"red-blue",{level:100}).move("Dragon Dance").status,"no-record");
  assert.equal(cartridge(dragon,"scarlet-violet",{level:100}).move("Dragon Dance").access.status,"build-now");
  assert.equal(cartridge(dragon,"scarlet-violet",{level:55,dlc:false}).move("Haze").access.status,"upgrade-later");
  assert.equal(cartridge(dragon,"scarlet-violet",{level:55,tms:["Haze"],dlc:false}).move("Haze").access.status,"build-now");
});

test("source slash options respect locked moves, Tera choices and item fields without mutating the request", () => {
  const input = { species:"Dragonite",format:"gen9ou",locks:{moves:["Ice Spinner","Encore"],teraType:"Ground",item:"Heavy-Duty Boots"} };
  const snapshot = structuredClone(input);
  const out = recommend(input);
  assert.deepEqual(input,snapshot); assert.ok(out.candidates.length);
  const sourced = out.candidates.find((c) => c.id === "source-dragondance");
  assert.ok(sourced); assert.equal(sourced.source.kind,"analysis");
  for (const {set} of out.candidates) {
    assert.equal(set.teraType,"Ground"); assert.equal(set.item,"Heavy-Duty Boots");
    assert.ok(set.moves.includes("Ice Spinner") && set.moves.includes("Encore"));
  }
});
test("a six-member bench still gives distinct legal strategies and ally interaction warnings", () => {
  const team = ["Garchomp","Tyranitar","Tinkaton","Kingambit","Lucario","Gallade"].map((species) => ({species,moves:["Swords Dance"]}));
  const response = recommend({species:"Dragonite",format:"gen9vgc2025regi",team,goal:"speed"});
  assert.equal(response.candidates.length,5); assert.equal(response.shortfall,null);
  const lead = response.candidates[0];
  assert.equal(lead.id,"doubles-support");
  assert.match(lead.partners.join(" "),/Haze also resets Garchomp/);
  for (const candidate of response.candidates) assert.equal(checkSet(candidate.set,response.context.format).valid,true);
  const wallbreaker = recommend({species:"Dragonite",format:"gen9vgc2023regc",team}).candidates[0];
  assert.match(wallbreaker.partners.join(" "),/can be hit by allied Earthquake/);
});
test("diversity ignores reordered moves and stat tweaks and never pads Ditto or a banned species", () => {
  const a = {id:"a",key:"setup",score:3,set:{moves:["Roost","Dragon Dance"],evs:{hp:4}}};
  const b = {id:"b",key:"different",score:2,set:{moves:["Dragon Dance","Roost"],evs:{def:4}}};
  const c = {id:"c",key:"setup",score:1,set:{moves:["Dragon Dance","Fire Punch"]}};
  assert.deepEqual(selectDistinct([b,c,a]),[a]);
  const ditto = recommend({species:"Ditto",format:"gen1ou"});
  assert.equal(ditto.candidates.length,1); assert.deepEqual(ditto.candidates[0].set.moves,["Transform"]);
  for(const k of ["ability","item","nature","teraType"]) assert.ok(!(k in ditto.candidates[0].set));
  assert.match(ditto.shortfall,/only learns Transform/);
  const banned = recommend({species:"Mewtwo",format:"gen9ou"});
  assert.equal(banned.candidates.length,0); assert.match(banned.shortfall,/banned/);
});
test("malformed contexts, generation mismatches and bad locks fail early", () => {
  for (const input of [{...story,version:"platinum"},{...story,mode:"networked"},{...story,locks:{moves:[2]}},
    {...story,resources:{items:"Focus Sash"}},{...story,team:[{species:"x",moves:null}]},{...story,resources:{level:0}}])
    assert.throws(() => recommend(input));
});

test("the first caveat explains the concrete plan before source qualifications", () => {
  const { candidates } = recommend({ species:"Dragonite", format:"gen9ou" });
  const phazer = candidates.find(c => c.set.moves.includes("Dragon Tail") && c.role === "Phazing and control");
  assert.match(phazer.caveats[0], /Dragon Tail has negative priority/);
  const band = candidates.find(c => c.set.item === "Choice Band");
  assert.match(band.caveats[0], /Choice Band normally locks/);
  const ditto = recommend({ species:"Ditto", format:"gen1ou" }).candidates[0];
  assert.match(ditto.caveats[0], /Transform keeps your own HP/);
});
