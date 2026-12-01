/* Audit every initial source choice against its exact supported format. */
const fs = require("node:fs"),
  path = require("node:path");
const hub = require("../scripts/competitive.cjs");
const supported = new Map(hub.meta().formats.map((f) => [f.gen + "/" + f.sourceTier, f.id]));
const report = {
  totalSource: 0,
  supported: 0,
  valid: 0,
  invalid: 0,
  unsupported: 0,
  exceptions: [],
  byGeneration: {},
  failures: [],
};
for (const { gen } of hub.meta().generations) {
  const summary = { supported: 0, valid: 0, invalid: 0, unsupported: 0 };
  report.byGeneration[gen] = summary;
  for (const [species, tiers] of Object.entries(hub.sources[gen - 1]))
    for (const [tier, builds] of Object.entries(tiers))
      for (const [name, raw] of Object.entries(builds)) {
        report.totalSource++;
        const format = supported.get(gen + "/" + tier);
        if (!format) {
          report.unsupported++;
          summary.unsupported++;
          continue;
        }
        report.supported++;
        summary.supported++;
        try {
          const result = hub.checkSet(
            hub.normalize(raw, species, hub.context(format)),
            format,
          );
          if (result.valid) {
            report.valid++;
            summary.valid++;
          } else {
            report.invalid++;
            summary.invalid++;
            report.failures.push({
              species,
              format,
              name,
              errors: result.errors,
            });
          }
        } catch (e) {
          report.exceptions.push({ species, format, name, error: e.message });
        }
      }
  console.log(
    `Gen ${gen}: ${summary.valid} pass / ${summary.invalid} rejected / ${summary.unsupported} unsupported`,
  );
}
const out = path.resolve(process.argv[2] || "tests/audit-results.json");
fs.writeFileSync(out, JSON.stringify(report, null, 2));
console.log(
  JSON.stringify({ ...report, failures: report.failures.slice(0, 8) }, null, 2),
);
if (report.exceptions.length) process.exitCode = 1;
