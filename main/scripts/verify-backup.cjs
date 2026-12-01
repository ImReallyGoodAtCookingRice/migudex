/* Prasant Baral | Verify a numbered backup */
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

function verifyBackup(folder) {
  const root = fs.realpathSync(path.resolve(folder));
  if (fs.existsSync(path.join(root, "INCOMPLETE.txt")))
    throw new Error("This snapshot is marked incomplete.");
  const manifest = JSON.parse(
    fs.readFileSync(path.join(root, "SNAPSHOT.json"), "utf8"),
  );
  if (!Array.isArray(manifest.files) || !manifest.files.length)
    throw new Error("Missing or empty snapshot manifest.");
  const failures = [],
    seen = new Set();
  for (const entry of manifest.files) {
    if (
      typeof entry.file !== "string" ||
      !/^[a-f0-9]{64}$/i.test(entry.sha256 || "")
    ) {
      failures.push("Invalid manifest entry");
      continue;
    }
    // Read Windows snapshots on other operating systems too.
    const relative = entry.file.replace(/\\/g, "/");
    const file = path.resolve(root, relative);
    const inside = path.relative(root, file);
    if (
      !inside ||
      inside === ".." ||
      inside.startsWith(`..${path.sep}`) ||
      path.isAbsolute(inside) ||
      /^[a-z]:/i.test(relative)
    ) {
      failures.push(`Unsafe path: ${entry.file}`);
      continue;
    }
    if (seen.has(inside)) {
      failures.push(`Duplicate entry: ${entry.file}`);
      continue;
    }
    seen.add(inside);
    try {
      const actual = fs.realpathSync(file);
      const physical = path.relative(root, actual);
      if (
        physical === ".." ||
        physical.startsWith(`..${path.sep}`) ||
        path.isAbsolute(physical)
      )
        throw new Error("Path leaves snapshot");
      if (!fs.statSync(actual).isFile()) throw new Error("Not a file");
      const hash = crypto
        .createHash("sha256")
        .update(fs.readFileSync(actual))
        .digest("hex");
      if (hash !== entry.sha256.toLowerCase())
        failures.push(`Changed: ${entry.file}`);
    } catch (error) {
      failures.push(`Unreadable: ${entry.file} (${error.message})`);
    }
  }
  if (failures.length)
    throw new Error(
      `${failures.length} verification problem(s):\n${failures.join("\n")}`,
    );
  return {
    root,
    files: manifest.files.length,
    created: manifest.created,
    label: manifest.label,
  };
}
if (require.main === module) {
  try {
    const folder = process.argv[2];
    if (!folder)
      throw new Error(
        'Usage: node scripts/verify-backup.cjs "../back ups/back up N (description)"',
      );
    const result = verifyBackup(folder);
    console.log(
      `Verified ${result.files} files: ${result.label}\n${result.root}\nCreated ${result.created}`,
    );
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
module.exports = { verifyBackup };
/* github: ImReallyGoodAtCookingRice | discord: imreallygoodatcookingrice */
