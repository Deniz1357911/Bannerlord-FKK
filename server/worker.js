import { api } from "./api.js";
import atlas from "../db/atlas.json";
import files from "../outputs/packed-assets.json";
const security = {
  "x-content-type-options": "nosniff",
  "referrer-policy": "same-origin",
  "content-security-policy":
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'",
};
let warmed = false;
export default {
  async fetch(request, bindings) {
    const u = new URL(request.url);
    if (u.pathname.startsWith("/api/")) {
      const env = {
        DB: bindings.DB,
        BUCKET: bindings.BUCKET,
        CAMPAIGN_OWNER_EMAIL: bindings.CAMPAIGN_OWNER_EMAIL,
        seedReady: warmed,
      };
      const res = await api(request, env, atlas);
      warmed = env.seedReady;
      return res;
    }
    if (!["GET", "HEAD"].includes(request.method))
      return new Response("", { status: 405 });
    const file = files[u.pathname === "/" ? "/index.html" : u.pathname];
    if (!file) return new Response("Bulunamadı", { status: 404 });
    const bytes =
      request.method === "HEAD"
        ? null
        : Uint8Array.from(atob(file.data), (c) => c.charCodeAt(0));
    return new Response(bytes, {
      headers: {
        ...security,
        "content-type": file.type,
        "cache-control": file.type.startsWith("text/html")
          ? "no-cache"
          : "public, max-age=0, must-revalidate",
      },
    });
  },
};
