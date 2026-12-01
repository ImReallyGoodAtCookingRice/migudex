const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { openBrowser } = require("./harness.cjs");
let app;
before(async () => { app = await openBrowser(); });
after(async () => { await app?.close(); });

test("keyboard comparison, apply, saved bench and JSON export survive a reload", async t => {
  const page = await app.browser.newPage({ viewport: { width: 1440, height: 900 } });
  t.after(() => page.close());
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.goto(app.base);
  await page.getByRole("link", {name:/Plan a playthrough/}).click();
  const button = page.locator("[data-compare]").first();
  await button.waitFor();
  assert.match(await page.locator("#strategy-status").innerText(), /Dragonite/);
  await button.focus();
  await page.keyboard.press("Enter");
  await page.locator("#strategy-apply").focus();
  assert.equal(await page.locator("#strategy-apply").evaluate(el => getComputedStyle(el).outlineStyle), "solid");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => !document.querySelector("#add-build")?.disabled && document.querySelector(".hub-toast")?.textContent.includes("applied"));
  await page.locator("#add-build").click();
  await page.locator("[data-edit='0']").waitFor();
  const download = page.waitForEvent("download");
  await page.locator("#backup-team").click();
  const file = await download;
  const backup = JSON.parse(await require("node:fs/promises").readFile(await file.path(), "utf8"));
  assert.equal(backup.format,"gen9ou");
  assert.equal(backup.team[0].species,"Dragonite");
  await page.reload();
  await page.locator("[data-edit='0']").waitFor();
  assert.deepEqual(errors, []);
});

test("phone comparison returns keyboard focus, bench fits three by two, reduced motion gives immediate results",async t => {
  const page=await app.browser.newPage({viewport:{width:390,height:844}, reducedMotion:"reduce"});
  t.after(()=>page.close());
  await page.goto(app.base+"/competitive.html?species=dragonite");
  const first=page.locator("[data-compare]").first();
  await first.focus();
  await page.keyboard.press("Enter");
  await page.locator("#compare-sheet[open]").waitFor();
  await page.keyboard.press("Escape");
  assert.equal(await first.evaluate(el=>document.activeElement===el),true);
  const result=await page.evaluate(()=>({
    tracks:getComputedStyle(document.querySelector("#team-slots")).gridTemplateColumns.split(" ").length,
    width:document.documentElement.scrollWidth, port:innerWidth,
  }));
  assert.equal(result.tracks,3);
  assert.ok(result.width<=result.port+1,JSON.stringify(result));
  assert.equal(await page.evaluate(()=>MiguExperience.enabled()),false);
  await page.getByRole("button",{name:"Add Tailwind"}).click();
  await page.getByRole("button",{name:"Use Haze"}).click();
  assert.match(await page.locator(".field-study").innerText(), /Tailwind active/);
  assert.equal(await page.locator(".field-readout li").first().innerText(),"Dragonite\n214");
  assert.equal(await page.locator(".field-fighter small").first().textContent(),"Attack stage 0");
  assert.equal(await page.locator(".field-haze").evaluate(el=>el.getAnimations().length),0);
});

test("a failed recommendation has a retry and a changed format discards delayed results",async t=>{
  const page=await app.browser.newPage({viewport:{width:1280,height:800}});
  t.after(()=>page.close());
  let fail=true,release;
  const delayed=new Promise(resolve=>{release=resolve;});
  let started;
  const arrived=new Promise(resolve=>{started=resolve;});
  await page.route("**/api/recommendations",async route=>{
    if(fail){fail=false;await route.fulfill({status:503,contentType:"application/json",body:JSON.stringify({error:"Temporary test outage."})});return;}
    if(route.request().postDataJSON().format==="gen9ou") {started();await delayed;}
    if(!page.isClosed()) await route.continue().catch(()=>{});
  });
  await page.goto(app.base+"/competitive.html?species=dragonite");
  await page.getByRole("button",{name:"Retry recommendations"}).click();
  try {
    await arrived;
    await page.selectOption("#format","gen9bssregi");
    await page.locator("[data-compare]").first().waitFor();
    release();
    assert.match(await page.locator("#strategy-status").innerText(),/BSS Reg I/);
  } finally {release();}
});

test("preview responsiveness and measured frame intervals on this browser",async t=>{
  const page=await app.browser.newPage({viewport:{width:1280,height:800},reducedMotion:"no-preference"});
  t.after(()=>page.close());
  const hub = require("../../scripts/competitive.cjs");
  const practice = require("../../battle-practice.js").teams.flat();
  const extras = ["Great Tusk","Gholdengo"].map(name => hub.profile(name,"gen9ou").builds.find(b => b.valid).set);
  const team = [...practice, ...extras];
  assert.equal(hub.checkTeam(team,"gen9ou").valid,true);
  await page.addInitScript(team => localStorage.setItem("migudex-benches-v2",JSON.stringify({gen9ou:team})),team);
  const start=performance.now();
  await page.goto(app.base+"/competitive.html?species=dragonite");
  await page.locator("[data-compare]").first().waitFor();
  const latency=Math.round(performance.now()-start);
  assert.ok(latency<12000,"First strategies exceeded the local request deadline");
  assert.equal(await page.locator(".team-slot.filled").count(),6);
  const refreshStart=performance.now();
  const refreshed=page.waitForResponse(r => r.url().endsWith("/api/recommendations") && r.request().postDataJSON().goal === "speed");
  await page.selectOption("#strategy-goal","speed");
  await refreshed;
  await page.locator("[data-compare]").first().waitFor();
  const refreshTime=Math.round(performance.now()-refreshStart);
  assert.ok(refreshTime<12000,"Strategy refresh exceeded the request deadline");
  await page.locator(".field-study").scrollIntoViewIfNeeded();
  const frames=await page.evaluate(()=>new Promise(resolve=>{
    const intervals=[];
    let prior;
    document.querySelector(".field-actions button").click();
    document.querySelectorAll(".field-actions button")[1].click();
    function sample(now) {
      if(prior!==undefined) intervals.push(now-prior);
      prior=now;
      if(intervals.length===35) resolve(intervals.sort((a,b)=>a-b));
      else requestAnimationFrame(sample);
    }
    requestAnimationFrame(sample);
  }));
  const p95=frames[Math.floor(.95*frames.length)];
  t.diagnostic("First strategies "+latency+" ms; six-slot goal change "+refreshTime+" ms; median frame "+frames[17].toFixed(1)+" ms; p95 frame "+p95.toFixed(1)+" ms");
  // Tolerate shared CI hardware but catch sustained hangs during the interactive effect.
  assert.ok(p95<150,"Sustained preview stalls");
  await page.locator(".experience-motion").click();
  assert.equal(await page.evaluate(()=>MiguExperience.enabled()),false);
  assert.equal(await page.locator(".field-haze").evaluate(el=>el.getAnimations().length),0);
});
