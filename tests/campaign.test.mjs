import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { localDatabase } from "../server/local-db.mjs";
import { api, createAdmin } from "../server/api.js";
import { DELEGATE_ROSTER } from "../server/delegate-roster.js";
import {
  seedWorld,
  ownerOf,
  pointsById,
  statsFor,
} from "../server/constants.js";
import { transition, validateWorld } from "../server/domain.js";
import { containsPoint, pathArea } from "../server/fief-geometry.mjs";
const atlas = JSON.parse(
  readFileSync(new URL("../db/atlas.json", import.meta.url)),
);
const fresh = () => seedWorld(atlas),
  move = (world, type, payload) =>
    transition(world, { type, payload }, atlas, { actor: "Test ekibi" });
const counts = (w) =>
  Object.fromEntries(
    ["town", "castle", "village"].map((t) => [
      t,
      w.settlements.filter((s) => s.type === t).length,
    ]),
  );
const name = (w, n) => w.settlements.find((s) => s.name === n);
const unitKey = () => crypto.randomUUID();
test("Atlas: 393 unique positions, exact native locations, parents, realms and 120 dry fiefs", () => {
  const w = fresh(),
    by = pointsById(w);
  assert.deepEqual(counts(w), { town: 53, castle: 67, village: 273 });
  assert.equal(w.kingdoms.length, 6);
  assert.equal(new Set(w.settlements.map((s) => s.name)).size, 393);
  assert.equal(Object.keys(by).length, 393);
  assert.equal(atlas.regions.length, 120);
  const regions = Object.fromEntries(
    atlas.regions.map((r) => [r.settlementId, r]),
  );
  let sum = 0;
  for (const r of atlas.regions) {
    assert.ok(Math.abs(pathArea(r.path) - r.area) < 0.1);
    sum += r.area;
  }
  assert.equal(sum + atlas.unassignedLandArea, atlas.totalLandArea);
  for (const site of atlas.settlements) {
    assert.ok(Math.abs((site.gameX - 52) * 2 - site.x) < 0.002);
    assert.ok(Math.abs((670 - site.gameY) * 2 - site.y) < 0.002);
    const s = by[site.id],
      host = s.type === "village" ? by[s.parentId] : s;
    assert.ok(host.type !== "village");
    assert.ok(containsPoint(regions[host.id].path, s.x, s.y), s.name);
    assert.equal(ownerOf(s, by), s.initialOwner);
  }
  const st = statsFor(w, atlas);
  assert.deepEqual(
    [st.empire.town, st.empire.castle, st.empire.village],
    [19, 25, 97],
  );
  assert.ok(atlas.validation.coverageVerified);
  assert.equal(atlas.validation.pointOutsideGeneralizedFief.length, 0);
});
test("Conquest changes fief area, city and all villages together, including a special village override", () => {
  const w = fresh(),
    s = name(w, "Poros"),
    vill = w.settlements.find((v) => v.parentId === s.id);
  const custom = move(w, "village_owner", {
    id: vill.id,
    owner: "aserai",
  }).world;
  const { world, event } = move(custom, "conquest", {
    id: s.id,
    owner: "sturgia",
    note: "Konsey kararı",
  });
  const by = pointsById(world),
    area = atlas.regions.find((r) => r.settlementId === s.id).area;
  assert.equal(by[s.id].owner, "sturgia");
  const children = world.settlements.filter((v) => v.parentId === s.id);
  assert.ok(
    children.length > 0 &&
      children.every((v) => ownerOf(v, by) === "sturgia" && !v.override),
  );
  assert.equal(
    statsFor(world, atlas).sturgia.area - statsFor(w, atlas).sturgia.area,
    area,
  );
  assert.equal(event.changes.length, children.length + 1);
  assert.ok(event.changes.some((c) => c.from === "aserai"));
  assert.equal(s.owner, "empire");
});
test("Castle sieges and six statuses preserve ownership until a separate conquest", () => {
  const w = fresh(),
    s = w.settlements.find(
      (s) => s.type === "castle" && s.owner === "battania",
    );
  for (const status of [
    "normal",
    "siege",
    "blockade",
    "battle",
    "contested",
    "captured",
  ]) {
    const n = move(w, "siege", {
      id: s.id,
      status,
      attacker: "sturgia",
      note: "Konsey",
    }).world;
    assert.equal(pointsById(n)[s.id].owner, "battania");
    assert.equal(pointsById(n)[s.id].siege?.status || "normal", status);
  }
  assert.throws(() =>
    move(w, "siege", { id: s.id, status: "siege", attacker: "battania" }),
  );
  const c = move(w, "conquest", { id: s.id, owner: "sturgia" }).world;
  assert.equal(pointsById(c)[s.id].owner, "sturgia");
});
test("Realm creation, free HEX, renaming, deletion/merging, retained origin and statistics", () => {
  const w = fresh(),
    params = {
      name: "Wessex",
      abbr: "WS",
      color: "#dfb65a",
      emblem: "vlandia",
      description: "Senaryo devleti",
    };
  const a = move(w, "kingdom_create", params).world,
    realm = a.kingdoms.at(-1);
  const b = move(a, "kingdom_edit", {
    ...params,
    id: realm.id,
    name: "Yeni Wessex",
    color: "#ffbf30",
  }).world;
  assert.equal(b.kingdoms.at(-1).color, "#ffbf30");
  assert.throws(() => move(w, "kingdom_create", { ...params, color: "gold" }));
  assert.throws(() => move(w, "kingdom_delete", { id: "empire" }));
  const c = move(b, "kingdom_merge", { id: "vlandia", target: realm.id }).world;
  assert.ok(c.retired.some((k) => k.id === "vlandia"));
  assert.equal(statsFor(c, atlas)[realm.id].town, 8);
  assert.ok(c.settlements.some((s) => s.initialOwner === "vlandia"));
  const d = validateWorld(c, atlas);
  assert.equal(d.kingdoms.length, 6);
  assert.equal(
    move(a, "kingdom_delete", { id: realm.id }).world.kingdoms.length,
    6,
  );
});
test("Custom fief and village, valid reparenting, edits, disable, subdivision and import round trip", () => {
  const w = fresh(),
    host = name(w, "Poros"),
    r = atlas.regions.find((r) => r.settlementId === host.id);
  const pp = { x: host.x + 4, y: host.y + 3 };
  assert.ok(containsPoint(r.path, pp.x, pp.y));
  const n = move(w, "settlement_create", {
      name: "MUN Kalesi",
      kind: "castle",
      ...pp,
      initialOwner: "vlandia",
      host: host.id,
    }).world,
    fort = n.settlements.at(-1);
  assert.ok(containsPoint(n.shapes[fort.id].path, pp.x, pp.y));
  assert.ok(!containsPoint(n.shapes[host.id].path, pp.x, pp.y));
  assert.ok(n.customBorders.some((b) => b.a === fort.id || b.b === fort.id));
  assert.ok(
    Math.abs(n.shapes[fort.id].area + n.shapes[host.id].area - r.area) < 0.01,
  );
  const v = move(n, "settlement_create", {
      name: "MUN Köyü",
      kind: "village",
      x: pp.x + 0.2,
      y: pp.y,
      initialOwner: "vlandia",
      parentId: fort.id,
    }).world,
    village = v.settlements.at(-1);
  const e = move(v, "settlement_edit", {
    id: village.id,
    name: "Köprübaşı",
    x: village.x,
    y: village.y,
    initialOwner: "sturgia",
    parentId: host.id,
    disabled: true,
  }).world;
  const vv = e.settlements.at(-1);
  assert.equal(vv.disabled, true);
  assert.equal(ownerOf(vv, pointsById(e)), "empire");
  const im = validateWorld(e, atlas);
  assert.equal(im.settlements.at(-1).name, "Köprübaşı");
  assert.deepEqual(im.shapes, e.shapes);
  assert.deepEqual(im.customBorders, e.customBorders);
});
test("Invalid imports and edits reject water, duplicate IDs/names, omitted sites and dangling parents", () => {
  for (const bad of [
    (w) => w.settlements.pop(),
    (w) => (w.settlements[0].name = w.settlements[1].name),
    (w) => (w.settlements[0].id = w.settlements[1].id),
    (w) => (w.settlements.at(-1).parentId = "missing"),
    (w) => (w.settlements[2].owner = "missing"),
    (w) => (w.settlements[0].x = -1),
  ]) {
    const w = fresh();
    bad(w);
    assert.throws(() => validateWorld(w, atlas));
  }
  const w = fresh();
  for (const r of atlas.regions) assert.ok(!containsPoint(r.path, 1, 1));
  assert.throws(() =>
    move(w, "settlement_create", {
      kind: "village",
      name: "Deniz",
      parentId: name(w, "Poros").id,
      x: 1,
      y: 1,
      initialOwner: "empire",
    }),
  );
});
test("Owner-only enrollment, session validation and origin checks are enforced on the server", async () => {
  const localDb = localDatabase(":memory:"),
    localEnv = {
      DB: localDb,
      LOCAL: true,
      LOCAL_ADDRESS: "192.168.1.25",
    };
  const db = localDatabase(":memory:"),
    env = { DB: db, CAMPAIGN_OWNER_EMAIL: "tester@example.invalid" };
  const req = (path, method = "GET", body, add = {}) =>
    new Request("https://campaign.example" + path, {
      method,
      headers: {
        origin: "https://campaign.example",
        "x-campaign-request": "1",
        "content-type": "application/json",
        ...add,
      },
      body: body && JSON.stringify(body),
    });
  const cred = { username: "tester", password: "4729" };
  assert.equal(
    (await (await api(req("/api/session"), localEnv, atlas)).json()).canSetup,
    false,
  );
  assert.equal(
    (await api(req("/api/setup", "POST", cred), localEnv, atlas)).status,
    403,
  );
  localEnv.LOCAL_ADDRESS = "::ffff:127.0.0.1";
  assert.equal(
    (await (await api(req("/api/session"), localEnv, atlas)).json()).canSetup,
    true,
  );
  assert.equal(
    (await api(req("/api/setup", "POST", cred), localEnv, atlas)).status,
    200,
  );
  localEnv.LOCAL_ADDRESS = "192.168.1.25";
  assert.equal(
    (await (await api(req("/api/session"), localEnv, atlas)).json()).canSetup,
    false,
  );
  localDb.close();
  assert.equal(
    (await (await api(req("/api/session"), env, atlas)).json()).canSetup,
    false,
  );
  assert.equal(
    (await api(req("/api/setup", "POST", cred), env, atlas)).status,
    403,
  );
  assert.equal(
    (
      await api(
        req(
          "/api/setup",
          "POST",
          { ...cred, password: "123" },
          {
            "oai-authenticated-user-email": "tester@example.invalid",
          },
        ),
        env,
        atlas,
      )
    ).status,
    422,
  );
  assert.equal(
    (
      await api(
        req("/api/setup", "POST", cred, {
          "oai-authenticated-user-email": "tester@example.invalid",
        }),
        env,
        atlas,
      )
    ).status,
    200,
  );
  assert.equal(
    (
      await api(
        req("/api/setup", "POST", cred, {
          "oai-authenticated-user-email": "tester@example.invalid",
        }),
        env,
        atlas,
      )
    ).status,
    409,
  );
  const login = await api(req("/api/login", "POST", cred), env, atlas),
    cookie = login.headers.get("set-cookie"),
    adminCookie = cookie.split(";")[0];
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /Secure/);
  assert.equal(
    (await api(req("/api/action", "POST", {}), env, atlas)).status,
    401,
  );
  assert.equal((await api(req("/api/export"), env, atlas)).status, 401);
  assert.equal((await api(req("/api/admins"), env, atlas)).status, 401);
  const adminList = await api(
    req("/api/admins", "GET", undefined, { cookie: adminCookie }),
    env,
    atlas,
  );
  const listedAdmins = (await adminList.json()).items;
  assert.deepEqual(
    listedAdmins.map((account) => account.username),
    ["tester"],
  );
  assert.equal("verifier" in listedAdmins[0], false);
  const extendedAdminPassword = await api(
    req(
      "/api/admins",
      "POST",
      {
        username: "extended_password",
        password: "A-longer-password-accepted",
      },
      { cookie: adminCookie },
    ),
    env,
    atlas,
  );
  assert.equal(extendedAdminPassword.status, 201);
  assert.equal(
    (
      await api(
        req("/api/login", "POST", {
          username: "extended_password",
          password: "A-longer-password-accepted",
        }),
        env,
        atlas,
      )
    ).status,
    200,
  );
  const rosterResponse = await api(
      req("/api/delegates", "GET", undefined, { cookie: adminCookie }),
      env,
      atlas,
    ),
    roster = (await rosterResponse.json()).items;
  assert.equal(roster.length, 50);
  assert.equal(roster.length, DELEGATE_ROSTER.length);
  assert.equal(new Set(roster.map((d) => d.name)).size, roster.length);
  for (const delegate of roster) {
    if (delegate.troops.length)
      assert.equal(
        delegate.troops.reduce((sum, troop) => sum + troop.count, 0),
        delegate.soldiers,
        delegate.name,
      );
  }
  const drosios = roster.find((d) => d.name === "Drosios Neretzes");
  assert.equal(drosios.faction, "Kalradya İmparatorluğu");
  assert.equal(drosios.realmId, "empire");
  assert.equal(drosios.soldiers, 800);
  assert.equal(
    drosios.troops.reduce((sum, troop) => sum + troop.count, 0),
    drosios.soldiers,
  );
  assert.match(drosios.cities, /Epicrotea/);
  assert.match(drosios.castles, /Ataconia/);
  await db
    .prepare("UPDATE delegates SET realm_id='' WHERE id=?")
    .bind(drosios.id)
    .run();
  const previewResponse = await api(
    req(
      "/api/recruitment?delegateId=" + encodeURIComponent(drosios.id),
      "GET",
      undefined,
      { cookie: adminCookie },
    ),
    env,
    atlas,
  );
  assert.equal(previewResponse.status, 200);
  const preview = await previewResponse.json(),
    friendly = preview.items.filter((village) => village.relation === "friendly"),
    enemy = preview.items.find((village) => village.relation === "enemy");
  assert.equal(friendly[0].cap, 20);
  assert.equal(enemy.cap, 7);
  const createdDelegate = await api(
    req(
      "/api/delegates",
      "POST",
      {
        action: "create",
        name: "Recruitment Test",
        realmId: "empire",
        money: 20,
        soldiers: 0,
        troops: "",
        password: "RecruitmentTestPassword!",
      },
      { cookie: adminCookie },
    ),
    env,
    atlas,
  );
  assert.equal(createdDelegate.status, 201);
  const lowBudget = await createdDelegate.json(),
    lowBudgetPreview = await (
      await api(
        req(
          "/api/recruitment?delegateId=" + encodeURIComponent(lowBudget.id),
          "GET",
          undefined,
          { cookie: adminCookie },
        ),
        env,
        atlas,
      )
    ).json(),
    selectedFriendly = lowBudgetPreview.items
      .filter((village) => village.relation === "friendly")
      .slice(0, 2);
  const recruitResponse = await api(
    req(
      "/api/recruitment",
      "POST",
      {
        delegateId: lowBudget.id,
        villageIds: selectedFriendly.map((village) => village.id),
        rev: lowBudgetPreview.revision,
      },
      { cookie: adminCookie },
    ),
    env,
    atlas,
  );
  assert.equal(recruitResponse.status, 200);
  const recruitResult = await recruitResponse.json();
  assert.equal(recruitResult.recruited, 1);
  assert.equal(recruitResult.totalCost, 20);
  assert.ok(
    recruitResult.items.every(
      (item) => item.requested >= 1 && item.requested <= 20,
    ),
  );
  const treasuryDirective = await api(
      req(
        "/api/training",
        "POST",
        {
          delegateId: drosios.id,
          monthlySoldiers: 3,
          monthlyCost: 120,
          troopType: "Aylık İmparatorluk Eğitimi",
        },
        { cookie: adminCookie },
      ),
      env,
      atlas,
    ),
    skippedDirective = await api(
      req(
        "/api/training",
        "POST",
        {
          delegateId: lowBudget.id,
          monthlySoldiers: 4,
          monthlyCost: 50,
          troopType: "Aylık Eğitim Birliği",
        },
        { cookie: adminCookie },
      ),
      env,
      atlas,
    );
  assert.equal(treasuryDirective.status, 200);
  assert.equal(skippedDirective.status, 200);
  const nextMonth = await api(
    req(
      "/api/action",
      "POST",
      {
        type: "campaign",
        payload: { name: "Bahar", date: "Nisan 1084" },
        rev: 0,
        requestId: unitKey(),
      },
      { cookie: adminCookie },
    ),
    env,
    atlas,
  );
  assert.equal(nextMonth.status, 201);
  const afterFirstTrainingMonth = (
    await (
      await api(
        req("/api/delegates", "GET", undefined, { cookie: adminCookie }),
        env,
        atlas,
      )
    ).json()
  ).items;
  const trainedDrosios = afterFirstTrainingMonth.find(
      (delegate) => delegate.id === drosios.id,
    ),
    skippedLowBudget = afterFirstTrainingMonth.find(
      (delegate) => delegate.id === lowBudget.id,
    );
  assert.equal(trainedDrosios.soldiers, drosios.soldiers + 3);
  assert.equal(trainedDrosios.money, drosios.money - 120);
  assert.equal(
    trainedDrosios.troops.find((troop) => troop.type === "Aylık İmparatorluk Eğitimi")
      .count,
    3,
  );
  assert.equal(skippedLowBudget.soldiers, 1);
  assert.equal(skippedLowBudget.money, 0);
  const advancedPreview = await (
    await api(
      req(
        "/api/recruitment?delegateId=" + encodeURIComponent(lowBudget.id),
        "GET",
        undefined,
        { cookie: adminCookie },
      ),
      env,
      atlas,
    )
  ).json();
  assert.equal(advancedPreview.items.find((v) => v.id === selectedFriendly[1].id).tier, 1);
  const independentVillage = selectedFriendly[1],
    independentAction = await api(
      req(
        "/api/action",
        "POST",
        {
          type: "village_owner",
          payload: { id: independentVillage.id, owner: "independent" },
          rev: 1,
          requestId: unitKey(),
        },
        { cookie: adminCookie },
      ),
      env,
      atlas,
    );
  assert.equal(independentAction.status, 201);
  const independentPreview = await (
    await api(
      req(
        "/api/recruitment?delegateId=" + encodeURIComponent(lowBudget.id),
        "GET",
        undefined,
        { cookie: adminCookie },
      ),
      env,
      atlas,
    )
  ).json();
  assert.equal(
    independentPreview.items.find((v) => v.id === independentVillage.id).cap,
    12,
  );
  const seniorRecruitment = await api(
    req(
      "/api/recruitment",
      "POST",
      {
        delegateId: lowBudget.id,
        villageIds: [independentVillage.id],
        rev: independentPreview.revision,
      },
      { cookie: adminCookie },
    ),
    env,
    atlas,
  );
  assert.equal(seniorRecruitment.status, 200);
  const seniorResult = await seniorRecruitment.json();
  assert.equal(seniorResult.items[0].tier, 1);
  assert.equal(seniorResult.items[0].unitCost, 40);
  assert.equal(seniorResult.items[0].recruited, 0);
  assert.equal(
    (
      await api(
        req(
          "/api/recruitment",
          "POST",
          {
            delegateId: lowBudget.id,
            villageIds: [independentVillage.id],
            rev: 0,
          },
          { cookie: adminCookie },
        ),
        env,
        atlas,
      )
    ).status,
    409,
  );
  const movedTwoMonths = await api(
    req(
      "/api/action",
      "POST",
      {
        type: "campaign",
        payload: { name: "Yaz", date: "Haziran 1084" },
        rev: 2,
        requestId: unitKey(),
      },
      { cookie: adminCookie },
    ),
    env,
    atlas,
  );
  assert.equal(movedTwoMonths.status, 201);
  const beforeRetry = (
    await (
      await api(
        req("/api/delegates", "GET", undefined, { cookie: adminCookie }),
        env,
        atlas,
      )
    ).json()
  ).items.find((delegate) => delegate.id === lowBudget.id);
  assert.equal(beforeRetry.money, 0);
  assert.equal(beforeRetry.soldiers, 1);
  const topUp = await api(
    req(
      "/api/delegates",
      "POST",
      {
        action: "edit",
        id: lowBudget.id,
        name: beforeRetry.name,
        realmId: beforeRetry.realmId,
        faction: beforeRetry.faction,
        clan: beforeRetry.clan,
        money: 50,
        soldiers: beforeRetry.soldiers,
        troops: beforeRetry.troops
          .map((troop) => `${troop.count} ${troop.type}`)
          .join("\n"),
        revenue: beforeRetry.revenue,
        expense: beforeRetry.expense,
        cities: beforeRetry.cities,
        castles: beforeRetry.castles,
      },
      { cookie: adminCookie },
    ),
    env,
    atlas,
  );
  assert.equal(topUp.status, 200);
  const retryNextMonth = await api(
    req(
      "/api/action",
      "POST",
      {
        type: "campaign",
        payload: { name: "Yaz sonu", date: "Temmuz 1084" },
        rev: 3,
        requestId: unitKey(),
      },
      { cookie: adminCookie },
    ),
    env,
    atlas,
  );
  assert.equal(retryNextMonth.status, 201);
  const afterRetry = (
    await (
      await api(
        req("/api/delegates", "GET", undefined, { cookie: adminCookie }),
        env,
        atlas,
      )
    ).json()
  ).items.find((delegate) => delegate.id === lowBudget.id);
  assert.equal(afterRetry.money, 0);
  assert.equal(afterRetry.soldiers, 5);
  assert.equal(
    (
      await api(
        req(
          "/api/delegate/login",
          "POST",
          { name: drosios.name, password: "unknown-password" },
        ),
        env,
        atlas,
      )
    ).status,
    401,
  );
  const newPassword = "RosterAccess2026!";
  assert.equal(
    (
      await api(
        req(
          "/api/delegates",
          "POST",
          { action: "reset", id: drosios.id, password: newPassword },
          { cookie: adminCookie },
        ),
        env,
        atlas,
      )
    ).status,
    200,
  );
  const delegateLogin = await api(
      req("/api/delegate/login", "POST", {
        name: drosios.name,
        password: newPassword,
      }),
      env,
      atlas,
    ),
    delegateCookie = delegateLogin.headers.get("set-cookie").split(";")[0],
    delegateProfile = await api(
      req("/api/delegate/me", "GET", undefined, { cookie: delegateCookie }),
      env,
      atlas,
    );
  assert.equal(delegateLogin.status, 200);
  const profile = await delegateProfile.json();
  assert.equal(profile.name, drosios.name);
  assert.deepEqual(profile.training, {
    monthlySoldiers: 3,
    monthlyCost: 120,
    troopType: "Aylık İmparatorluk Eğitimi",
  });
  const edit = {
    action: "edit",
    id: drosios.id,
    name: drosios.name,
    faction: drosios.faction,
    clan: drosios.clan,
    realmId: drosios.realmId,
    money: drosios.money,
    soldiers: drosios.soldiers,
    troops: drosios.troops.map((t) => `${t.count} ${t.type}`).join("\n"),
    revenue: 1200,
    expense: 400,
    cities: drosios.cities,
    castles: drosios.castles,
  };
  assert.equal(
    (
      await api(
        req(
          "/api/delegates",
          "POST",
          { ...edit, soldiers: 801 },
          { cookie: adminCookie },
        ),
        env,
        atlas,
      )
    ).status,
    422,
  );
  assert.equal(
    (
      await api(
        req("/api/delegates", "POST", edit, { cookie: adminCookie }),
        env,
        atlas,
      )
    ).status,
    200,
  );
  const updatedProfile = await (
    await api(
      req("/api/delegate/me", "GET", undefined, { cookie: delegateCookie }),
      env,
      atlas,
    )
  ).json();
  assert.deepEqual(updatedProfile.training, profile.training);
  assert.equal(updatedProfile.revenue, updatedProfile.finance.income);
  assert.equal(updatedProfile.expense, updatedProfile.finance.expenses);
  assert.equal(
    updatedProfile.finance.income,
    updatedProfile.finance.cityCount * 1200 +
      updatedProfile.finance.castleCount * 450 +
      updatedProfile.finance.incomeVillage,
  );
  assert.equal(
    updatedProfile.finance.expenses,
    updatedProfile.finance.fieldWages +
      updatedProfile.finance.garrisonWages +
      updatedProfile.finance.cityMaintenance +
      updatedProfile.finance.castleMaintenance +
      updatedProfile.finance.villageMaintenance,
  );
  const financeSummary = await api(
    req("/api/finance/summary", "GET", undefined, { cookie: adminCookie }),
    env,
    atlas,
  );
  assert.equal(financeSummary.status, 200);
  const payrollId = unitKey(),
    payroll = await api(
      req(
        "/api/finance/payroll",
        "POST",
        { requestId: payrollId },
        { cookie: adminCookie },
      ),
      env,
      atlas,
    );
  assert.equal(payroll.status, 200);
  const payrollResult = await payroll.json();
  assert.ok(payrollResult.income > 0);
  assert.ok(payrollResult.allocations >= 50);
  const debtBalance = await api(
    req(
      "/api/delegates",
      "POST",
      {
        action: "edit",
        id: lowBudget.id,
        name: "Recruitment Test",
        realmId: "empire",
        money: -100,
        soldiers: 0,
        troops: "",
      },
      { cookie: adminCookie },
    ),
    env,
    atlas,
  );
  assert.equal(debtBalance.status, 200);
  assert.equal(
    (
      await (
        await api(
          req("/api/delegates", "GET", undefined, { cookie: adminCookie }),
          env,
          atlas,
        )
      ).json()
    ).items.find((delegate) => delegate.id === lowBudget.id).money,
    -100,
  );
  assert.equal(
    (
      await api(
        req(
          "/api/finance/payroll",
          "POST",
          { requestId: unitKey() },
          { cookie: adminCookie },
        ),
        env,
        atlas,
      )
    ).status,
    409,
  );
  assert.equal(
    (
      await api(
        req(
          "/api/finance/transfer",
          "POST",
          {
            recipientId: lowBudget.id,
            kind: "transfer",
            amount: 50,
            requestId: unitKey(),
          },
          { cookie: delegateCookie },
        ),
        env,
        atlas,
      )
    ).status,
    200,
  );
  const senderLedger = await api(
    req("/api/finance/ledger", "GET", undefined, { cookie: delegateCookie }),
    env,
    atlas,
  );
  assert.equal(senderLedger.status, 200);
  assert.ok(
    (await senderLedger.json()).items.some(
      (entry) => entry.kind === "transfer" && entry.fee === 10,
    ),
  );
  assert.equal(
    (
      await api(
        req("/api/delegates", "GET", undefined, { cookie: delegateCookie }),
        env,
        atlas,
      )
    ).status,
    401,
  );
  assert.equal(
    (
      await api(
        req(
          "/api/action",
          "POST",
          {},
          { origin: "https://elsewhere.example", cookie },
        ),
        env,
        atlas,
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await api(
        req("/api/login", "POST", { ...cred, password: "incorrect" }),
        env,
        atlas,
      )
    ).status,
    401,
  );
  db.close();
});
async function launch(dbFile) {
  const child = spawn(
    process.execPath,
    ["scripts/serve.mjs", "--port", "0", "--host", "127.0.0.1"],
    {
      env: { ...process.env, CAMPAIGN_DB: dbFile },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  const url = await new Promise((resolve, reject) => {
    const t = setTimeout(
      () => reject(Error("Local server startup timed out")),
      12000,
    );
    child.stdout.on("data", (data) => {
      const hit = String(data).match(/http:\/\/127\.0\.0\.1:\d+/);
      if (hit) {
        clearTimeout(t);
        resolve(hit[0]);
      }
    });
    child.once("error", reject);
    child.once("exit", (code) => {
      clearTimeout(t);
      if (code) reject(Error("Server exited before startup"));
    });
  });
  return {
    url,
    async close() {
      if (child.exitCode === null) {
        const end = once(child, "exit");
        child.kill("SIGTERM");
        await end;
      }
    },
  };
}
test(
  "Two isolated HTTP clients: live conquest, optimistic conflict, idempotent retry, backup, import, history, undo and process restart",
  { timeout: 30000 },
  async () => {
    const dir = mkdtempSync(join(tmpdir(), "calradia-test-")),
      file = join(dir, "test.sqlite"),
      db = localDatabase(file),
      password = "6381";
    await createAdmin(db, "referee", password);
    db.close();
    let server = await launch(file),
      cookie = "",
      rev = 0;
    const ctrl = new AbortController();
    const get = async (p) => (await fetch(server.url + "/api/" + p)).json();
    const post = (p, b, auth = true) =>
      fetch(server.url + "/api/" + p, {
        method: "POST",
        headers: {
          origin: server.url,
          "content-type": "application/json",
          "x-campaign-request": "1",
          ...(auth ? { cookie } : {}),
        },
        body: JSON.stringify(b),
      });
    const action = async (type, payload) => {
      const res = await post("action", {
        type,
        payload,
        rev,
        requestId: unitKey(),
      });
      const body = await res.json();
      assert.equal(res.status, 201, JSON.stringify(body));
      rev = body.rev;
      return body;
    };
    try {
      const start = await get("state");
      assert.equal(start.rev, 0);
      const l = await post("login", { username: "referee", password }, false);
      assert.equal(l.status, 200);
      cookie = l.headers.get("set-cookie").split(";")[0];
      const reader = (
        await fetch(server.url + "/api/live?since=0", { signal: ctrl.signal })
      ).body.getReader();
      const city = name(start.world, "Poros");
      const cmd = {
        type: "conquest",
        payload: { id: city.id, owner: "sturgia" },
        rev: 0,
        requestId: unitKey(),
      };
      assert.equal((await post("action", cmd, false)).status, 401);
      assert.equal((await post("action", cmd)).status, 201);
      rev = 1;
      let stream = "";
      while (!stream.includes("event: revision\ndata: 1")) {
        const msg = await reader.read();
        assert.equal(msg.done, false);
        stream += new TextDecoder().decode(msg.value);
      }
      ctrl.abort();
      await reader.cancel().catch(() => {});
      const after = await get("state");
      assert.equal(pointsById(after.world)[city.id].owner, "sturgia");
      assert.equal((await (await post("action", cmd)).json()).replayed, true);
      const writes = await Promise.all(
        [1, 2].map((i) =>
          post("action", {
            type: "campaign",
            payload: { name: "Gün " + i, date: "Yaz 1084" },
            rev,
            requestId: unitKey(),
          }),
        ),
      );
      assert.deepEqual(writes.map((r) => r.status).sort(), [201, 409]);
      rev++;
      await action("snapshot", { name: "Kriz günü" });
      const stored = rev;
      await action("reset", {});
      assert.equal(
        pointsById((await get("state")).world)[city.id].owner,
        "empire",
      );
      await action("restore", { rev: stored });
      assert.equal(
        pointsById((await get("state")).world)[city.id].owner,
        "sturgia",
      );
      await action("undo", {});
      assert.equal(
        pointsById((await get("state")).world)[city.id].owner,
        "empire",
      );
      const xp = await (
        await fetch(server.url + "/api/export", { headers: { cookie } })
      ).json();
      await action("import", { world: xp.world });
      assert.equal(
        (await get("state?rev=1")).world.settlements.find(
          (s) => s.id === city.id,
        ).owner,
        "sturgia",
      );
      assert.ok(
        (await get("history?sid=" + city.id)).events.some(
          (e) => e.type === "conquest",
        ),
      );
      assert.ok((await get("checkpoints")).days.length > 0);
      const previous = rev;
      await server.close();
      server = await launch(file);
      assert.equal((await get("state")).rev, previous);
      assert.equal((await get("state?rev=1")).history[0].type, "conquest");
      const db2 = localDatabase(file);
      assert.equal(
        (await db2.prepare("SELECT COUNT(*) AS n FROM geography").first()).n,
        120,
      );
      db2.close();
    } finally {
      ctrl.abort();
      await server.close();
      rmSync(dir, { recursive: true, force: true });
    }
  },
);
