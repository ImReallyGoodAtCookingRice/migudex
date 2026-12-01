/* Prasant Baral | Contextual, rules-checked battle strategies. */
"use strict";
const hub = require("./competitive.cjs");
const { toID } = require("./runtime.cjs");
const { games, dataSources } = require("./registry.cjs");
const { analyzeTeam } = require("../domain/team-analysis.js");
const { cartridge } = require("./recommendation-access.cjs");
const { recipes, classify, drawback } = require("./recommendation-strategies.cjs");
const examples = require("../competitive-data/dragonite-strategies.json");
const provenance = require("../competitive-data/provenance.json");
const simulator = require("../package.json").dependencies["pokemon-showdown"];
const MAX_CHECKS = 120;
const goals = ["balanced", "offense", "defense", "support", "speed"];
const fields = ["item", "ability", "nature", "teraType"];
const list = (x) => Array.isArray(x) ? x : [x];
const isMap = (x) => x && typeof x === "object" && !Array.isArray(x);
const name = (x) => typeof x === "string" && x.length <= 100;
const names = (x, max) => Array.isArray(x) && x.length <= max && x.every((v) => name(v) && v.trim());
const sameSpread = (a,b) => hub.stats.every((k) => (a?.[k] || 0) === (b?.[k] || 0));
const ids = (moves) => moves.map(toID);

function readRequest(raw) {
  if (!isMap(raw) || !name(raw.species) || !name(raw.format)) throw Error("Choose a Pokémon and a format.");
  const { species, format, version, mode = "showdown", goal = "balanced", team = [], locks = {}, resources = {} } = raw;
  if (!["games","showdown"].includes(mode) || !goals.includes(goal)) throw Error("Choose a listed mode and strategy goal.");
  if (!isMap(locks) || !isMap(resources)) throw Error("Field locks and resources must be objects.");
  if (!Array.isArray(team) || team.length > 6 || team.some((s) => !isMap(s) || !name(s.species) || !names(s.moves,4)))
    throw Error("The current team must contain up to six sets with named moves.");
  if (Object.keys(locks).some((key) => ![...fields,"moves","evs"].includes(key)) ||
      fields.some((k) => locks[k] !== undefined && !name(locks[k])) || (locks.moves !== undefined && !names(locks.moves,4)))
    throw Error("Supply only named locked fields and up to four required moves.");
  if (locks.evs !== undefined && (!isMap(locks.evs) || Object.entries(locks.evs).some(([k,v]) =>
    !hub.stats.includes(k) || !Number.isInteger(v) || v < 0 || v > 255))) throw Error("Locked EVs must be a valid stat spread.");
  if (resources.level != null && (!Number.isInteger(resources.level) || resources.level < 1 || resources.level > 100))
    throw Error("The current level must be between 1 and 100.");
  if (["items","tms"].some((k) => resources[k] !== undefined && !names(resources[k],500)) ||
      ["ability","teraType"].some((k) => resources[k] !== undefined && !name(resources[k])) ||
      (resources.dlc !== undefined && typeof resources.dlc !== "boolean") ||
      !["all","now"].includes(resources.policy ?? "all")) throw Error("Use named inventory entries and a supported resource policy.");
  const ctx = hub.context(format);
  if (mode === "games" && !games.some((g) => g.gen === ctx.gen && g.version === version)) throw Error("Select a game in this generation.");
  const mon = ctx.dex.species.get(species);
  if (!mon.exists || mon.num < 1 || mon.gen > ctx.gen) throw Error("Choose a Pokémon that exists in this generation.");
  return { ctx, mon, input: { species: mon.name, mode, goal, format, version: mode === "games" ? version : null, team, locks, resources: mode === "games" ? resources : {} } };
}
function respects(set, locks) {
  return fields.every((f) => locks[f] === undefined || toID(locks[f]) === toID(set[f])) &&
    (!locks.evs || sameSpread(set.evs, locks.evs)) && (locks.moves || []).every((m) => ids(set.moves).includes(toID(m)));
}

// Slash options describe alternatives within one strategy. Try the resource-
// and lock-compatible choices first, and stop after the first legal completion.
function* sourcedSets(raw, mon, ctx, input, access) {
  const set = hub.normalize(raw, mon.name, ctx);
  const { locks } = input;
  const fieldOptions = [];
  for (const k of fields) {
    const rawField = k === "teraType" ? raw.teraType ?? raw.teratypes : raw[k];
    if (rawField == null) continue;
    const options = list(rawField);
    const owned = k === "item" ? input.resources.items : [input.resources[k]];
    const preferred = options.find((v) => owned?.some((w) => w && toID(w) === toID(v)));
    const first = options.find((v) => locks[k] !== undefined && toID(v) === toID(locks[k])) ?? preferred ?? options[0];
    set[k] = first;
    if (options.length > 1 && locks[k] === undefined && ["item","ability"].includes(k)) {
      fieldOptions.push([k, [first, ...options.filter((v) => v !== first)]]);
    }
  }
  if (locks.evs && raw.evs) set.evs = list(raw.evs).find((v) => sameSpread(v, locks.evs)) || set.evs;
  if (input.mode === "games" && input.resources.level) set.level = input.resources.level;
  const locked = new Set(ids(locks.moves || []));
  const accessWeight = (m) => {
    const accessState = access.move(m)?.access.status;
    return (locked.has(toID(m)) ? 10 : 0) + (accessState === "build-now" ? 3 : accessState === "upgrade-later" ? -1 : 0);
  };
  const slots = raw.moves.map((slot) => list(slot).slice().sort((a,b) => accessWeight(b) - accessWeight(a)));
  function* equipment(i, result) {
    if (i === fieldOptions.length) { yield result; return; }
    const [field, options] = fieldOptions[i];
    for (const value of options) yield* equipment(i+1,{ ...result, [field]:value });
  }
  function* resolve(i, moves) {
    if (i === slots.length) {
      if (locked.size && ![...locked].every((m) => ids(moves).includes(m))) return;
      yield* equipment(0,{ ...set, moves });
      return;
    }
    for (const move of slots[i]) if (!ids(moves).includes(toID(move))) yield* resolve(i+1, [...moves, move]);
  }
  yield* resolve(0, []);
}
function cleanSet(set, gen) {
  const copy = { ...set };
  if (gen < 9) delete copy.teraType;
  if (gen < 3) { delete copy.ability; delete copy.nature; }
  if (gen < 2) delete copy.item;
  return copy;
}

function teamContext(ctx, input, mon) {
  const { damage } = require("../data.js");
  const { moves } = hub.analysisRules(ctx.id);
  const catalog = [...new Set([mon.name, ...input.team.map((s) => s.species)])].map((n) => ctx.dex.species.get(n))
    .filter((s) => s.exists).map((s) => ({ id:s.id, name:s.name, types:s.types, stats:s.baseStats }));
  const analyze = (team) => analyzeTeam({ team, catalog, damage, moves, gen:ctx.gen, mode:input.mode, gameType:ctx.gameType, tier:ctx.tier });
  const base = analyze(input.team);
  const partners = input.team.map((s) => ({ ...s, info: ctx.dex.species.get(s.species) })).filter((s) => s.info.exists);
  return (set) => {
    let bonus = 0;
    const rationale = [], advice = [];
    if (partners.length) {
      const candidate = analyze([set]);
      const gains = candidate.coverage.filter((c,i) => c.attackers > 0 && !base.coverage[i].attackers).map((c) => c.type);
      if (gains.length) {
        bonus += Math.min(8, gains.length * 2);
        rationale.push(`Adds super-effective coverage against ${gains.slice(0,4).join(", ")} for the current bench (single-type targets).`);
      }
      const roles = new Set(base.members.flatMap((m) => m.roles.map((r) => r.id)));
      for (const r of candidate.members[0]?.roles || []) {
        if (!roles.has(r.id)) { bonus += 2; rationale.push(`Fills a team role: ${r.label}. ${r.reason}`); break; }
      }
    }
    if (ctx.gameType === "singles") {
      const weak = ctx.dex.types.all().filter((t) => t.exists && !t.isNonstandard && ctx.dex.getImmunity(t.name,mon) && ctx.dex.getEffectiveness(t.name,mon) > 0)
        .sort((a,b) => ctx.dex.getEffectiveness(b.name,mon)-ctx.dex.getEffectiveness(a.name,mon))[0];
      if (weak) {
        const switchIn = partners.find((p) => !ctx.dex.getImmunity(weak.name,p.info) || ctx.dex.getEffectiveness(weak.name,p.info) < 0);
        advice.push(switchIn ? `${switchIn.species} resists or ignores ${weak.name} by typing and can cover ${mon.name} on a switch.` :
          `Look for a partner that resists ${weak.name}, a weakness of ${mon.name} before any transformation.`);
      }
    }
    if (["doubles","triples"].includes(ctx.gameType)) {
      const moves = ids(set.moves);
      if (moves.includes("earthquake")) {
        const vulnerable = partners.filter((p) => ctx.dex.getImmunity("Ground", p.info) && !["levitate","eartheater","telepathy"].includes(toID(p.ability)) && toID(p.item) !== "airballoon");
        if (vulnerable.length) bonus -= 5;
        advice.push(vulnerable.length ? `${vulnerable.map((p) => p.species).join(", ")} can be hit by allied Earthquake. Protect, switch, or choose a single-target attack.` : "Pair Earthquake with a Ground-immune ally or a partner that can Protect.");
      }
      if (moves.includes("haze")) {
        const boosting = partners.filter((p) => p.moves.some((n) => {const m = ctx.dex.moves.get(n);return [m.self?.boosts, m.target === "self" && m.boosts].some((b) => b && Object.values(b).some((v) => v>0));}));
        advice.push(boosting.length ? `Haze also resets ${boosting.map((p) => p.species).join(", ")}’s boosts. Coordinate the turn.` : "Haze clears allied and opposing stat stages, including your partner’s boosts.");
        if (boosting.length) bonus -= 3;
      }
      if (moves.includes("tailwind") || moves.includes("trickroom")) {
        const room = moves.includes("trickroom");
        const partner = [...partners].sort((a,b) => a.info.baseStats.spe-b.info.baseStats.spe)[0];
        advice.push(partner ? `${partner.species} has base Speed ${partner.info.baseStats.spe}. Compare turn order ${room ? "under Trick Room" : "after Tailwind doubles your side’s Speed"}.` :
          room ? "Use a slow partner that benefits from reversed Speed order." : "Pair Tailwind with an attacker that benefits from moving before its target.");
      }
      if (!advice.length) advice.push("Choose a partner that pressures a resistant target or protects this Pokémon on a vulnerable turn.");
    }
    return { bonus, rationale, partners:advice };
  };
}

// One representative per battle plan AND per unordered move combination.
function selectDistinct(scored, limit = 5) {
  const selected = [], strategies = new Set(), moves = new Set();
  for (const c of [...scored].sort((a,b) => b.score-a.score || a.id.localeCompare(b.id))) {
    const signature = ids(c.set.moves).sort().join("/");
    if (strategies.has(c.key) || moves.has(signature)) continue;
    strategies.add(c.key); moves.add(signature); selected.push(c);
    if (selected.length === limit) break;
  }
  return selected;
}
function recommend(raw) {
  const { input, ctx, mon } = readRequest(raw);
  const { species, format, mode, version, goal, locks } = input;
  const access = cartridge(mon, version, input.resources);
  const fitTeam = teamContext(ctx, input, mon);
  const scored = [];
  const failures = { illegal: 0, locked: 0, access: 0, reason: "" };
  let checks = 0;
  const sourceTier = ctx.sourceTier || ctx.tier;
  const data = hub.sources[ctx.gen-1][species]?.[sourceTier] || {};
  const analysisSource = { kind:"analysis", label:`Smogon · ${sourceTier}`, url:dataSources.sets.snapshotUrl(ctx.gen,provenance.revision), revision:provenance.revision };
  const engineSource = { kind:"generated", label:"Generated from base stats and learnset", url:dataSources.rules.url, revision:`Pokémon Showdown ${simulator}` };
  function add(base, source, id) {
    if (checks >= MAX_CHECKS) return false;
    if (!respects(base.set, locks)) { failures.locked++; return false; }
    checks++;
    const checked = hub.checkSet(base.set, format);
    if (!checked.valid) { failures.illegal++; failures.reason ||= checked.errors[0]; return false; }
    const set = cleanSet(checked.set,ctx.gen);
    if (!respects(set,locks)) { failures.locked++; return false; }
    const identified = classify(set,ctx);
    const report = access.report(set);
    if (!version && base.version) {
      const gameEvidence = cartridge(mon,base.version,{}).report(set);
      report.results = gameEvidence.results;
      report.revision = gameEvidence.revision;
      report.notes = [`Move records from ${base.version}. Save inventory is assessed in Playthrough mode.`];
    }
    if (input.resources.policy === "now" && report.status !== "build-now") { failures.access++; return false; }
    const fit = fitTeam(set);
    const quality = source.kind === "generated" ? 30 : source.kind === "analysis" ? 65 : 105;
    // Prefer a concrete job over a fourth coverage attack when evidence and team fit tie.
    const utility = source.kind === "generated" && ["setup","pivot","trap","tailwind","room","recovery","redirect","removal","hazards"].includes(base.key) ? 4 : 0;
    const suitability = goal !== "balanced" && (goal === (base.goal || identified.goal) || (goal === "support" && identified.goal === "speed")) ? 45 : 0;
    const accessScore = { "build-now":100, unverified:0, "upgrade-later":-65, "not-checked":0 }[report.status];
    const caveats = [...(base.caveats || [])];
    if (source.kind === "analysis" || source.kind === "generated")
      caveats.unshift(drawback(set, base.key || identified.key, ctx));
    if (source.kind === "generated") caveats.push("A rules-checked proposal from stats and learnable moves. No tournament result is attributed to this set.");
    if (source.kind === "analysis" && sourceTier !== ctx.tier) caveats.push(`The source library is grouped under ${sourceTier}. This concrete set was checked in ${ctx.name}.`);
    if (source.kind === "analysis" && version) caveats.push("Adapted from a competitive source. Review acquisition before changing your story party.");
    scored.push({ id, title:base.title || identified.role, role:base.role || identified.role, key:base.key || identified.key,
      rationale:[...(base.rationale || [identified.reason]),...fit.rationale], set, source,
      validation:{ valid:true, format, errors:[], engine:`Pokémon Showdown ${simulator}`, scope:"individual set" },
      acquisition:report, partners:fit.partners, caveats, score:quality+suitability+accessScore+fit.bonus+utility });
    return true;
  }
  for (const example of examples.filter((e) => e.species === species && e.format === format && e.mode === mode && (!version || version === e.version))) {
    const source = { kind:example.id === "tournament-offense" ? "tournament" : example.id === "story" ? "cartridge" : "published",
      label:example.scope, url:example.source, revision:example.id === "tournament-offense" ? "Team report · 2023-06-16" : "Build fixture reviewed 2026-11-20" };
    add({ ...example, title:example.role },source,example.id);
    if (example.id === "story" && input.resources.tms && !ids(input.resources.tms).includes("dragonclaw")) {
      const set = { ...example.set, moves:example.set.moves.map((m) => m === "Dragon Claw" ? "Wing Attack" : m) };
      add({ set, title:"Campaign attacker before the Dragon Claw TM", role:example.role,
        rationale:["Wing Attack gives this Dragonite immediate same-type damage from its level/reminder pool. Fire Punch covers susceptible Steel-types, Extreme Speed finishes weakened opponents, and Roost saves healing items."],
        caveats:["Dragon Claw is a later upgrade. Wing Attack gets Flying STAB, including before Terastallization."] },source,"story-before-tm");
    }
  }
  for (const [title, options] of Object.entries(data)) {
    let tries = 0;
    for (const set of sourcedSets(options,mon,ctx,input,access)) {
      if (add({set,title},analysisSource,`source-${toID(title)}`) || ++tries >= 10 || checks >= MAX_CHECKS - 22) break;
    }
    if (checks >= MAX_CHECKS-22) break;
  }
  for (const base of recipes(mon,ctx,input,access)) add(base,engineSource,`generated-${base.key}`);
  if (!scored.length && checks < MAX_CHECKS) {
    const starter = require("./starter.cjs").proposeStarter({species,format,allowedMoves:version && !mon.forme ? require("./game-moves.cjs").availableMoves(mon.num,version) : undefined});
    if (starter.valid) {
      const set = cleanSet(starter.set,ctx.gen);
      if (version && input.resources.level) set.level = input.resources.level;
      add({set,rationale:starter.rationale},engineSource,"generated-starter");
    } else failures.reason ||= starter.errors?.[0] || starter.message;
  }
  const candidates = selectDistinct(scored).map(({key,score,...display}) => display);
  let shortfall = null;
  if (candidates.length < 5) {
    const reasons = [`${candidates.length} distinct checked ${candidates.length === 1 ? "strategy" : "strategies"} in this context.`];
    if (mon.id === "ditto" && ctx.gen === 1) reasons.push("Generation 1 Ditto only learns Transform.");
    if (failures.locked) reasons.push("Other options conflict with locked fields.");
    if (failures.access) reasons.push("The Build now filter excludes missing or unconfirmed resources.");
    if (!candidates.length && failures.reason) reasons.push(failures.reason);
    if (checks >= MAX_CHECKS-22) reasons.push("The bounded search stopped before exhausting source alternatives.");
    if (!Object.keys(data).length) reasons.push("The pinned library has no published set in this source tier.");
    if (!failures.locked && !failures.access && candidates.length) reasons.push("Further variants share a battle plan or lack supporting moves.");
    shortfall = reasons.join(" ");
  }
  const sources = [...new Map(candidates.map((c) => [c.source.url,c.source])).values()];
  if (version) sources.push({kind:"acquisition",label:dataSources.acquisition.name,url:dataSources.acquisition.url,revision:require("../competitive-data/game-moves.json").revision});
  return { context:{species,format,mode,version,goal},candidates,sources,shortfall };
}
module.exports = { recommend, selectDistinct };
