const fs = require("node:fs"),
  path = require("node:path");
const { generations, dataSources } = require("./registry.cjs");
async function refresh() {
  const dir = path.resolve(__dirname, "../competitive-data");
  fs.mkdirSync(dir, { recursive: true });
  const response = await fetch(
    dataSources.sets.revisionUrl,
  );
  if (!response.ok) throw Error(`Source revision: ${response.status}`);
  const revision = (await response.json()).sha;
  const files = await Promise.all(
    generations.map(async ({ gen: g }) => {
      const url = dataSources.sets.snapshotUrl(g, revision);
      const r = await fetch(url);
      if (!r.ok) throw Error(`${url}: ${r.status}`);
      const data = await r.json();
      if (!Object.keys(data).length) throw Error("Empty source");
      return { g, data, url };
    }),
  );
  for (const { g, data } of files)
    fs.writeFileSync(path.join(dir, dataSources.sets.filename(g)), JSON.stringify(data));
  fs.writeFileSync(
    path.join(dir, "provenance.json"),
    JSON.stringify(
      {
        retrieved: new Date().toISOString(),
        revision,
        provider: dataSources.sets.name,
        copyright:
          "Set data © Smogon and its contributors. Unofficial fan project.",
        sources: files.map((f) => f.url),
      },
      null,
      2,
    ),
  );
  console.log(`Saved ${files.length} generation datasets at ${revision}`);
}
refresh().catch((e) => {
  console.error(e);
  process.exit(1);
});
