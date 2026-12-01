const { before, after, test } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const { startServer } = require("../server.cjs");

let server, base;
before(async () => {
  server = await startServer({ port: 0 });
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => new Promise((resolve) => server.close(resolve)));

async function request(route, data) {
  const response = await fetch(base + "/api/" + route, data === undefined ? {} : {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: base },
    body: JSON.stringify(data),
  });
  assert.match(response.headers.get("content-type"), /application\/json/);
  return { status: response.status, data: await response.json() };
}

test("metadata and catalog retain their collection contracts", async () => {
  const meta = await request("meta");
  assert.equal(meta.status, 200);
  const { formats, notes, games, generations, provenance, dataSources } = meta.data;
  assert.equal(notes.length, generations.length);
  assert.equal(formats.find((f) => f.id === "gen9doublesou").gameType, "doubles");
  assert.ok(games.some((g) => g.gen === 1 && g.version === "yellow"));
  assert.ok(dataSources.some((s) => s.id === "sets"));
  assert.match(provenance.revision, /^[0-9a-f]{40}$/);
  const catalog = await request("catalog?gen=1");
  assert.equal(catalog.status, 200);
  const tauros = catalog.data.find((entry) => entry.id === "tauros");
  assert.deepEqual(tauros.types, ["Normal"]);
  assert.equal(tauros.stats.atk, 100);
  assert.ok(tauros.formats.includes("gen1ou"));
});

test("move analysis uses actual generation categories and keeps Hidden Power variants separate", async () => {
  const old = await request("analysis-rules?format=gen3ou");
  const modern = await request("analysis-rules?format=gen9ou");
  assert.equal(old.status, 200);
  assert.equal(old.data.moves.firepunch.category, "Special");
  assert.equal(modern.data.moves.firepunch.category, "Physical");
  assert.equal(old.data.moves.hiddenpower.type, "Normal");
  assert.equal(old.data.moves.hiddenpowerice.type, "Ice");
  assert.deepEqual(old.data.moves.hpice, old.data.moves.hiddenpowerice);
  assert.deepEqual(modern.data.moves.tbolt, modern.data.moves.thunderbolt);
  assert.equal(modern.data.moves.seismictoss.fixedDamage, true);
  assert.equal(modern.data.moves.terablast.variableType, true);
  assert.equal(old.data.moves.terablast, undefined);
});

test("profile, concrete set, team and Showdown text round-trip over HTTP", async () => {
  const format = "gen1ou";
  const profile = await request("profile?species=tauros&format=" + format);
  assert.equal(profile.status, 200);
  assert.equal(profile.data.species.name, "Tauros");
  const { set } = profile.data.builds.find((build) => build.valid);
  const checked = await request("validate", { format, set });
  assert.equal(checked.status, 200);
  assert.equal(checked.data.valid, true);
  assert.deepEqual(checked.data.errors, []);
  assert.equal(checked.data.format, format);
  const teamCheck = await request("team", { format, team: [checked.data.set] });
  assert.equal(teamCheck.status, 200);
  assert.equal(teamCheck.data.valid, true);
  const imported = await request("import", { format, text: teamCheck.data.export });
  assert.equal(imported.status, 200);
  assert.equal(imported.data.valid, true);
  assert.equal(imported.data.export, teamCheck.data.export);
  const duplicate = await request("team", { format, team: [set, set] });
  assert.equal(duplicate.status, 200);
  assert.equal(duplicate.data.valid, false);
  assert.ok(duplicate.data.errors.length);
});

test("game profile, acquisition evidence and generated starter use the chosen version", async () => {
  const context = { species: "Pikachu", format: "gen1ou", version: "yellow" };
  const profile = await request("profile?" + new URLSearchParams(context));
  assert.equal(profile.status, 200);
  assert.match(profile.data.versionNote, /yellow/);
  const acquisition = await request("acquisition", { ...context, moves: ["Thunderbolt"] });
  assert.equal(acquisition.status, 200);
  assert.equal(acquisition.data.versionGroup, "yellow");
  assert.equal(acquisition.data.results[0].status, "recorded");
  const starter = await request("starter", context);
  assert.equal(starter.status, 200);
  assert.equal(starter.data.origin, "generated");
  assert.equal(starter.data.valid, true);
  assert.equal(starter.data.set.species, context.species);
});

test("bad context, malformed input and missing endpoints return JSON errors", async () => {
  const cases = [
    ["catalog?gen=-1"], ["profile?species=victini&format=gen1ou"],
    ["analysis-rules?format=missing"], ["validate", { format: "gen9ou" }],
    ["team", { format: "gen9ou", team: [] }],
    ["import", { format: "gen9ou", text: "" }],
    ["acquisition", { species: "Tauros", format: "gen1ou", version: "future", moves: [] }],
  ];
  for (const args of cases) {
    const result = await request(...args);
    assert.equal(result.status, 400, args[0]);
    assert.equal(typeof result.data.error, "string");
  }
  assert.equal((await request("unknown")).status, 404);
  const invalid = await fetch(base + "/api/team", { method: "POST", body: "{" });
  assert.equal(invalid.status, 400);
  assert.match((await invalid.json()).error, /JSON/);
  const foreign = await fetch(base + "/api/team", {
    method: "POST", headers: { Origin: "https://example.org" }, body: "{}",
  });
  assert.equal(foreign.status, 403);
});

test("same-origin POSTs behind a TLS-terminating proxy use forwarded origin details", async () => {
  const body = JSON.stringify({ format: "gen9ou", team: [] });
  const response = await new Promise((resolve, reject) => {
    const request = http.request({
      hostname: "127.0.0.1",
      port: server.address().port,
      path: "/api/team",
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Content-Length": Buffer.byteLength(body),
        Host: "migudex.onrender.com",
        Origin: "https://migudex.onrender.com",
        "X-Forwarded-Proto": "https",
      },
    }, (res) => {
      let text = "";
      res.setEncoding("utf8");
      res.on("data", (chunk) => { text += chunk; });
      res.on("end", () => resolve({
        status: res.statusCode,
        data: JSON.parse(text),
      }));
    });
    request.on("error", reject);
    request.end(body);
  });
  assert.equal(response.status, 400);
  assert.equal(typeof response.data.error, "string");
});

test("historical regulations map source tiers to rules and preserve concrete Tera types", async () => {
  const format = "gen9vgc2025regi";
  const { data: meta } = await request("meta");
  assert.equal(meta.formats.find(f => f.id === format).sourceTier, "vgc2025");
  const { data: species } = await request("catalog?gen=9");
  assert.ok(species.find(mon => mon.id === "dragonite").formats.includes(format));
  const { data: profile } = await request("profile?species=Dragonite&format=" + format);
  assert.ok(profile.builds.some(b => b.set.teraType === "Fairy" && b.valid));
  assert.ok(profile.alternatives.some(f => f.id === "gen9bssregi"));
});

test("ranked recommendations carry source, acquisition and validation across the HTTP boundary", async () => {
  const body = {mode:"games",version:"scarlet-violet",format:"gen9ou",species:"Dragonite"};
  const response = await request("recommendations",body);
  assert.equal(response.status,200);
  assert.equal(response.data.context.mode,"games");
  const story = response.data.candidates.find(c => c.id === "story");
  assert.equal(story.acquisition.results.length,4);
  assert.ok(story.rationale.length);
  assert.ok(story.source.url);
  const checked = await request("validate",{format:body.format,set:story.set});
  assert.equal(checked.data.valid,true);
  const bad = await request("recommendations",{...body,resources:{level:101}});
  assert.equal(bad.status,400);
  assert.match(bad.data.error,/level/i);
});

test("React production entries load locally and preserve the static asset boundary",async()=>{
  for(const file of ["react.js","react-dom.js"]){
    const response = await fetch(base+"/vendor/"+file);
    assert.equal(response.status,200);
    assert.match(response.headers.get("content-type"),/javascript/);
    assert.match(await response.text(), /React/);
  }
  assert.equal((await fetch(base+"/vendor/package.json")).status,404);
});
