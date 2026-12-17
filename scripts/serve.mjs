import http from "node:http";
import { existsSync, readFileSync, statSync, createReadStream } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve, extname, relative, isAbsolute } from "node:path";
import { Readable } from "node:stream";
import { localBackups } from "../server/local-backups.mjs";
import { localDatabase } from "../server/local-db.mjs";
import { api } from "../server/api.js";
const root = fileURLToPath(new URL("../", import.meta.url));
const arg = (flag) =>
  process.argv.includes(flag)
    ? process.argv[process.argv.indexOf(flag) + 1]
    : null;
const mime = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".png": "image/png",
  ".woff2": "font/woff2",
  ".md": "text/plain; charset=utf-8",
  ".json": "application/json",
  ".zip": "application/zip",
};
const common = {
  "x-content-type-options": "nosniff",
  "referrer-policy": "same-origin",
  "content-security-policy":
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'",
};
export async function startServer(options = {}) {
  if (!existsSync(root + "dist/client/app.js")) await import("./build.mjs");
  const staticRoot = resolve(root, "dist/client"),
    atlas = JSON.parse(readFileSync(root + "db/atlas.json")),
    db = localDatabase(
      process.env.CAMPAIGN_DB || root + "runtime/campaign.sqlite",
    ),
    port = Number(options.port ?? arg("--port") ?? process.env.PORT ?? 3000),
    host = options.host || arg("--host") || process.env.HOST || "0.0.0.0",
    env = {
      DB: db,
      LOCAL: true,
      BUCKET: localBackups(
        process.env.CAMPAIGN_BACKUPS ||
          resolve(
            process.env.CAMPAIGN_DB
              ? process.env.CAMPAIGN_DB + ".backups"
              : root + "runtime/backups",
          ),
      ),
    };
  let releaseJob;
  const srv = http.createServer(async (incoming, out) => {
  try {
    const origin = "http://" + incoming.headers.host,
      url = new URL(incoming.url, origin);
    if (url.pathname.startsWith("/api/")) {
      const ctrl = new AbortController();
      out.on("close", () => ctrl.abort());
      const headers = new Headers(incoming.headers);
      // Reverse proxies terminate TLS. Use the browser's origin only when its host matches this server.
      const browser = headers.get("origin");
      let target = process.env.CAMPAIGN_ORIGIN
        ? new URL(incoming.url, new URL(process.env.CAMPAIGN_ORIGIN).origin)
        : url;
      if (browser && !process.env.CAMPAIGN_ORIGIN) {
        try {
          const external = new URL(browser);
          if (external.host === url.host)
            target = new URL(incoming.url, external.origin);
        } catch {}
      }
      const req = new Request(target, {
        method: incoming.method,
        headers,
        signal: ctrl.signal,
        ...(["GET", "HEAD"].includes(incoming.method)
          ? {}
          : { body: Readable.toWeb(incoming), duplex: "half" }),
      });
      const result = await api(
        req,
        Object.assign(Object.create(env), {
          LOCAL_ADDRESS: incoming.socket.remoteAddress,
        }),
        atlas,
      );
      out.writeHead(result.status, {
        ...common,
        ...Object.fromEntries(result.headers),
      });
      if (result.body) {
        const stream = Readable.fromWeb(result.body);
        stream.on("error", () => out.end());
        out.on("close", () => stream.destroy());
        stream.pipe(out);
      } else out.end();
    } else {
      if (incoming.method !== "GET" && incoming.method !== "HEAD") {
        out.writeHead(405);
        return out.end();
      }
      if (
        url.pathname === "/Calradia_Kurulum.zip" &&
        !existsSync(staticRoot + "/Calradia_Kurulum.zip") &&
        existsSync(root + "scripts/packed-release.mjs")
      ) {
        process.chdir(root);
        releaseJob ??= import("./packed-release.mjs")
          .then((m) => m.makeRelease())
          .finally(() => {
            releaseJob = null;
          });
        await releaseJob;
      }
      const requestPath =
        "." +
        decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname);
      const p = [staticRoot, resolve(root, "public")]
        .map((dir) => ({ dir, p: resolve(dir, requestPath) }))
        .find(
          (v) => {
            const inside = relative(v.dir, v.p);
            return (
              inside &&
              !inside.startsWith(".." + "\\") &&
              inside !== ".." &&
              !isAbsolute(inside) &&
              existsSync(v.p) &&
              statSync(v.p).isFile()
            );
          },
        )?.p;
      if (!p) {
        out.writeHead(404);
        return out.end();
      }
      out.writeHead(200, {
        ...common,
        "content-type": mime[extname(p)] || "application/octet-stream",
        "cache-control": "no-cache",
      });
      if (incoming.method === "HEAD") return out.end();
      createReadStream(p).pipe(out);
    }
  } catch {
    if (!out.headersSent) out.writeHead(500);
    out.end();
  }
  });
  await new Promise((resolve, reject) => {
    srv.once("error", reject);
    srv.listen(port, host, resolve);
  });
  const address = srv.address();
  console.log("Calradia http://" + host + ":" + address.port);
  let closed = false;
  const close = () =>
    new Promise((resolve, reject) => {
      if (closed) return resolve();
      closed = true;
      srv.closeAllConnections();
      srv.close((error) => {
        db.close();
        if (error) reject(error);
        else resolve();
      });
    });
  if (options.handleSignals !== false)
    for (const signal of ["SIGINT", "SIGTERM"])
      process.once(signal, () => {
        void close().finally(() => process.exit());
      });
  return { port: address.port, close };
}
if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  await startServer();
}
