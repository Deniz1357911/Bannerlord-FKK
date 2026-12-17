import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { localBackups } from "../server/local-backups.mjs";
import { localDatabase } from "../server/local-db.mjs";
import { api, createAdmin } from "../server/api.js";
const atlas = JSON.parse(
  readFileSync(new URL("../db/atlas.json", import.meta.url)),
);
test("Independent daily and named backups can restore a lost campaign database while preserving the current event log", async () => {
  const root = mkdtempSync(join(tmpdir(), "calradia-backup-check-"));
  const bucket = localBackups(root);
  const pass = "2917",
    admin = "backup_test";
  let db = localDatabase(":memory:"),
    env,
    cookie,
    rev = 0;
  async function request(path, body) {
    const opt = body
      ? {
          method: "POST",
          headers: {
            origin: "http://sample.local",
            "x-campaign-request": "1",
            "content-type": "application/json",
            cookie,
          },
          body: JSON.stringify(body),
        }
      : { headers: { cookie } };
    return api(new Request("http://sample.local/api/" + path, opt), env, atlas);
  }
  async function connect() {
    env = { DB: db, BUCKET: bucket, LOCAL: true };
    cookie = "";
    await createAdmin(db, admin, pass);
    const res = await request("login", { username: admin, password: pass });
    cookie = res.headers.get("set-cookie").split(";")[0];
  }
  async function apply(type, payload) {
    const r = await request("action", {
      type,
      payload,
      rev,
      requestId: crypto.randomUUID(),
    });
    const v = await r.json();
    assert.equal(r.status, 201, JSON.stringify(v));
    rev = v.rev;
  }
  try {
    await connect();
    await apply("campaign", { name: "Konsey kararı", date: "Sonbahar 1084" });
    const r = await request("backup", { name: "İkinci oturum" });
    assert.equal(r.status, 201);
    const list = (await (await request("backups")).json()).items;
    assert.equal(list.length, 2);
    const named = list.find((b) => b.kind === "manual"),
      daily = list.find((b) => b.kind === "auto");
    assert.equal(named.rev, 1);
    assert.equal(daily.rev, 0);
    db.close();
    db = localDatabase(":memory:");
    rev = 0;
    await connect();
    assert.equal(
      (await (await request("state")).json()).world.name,
      "Büyük Sefer",
    );
    await apply("backup_restore", { key: named.key });
    const state = await (await request("state")).json();
    assert.equal(state.world.name, "Konsey kararı");
    assert.deepEqual(
      state.history.map((e) => e.type),
      ["backup_restore", "start"],
    );
    await apply("backup_restore", { key: daily.key });
    assert.equal(
      (await (await request("state")).json()).world.name,
      "Büyük Sefer",
    );
  } finally {
    db.close();
    rmSync(root, { recursive: true, force: true });
  }
});
