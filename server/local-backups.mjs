import {
  mkdir,
  readFile,
  writeFile,
  readdir,
  rename,
  rm,
  link,
} from "node:fs/promises";
import { dirname, join } from "node:path";
export function localBackups(root) {
  const file = (key) => {
    if (!/^campaign-saves\/(?:day-[0-9-]+|save-[a-f0-9-]+)$/.test(key))
      throw Error("Yedek adı geçersiz.");
    return join(root, key + ".json");
  };
  async function load(key) {
    try {
      const v = JSON.parse(await readFile(file(key), "utf8"));
      return {
        key,
        customMetadata: v.meta,
        uploaded: v.meta.time,
        json: async () => JSON.parse(v.data),
      };
    } catch (e) {
      if (e.code === "ENOENT") return null;
      throw e;
    }
  }
  return {
    get: load,
    head: load,
    async put(key, data, opts) {
      const dest = file(key);
      await mkdir(dirname(dest), { recursive: true });
      const staging = dest + "." + crypto.randomUUID() + ".tmp";
      await writeFile(
        staging,
        JSON.stringify({ meta: opts.customMetadata, data }),
        { mode: 0o600 },
      );
      try {
        if (opts.onlyIf) {
          try {
            await link(staging, dest);
          } catch (e) {
            if (e.code !== "EEXIST") throw e;
          }
        } else await rename(staging, dest);
      } finally {
        await rm(staging, { force: true });
      }
    },
    async list() {
      let names;
      try {
        names = await readdir(join(root, "campaign-saves"));
      } catch (e) {
        if (e.code === "ENOENT") return { objects: [], truncated: false };
        throw e;
      }
      return {
        objects: (
          await Promise.all(
            names
              .filter((n) => n.endsWith(".json"))
              .map((n) => load("campaign-saves/" + n.slice(0, -5))),
          )
        ).filter(Boolean),
        truncated: false,
      };
    },
  };
}
