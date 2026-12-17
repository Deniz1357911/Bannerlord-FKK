import { formError, textValue, ASSET_VERSION, timestamp } from "./constants.js";
import { validateWorld } from "./domain.js";
const prefix = "campaign-saves/";
export async function backupListing(bucket) {
  if (!bucket) return [];
  const items = [];
  let cursor;
  do {
    const page = await bucket.list({
      prefix,
      limit: 500,
      cursor,
      include: ["customMetadata"],
    });
    for (const item of page.objects) {
      const m = item.customMetadata || {};
      items.push({
        key: item.key.slice(prefix.length),
        name: m.name || "Kampanya yedeği",
        time: m.time || item.uploaded,
        rev: Number(m.rev || 0),
        kind: m.kind || "manual",
      });
    }
    cursor = page.truncated ? page.cursor : null;
  } while (cursor);
  return items.sort((a, b) => String(b.time).localeCompare(String(a.time)));
}
export async function saveBackup(bucket, row, name, automatic = false) {
  if (!bucket) formError("Yedek depolama alanı bağlı değil.", 503);
  const moment = timestamp(),
    short = automatic
      ? "day-" + moment.slice(0, 10)
      : "save-" + crypto.randomUUID(),
    key = prefix + short;
  if (automatic && (await bucket.head(key))) return short;
  const label = automatic
    ? "Günlük siyasi harita"
    : textValue(name, 1, 80, "Yedek adı");
  const record = {
    format: "calradia-scenario/1",
    atlas: ASSET_VERSION,
    revision: row.rev,
    time: row.moment,
    world: JSON.parse(row.world),
  };
  const meta = {
    name: label,
    time: moment,
    rev: String(row.rev),
    kind: automatic ? "auto" : "manual",
  };
  const options = {
    customMetadata: meta,
    httpMetadata: { contentType: "application/json" },
    ...(automatic ? { onlyIf: { etagDoesNotMatch: "*" } } : {}),
  };
  await bucket.put(key, JSON.stringify(record), options);
  return short;
}
export async function readBackup(bucket, id, atlas) {
  if (
    !bucket ||
    typeof id !== "string" ||
    !/^(day-\d{4}-\d\d-\d\d|save-[0-9a-f-]{36})$/.test(id)
  )
    formError("Yedek seçimi geçersiz.");
  const obj = await bucket.get(prefix + id);
  if (!obj) formError("Yedek bulunamadı.", 404);
  const value = await obj.json();
  if (value.format !== "calradia-scenario/1")
    formError("Yedek biçimi geçersiz.");
  return {
    world: validateWorld(value.world, atlas),
    name: obj.customMetadata?.name || "Kampanya yedeği",
  };
}
