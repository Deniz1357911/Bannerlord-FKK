import {
  seedWorld,
  timestamp,
  formError,
  textValue,
  ASSET_VERSION,
  pointsById,
  ownerOf,
} from "./constants.js";
import { saveBackup, readBackup, backupListing } from "./backups.js";
import { transition } from "./domain.js";
import {
  DELEGATE_ROSTER,
  RECRUITMENT_PRICES,
} from "./delegate-roster.js";

const json = (body, status = 200, headers = {}) =>
  Response.json(body, {
    status,
    headers: {
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      ...headers,
    },
  });
const hex = (bytes) =>
  Array.from(new Uint8Array(bytes), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
function randomInteger(min, max) {
  const range = max - min + 1,
    ceiling = Math.floor(0x100000000 / range) * range;
  const value = new Uint32Array(1);
  do crypto.getRandomValues(value);
  while (value[0] >= ceiling);
  return min + (value[0] % range);
}
const randomKey = (size = 32) =>
  hex(crypto.getRandomValues(new Uint8Array(size)));
const encode = new TextEncoder();
const recruitmentTiers = RECRUITMENT_PRICES.map(([name, cost], index) => ({
  name,
  cost,
  index,
}));
const normalizedDate = (value) =>
  String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("tr")
    .replaceAll("ı", "i");
function campaignMonth(value) {
  const date = normalizedDate(value),
    year = Number(date.match(/\b(\d{3,4})\b/)?.[1]);
  if (!year) formError("Kampanya tarihine yıl ekleyin (ör. Mart 1084).");
  const months = [
    "ocak", "subat", "mart", "nisan", "mayis", "haziran",
    "temmuz", "agustos", "eylul", "ekim", "kasim", "aralik",
    "january", "february", "march", "april", "may", "june",
    "july", "august", "september", "october", "november", "december",
  ];
  let month = months.findIndex((name) =>
    new RegExp(`(^|[^a-z])${name}([^a-z]|$)`).test(date),
  );
  if (month >= 12) month -= 12;
  if (month < 0) {
    const season = [
      ["ilkbahar", 3],
      ["spring", 3],
      ["yaz", 6],
      ["summer", 6],
      ["sonbahar", 9],
      ["autumn", 9],
      ["fall", 9],
      ["kis", 12],
      ["winter", 12],
    ].find(([name]) => date.includes(name));
    if (!season)
      formError(
        "Kampanya tarihi ay ve yıl içermeli (ör. Mart 1084 veya İlkbahar 1084).",
      );
    month = season[1] - 1;
  }
  return year * 12 + month;
}
async function ensureVillageTraining(db, world, month) {
  const villages = world.settlements.filter(
      (place) => place.type === "village",
    ),
    existing = new Set(
      (
        await db.prepare("SELECT village_id FROM village_training").all()
      ).results.map((row) => row.village_id),
    ),
    missing = villages.filter((village) => !existing.has(village.id));
  if (missing.length)
    await db.batch(
      missing.map((village) =>
        db
          .prepare(
            "INSERT OR IGNORE INTO village_training(village_id,tier,last_recruited_month) VALUES(?,0,?)",
          )
          .bind(village.id, month),
      ),
    );
}
const tokenHash = async (s) =>
  hex(await crypto.subtle.digest("SHA-256", encode.encode(s)));
export async function hashPassword(password, salt) {
  const key = await crypto.subtle.importKey(
    "raw",
    encode.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  return hex(
    await crypto.subtle.deriveBits(
      {
        name: "PBKDF2",
        salt: encode.encode(salt),
        iterations: 100000,
        hash: "SHA-256",
      },
      key,
      256,
    ),
  );
}
export async function createAdmin(db, username, password, onlyFirst = false) {
  if (typeof username !== "string" || !/^[A-Za-z0-9_.-]{3,40}$/.test(username))
    formError("Kullanıcı adı 3–40 harf, rakam, tire veya noktadan oluşmalı.");
  if (
    typeof password !== "string" ||
    password.length < 4 ||
    password.length > 200
  )
    formError("Yönetici şifresi 4–200 karakter olmalı.");
  const salt = randomKey(20),
    verifier = await hashPassword(password, salt);
  const query =
    "INSERT OR IGNORE INTO admins (username,salt,verifier,created_at) SELECT ?,?,?,?" +
    (onlyFirst ? " WHERE NOT EXISTS (SELECT 1 FROM admins)" : "");
  const r = await db
    .prepare(query)
    .bind(username, salt, verifier, timestamp())
    .run();
  if (!r.meta.changes) formError("Yönetici hesabı zaten kayıtlı.", 409);
}
function sameSecret(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
function cookieToken(req) {
  return (
    (req.headers.get("cookie") || "").match(
      /(?:^|;\s*)calradia_session=([a-f0-9]{64})(?:;|$)/,
    )?.[1] || ""
  );
}
async function session(db, req) {
  const token = cookieToken(req);
  return token
    ? await db
        .prepare("SELECT username FROM sessions WHERE token=? AND expires>?")
        .bind(await tokenHash(token), Date.now())
        .first()
    : null;
}
function cookie(req, val, seconds, local) {
  return (
    "calradia_session=" +
    val +
    "; HttpOnly; Path=/; SameSite=Strict; Max-Age=" +
    seconds +
    (local && new URL(req.url).protocol === "http:" ? "" : "; Secure")
  );
}
function delegateCookie(req, val, seconds, local) {
  return (
    "calradia_delegate=" +
    val +
    "; HttpOnly; Path=/; SameSite=Strict; Max-Age=" +
    seconds +
    (local && new URL(req.url).protocol === "http:" ? "" : "; Secure")
  );
}
function delegateToken(req) {
  return (
    (req.headers.get("cookie") || "").match(
      /(?:^|;\s*)calradia_delegate=([a-f0-9]{64})(?:;|$)/,
    )?.[1] || ""
  );
}
async function delegateSession(db, req) {
  const token = delegateToken(req);
  if (!token) return null;
  return await db
    .prepare(
      "SELECT d.* FROM delegate_sessions s JOIN delegates d ON d.id=s.delegate_id WHERE s.token=? AND s.expires>?",
    )
    .bind(await tokenHash(token), Date.now())
    .first();
}
const normalizeSettlementName = (value) =>
  String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("tr")
    .replaceAll("ı", "i")
    .trim();
const allocationNames = (value) =>
  [...new Set(
    String(value || "")
      .split(/[,\n;]/)
      .map(normalizeSettlementName)
      .filter(Boolean),
  )];
function allocationFinance(delegate, world) {
  const cityNames = allocationNames(delegate.cities),
    castleNames = allocationNames(delegate.castles),
    cities = world.settlements.filter(
      (place) =>
        place.type === "town" &&
        cityNames.includes(normalizeSettlementName(place.name)),
    ),
    castles = world.settlements.filter(
      (place) =>
        place.type === "castle" &&
        castleNames.includes(normalizeSettlementName(place.name)),
    ),
    fiefIds = new Set([...cities, ...castles].map((place) => place.id)),
    villages = world.settlements.filter(
      (place) => place.type === "village" && fiefIds.has(place.parentId),
    ),
    cityCount = cityNames.length,
    castleCount = castleNames.length,
    villageCount = villages.length,
    incomeCity = cityCount * 1200,
    incomeCastle = castleCount * 450,
    incomeVillage = Math.round(villageCount * 180 * 0.618),
    income = incomeCity + incomeCastle + incomeVillage,
    wealthFactor = Math.pow(Math.max(0, delegate.money) / 20000, 0.35),
    garrison = Math.round((cityCount * 80 + castleCount * 45) * wealthFactor),
    fieldWages = Math.round(delegate.soldiers * 1.5),
    garrisonWages = Math.round(garrison * 1.1),
    cityMaintenance = cityCount * 180,
    castleMaintenance = castleCount * 90,
    villageMaintenance = villageCount * 25,
    expenses =
      fieldWages +
      garrisonWages +
      cityMaintenance +
      castleMaintenance +
      villageMaintenance;
  return {
    cityCount,
    castleCount,
    villageCount,
    garrison,
    incomeCity,
    incomeCastle,
    incomeVillage,
    income,
    fieldWages,
    garrisonWages,
    cityMaintenance,
    castleMaintenance,
    villageMaintenance,
    expenses,
    net: income - expenses,
  };
}
function delegateView(d, finance = null) {
  return {
    id: d.id,
    name: d.name,
    faction: d.faction,
    clan: d.clan,
    realmId: d.realm_id,
    money: d.money,
    soldiers: d.soldiers,
    troops: JSON.parse(d.troops || "[]"),
    revenue: finance?.income ?? d.revenue,
    expense: finance?.expenses ?? d.expense,
    finance,
    cities: d.cities,
    castles: d.castles,
    training: d.training_monthly_soldiers
      ? {
          monthlySoldiers: d.training_monthly_soldiers,
          monthlyCost: d.training_monthly_cost,
          troopType: d.training_troop_type,
        }
      : null,
  };
}
async function issue(db, req, username, env) {
  const key = randomKey(),
    now = Date.now();
  await db.batch([
    db.prepare("DELETE FROM sessions WHERE expires<=?").bind(now),
    db
      .prepare("INSERT INTO sessions VALUES(?,?,?)")
      .bind(await tokenHash(key), username, now + 8 * 3600 * 1000),
  ]);
  return json({ username }, 200, {
    "set-cookie": cookie(req, key, 28800, env.LOCAL),
  });
}
async function ensureDelegates(db) {
  await db
    .prepare(
      "CREATE TABLE IF NOT EXISTS delegates (id TEXT PRIMARY KEY,name TEXT NOT NULL UNIQUE COLLATE NOCASE,faction TEXT NOT NULL DEFAULT '',clan TEXT NOT NULL DEFAULT '',realm_id TEXT NOT NULL DEFAULT '',salt TEXT NOT NULL,verifier TEXT NOT NULL,money INTEGER NOT NULL DEFAULT 0,soldiers INTEGER NOT NULL DEFAULT 0,troops TEXT NOT NULL DEFAULT '[]',army_version INTEGER NOT NULL DEFAULT 0,army_request_id TEXT NOT NULL DEFAULT '',training_monthly_soldiers INTEGER NOT NULL DEFAULT 0,training_monthly_cost INTEGER NOT NULL DEFAULT 0,training_troop_type TEXT NOT NULL DEFAULT '',training_last_processed_month INTEGER NOT NULL DEFAULT 0,revenue INTEGER NOT NULL DEFAULT 0,expense INTEGER NOT NULL DEFAULT 0,cities TEXT NOT NULL DEFAULT '',castles TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL,updated_at TEXT NOT NULL)",
    )
    .run();
  for (const [column, definition] of [
    ["faction", "TEXT NOT NULL DEFAULT ''"],
    ["clan", "TEXT NOT NULL DEFAULT ''"],
    ["realm_id", "TEXT NOT NULL DEFAULT ''"],
    ["troops", "TEXT NOT NULL DEFAULT '[]'"],
    ["army_version", "INTEGER NOT NULL DEFAULT 0"],
    ["army_request_id", "TEXT NOT NULL DEFAULT ''"],
    ["training_monthly_soldiers", "INTEGER NOT NULL DEFAULT 0"],
    ["training_monthly_cost", "INTEGER NOT NULL DEFAULT 0"],
    ["training_troop_type", "TEXT NOT NULL DEFAULT ''"],
    ["training_last_processed_month", "INTEGER NOT NULL DEFAULT 0"],
    ["castles", "TEXT NOT NULL DEFAULT ''"],
  ]) {
    try {
      await db.prepare(`SELECT ${column} FROM delegates LIMIT 0`).all();
    } catch (e) {
      if (!String(e.message).includes(`no such column: ${column}`)) throw e;
      await db
        .prepare(`ALTER TABLE delegates ADD COLUMN ${column} ${definition}`)
        .run();
    }
  }
  await db
    .prepare(
      "UPDATE delegates SET realm_id=CASE faction WHEN 'Kalradya İmparatorluğu' THEN 'empire' WHEN 'Kuzait' THEN 'khuzait' WHEN 'Aseray' THEN 'aserai' WHEN 'Batanya' THEN 'battania' WHEN 'Vlandiya' THEN 'vlandia' WHEN 'Sturgia' THEN 'sturgia' ELSE realm_id END WHERE realm_id=''",
    )
    .run();
  await db
    .prepare(
      "CREATE TABLE IF NOT EXISTS village_training (village_id TEXT PRIMARY KEY,tier INTEGER NOT NULL DEFAULT 0,last_recruited_month INTEGER NOT NULL)",
    )
    .run();
  await db
    .prepare(
      "CREATE TABLE IF NOT EXISTS recruitment_events (id TEXT PRIMARY KEY,delegate_id TEXT NOT NULL REFERENCES delegates(id),village_id TEXT NOT NULL,village_name TEXT NOT NULL,relation TEXT NOT NULL,tier INTEGER NOT NULL,requested INTEGER NOT NULL,recruited INTEGER NOT NULL,unit_cost INTEGER NOT NULL,total_cost INTEGER NOT NULL,campaign_month INTEGER NOT NULL,actor TEXT NOT NULL,created_at TEXT NOT NULL)",
    )
    .run();
  await db
    .prepare(
      "CREATE INDEX IF NOT EXISTS recruitment_events_delegate ON recruitment_events(delegate_id,created_at)",
    )
    .run();
  await db
    .prepare(
      "CREATE TABLE IF NOT EXISTS finance_transactions (id TEXT PRIMARY KEY,kind TEXT NOT NULL,from_delegate_id TEXT,to_delegate_id TEXT,amount INTEGER NOT NULL,fee INTEGER NOT NULL DEFAULT 0,details TEXT NOT NULL DEFAULT '{}',campaign_month INTEGER,actor TEXT NOT NULL,created_at TEXT NOT NULL)",
    )
    .run();
  await db
    .prepare(
      "CREATE UNIQUE INDEX IF NOT EXISTS finance_payroll_month ON finance_transactions(campaign_month) WHERE kind='payroll'",
    )
    .run();
  await db
    .prepare(
      "CREATE TABLE IF NOT EXISTS finance_ledger (id TEXT PRIMARY KEY,transaction_id TEXT NOT NULL REFERENCES finance_transactions(id),delegate_id TEXT NOT NULL REFERENCES delegates(id),kind TEXT NOT NULL,counterparty_id TEXT,amount INTEGER NOT NULL,fee INTEGER NOT NULL DEFAULT 0,balance_after INTEGER NOT NULL,details TEXT NOT NULL DEFAULT '{}',created_at TEXT NOT NULL)",
    )
    .run();
  await db
    .prepare(
      "CREATE INDEX IF NOT EXISTS finance_ledger_delegate ON finance_ledger(delegate_id,created_at DESC)",
    )
    .run();
  await db
    .prepare(
      "CREATE TABLE IF NOT EXISTS delegate_sessions (token TEXT PRIMARY KEY,delegate_id TEXT NOT NULL REFERENCES delegates(id) ON DELETE CASCADE,expires INTEGER NOT NULL)",
    )
    .run();
  await db
    .prepare(
      "CREATE INDEX IF NOT EXISTS delegate_sessions_expiry ON delegate_sessions(expires)",
    )
    .run();
  const seeded = await db
    .prepare("SELECT COUNT(*) AS n FROM delegates WHERE id LIKE 'pdf-%'")
    .first();
  if (Number(seeded?.n || 0) < DELEGATE_ROSTER.length) {
    const now = timestamp();
    await db.batch(
      DELEGATE_ROSTER.map((d) =>
        db
          .prepare(
            "INSERT OR IGNORE INTO delegates(id,name,faction,clan,realm_id,salt,verifier,money,soldiers,troops,revenue,expense,cities,castles,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
          )
          .bind(
            d.id,
            d.name,
            d.faction,
            d.clan,
            d.realmId,
            randomKey(20),
            randomKey(32),
            d.money,
            d.soldiers,
            JSON.stringify(d.troops),
            0,
            0,
            d.cities,
            d.castles,
            now,
            now,
          ),
      ),
    );
  }
}
function maySetUp(req, env) {
  if (env.LOCAL) {
    const address = String(env.LOCAL_ADDRESS || "").toLowerCase();
    return (
      address === "127.0.0.1" ||
      address === "::1" ||
      address.startsWith("::ffff:127.")
    );
  }
  const address = req.headers.get("oai-authenticated-user-email");
  return (
    !!env.CAMPAIGN_OWNER_EMAIL &&
    address?.toLowerCase() === env.CAMPAIGN_OWNER_EMAIL.toLowerCase()
  );
}
async function payload(req, limit = 1400000) {
  if (
    !req.headers
      .get("content-type")
      ?.toLowerCase()
      .startsWith("application/json")
  )
    formError("JSON isteği bekleniyor.", 415);
  if (Number(req.headers.get("content-length") || 0) > limit)
    formError("Dosya çok büyük.", 413);
  const reader = req.body?.getReader();
  if (!reader) formError("İstek boş.", 400);
  const parts = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) {
      await reader.cancel();
      formError("Dosya çok büyük.", 413);
    }
    parts.push(value);
  }
  let parsed;
  try {
    parsed = JSON.parse(await new Blob(parts).text());
  } catch {
    formError("JSON okunamadı.", 400);
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
    formError("Geçerli bir JSON nesnesi gerekli.", 400);
  return parsed;
}
async function seed(db, a) {
  if (await db.prepare("SELECT rev FROM revisions LIMIT 1").first()) return;
  const statements = [],
    batch = [];
  let length = 0;
  const flush = () => {
    if (!batch.length) return;
    statements.push(
      db
        .prepare(
          "INSERT OR IGNORE INTO geography SELECT json_extract(value,'$.settlementId'),value FROM json_each(?)",
        )
        .bind(JSON.stringify(batch)),
    );
    batch.length = 0;
    length = 0;
  };
  for (const r of a.regions) {
    const size = r.path.length + 1800;
    if (length + size > 75000) flush();
    batch.push(r);
    length += size;
  }
  flush();
  const world = seedWorld(a),
    moment = timestamp(),
    summary = {
      type: "start",
      title: "Kampanya başlatıldı",
      note: "Altı krallık ve birleşik Kalradya İmparatorluğu",
      actor: "Sistem",
      moment,
      changes: [],
      targets: [],
      gameDate: world.date,
    };
  statements.push(
    db
      .prepare("INSERT OR IGNORE INTO revisions VALUES(0,?,?,?,?,?)")
      .bind(
        moment,
        "start",
        JSON.stringify(summary),
        JSON.stringify(world),
        "initial",
      ),
  );
  await db.batch(statements);
}
const eventRow = (r) => ({ ...JSON.parse(r.summary), rev: r.rev });
const principalDb = (e) =>
  typeof e.DB.withSession === "function"
    ? e.DB.withSession("first-primary")
    : e.DB;
const latest = (db) =>
  db.prepare("SELECT * FROM revisions ORDER BY rev DESC LIMIT 1").first();
const range = (v, min, max, def) =>
  Number.isSafeInteger(Number(v)) && v !== null
    ? Math.min(max, Math.max(min, Number(v)))
    : def;
async function seedOnce(env, db, atlas) {
  if (env.seedReady) return;
  await seed(db, atlas);
  env.seedReady = true;
}
function revisionStream(req, env, last) {
  let stopped = false,
    timer = null,
    lastSeen = last,
    ticks = 0,
    controller = null;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    clearTimeout(timer);
    req.signal?.removeEventListener("abort", stop);
    try {
      controller?.close();
    } catch {}
  };
  const stream = new ReadableStream({
    start(c) {
      controller = c;
      req.signal?.addEventListener("abort", stop, { once: true });
      c.enqueue(encode.encode("retry: 1200\n: akış açık\n\n"));
      const poll = async () => {
        if (stopped) return;
        try {
          const row = await principalDb(env)
            .prepare("SELECT MAX(rev) AS rev FROM revisions")
            .first();
          if (stopped) return;
          if (row.rev !== lastSeen) {
            lastSeen = row.rev;
            c.enqueue(
              encode.encode(
                "id: " +
                  row.rev +
                  "\nevent: revision\ndata: " +
                  row.rev +
                  "\n\n",
              ),
            );
          } else if (ticks % 4 === 0)
            c.enqueue(
              encode.encode("event: heartbeat\ndata: " + row.rev + "\n\n"),
            );
          if (++ticks >= 18) {
            c.enqueue(encode.encode("event: cycle\ndata: " + row.rev + "\n\n"));
            stop();
            return;
          }
          timer = setTimeout(poll, 1500);
        } catch {
          stop();
        }
      };
      void poll();
    },
    cancel: stop,
  });
  return new Response(stream, {
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-store, no-transform",
      "x-accel-buffering": "no",
    },
  });
}
export async function api(req, env, atlas) {
  try {
    const u = new URL(req.url),
      path = u.pathname,
      db = principalDb(env);
    if (!db) formError("Kampanya veritabanı bağlı değil.", 503);
    if (req.method !== "GET" && req.method !== "POST")
      formError("Yöntem desteklenmiyor.", 405);
    if (
      req.method === "POST" &&
      (req.headers.get("origin") !== u.origin ||
        req.headers.get("x-campaign-request") !== "1")
    )
      formError("İsteğin kaynağı doğrulanamadı.", 403);
    if (req.method === "GET" && path === "/api/atlas")
      return json(atlas, 200, {
        "cache-control": "public, max-age=0, must-revalidate",
        etag: '"' + ASSET_VERSION + '"',
      });
    await seedOnce(env, db, atlas);
    await ensureDelegates(db);
    if (req.method === "POST" && path === "/api/delegate/login") {
      const p = await payload(req, 3000),
        name = String(p.name || "").trim().slice(0, 60),
        pw = String(p.password || "").slice(0, 200),
        now = Date.now(),
        ip = env.LOCAL
          ? env.LOCAL_ADDRESS || "local"
          : req.headers.get("cf-connecting-ip") || "site";
      const buckets = await Promise.all(
        ["delegate-ip:" + ip, "delegate-name:" + name.toLowerCase()].map(
          tokenHash,
        ),
      );
      const run = (sql, ...args) => db.prepare(sql).bind(...args);
      await run("DELETE FROM attempts WHERE expires<=?", now).run();
      const blocked = await run(
        "SELECT 1 AS hit FROM attempts WHERE bucket IN (?,?) AND failures>=12",
        ...buckets,
      ).first();
      if (blocked)
        formError("Çok fazla deneme. 15 dakika sonra yeniden deneyin.", 429);
      const delegate = await db
        .prepare("SELECT * FROM delegates WHERE name=? COLLATE NOCASE")
        .bind(name)
        .first();
      const hash = await hashPassword(
        pw,
        delegate?.salt || "calradia-unassigned-delegate",
      );
      if (!delegate || !sameSecret(delegate.verifier, hash)) {
        await db.batch(
          buckets.map((b) =>
            run(
              "INSERT INTO attempts VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET failures=failures+1",
              b,
              now + 900000,
            ),
          ),
        );
        formError("Alokasyon adı veya şifre hatalı.", 401);
      }
      await run("DELETE FROM attempts WHERE bucket=?", buckets[1]).run();
      const key = randomKey(),
        issuedAt = Date.now();
      await db.batch([
        db
          .prepare("DELETE FROM delegate_sessions WHERE expires<=?")
          .bind(issuedAt),
        db
          .prepare("INSERT INTO delegate_sessions VALUES(?,?,?)")
          .bind(
            await tokenHash(key),
            delegate.id,
            issuedAt + 12 * 3600 * 1000,
          ),
      ]);
      const current = await latest(db);
      return json(
        delegateView(delegate, allocationFinance(delegate, JSON.parse(current.world)),
        ),
        200,
        {
        "set-cookie": delegateCookie(req, key, 43200, env.LOCAL),
        },
      );
    }
    if (req.method === "GET" && path === "/api/delegate/me") {
      const delegate = await delegateSession(db, req);
      if (!delegate) formError("Alokasyon oturumu gerekli.", 401);
      const current = await latest(db);
      return json(
        delegateView(
          delegate,
          allocationFinance(delegate, JSON.parse(current.world)),
        ),
      );
    }
    if (req.method === "GET" && path === "/api/finance/recipients") {
      const delegate = await delegateSession(db, req);
      if (!delegate) formError("Alokasyon oturumu gerekli.", 401);
      const items = (
        await db
          .prepare(
            "SELECT id,name FROM delegates WHERE id<>? ORDER BY name COLLATE NOCASE",
          )
          .bind(delegate.id)
          .all()
      ).results;
      return json({ items });
    }
    if (req.method === "GET" && path === "/api/finance/ledger") {
      const delegate = await delegateSession(db, req);
      if (delegate) {
        const items = (
          await db
            .prepare(
              "SELECT l.id,l.kind,l.amount,l.fee,l.balance_after AS balanceAfter,l.details,l.created_at AS createdAt,c.name AS counterparty FROM finance_ledger l LEFT JOIN delegates c ON c.id=l.counterparty_id WHERE l.delegate_id=? ORDER BY l.created_at DESC LIMIT 50",
            )
            .bind(delegate.id)
            .all()
        ).results;
        return json({ items: items.map((item) => ({
          ...item,
          details: JSON.parse(item.details || "{}"),
        })) });
      }
    }
    if (req.method === "POST" && path === "/api/finance/transfer") {
      const delegate = await delegateSession(db, req);
      if (!delegate) formError("Alokasyon oturumu gerekli.", 401);
      const p = await payload(req, 5000),
        requestId = String(p.requestId || ""),
        recipientId = String(p.recipientId || ""),
        kind = String(p.kind || ""),
        amount = Number(p.amount),
        note = String(p.note || "").trim().slice(0, 500);
      if (!/^[-a-zA-Z0-9_]{12,90}$/.test(requestId))
        formError("Mali işlem kimliği geçersiz.");
      if (!["transfer", "trade", "tribute", "gift", "subsidy", "mercenary"].includes(kind))
        formError("Mali işlem türü geçersiz.");
      if (!Number.isSafeInteger(amount) || amount < 50 || amount > 1000000000000)
        formError("Aktarım en az 50 dinar olmalı.");
      if (!recipientId || recipientId === delegate.id)
        formError("Farklı bir alokasyon seçin.");
      const recipient = await db
        .prepare("SELECT id,name,money,army_version FROM delegates WHERE id=?")
        .bind(recipientId)
        .first();
      if (!recipient) formError("Alıcı alokasyon bulunamadı.", 404);
      const fee =
          kind === "transfer" || kind === "trade"
            ? Math.min(500, Math.max(10, Math.round(amount * 0.02)))
            : 0,
        debit = amount + fee;
      if (delegate.money < debit)
        formError("Hazine aktarım tutarı ve işlem ücretini karşılamıyor.");
      if (recipient.money + amount > 1000000000000)
        formError("Alıcı hazinesi izin verilen üst sınırı aşar.");
      const replay = await db
        .prepare(
          "SELECT from_delegate_id,to_delegate_id FROM finance_transactions WHERE id=?",
        )
        .bind(requestId)
        .first();
      if (replay) {
        if (
          replay.from_delegate_id === delegate.id &&
          replay.to_delegate_id === recipient.id
        )
          return json({ ok: true, replayed: true });
        formError("Mali işlem kimliği daha önce kullanılmış.", 409);
      }
      const current = await latest(db),
        month = campaignMonth(JSON.parse(current.world).date),
        createdAt = timestamp(),
        details = JSON.stringify({ note }),
        statements = [
          db
            .prepare(
              "INSERT OR IGNORE INTO finance_transactions(id,kind,from_delegate_id,to_delegate_id,amount,fee,details,campaign_month,actor,created_at) SELECT ?,?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM delegates WHERE id=? AND army_version=? AND money>=?) AND EXISTS(SELECT 1 FROM delegates WHERE id=? AND army_version=?)",
            )
            .bind(
              requestId,
              kind,
              delegate.id,
              recipient.id,
              amount,
              fee,
              details,
              month,
              delegate.name,
              createdAt,
              delegate.id,
              delegate.army_version,
              debit,
              recipient.id,
              recipient.army_version,
            ),
          db
            .prepare(
              "UPDATE delegates SET money=money+CASE id WHEN ? THEN ? WHEN ? THEN ? END,army_version=army_version+1,army_request_id=?,updated_at=? WHERE id IN (?,?) AND EXISTS(SELECT 1 FROM finance_transactions WHERE id=?)",
            )
            .bind(
              delegate.id,
              -debit,
              recipient.id,
              amount,
              requestId,
              createdAt,
              delegate.id,
              recipient.id,
              requestId,
            ),
          db
            .prepare(
              "INSERT INTO finance_ledger(id,transaction_id,delegate_id,kind,counterparty_id,amount,fee,balance_after,details,created_at) SELECT ?,?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM finance_transactions WHERE id=?)",
            )
            .bind(
              randomKey(12),
              requestId,
              delegate.id,
              kind,
              recipient.id,
              -debit,
              fee,
              delegate.money - debit,
              details,
              createdAt,
              requestId,
            ),
          db
            .prepare(
              "INSERT INTO finance_ledger(id,transaction_id,delegate_id,kind,counterparty_id,amount,fee,balance_after,details,created_at) SELECT ?,?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM finance_transactions WHERE id=?)",
            )
            .bind(
              randomKey(12),
              requestId,
              recipient.id,
              kind,
              delegate.id,
              amount,
              0,
              recipient.money + amount,
              details,
              createdAt,
              requestId,
            ),
        ],
        results = await db.batch(statements);
      if (!results[0].meta.changes)
        formError("Hesap eşzamanlı değişti; mali işlemi yeniden deneyin.", 409);
      return json({ ok: true, amount, fee, debited: debit });
    }
    if (req.method === "POST" && path === "/api/delegate/logout") {
      const key = delegateToken(req);
      if (key)
        await db
          .prepare("DELETE FROM delegate_sessions WHERE token=?")
          .bind(await tokenHash(key))
          .run();
      return json({ ok: true }, 200, {
        "set-cookie": delegateCookie(req, "", 0, env.LOCAL),
      });
    }
    if (req.method === "GET" && path === "/api/live")
      return revisionStream(
        req,
        env,
        Number(
          req.headers.get("last-event-id") ?? u.searchParams.get("since") ?? -1,
        ),
      );
    if (req.method === "GET" && path === "/api/session") {
      const who = await session(db, req),
        exists = await db.prepare("SELECT 1 AS n FROM admins LIMIT 1").first();
      return json({
        username: who?.username || null,
        canSetup: !exists && !!maySetUp(req, env),
      });
    }
    if (req.method === "POST" && path === "/api/setup") {
      if (!maySetUp(req, env))
        formError("Kurulum yalnızca site sahibine açık.", 403);
      const p = await payload(req, 3000);
      await createAdmin(db, p.username, p.password, true);
      return issue(db, req, p.username, env);
    }
    if (req.method === "POST" && path === "/api/login") {
      const p = await payload(req, 3000),
        username = String(p.username || "").slice(0, 40),
        pw = String(p.password || "").slice(0, 200),
        now = Date.now();
      const ip = env.LOCAL
        ? env.LOCAL_ADDRESS || "local"
        : req.headers.get("cf-connecting-ip") || "site";
      const buckets = await Promise.all(
        ["ip:" + ip, "name:" + username.toLowerCase()].map(tokenHash),
      );
      const run = (sql, ...args) => db.prepare(sql).bind(...args);
      await run("DELETE FROM attempts WHERE expires<=?", now).run();
      const blocked = await run(
        "SELECT 1 AS hit FROM attempts WHERE bucket IN (?,?) AND failures>=12",
        ...buckets,
      ).first();
      if (blocked)
        formError("Çok fazla deneme. 15 dakika sonra yeniden deneyin.", 429);
      const user = await run(
        "SELECT * FROM admins WHERE username=?",
        username,
      ).first();
      const hash = await hashPassword(
        pw,
        user?.salt || "calradia-unassigned-user",
      );
      if (!user || !sameSecret(user.verifier, hash)) {
        await db.batch(
          buckets.map((b) =>
            run(
              "INSERT INTO attempts VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET failures=failures+1",
              b,
              now + 900000,
            ),
          ),
        );
        formError("Kullanıcı adı veya şifre hatalı.", 401);
      }
      await run("DELETE FROM attempts WHERE bucket=?", buckets[1]).run();
      return issue(db, req, user.username, env);
    }
    if (req.method === "POST" && path === "/api/logout") {
      const key = cookieToken(req);
      if (key)
        await db
          .prepare("DELETE FROM sessions WHERE token=?")
          .bind(await tokenHash(key))
          .run();
      return json({ ok: true }, 200, {
        "set-cookie": cookie(req, "", 0, env.LOCAL),
      });
    }
    if (req.method === "GET" && path === "/api/state") {
      const rev = u.searchParams.get("rev");
      if (rev != null && !/^\d{1,12}$/.test(rev))
        formError("Kayıt numarası geçersiz.");
      const row =
        rev == null
          ? await latest(db)
          : await db
              .prepare("SELECT * FROM revisions WHERE rev=?")
              .bind(Number(rev))
              .first();
      if (!row) formError("Siyasi kayıt bulunamadı.", 404);
      const recent = await db
        .prepare(
          "SELECT rev,summary FROM revisions WHERE rev<=? ORDER BY rev DESC LIMIT 14",
        )
        .bind(row.rev)
        .all();
      const captures = await db
        .prepare(
          "SELECT rev,summary FROM revisions WHERE rev<=? AND kind='conquest' ORDER BY rev DESC LIMIT 12",
        )
        .bind(row.rev)
        .all();
      return json({
        rev: row.rev,
        world: JSON.parse(row.world),
        history: recent.results.map(eventRow),
        captures: captures.results.map(eventRow),
      });
    }
    if (req.method === "GET" && path === "/api/head") {
      const r = await db
        .prepare("SELECT MAX(rev) AS rev FROM revisions")
        .first();
      return json(r);
    }
    if (req.method === "GET" && path === "/api/history") {
      const before = range(
          u.searchParams.get("before"),
          0,
          Number.MAX_SAFE_INTEGER,
          Number.MAX_SAFE_INTEGER,
        ),
        limit = range(u.searchParams.get("limit"), 1, 100, 50),
        sid = u.searchParams.get("sid");
      let sql = "SELECT rev,summary FROM revisions WHERE rev<?";
      const args = [before];
      if (sid) {
        sql +=
          " AND (json_extract(summary,'$.sid')=? OR EXISTS (SELECT 1 FROM json_each(summary,'$.changes') c WHERE json_extract(c.value,'$.id')=?))";
        args.push(sid, sid);
      }
      const rows = (
        await db
          .prepare(sql + " ORDER BY rev DESC LIMIT ?")
          .bind(...args, limit + 1)
          .all()
      ).results;
      return json({
        events: rows.slice(0, limit).map(eventRow),
        more: rows.length > limit,
      });
    }
    if (req.method === "GET" && path === "/api/checkpoints") {
      const saved = (
        await db
          .prepare(
            "SELECT rev,summary FROM revisions WHERE kind='snapshot' ORDER BY rev DESC",
          )
          .all()
      ).results.map(eventRow);
      const days = (
        await db
          .prepare("SELECT day,rev FROM archive_days ORDER BY day DESC")
          .all()
      ).results;
      return json({ saved, days });
    }
    const user = await session(db, req);
    if (!user) formError("Kriz ekibi oturumu gerekli.", 401);
    if (req.method === "GET" && path === "/api/finance/summary") {
      const current = await latest(db),
        world = JSON.parse(current.world),
        month = campaignMonth(world.date),
        rows = (
          await db
            .prepare("SELECT * FROM delegates ORDER BY name COLLATE NOCASE")
            .all()
        ).results,
        payroll = await db
          .prepare(
            "SELECT id,created_at AS createdAt FROM finance_transactions WHERE kind='payroll' AND campaign_month=?",
          )
          .bind(month)
          .first(),
        items = rows.map((delegate) => ({
          id: delegate.id,
          name: delegate.name,
          money: delegate.money,
          soldiers: delegate.soldiers,
          finance: allocationFinance(delegate, world),
        }));
      return json({
        campaignDate: world.date,
        campaignMonth: month,
        payrollProcessed: !!payroll,
        payrollAt: payroll?.createdAt || null,
        totals: items.reduce(
          (totals, item) => ({
            income: totals.income + item.finance.income,
            expenses: totals.expenses + item.finance.expenses,
            net: totals.net + item.finance.net,
          }),
          { income: 0, expenses: 0, net: 0 },
        ),
        items,
      });
    }
    if (req.method === "GET" && path === "/api/finance/ledger") {
      const items = (
        await db
          .prepare(
            "SELECT l.id,l.kind,l.amount,l.fee,l.balance_after AS balanceAfter,l.details,l.created_at AS createdAt,d.name AS delegate,c.name AS counterparty FROM finance_ledger l JOIN delegates d ON d.id=l.delegate_id LEFT JOIN delegates c ON c.id=l.counterparty_id ORDER BY l.created_at DESC LIMIT 100",
          )
          .all()
      ).results;
      return json({
        items: items.map((item) => ({
          ...item,
          details: JSON.parse(item.details || "{}"),
        })),
      });
    }
    if (req.method === "POST" && path === "/api/finance/payroll") {
      const p = await payload(req, 3000),
        requestId = String(p.requestId || "");
      if (!/^[-a-zA-Z0-9_]{12,90}$/.test(requestId))
        formError("Maaş işlemi kimliği geçersiz.");
      const current = await latest(db),
        world = JSON.parse(current.world),
        month = campaignMonth(world.date),
        previous = await db
          .prepare(
            "SELECT id FROM finance_transactions WHERE kind='payroll' AND campaign_month=?",
          )
          .bind(month)
          .first();
      if (previous)
        formError("Bu kampanya ayı için gelir ve giderler zaten işlendi.", 409);
      const delegates = (
          await db.prepare("SELECT * FROM delegates ORDER BY name COLLATE NOCASE").all()
        ).results,
        createdAt = timestamp(),
        items = delegates.map((delegate) => {
          const finance = allocationFinance(delegate, world),
            balance = delegate.money + finance.net;
          if (!Number.isSafeInteger(balance) || balance < -1000000000000)
            formError(`${delegate.name} hazinesi izin verilen sınırı aşar.`);
          return {
            delegate,
            finance,
            balance,
            net: finance.net,
            ledgerId: randomKey(12),
          };
        }),
        details = JSON.stringify({ delegates: items.length }),
        statements = [
          db
            .prepare(
              "INSERT OR IGNORE INTO finance_transactions(id,kind,from_delegate_id,to_delegate_id,amount,fee,details,campaign_month,actor,created_at) VALUES(?,'payroll',NULL,NULL,0,0,?,?,?,?)",
            )
            .bind(requestId, details, month, user.username, createdAt),
          db
            .prepare(
              "UPDATE delegates SET money=money+CAST(json_extract(pay.value,'$.net') AS INTEGER),army_version=army_version+1,army_request_id=?,updated_at=? FROM json_each(?) AS pay WHERE delegates.id=json_extract(pay.value,'$.id') AND EXISTS(SELECT 1 FROM finance_transactions WHERE id=? AND kind='payroll')",
            )
            .bind(
              requestId,
              createdAt,
              JSON.stringify(
                items.map(({ delegate, net }) => ({
                  id: delegate.id,
                  net,
                })),
              ),
              requestId,
            ),
          db
            .prepare(
              "INSERT INTO finance_ledger(id,transaction_id,delegate_id,kind,counterparty_id,amount,fee,balance_after,details,created_at) SELECT json_extract(entry.value,'$.ledgerId'),?,json_extract(entry.value,'$.delegateId'),'payroll',NULL,json_extract(entry.value,'$.net'),0,json_extract(entry.value,'$.balanceAfter'),json_extract(entry.value,'$.details'),? FROM json_each(?) AS entry WHERE EXISTS(SELECT 1 FROM finance_transactions WHERE id=? AND kind='payroll')",
            )
            .bind(
              requestId,
              createdAt,
              JSON.stringify(
                items.map(({ delegate, finance, balance, net, ledgerId }) => ({
                  ledgerId,
                  delegateId: delegate.id,
                  balanceAfter: balance,
                  net,
                  details: JSON.stringify(finance),
                })),
              ),
              requestId,
            ),
        ],
        results = await db.batch(statements);
      if (!results[0].meta.changes)
        formError("Bu kampanya ayının mali işlemi eşzamanlı olarak kaydedildi.", 409);
      return json({
        ok: true,
        campaignDate: world.date,
        income: items.reduce((sum, item) => sum + item.finance.income, 0),
        expenses: items.reduce((sum, item) => sum + item.finance.expenses, 0),
        net: items.reduce((sum, item) => sum + item.net, 0),
        allocations: items.length,
      });
    }
    if (req.method === "GET" && path === "/api/backups")
      return json({ items: await backupListing(env.BUCKET) });
    if (req.method === "POST" && path === "/api/backup") {
      const p = await payload(req, 3000),
        row = await latest(db);
      const key = await saveBackup(env.BUCKET, row, p.name);
      return json({ key, rev: row.rev }, 201);
    }
    if (req.method === "POST" && path === "/api/admins") {
      const p = await payload(req, 3000);
      await createAdmin(db, p.username, p.password);
      return json({ ok: true }, 201);
    }
    if (req.method === "GET" && path === "/api/admins") {
      const rows = (
        await db
          .prepare(
            "SELECT username,created_at FROM admins ORDER BY username COLLATE NOCASE",
          )
          .all()
      ).results;
      return json({ items: rows });
    }
    if (req.method === "POST" && path === "/api/admins/delete") {
      const p = await payload(req, 3000),
        username = String(p.username || "").trim();
      if (!/^[A-Za-z0-9_.-]{3,40}$/.test(username))
        formError("Silinecek yönetici adı geçersiz.");
      if (username.toLowerCase() === user.username.toLowerCase())
        formError("Aktif oturumdaki yönetici hesabı silinemez.");
      const result = await db.batch([
        db
          .prepare(
            "DELETE FROM sessions WHERE username=? AND (SELECT COUNT(*) FROM admins)>1",
          )
          .bind(username),
        db
          .prepare(
            "DELETE FROM admins WHERE username=? AND (SELECT COUNT(*) FROM admins)>1",
          )
          .bind(username),
      ]);
      if (!result[1].meta.changes)
        formError(
          "Yönetici bulunamadı veya son yönetici hesabı silinemez.",
          409,
        );
      return json({ ok: true });
    }
    if (req.method === "GET" && path === "/api/delegates") {
      const current = await latest(db),
        world = JSON.parse(current.world);
      const rows = (
        await db
          .prepare(
            "SELECT * FROM delegates ORDER BY faction COLLATE NOCASE,name COLLATE NOCASE",
          )
          .all()
      ).results.map((delegate) =>
        delegateView(delegate, allocationFinance(delegate, world)),
      );
      return json({ items: rows });
    }
    if (req.method === "POST" && path === "/api/delegates") {
      const p = await payload(req, 3000),
        action = String(p.action || ""),
        name = String(p.name || "").trim(),
        id = String(p.id || "");
      const integer = (v, label) => {
        const n = Number(v);
        if (!Number.isSafeInteger(n) || n < 0 || n > 1000000000000)
          formError(`${label} 0 ile 1.000.000.000.000 arasında bir tam sayı olmalı.`);
        return n;
      };
      const balance = (v) => {
        const n = Number(v);
        if (!Number.isSafeInteger(n) || n < -1000000000000 || n > 1000000000000)
          formError("Klan hazinesi -1.000.000.000.000 ile 1.000.000.000.000 arasında bir tam sayı olmalı.");
        return n;
      };
      const troopsFor = (value, soldiers) => {
        if (typeof value !== "string" || !value.trim()) return [];
        const troops = value
          .split(/\r?\n/)
          .map((line) => line.trim())
          .filter(Boolean)
          .map((line) => {
            const match = line.match(/^(\d{1,8})\s+(.{1,100})$/);
            if (!match) formError("Birlikleri 'sayı birlik adı' biçiminde girin.");
            return { count: Number(match[1]), type: match[2].trim() };
          });
        if (
          troops.some((t) => !Number.isSafeInteger(t.count) || t.count <= 0) ||
          troops.reduce((sum, t) => sum + t.count, 0) !== soldiers
        )
          formError("Birlik türlerinin toplamı asker miktarına eşit olmalı.");
        return troops;
      };
      if (["create", "edit"].includes(action)) {
        if (!/^[\p{L}\p{N} .'-]{2,90}$/u.test(name))
          formError("Alokasyon adı 2–90 harf, rakam, boşluk veya tire olmalı.");
      }
      let realmId = "";
      if (["create", "edit"].includes(action)) {
        realmId = String(p.realmId || "");
        const campaign = await latest(db);
        if (
          !JSON.parse(campaign.world).kingdoms.some((kingdom) => kingdom.id === realmId)
        )
          formError("Alokasyon için geçerli bir krallık seçin.");
      }
      const now = timestamp();
      if (action === "create") {
        const password =
          typeof p.password === "string" && p.password.length
            ? p.password
            : randomKey(12);
        if (password.length < 8 || password.length > 200)
          formError("Delege şifresi 8–200 karakter olmalı.");
        const salt = randomKey(20),
          verifier = await hashPassword(password, salt),
          delegateId = "dlg_" + randomKey(12),
          soldiers = integer(p.soldiers ?? 0, "Asker miktarı"),
          troops = troopsFor(String(p.troops || ""), soldiers);
        const r = await db
          .prepare(
            "INSERT OR IGNORE INTO delegates(id,name,faction,clan,realm_id,salt,verifier,money,soldiers,troops,revenue,expense,cities,castles,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
          )
          .bind(
            delegateId,
            name,
            String(p.faction || "").trim().slice(0, 80),
            String(p.clan || "").trim().slice(0, 80),
            realmId,
            salt,
            verifier,
            balance(p.money ?? 0),
            soldiers,
            JSON.stringify(troops),
            integer(p.revenue ?? 0, "Şehir geliri"),
            integer(p.expense ?? 0, "Şehir gideri"),
            String(p.cities || "").slice(0, 1000),
            String(p.castles || "").slice(0, 1000),
            now,
            now,
          )
          .run();
        if (!r.meta.changes)
          formError("Bu alokasyon adı zaten kayıtlı.", 409);
        return json({ ok: true, id: delegateId, password }, 201);
      }
      if (action === "edit") {
        if (!id) formError("Alokasyon seçilmedi.");
        const soldiers = integer(p.soldiers ?? 0, "Asker miktarı"),
          troops = troopsFor(String(p.troops || ""), soldiers),
          duplicate = await db
            .prepare(
              "SELECT 1 AS n FROM delegates WHERE name=? COLLATE NOCASE AND id<>?",
            )
            .bind(name, id)
            .first();
        if (duplicate) formError("Bu alokasyon adı zaten kayıtlı.", 409);
        const r = await db
          .prepare(
            "UPDATE delegates SET name=?,faction=?,clan=?,realm_id=?,money=?,soldiers=?,troops=?,revenue=?,expense=?,cities=?,castles=?,army_version=army_version+1,army_request_id='',updated_at=? WHERE id=?",
          )
          .bind(
            name,
            String(p.faction || "").trim().slice(0, 80),
            String(p.clan || "").trim().slice(0, 80),
            realmId,
            balance(p.money ?? 0),
            soldiers,
            JSON.stringify(troops),
            integer(p.revenue ?? 0, "Şehir geliri"),
            integer(p.expense ?? 0, "Şehir gideri"),
            String(p.cities || "").slice(0, 1000),
            String(p.castles || "").slice(0, 1000),
            now,
            id,
          )
          .run();
        if (!r.meta.changes) formError("Alokasyon bulunamadı.", 404);
        return json({ ok: true });
      }
      if (action === "reset") {
        if (!id) formError("Alokasyon seçilmedi.");
        const password =
          typeof p.password === "string" && p.password.length
            ? p.password
            : randomKey(12);
        if (password.length < 8 || password.length > 200)
          formError("Delege şifresi 8–200 karakter olmalı.");
        const salt = randomKey(20),
          verifier = await hashPassword(password, salt),
          r = await db
            .prepare(
              "UPDATE delegates SET salt=?,verifier=?,updated_at=? WHERE id=?",
            )
            .bind(salt, verifier, now, id)
            .run();
        if (!r.meta.changes) formError("Alokasyon bulunamadı.", 404);
        await db
          .prepare("DELETE FROM delegate_sessions WHERE delegate_id=?")
          .bind(id)
          .run();
        return json({ ok: true, password });
      }
      formError("Geçersiz alokasyon işlemi.");
    }
    if (req.method === "POST" && path === "/api/training") {
      const p = await payload(req, 3000),
        delegateId = String(p.delegateId || ""),
        monthlySoldiers = Number(p.monthlySoldiers),
        monthlyCost = Number(p.monthlyCost),
        troopType = String(p.troopType || "").trim();
      if (
        !Number.isSafeInteger(monthlySoldiers) ||
        monthlySoldiers < 0 ||
        monthlySoldiers > 1000000000
      )
        formError("Aylık asker miktarı 0–1.000.000.000 arasında olmalı.");
      if (
        !Number.isSafeInteger(monthlyCost) ||
        monthlyCost < 0 ||
        monthlyCost > 1000000000000
      )
        formError("Aylık eğitim gideri geçerli bir tam sayı olmalı.");
      if (monthlySoldiers > 0 && !/^[\p{L}\p{N} .,'-]{2,100}$/u.test(troopType))
        formError("Eğitim birliği adı 2–100 karakter olmalı.");
      const current = await latest(db),
        month = campaignMonth(JSON.parse(current.world).date),
        delegate = await db
          .prepare("SELECT army_version FROM delegates WHERE id=?")
          .bind(delegateId)
          .first();
      if (!delegate) formError("Alokasyon bulunamadı.", 404);
      const enabled = monthlySoldiers > 0;
      const result = await db
        .prepare(
          "UPDATE delegates SET training_monthly_soldiers=?,training_monthly_cost=?,training_troop_type=?,training_last_processed_month=?,army_version=army_version+1,army_request_id='',updated_at=? WHERE id=? AND army_version=?",
        )
        .bind(
          enabled ? monthlySoldiers : 0,
          enabled ? monthlyCost : 0,
          enabled ? troopType : "",
          month,
          timestamp(),
          delegateId,
          delegate.army_version,
        )
        .run();
      if (!result.meta.changes)
        formError("Alokasyon eşzamanlı güncellendi; işlemi yeniden deneyin.", 409);
      return json({ ok: true, enabled });
    }
    if (req.method === "GET" && path === "/api/recruitment") {
      const delegateId = u.searchParams.get("delegateId") || "",
        delegate = await db
          .prepare(
            "SELECT id,name,realm_id,money,soldiers FROM delegates WHERE id=?",
          )
          .bind(delegateId)
          .first();
      if (!delegate) formError("Alokasyon bulunamadı.", 404);
      const current = await latest(db),
        world = JSON.parse(current.world),
        month = campaignMonth(world.date);
      if (!world.kingdoms.some((kingdom) => kingdom.id === delegate.realm_id))
        formError("Bu alokasyona geçerli bir krallık atayın.");
      await ensureVillageTraining(db, world, month);
      const villages = world.settlements.filter(
        (place) => place.type === "village",
      );
      const [trainingRows, recentRows] = await Promise.all([
        db.prepare(
          "SELECT village_id,tier,last_recruited_month FROM village_training",
        ).all(),
        db
          .prepare(
            "SELECT village_name,relation,tier,requested,recruited,total_cost,campaign_month,actor,created_at FROM recruitment_events WHERE delegate_id=? ORDER BY created_at DESC LIMIT 20",
          )
          .bind(delegate.id)
          .all(),
      ]);
      const training = Object.fromEntries(
          trainingRows.results.map((row) => [row.village_id, row]),
        ),
        byId = pointsById(world);
      const items = villages
        .filter((village) => !village.disabled)
        .map((village) => {
          const currentOwner = ownerOf(village, byId),
            relation =
              currentOwner === "independent" ||
              !world.kingdoms.some((kingdom) => kingdom.id === currentOwner)
                ? "independent"
                : currentOwner === delegate.realm_id
                  ? "friendly"
                  : "enemy",
            cap =
              relation === "friendly" ? 20 : relation === "independent" ? 12 : 7,
            state = training[village.id],
            idleMonths = Math.max(0, month - state.last_recruited_month),
            tier = Math.min(4, state.tier + idleMonths);
          return {
            id: village.id,
            name: village.name,
            owner: currentOwner,
            relation,
            cap,
            tier,
            tierName: recruitmentTiers[tier].name,
            unitCost: recruitmentTiers[tier].cost,
          };
        });
      return json({
        delegate: {
          id: delegate.id,
          name: delegate.name,
          money: delegate.money,
          soldiers: delegate.soldiers,
        },
        revision: current.rev,
        campaignDate: world.date,
        items,
        recent: recentRows.results,
      });
    }
    if (req.method === "POST" && path === "/api/recruitment") {
      const p = await payload(req),
        delegateId = String(p.delegateId || ""),
        villageIds = p.villageIds;
      if (
        !Array.isArray(villageIds) ||
        villageIds.length < 1 ||
        villageIds.length > 40 ||
        villageIds.some((id) => typeof id !== "string") ||
        new Set(villageIds).size !== villageIds.length
      )
        formError("1–40 farklı köy seçin.");
      const current = await latest(db);
      if (p.rev !== current.rev)
        formError("Harita güncellendi. Köy listesini yenileyip tekrar deneyin.", 409);
      const world = JSON.parse(current.world),
        month = campaignMonth(world.date),
        delegate = await db
          .prepare(
            "SELECT id,name,realm_id,money,soldiers,troops,army_version FROM delegates WHERE id=?",
          )
          .bind(delegateId)
          .first();
      if (!delegate) formError("Alokasyon bulunamadı.", 404);
      if (!world.kingdoms.some((kingdom) => kingdom.id === delegate.realm_id))
        formError("Bu alokasyona geçerli bir krallık atayın.");
      const byId = pointsById(world),
        selected = villageIds.map((id) => {
          const village = byId[id];
          if (!village || village.type !== "village" || village.disabled)
            formError("Seçilen köy bulunamadı veya etkin değil.");
          const currentOwner = ownerOf(village, byId),
            relation =
              currentOwner === "independent" ||
              !world.kingdoms.some((kingdom) => kingdom.id === currentOwner)
                ? "independent"
                : currentOwner === delegate.realm_id
                  ? "friendly"
                  : "enemy",
            cap =
              relation === "friendly" ? 20 : relation === "independent" ? 12 : 7;
          return { village, currentOwner, relation, cap };
        });
      await ensureVillageTraining(db, world, month);
      const trainingRows = (
          await db
            .prepare(
              "SELECT village_id,tier,last_recruited_month FROM village_training",
            )
            .all()
        ).results,
        training = Object.fromEntries(
          trainingRows.map((row) => [row.village_id, row]),
        );
      const rolled = selected.map(({ village, currentOwner, relation, cap }) => {
        const state = training[village.id],
          idleMonths = Math.max(0, month - state.last_recruited_month),
          tier = Math.min(4, state.tier + idleMonths);
        return {
          village,
          relation,
          tier,
          requested: randomInteger(1, cap),
          unitCost: recruitmentTiers[tier].cost,
          unitType:
            recruitmentTiers[tier].name +
            " · " +
            (world.kingdoms.find((kingdom) => kingdom.id === currentOwner)
              ?.name || "Bağımsız"),
        };
      });
      let remaining = Number(delegate.money),
        totalCost = 0,
        recruitedTotal = 0;
      for (const result of rolled) {
        result.recruited = Math.min(
          result.requested,
          Math.floor(remaining / result.unitCost),
        );
        result.totalCost = result.recruited * result.unitCost;
        remaining -= result.totalCost;
        totalCost += result.totalCost;
        recruitedTotal += result.recruited;
      }
      const troops = JSON.parse(delegate.troops || "[]");
      if (delegate.soldiers + recruitedTotal > 1000000000000)
        formError("Asker miktarı üst sınırını aşan alım yapılamaz.");
      for (const result of rolled) {
        if (!result.recruited) continue;
        const existing = troops.find((troop) => troop.type === result.unitType);
        if (existing) existing.count += result.recruited;
        else troops.push({ count: result.recruited, type: result.unitType });
      }
      const now = timestamp(),
        requestId = randomKey(16),
        nextVersion = delegate.army_version + 1,
        statements = [
          db
            .prepare(
              "UPDATE delegates SET money=?,soldiers=?,troops=?,updated_at=?,army_version=?,army_request_id=? WHERE id=? AND army_version=?",
            )
            .bind(
              remaining,
              delegate.soldiers + recruitedTotal,
              JSON.stringify(troops),
              now,
              nextVersion,
              requestId,
              delegate.id,
              delegate.army_version,
            ),
        ];
      for (const result of rolled) {
        if (result.recruited) {
          statements.push(
            db
              .prepare(
                "UPDATE village_training SET tier=0,last_recruited_month=? WHERE village_id=? AND EXISTS(SELECT 1 FROM delegates WHERE id=? AND army_request_id=?)",
              )
              .bind(month, result.village.id, delegate.id, requestId),
          );
        }
        statements.push(
          db
            .prepare(
              "INSERT INTO recruitment_events(id,delegate_id,village_id,village_name,relation,tier,requested,recruited,unit_cost,total_cost,campaign_month,actor,created_at) SELECT ?,?,?,?,?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM delegates WHERE id=? AND army_request_id=?)",
            )
            .bind(
              randomKey(12),
              delegate.id,
              result.village.id,
              result.village.name,
              result.relation,
              result.tier,
              result.requested,
              result.recruited,
              result.unitCost,
              result.totalCost,
              month,
              user.username,
              now,
              delegate.id,
              requestId,
            ),
        );
      }
      const writeResults = await db.batch(statements);
      if (!writeResults[0].meta.changes)
        formError("Alokasyon ordusu eşzamanlı güncellendi; işlemi yeniden deneyin.", 409);
      return json({
        delegateId: delegate.id,
        money: remaining,
        soldiers: delegate.soldiers + recruitedTotal,
        totalCost,
        recruited: recruitedTotal,
        campaignDate: world.date,
        items: rolled.map((result) => ({
          village: result.village.name,
          relation: result.relation,
          tier: result.tier,
          tierName: recruitmentTiers[result.tier].name,
          requested: result.requested,
          recruited: result.recruited,
          unitType: result.unitType,
          unitCost: result.unitCost,
          totalCost: result.totalCost,
        })),
      });
    }
    if (req.method === "GET" && path === "/api/export") {
      const r = await latest(db);
      return json(
        {
          format: "calradia-scenario/1",
          atlas: ASSET_VERSION,
          revision: r.rev,
          time: r.moment,
          world: JSON.parse(r.world),
        },
        200,
        {
          "content-disposition": 'attachment; filename="Calradia-Senaryo.json"',
        },
      );
    }
    if (req.method === "POST" && path === "/api/action") {
      const c = await payload(req);
      if (
        !c ||
        !Number.isSafeInteger(c.rev) ||
        !/^[-a-zA-Z0-9_]{12,90}$/.test(c.requestId || "")
      )
        formError("Sürüm ve işlem kimliği gerekli.", 400);
      const duplicate = await db
        .prepare("SELECT rev FROM revisions WHERE request_id=?")
        .bind(c.requestId)
        .first();
      if (duplicate) return json({ rev: duplicate.rev, replayed: true });
      const r = await latest(db);
      if (c.rev !== r.rev)
        formError(
          "Harita başka bir yönetici tarafından güncellendi. Son durumu kontrol edip işlemi yeniden onaylayın.",
          409,
        );
      const opts = { actor: user.username, moment: timestamp() };
      if (c.type === "backup_restore") {
        const b = await readBackup(env.BUCKET, c.payload?.key, atlas);
        opts.restore = b.world;
        opts.backupName = b.name;
      }
      if (c.type === "undo" || c.type === "restore") {
        const idx = c.type === "undo" ? r.rev - 1 : c.payload?.rev;
        if (!Number.isSafeInteger(idx) || idx < 0 || idx >= r.rev)
          formError("Geri yüklenecek önceki bir kayıt seçin.");
        const back = await db
          .prepare("SELECT world FROM revisions WHERE rev=?")
          .bind(idx)
          .first();
        if (!back) formError("Kayıt bulunamadı.", 404);
        opts.restore = JSON.parse(back.world);
        opts.restoreRev = idx;
      }
      const { world, event } = transition(JSON.parse(r.world), c, atlas, opts);
      const serialized = JSON.stringify(world);
      if (encode.encode(serialized).length > 1450000)
        formError("Kampanya kayıt boyutu aşıldı.", 413);
      if (env.BUCKET) await saveBackup(env.BUCKET, r, "", true);
      const statements = [
        db
        .prepare(
          "INSERT OR IGNORE INTO revisions(rev,moment,kind,summary,world,request_id) SELECT ?,?,?,?,?,? WHERE (SELECT MAX(rev) FROM revisions)=?",
        )
        .bind(
          r.rev + 1,
          opts.moment,
          c.type,
          JSON.stringify(event),
          serialized,
          c.requestId,
          r.rev,
        ),
      ];
      const trainingResults = [];
      if (c.type === "campaign") {
        const fromMonth = campaignMonth(JSON.parse(r.world).date),
          toMonth = campaignMonth(world.date);
        if (toMonth > fromMonth) {
          const directives = (
            await db
              .prepare(
                "SELECT id,name,money,soldiers,troops,army_version,training_monthly_soldiers,training_monthly_cost,training_troop_type,training_last_processed_month FROM delegates WHERE training_monthly_soldiers>0 AND training_last_processed_month<?",
              )
              .bind(toMonth)
              .all()
          ).results;
          for (const directive of directives) {
            const months = toMonth - directive.training_last_processed_month,
              costPerMonth = directive.training_monthly_cost,
              paidMonths = costPerMonth
                ? Math.min(months, Math.floor(directive.money / costPerMonth))
                : months,
              trained = directive.training_monthly_soldiers * paidMonths,
              cost = costPerMonth * paidMonths,
              nextSoldiers = directive.soldiers + trained;
            if (
              !Number.isSafeInteger(nextSoldiers) ||
              nextSoldiers > 1000000000000
            )
              formError(
                `${directive.name} için aylık talimat asker miktarı üst sınırını aşar.`,
              );
            const troops = JSON.parse(directive.troops || "[]");
            if (trained) {
              const existing = troops.find(
                (troop) => troop.type === directive.training_troop_type,
              );
              if (existing) existing.count += trained;
              else
                troops.push({
                  count: trained,
                  type: directive.training_troop_type,
                });
            }
            statements.push(
              db
                .prepare(
                  "UPDATE delegates SET money=?,soldiers=?,troops=?,army_version=army_version+1,army_request_id=?,training_last_processed_month=?,updated_at=? WHERE id=? AND army_version=? AND training_monthly_soldiers=? AND training_monthly_cost=? AND training_troop_type=? AND training_last_processed_month=? AND EXISTS(SELECT 1 FROM revisions WHERE rev=? AND request_id=?)",
                )
                .bind(
                  directive.money - cost,
                  nextSoldiers,
                  JSON.stringify(troops),
                  c.requestId,
                  toMonth,
                  opts.moment,
                  directive.id,
                  directive.army_version,
                  directive.training_monthly_soldiers,
                  directive.training_monthly_cost,
                  directive.training_troop_type,
                  directive.training_last_processed_month,
                  r.rev + 1,
                  c.requestId,
                ),
            );
            trainingResults.push({
              delegate: directive.name,
              months,
              trained,
              paid: cost,
              skippedMonths: months - paidMonths,
            });
          }
        }
      }
      const results = await db.batch(statements);
      if (!results[0].meta.changes) {
        const found = await db
          .prepare("SELECT rev FROM revisions WHERE request_id=?")
          .bind(c.requestId)
          .first();
        if (found) return json({ rev: found.rev, replayed: true });
        formError(
          "Eş zamanlı bir işlem önce kaydedildi. Güncel haritayı kontrol edin.",
          409,
        );
      }
      return json(
        {
          rev: r.rev + 1,
          event: { ...event, rev: r.rev + 1 },
          trainingResults,
        },
        201,
      );
    }
    formError("İşlem bulunamadı.", 404);
  } catch (e) {
    if (!e.status)
      console.error("campaign_api_error", String(e.message).slice(0, 220));
    return json(
      {
        error: e.status
          ? e.message
          : "Kampanya verisi şu anda okunamadı. Bağlantıyı yeniden deneyin.",
      },
      e.status || 500,
    );
  }
}
