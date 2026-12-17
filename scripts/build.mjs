import { build } from "esbuild";
import { makeRelease } from "./release.mjs";
import { cp, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { extname, relative, join } from "node:path";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../", import.meta.url));
process.chdir(root);
await Promise.all(
  ["dist/client", "dist/server", "dist/.openai", "outputs"].map((p) =>
    mkdir(p, { recursive: true }),
  ),
);
await cp("public", "dist/client", { recursive: true });
await build({
  entryPoints: ["src/main.jsx"],
  bundle: true,
  minify: true,
  format: "esm",
  outfile: "dist/client/app.js",
  legalComments: "eof",
  define: { "process.env.NODE_ENV": '"production"' },
});
await build({
  entryPoints: ["scripts/release.mjs"],
  bundle: true,
  platform: "node",
  format: "esm",
  outfile: "outputs/portable-release.mjs",
  minify: true,
  legalComments: "eof",
});
await makeRelease();
const mime = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".md": "text/plain; charset=utf-8",
  ".json": "application/json",
  ".zip": "application/zip",
};
const files = {};
async function collect(dir) {
  for (const ent of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, ent.name);
    if (ent.isDirectory()) {
      await collect(path);
      continue;
    }
    const type = mime[extname(path)];
    if (!type) continue;
    files["/" + relative("dist/client", path).replaceAll("\\", "/")] = {
      type,
      data: (await readFile(path)).toString("base64"),
    };
  }
}
await collect("dist/client");
await writeFile("outputs/packed-assets.json", JSON.stringify(files));
await build({
  entryPoints: ["server/worker.js"],
  bundle: true,
  minify: true,
  format: "esm",
  target: "es2022",
  outfile: "dist/server/index.js",
  legalComments: "eof",
});
await cp(".openai/hosting.json", "dist/.openai/hosting.json");
console.log(
  "Calradia hazır. " +
    Object.keys(files).length +
    " tarayıcı dosyası paketlendi.",
);
