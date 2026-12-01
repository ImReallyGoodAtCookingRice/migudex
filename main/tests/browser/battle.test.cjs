/* Exercise the shipped Worker and the human controls in a real Chromium page. */
const test = require("node:test");
const assert = require("node:assert/strict");
const {openBrowser} = require("./harness.cjs");
const practice = require("../../battle-practice.js");
const backup = require("../../domain/team-backup.js");
const hub = require("../../scripts/competitive.cjs");
const {Battle} = require("../../scripts/runtime.cjs");

const seed = "1,2,3,4";
const duel = [
  [{species:"Dragonite", ability:"Multiscale", nature:"Adamant", moves:["Extreme Speed"], evs:{atk:252}}],
  [{species:"Magikarp", ability:"Swift Swim", nature:"Hardy", level:1, moves:["Splash"]}],
];
test("battle room validates practice rosters and local CPU resolves a seeded knockout in Chromium", async () => {
  const app = await openBrowser();
  try {
    for (const format of practice.formats) for (const team of practice.teams) assert.equal(hub.checkTeam(team, format).valid, true);
    const page = await app.browser.newPage();
    await page.goto(app.base + "/battle.html", {waitUntil:"domcontentloaded"});
    const teams = duel.map(team => {
      const checked = hub.checkTeam(team, "gen9ou");
      assert.deepEqual(checked.errors, []); return checked.team;
    });
    const native = new Battle({formatid:"gen9ou", seed,
      p1:{name:"Player 1", team:structuredClone(teams[0])}, p2:{name:"CPU",team:structuredClone(teams[1])}});
    native.makeChoices("team 1","team 1"); native.makeChoices("move 1","move 1");
    assert.equal(native.ended, true);
    await page.exposeFunction("disconnectBattle", () => page.context().setOffline(true));
    const result = await page.evaluate(async ({teams, seed}) => {
      const worker = new Worker("battle-worker.js");
      const call = data => new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(Error("Worker timed out.")), 20000);
        worker.onerror = e => { clearTimeout(timeout); reject(Error(e.message)); };
        worker.onmessage = ({data}) => { clearTimeout(timeout); data.type === "state" ? resolve(data) : reject(Error(data.error)); };
        worker.postMessage(data);
      });
      try {
        let s = await call({type:"start",mode:"cpu",format:"gen9ou",teams,seed});
        const preview = s.prompt.kind;
        await window.disconnectBattle();
        s = await call({type:"choose",player:s.player,revision:s.revision,choice:"team 1"});
        return {preview, final:await call({type:"choose",player:s.player,revision:s.revision,choice:"move 1"})};
      } finally { worker.terminate(); }
    }, {teams, seed});
    assert.equal(result.preview, "preview"); assert.equal(result.final.ended, true);
    assert.equal(result.final.winner, native.winner); assert.equal(result.final.turn, native.turn);
    assert.equal(result.final.sides[1].active[0].hp, 0);
    assert.ok(result.final.newLog.some(line => line === "|win|Player 1"));
    await page.close();
  } finally { await app.close(); }
});

test("a saved bench and imported backup play to completion through private two-player handoffs", async () => {
  const app = await openBrowser();
  try {
    const page = await app.browser.newPage({viewport:{width:390,height:815}, reducedMotion:"reduce"});
    await page.addInitScript(sets => localStorage.setItem("migudex-benches-v2", JSON.stringify({gen9ou:sets[0]})), duel);
    await page.goto(app.base + "/battle.html", {waitUntil:"domcontentloaded"});
    await page.waitForFunction(() => !document.querySelector("#battle-format").disabled);
    await page.selectOption("#battle-mode","local");
    assert.equal(await page.locator("#source-0").inputValue(),"bench");
    await page.selectOption("#source-1","file");
    await page.locator('input[type=file]').nth(1).setInputFiles({name:"team.json",mimeType:"application/json",
      buffer:Buffer.from(backup.serialize("gen9ou",duel[1]))});
    await page.getByRole("button",{name:"Start battle"}).click();
    for (let i = 0; i < 4; i++) {
      await page.getByRole("button",{name:"Reveal my choices"}).waitFor();
      assert.equal(await page.locator("#choices select").count(),0);
      assert.match(await page.locator("#decision-title").innerText(),new RegExp("Player " + (i % 2 + 1)));
      await page.getByRole("button",{name:"Reveal my choices"}).focus(); await page.keyboard.press("Enter");
      await page.getByRole("button",{name:"Commit choice"}).click();
    }
    await page.getByRole("heading",{name:"Player 1 wins"}).waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),true);
    await page.getByText("Battle record",{exact:true}).click();
    assert.ok(await page.locator("#events").innerText().then(text => text.includes("fainted")));
    await page.close();
  } finally { await app.close(); }
});

test("historical, doubles and triples battles expose valid targets, shifts and switches", async () => {
  const app = await openBrowser();
  try {
    const page = await app.browser.newPage();
    await page.goto(app.base+"/battle.html",{waitUntil:"domcontentloaded"});
    const historical = [[{species:"Mewtwo",moves:["Psychic"]}],[{species:"Magikarp",moves:["Splash"],level:1}]]
      .map(team => hub.checkTeam(team,"gen1ubers").team);
    const doubles = practice.teams.map(team => hub.checkTeam(team,"gen9doublesou").team);
    const trioRoster = ["Pikachu","Raichu","Pichu","Magikarp","Eevee","Jolteon"].map((species, i) => ({
      species, ability:["Static","Static","Static","Swift Swim","Run Away","Volt Absorb"][i], nature:"Hardy",
      moves:[i === 3 ? "Splash" : i === 4 ? "Quick Attack" : "Thunderbolt"], evs:{hp:4,spa:252,spe:252}
    }));
    const checked = hub.checkTeam(trioRoster,"gen6battlespottriples");
    assert.deepEqual(checked.errors,[]);
    const run = await page.evaluate(async ({historical,doubles,triples,seed}) => {
      const worker = new Worker("battle-worker.js");
      const call = data => new Promise((resolve,reject) => {
        const t = setTimeout(() => reject(Error("Worker timed out.")),20000);
        worker.onerror = e => {clearTimeout(t);reject(Error(e.message));};
        worker.onmessage = ({data}) => {clearTimeout(t);data.type === "state" ? resolve(data) : reject(Error(data.error));};
        worker.postMessage(data);
      });
      const choose = (s, choice) => call({type:"choose",player:s.player,revision:s.revision,choice});
      try {
        let s = await call({type:"start",mode:"cpu",format:"gen1ubers",teams:historical,seed});
        const old = await choose(s,"move 1");
        s = await call({type:"start",mode:"local",format:"gen9doublesou",teams:doubles,seed});
        s = await choose(s,"team 12"); s = await choose(s,"team 12");
        const slots = s.prompt.slots;
        s = await choose(s,"move 4 1, move 2 2"); s = await choose(s,"move 2 1, move 1 2");
        const nextTurn = s.turn;
        s = await call({type:"start",mode:"cpu",format:"gen6battlespottriples",teams:[triples,triples],seed});
        s = await choose(s,"team 123456");
        const edgeShift = s.prompt.slots[0].options.some(o => o.value === "shift");
        const tripleTargets = s.prompt.slots.map(slot => slot.options
          .filter(o => /^move 1 [1-3]$/.test(o.value)).map(o => Number(o.value.slice(-1))).sort());
        // The two sides face one another. Target 3 is out of reach from our slot 3.
        let rejectedTarget;
        try { await choose(s,"shift, move 1 2, move 1 3"); }
        catch (error) { rejectedTarget = error.message; }
        s = await choose(s,"shift, move 1 2, move 1 1");
        const tripleTurn = s.turn;
        s = await call({type:"start",mode:"cpu",format:"gen9ou",teams:doubles,seed});
        s = await choose(s,"team 12"); const switchAvailable = s.prompt.slots[0].options.some(o => o.value === "switch 2");
        s = await choose(s,"switch 2");
        return {winner:old.winner,slots,nextTurn,edgeShift,tripleTargets,rejectedTarget,tripleTurn,switchAvailable,switched:s.sides[0].active[0].species};
      } finally {worker.terminate();}
    },{historical,doubles,triples:checked.team,seed});
    assert.equal(run.winner,"Player 1"); assert.equal(run.slots.length,2);
    assert.ok(run.slots[0].options.some(o=>o.value==="move 4 1"));
    assert.ok(run.slots[0].options.some(o=>o.value==="move 4 2"));
    assert.ok(run.slots[0].options.some(o=>o.value.includes("terastallize")));
    assert.deepEqual(run.tripleTargets, [[2,3],[1,2,3],[1,2]]);
    assert.match(run.rejectedTarget,/Invalid target for Thunderbolt/);
    assert.ok(run.edgeShift);
    assert.ok(run.tripleTurn >= 2);
    assert.ok(run.nextTurn >= 1);
    assert.equal(run.switchAvailable,true);
    assert.equal(run.switched,"Rotom-Wash");
    await page.close();
  } finally {await app.close();}
});
