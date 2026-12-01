const { test } = require("node:test");
const assert = require("node:assert/strict");
const collection = require("../domain/dex-collection.js");
const { sources, records, createClient } = require("../data/pokeapi.js");

const ids = new Set([1, 2, 3, 4, 5, 6, 7]);
test("original saved Pokédex collections round-trip through version 1 JSON", () => {
  const original = collection.read('{"favorites":[7,1,1],"team":[3,4]}', ids);
  const file = collection.write(original, ids);
  assert.equal(JSON.parse(file).version, 1);
  assert.deepEqual(collection.read(file, ids), { favorites: [7, 1], team: [3, 4] });
});

test("imports reject malformed lists, oversized teams, unknown species and versions", () => {
  for (const text of ["null", "[]", "{", '{"version":2,"favorites":[],"team":[]}',
    '{"favorites":["1"],"team":[]}', '{"favorites":[],"team":[8]}',
    '{"favorites":[],"team":[1,2,3,4,5,6,7]}']) {
    assert.throws(() => collection.read(text, ids));
  }
  assert.throws(() => collection.read(" ".repeat(collection.maxBytes + 1), ids));
});

test("merging keeps current team order and reports overflow without mutating input", () => {
  const current = { favorites: [1], team: [6, 5, 4, 3, 2] };
  const incoming = { favorites: [2, 1], team: [7, 1, 5] };
  assert.deepEqual(collection.merge(current, incoming), {
    collection: { favorites: [1, 2], team: [6, 5, 4, 3, 2, 7] }, omitted: 1,
  });
  assert.equal(current.team.length, 5);
});

test("PokéAPI reuses the original storage key and expires on the seventh day", async () => {
  const key = "fielddex-api:pokemon/25";
  const old = { moves: [] }, fresh = { moves: [{ move: { name: "thunder" } }] };
  let now = 1500, calls = 0;
  const storage = new Map([[key, JSON.stringify({ time: now, value: old })]]);
  const client = createClient({
    now: () => now,
    storage: { getItem: k => storage.get(k), setItem: (k, v) => storage.set(k, v) },
    fetchJSON: async (url, { signal }) => {
      calls++;
      assert.equal(url, "https://pokeapi.co/api/v2/pokemon/25");
      assert.ok(signal instanceof AbortSignal);
      return { ok: true, json: async () => fresh };
    },
  });
  const read = () => client.request("pokeapi", "pokemon/25", records.pokemon);
  now += 7 * 86400000 - 1;
  assert.deepEqual(await read(), old);
  now++;
  assert.deepEqual(await Promise.all([read(), read()]), [fresh, fresh]);
  assert.equal(calls, 1);
  assert.deepEqual(JSON.parse(storage.get(key)), { time: now, value: fresh });
  assert.equal(sources.pokeapi.timeout, 12000);
});

test("a timed-out request can retry and storage failures leave live reads usable", async () => {
  let attempt = 0;
  const client = createClient({
    registry: { pokeapi: { ...sources.pokeapi, timeout: 5 } },
    storage: { getItem() { throw Error("blocked"); }, setItem() { throw Error("full"); } },
    fetchJSON: (url, { signal }) => {
      if (++attempt === 1) return new Promise((resolve, reject) => signal.addEventListener("abort", () => reject(Error("timeout"))));
      return { ok: true, json: async () => ({ moves: [] }) };
    },
  });
  const read = () => client.request("pokeapi", "pokemon/25", records.pokemon);
  await assert.rejects(read(), /timeout/);
  assert.deepEqual(await read(), { moves: [] });
  assert.deepEqual(await read(), { moves: [] });
  assert.equal(attempt, 2);
});

test("malformed cached or live records do not become successful PokéAPI responses", async () => {
  let calls = 0;
  const client = createClient({
    storage: { getItem: () => JSON.stringify({ time: Date.now(), value: { moves: [null] } }) },
    fetchJSON: async () => ({ ok: true, json: async () => ++calls < 2 ? null : { moves: [] } }),
  });
  const read = () => client.request("pokeapi", "pokemon/25", records.pokemon);
  await assert.rejects(read(), /incomplete record/);
  assert.deepEqual(await read(), { moves: [] });
});
