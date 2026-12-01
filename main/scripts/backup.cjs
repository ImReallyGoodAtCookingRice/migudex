const fs = require("node:fs"),
  path = require("node:path"),
  crypto = require("node:crypto");
const main = path.resolve(__dirname, ".."),
  home = path.dirname(main),
  root = path.join(home, "back ups");
function checkpoint(label = "saved changes") {
  fs.mkdirSync(root, { recursive: true });
  const nums = fs
    .readdirSync(root)
    .map((n) => Number(n.match(/^back up (\d+)/i)?.[1] || 0));
  const name = `back up ${Math.max(0, ...nums) + 1} (${label.replace(/[^a-zA-Z0-9 -]/g, "").slice(0, 65) || "saved changes"})`;
  const target = path.join(root, name);
  fs.mkdirSync(target);
  const manifest = [];
  function copy(dir, dest) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (["node_modules", ".git", ".cache"].includes(e.name)) continue;
      const src = path.join(dir, e.name),
        out = path.join(dest, e.name);
      if (e.isDirectory()) {
        fs.mkdirSync(out);
        copy(src, out);
      } else if (e.isFile()) {
        fs.copyFileSync(src, out);
        manifest.push({
          file: path.relative(main, src),
          sha256: crypto
            .createHash("sha256")
            .update(fs.readFileSync(out))
            .digest("hex"),
        });
      }
    }
  }
  try {
    copy(main, target);
    fs.writeFileSync(
      path.join(target, "SNAPSHOT.json"),
      JSON.stringify(
        { created: new Date().toISOString(), label, files: manifest },
        null,
        2,
      ),
    );
    console.log(`Saved ${name} (${manifest.length} files)`);
    return target;
  } catch (e) {
    fs.writeFileSync(path.join(target, "INCOMPLETE.txt"), e.message);
    throw e;
  }
}
if (require.main === module)
  checkpoint(process.argv.slice(2).join(" ") || "saved changes");
function differsFromLatest() {
  if (!fs.existsSync(root)) return true;
  const snapshots = fs
    .readdirSync(root)
    .filter((n) => /^back up \d+ /.test(n))
    .sort((a, b) => Number(b.split(" ")[2]) - Number(a.split(" ")[2]));
  const latest = snapshots.find(
    (n) =>
      fs.existsSync(path.join(root, n, "SNAPSHOT.json")) &&
      !fs.existsSync(path.join(root, n, "INCOMPLETE.txt")),
  );
  if (!latest) return true;
  const files = JSON.parse(
    fs.readFileSync(path.join(root, latest, "SNAPSHOT.json")),
  ).files;
  const known = new Map(
    files.map((f) => [f.file.replaceAll("\\", "/"), f.sha256]),
  );
  function different(dir) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if ([".git", ".cache", "node_modules"].includes(e.name)) continue;
      const src = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (different(src)) return true;
      } else if (e.isFile()) {
        const name = path.relative(main, src).split(path.sep).join("/");
        if (
          known.get(name) !==
          crypto.createHash("sha256").update(fs.readFileSync(src)).digest("hex")
        )
          return true;
        known.delete(name);
      }
    }
    return false;
  }
  return different(main) || known.size > 0;
}
module.exports = { checkpoint, differsFromLatest };
