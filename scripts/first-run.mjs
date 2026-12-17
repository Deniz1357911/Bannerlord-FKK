import { localDatabase } from "../server/local-db.mjs";
import { fileURLToPath } from "node:url";
const db = localDatabase(
  process.env.CAMPAIGN_DB ||
    fileURLToPath(new URL("../runtime/campaign.sqlite", import.meta.url)),
);
const ready = await db.prepare("SELECT username FROM admins LIMIT 1").first();
db.close();
if (!ready) {
  console.log("İlk kriz ekibi hesabını oluştur.");
  await import("./admin.mjs");
}
if (!process.exitCode) await import("./serve.mjs");
