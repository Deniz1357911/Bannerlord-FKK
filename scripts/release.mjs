import { zipSync, strToU8 } from "fflate";
import { readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
export async function makeRelease() {
  const items = {};
  async function addFile(path) {
    items["Calradia/" + path] = new Uint8Array(await readFile(path));
  }
  async function directory(path) {
    for (const ent of await readdir(path, { withFileTypes: true })) {
      const file = join(path, ent.name).replaceAll("\\", "/");
      if (ent.isDirectory()) await directory(file);
      else if (ent.isFile()) await addFile(file);
    }
  }
  for (const d of [
    "public",
    "src",
    "db",
    "drizzle",
    "server",
    "scripts",
    "tests",
    "licenses",
  ])
    await directory(d);
  for (const f of [
    "package.json",
    "package-lock.json",
    "README.md",
    "TEST-RAPORU.md",
    "BASLAT.cmd",
    "dist/client/app.js",
  ])
    await addFile(f);
  if (!items["Calradia/scripts/packed-release.mjs"])
    items["Calradia/scripts/packed-release.mjs"] = new Uint8Array(
      await readFile("outputs/portable-release.mjs"),
    );
  items["Calradia/.openai/hosting.json"] = strToU8(
    JSON.stringify({ d1: "DB", r2: "BUCKET" }, null, 2),
  );
  const zip = zipSync(items, {
    level: 6,
    mtime: new Date("2026-01-01T00:00:00Z"),
  });
  await writeFile("dist/client/Calradia_Kurulum.zip", zip);
}
