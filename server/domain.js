import {
  REALMS,
  STATUS,
  TYPES,
  ACTIVE,
  ASSET_VERSION,
  shapeByFief,
  pointsById,
  ownerOf,
  seedWorld,
  formError,
  textValue,
  getRealm,
  getPlace,
  timestamp,
  titleOf,
} from "./constants.js";
import { containsPoint, splitFief, splitBorders } from "./fief-geometry.mjs";

const normalize = (value) => value.normalize("NFC").toLocaleLowerCase("tr");
const uniqueName = (rows, value, id) =>
  !rows.some((r) => r.id !== id && normalize(r.name) === normalize(value));
const isId = (v) =>
  typeof v === "string" &&
  /^[a-zA-Z][a-zA-Z0-9_-]{0,70}$/.test(v) &&
  !Object.hasOwn(Object.prototype, v);
const colorOkay = (v) => typeof v === "string" && /^#[a-fA-F0-9]{6}$/.test(v);
const isCoord = (n, maximum) => Number.isFinite(n) && n >= 0 && n <= maximum;
function fields(input, realms, id) {
  const name = textValue(input.name, 2, 60, "Krallık adı"),
    abbr = textValue(input.abbr, 1, 8, "Kısaltma");
  if (!uniqueName(realms, name, id)) formError("Bu krallık adı kullanımda.");
  if (!colorOkay(input.color)) formError("Altı haneli HEX renk kodu girin.");
  const emblem = input.emblem || "brand";
  if (!["brand", ...REALMS.map((k) => k.id)].includes(emblem))
    formError("Arma geçersiz.");
  return {
    name,
    abbr,
    color: input.color.toLowerCase(),
    description: textValue(input.description || "", 0, 500, "Açıklama"),
    emblem,
  };
}
function uniqueId(prefix) {
  return prefix + "_" + crypto.randomUUID().replaceAll("-", "").slice(0, 16);
}
function areaFor(w, a, id) {
  return w.shapes[id] || a.regions.find((r) => r.settlementId === id);
}
function atLand(w, a, x, y) {
  return (
    a.regions.some((r) => containsPoint(r.path, x, y)) ||
    (a.neutralPath && containsPoint(a.neutralPath, x, y))
  );
}
function checkXY(atlas, x, y) {
  if (!isCoord(x, atlas.viewBox[2]) || !isCoord(y, atlas.viewBox[3]))
    formError("Koordinatlar harita sınırları dışında.");
}
function note(input) {
  return textValue(input.note || "", 0, 500, "Olay notu");
}
function cleanShape(g) {
  return {
    path: g.path,
    area: g.area,
    source: "Kriz ekibinin senaryo bölgesi",
    accuracy: "Senaryo sınırı",
  };
}
function safeSplit(...args) {
  try {
    return splitFief(...args);
  } catch (e) {
    formError(e.message);
  }
}
function divide(w, a, host, s, at) {
  const orig = areaFor(w, a, host.id);
  if (!orig || !containsPoint(orig.path, at.x, at.y))
    formError("Yeni merkez seçtiğiniz ana bölgenin karasında olmalı.");
  const villages = w.settlements.filter(
    (v) => v.parentId === host.id && containsPoint(orig.path, v.x, v.y),
  );
  const before = { x: host.x, y: host.y };
  const split = safeSplit(orig, before, at, villages);
  w.customBorders = splitBorders(
    w.customBorders || a.borders,
    host.id,
    s.id,
    split,
  );
  if (!split?.created?.area || !split.retained?.area)
    formError("Yeni ve mevcut merkezleri ayıran bölge oluşturulamadı.");
  w.shapes[host.id] = cleanShape(split.retained);
  w.shapes[s.id] = cleanShape(split.created);
}
export function validateWorld(raw, a) {
  if (
    !raw ||
    raw.atlas !== ASSET_VERSION ||
    !Array.isArray(raw.kingdoms) ||
    raw.kingdoms.length < 1 ||
    raw.kingdoms.length > 100 ||
    !Array.isArray(raw.settlements) ||
    raw.settlements.length < a.settlements.length ||
    raw.settlements.length > 1500
  )
    formError("Bu dosya kampanya atlasıyla uyumlu değil.");
  const w = {
    atlas: ASSET_VERSION,
    name: textValue(raw.name, 1, 80, "Senaryo adı"),
    date: textValue(raw.date, 1, 60, "Kampanya tarihi"),
    kingdoms: [],
    retired: [],
    counts: {},
    shapes: {},
    divisions: [],
    settlements: [],
  };
  const ids = new Set();
  for (const [key, rows] of [
    ["kingdoms", raw.kingdoms],
    ["retired", raw.retired || []],
  ]) {
    if (!Array.isArray(rows) || rows.length > 300)
      formError("Krallık listesi geçersiz.");
    for (const k of rows) {
      if (!k || !isId(k.id) || ids.has(k.id))
        formError("Tekrarlanan veya geçersiz krallık kimliği.");
      ids.add(k.id);
      w[key].push({
        id: k.id,
        ...fields(k, key === "kingdoms" ? w.kingdoms : [], k.id),
      });
    }
  }
  const valid = new Set(w.kingdoms.map((k) => k.id)),
    native = Object.fromEntries(a.settlements.map((s) => [s.id, s])),
    placeIds = new Set(),
    names = new Set();
  for (const p of raw.settlements) {
    if (
      !p ||
      !isId(p.id) ||
      placeIds.has(p.id) ||
      !Object.hasOwn(TYPES, p.type) ||
      !ids.has(p.initialOwner)
    )
      formError("Yerleşim kimliği, türü veya başlangıç sahibi geçersiz.");
    const name = textValue(p.name, 1, 90, "Yerleşim adı");
    if (names.has(normalize(name))) formError("Tekrarlanan yerleşim adı.");
    names.add(normalize(name));
    placeIds.add(p.id);
    checkXY(a, p.x, p.y);
    if (native[p.id] && native[p.id].type !== p.type)
      formError("Atlas yerleşiminin türü değiştirilemez.");
    const s = {
      id: p.id,
      name,
      type: p.type,
      x: p.x,
      y: p.y,
      initialOwner: p.initialOwner,
      disabled: !!p.disabled,
      source: native[p.id]
        ? p.x === native[p.id].x && p.y === native[p.id].y
          ? "atlas"
          : "edited"
        : "scenario",
    };
    if (s.type === "village") {
      if (
        p.override != null &&
        p.override !== "independent" &&
        !valid.has(p.override)
      )
        formError("Köy sahibi geçersiz.");
      s.parentId = p.parentId;
      s.override = p.override || null;
    } else {
      if (!valid.has(p.owner)) formError("Yerleşimin güncel sahibi geçersiz.");
      s.owner = p.owner;
    }
    if (p.siege) {
      const v = p.siege;
      if (
        s.type === "village" ||
        !Object.hasOwn(STATUS, v.status) ||
        (ACTIVE.includes(v.status) &&
          (!valid.has(v.attacker) || v.attacker === s.owner)) ||
        !Number.isFinite(Date.parse(v.start))
      )
        formError("Kuşatma kaydı geçersiz.");
      s.siege = {
        status: v.status,
        attacker: v.attacker || null,
        start: v.start,
        defender: s.owner,
        note: textValue(v.note || "", 0, 500, "Kuşatma notu"),
      };
    }
    w.settlements.push(s);
  }
  if (a.settlements.some((s) => !placeIds.has(s.id)))
    formError("Dosyada temel atlas yerleşimleri eksik.");
  const by = pointsById(w);
  for (const s of w.settlements)
    if (
      s.type === "village" &&
      (!by[s.parentId] || by[s.parentId].type === "village")
    )
      formError("Köyün bağlı olduğu şehir veya kale eksik.");
  const divisions = raw.divisions || [];
  if (!Array.isArray(divisions) || divisions.length > 300)
    formError("Özel bölge sayısı geçersiz.");
  const geo = structuredClone(w);
  geo.shapes = {};
  const done = new Set(a.regions.map((r) => r.settlementId));
  for (const d of divisions) {
    if (
      !d ||
      !done.has(d.host) ||
      done.has(d.id) ||
      !by[d.id] ||
      by[d.id].type === "village"
    )
      formError("Özel bölgenin ana bölgesi geçersiz.");
    checkXY(a, d.x, d.y);
    checkXY(a, d.hx, d.hy);
    const shape = areaFor(geo, a, d.host);
    if (!shape || !containsPoint(shape.path, d.hx, d.hy))
      formError("Özel bölge ayırımı geçersiz.");
    const guard = d.guard || [];
    if (!Array.isArray(guard) || guard.length > 1500)
      formError("Bölge sınırı geçersiz.");
    for (const p of guard) checkXY(a, p.x, p.y);
    const result = safeSplit(
      shape,
      { x: d.hx, y: d.hy },
      { x: d.x, y: d.y },
      guard,
    );
    geo.customBorders = splitBorders(
      geo.customBorders || a.borders,
      d.host,
      d.id,
      result,
    );
    geo.shapes[d.host] = cleanShape(result.retained);
    geo.shapes[d.id] = cleanShape(result.created);
    done.add(d.id);
    w.divisions.push({
      id: d.id,
      host: d.host,
      x: d.x,
      y: d.y,
      hx: d.hx,
      hy: d.hy,
      guard: guard.map((p) => ({ x: p.x, y: p.y })),
    });
  }
  w.shapes = geo.shapes;
  if (geo.customBorders) w.customBorders = geo.customBorders;
  for (const s of w.settlements) {
    if (s.type !== "village" && !done.has(s.id))
      formError("Şehrin veya kalenin kontrol bölgesi eksik.");
    if (s.source === "atlas" && !w.shapes[s.id]) continue;
    if (
      s.type === "village"
        ? !atLand(w, a, s.x, s.y)
        : !containsPoint(areaFor(w, a, s.id).path, s.x, s.y)
    )
      formError(s.name + " için kara konumunu kontrol edin.");
  }
  for (const k of w.kingdoms) {
    const c = raw.counts?.[k.id] || [0, 0];
    if (
      !Array.isArray(c) ||
      c.length !== 2 ||
      !c.every((v) => Number.isSafeInteger(v) && v >= 0)
    )
      formError("İstatistik verisi geçersiz.");
    w.counts[k.id] = c;
  }
  return w;
}
export function transition(current, cmd, atlas, overrides = {}) {
  const w = structuredClone(current),
    type = cmd.type,
    p = cmd.payload || {},
    actor = overrides.actor;
  let title = "",
    sid = null,
    result = w,
    old = null,
    next = null,
    message = note(p),
    visibleTargets = [];
  const by = pointsById(w),
    stamp = overrides.moment || timestamp();
  const destination = (id) => getRealm(w, id).id;
  if (type === "conquest" || type === "village_owner") {
    const s = getPlace(w, p.id);
    sid = s.id;
    if (s.disabled) formError("Bu yerleşim devre dışı.");
    if ((type === "conquest") !== (s.type !== "village"))
      formError("Yerleşim türüne uygun işlem seçin.");
    old = ownerOf(s, by);
    next =
      p.follow && s.type === "village"
        ? by[s.parentId].owner
        : s.type === "village" && p.owner === "independent"
          ? "independent"
          : destination(p.owner);
    if (
      old === next &&
      !(
        s.type === "village" &&
        ((p.follow && s.override) || (!p.follow && !s.override))
      )
    )
      formError("Bu yerleşim zaten seçilen krallığa ait.");
    if (s.type === "village") {
      s.override = p.follow ? null : next;
    } else {
      s.owner = next;
      s.siege = {
        status: "captured",
        attacker: null,
        defender: next,
        start: stamp,
        note: message,
      };
      for (const v of w.settlements.filter((v) => v.parentId === s.id))
        v.override = null;
    }
    title =
      s.name +
      (type === "conquest" ? " fethedildi" : " için sahiplik güncellendi");
    visibleTargets = [s.id];
  } else if (type === "siege") {
    const s = getPlace(w, p.id);
    sid = s.id;
    if (s.type === "village" || s.disabled || !Object.hasOwn(STATUS, p.status))
      formError("Bu kuşatma durumu kullanılamaz.");
    const active = ACTIVE.includes(p.status),
      attacker = active ? destination(p.attacker) : null;
    if (active && attacker === s.owner)
      formError("Saldıran ve savunan aynı krallık olamaz.");
    s.siege =
      p.status === "normal"
        ? null
        : {
            status: p.status,
            attacker,
            defender: s.owner,
            start:
              s.siege?.attacker === attacker && ACTIVE.includes(s.siege?.status)
                ? s.siege.start
                : stamp,
            note: message,
          };
    title = s.name + " · " + STATUS[p.status];
    visibleTargets = [s.id];
  } else if (type === "kingdom_create" || type === "kingdom_edit") {
    const id =
        type === "kingdom_create" ? uniqueId("realm") : getRealm(w, p.id).id,
      values = fields(p, w.kingdoms, id);
    if (type === "kingdom_create") {
      if (w.kingdoms.length >= 100) formError("Krallık sınırına ulaşıldı.");
      w.kingdoms.push({ id, ...values });
    } else Object.assign(getRealm(w, id), values);
    title =
      values.name + (type === "kingdom_create" ? " kuruldu" : " güncellendi");
    next = id;
  } else if (type === "kingdom_merge" || type === "kingdom_delete") {
    const a = getRealm(w, p.id);
    if (w.kingdoms.length <= 1)
      formError("Kampanyada en az bir krallık kalmalı.");
    const owns = w.settlements.some(
      (s) => s.owner === a.id || s.override === a.id,
    );
    const target = p.target ? getRealm(w, p.target) : null;
    if (target?.id === a.id || ((owns || type === "kingdom_merge") && !target))
      formError("Topraklar için başka bir krallık seçin.");
    for (const s of w.settlements) {
      if (s.owner === a.id) s.owner = target.id;
      if (s.override === a.id) s.override = target.id;
      if (s.siege) {
        s.siege.defender = s.owner;
        if (s.siege.attacker === a.id || s.siege.attacker === s.owner)
          s.siege = null;
      }
    }
    w.retired.push({ ...a });
    w.kingdoms = w.kingdoms.filter((k) => k.id !== a.id);
    old = a.id;
    next = target?.id || null;
    title =
      type === "kingdom_merge"
        ? a.name + " ile " + target.name + " birleşti"
        : a.name + " dağıtıldı";
  } else if (type === "settlement_create" || type === "settlement_edit") {
    const creating = type === "settlement_create",
      s = creating
        ? {
            id: uniqueId("site"),
            type: p.kind,
            disabled: false,
            source: "scenario",
          }
        : getPlace(w, p.id);
    if (!Object.hasOwn(TYPES, s.type)) formError("Yerleşim türü geçersiz.");
    const name = textValue(p.name, 1, 90, "Yerleşim adı");
    if (!uniqueName(w.settlements, name, s.id))
      formError("Yerleşim adı kullanımda.");
    checkXY(atlas, p.x, p.y);
    const moved = creating || s.x !== p.x || s.y !== p.y;
    Object.assign(s, {
      name,
      initialOwner: destination(p.initialOwner),
      disabled: !!p.disabled,
    });
    if (s.type === "village") {
      const parent = getPlace(w, p.parentId);
      if (parent.type === "village" || parent.disabled)
        formError("Köy aktif bir şehre veya kaleye bağlanmalı.");
      s.parentId = parent.id;
      if (creating) s.override = null;
      if (moved && !atLand(w, atlas, p.x, p.y))
        formError("Köy karada bulunmalı.");
    } else if (creating) {
      if ((w.divisions?.length || 0) >= 300)
        formError("Özel bölge sınırına ulaşıldı.");
      const host = getPlace(w, p.host);
      if (host.type === "village" || host.disabled)
        formError("Ana bölgeyi bir şehir veya kaleden seçin.");
      const orig = areaFor(w, atlas, host.id),
        guard = w.settlements
          .filter(
            (v) => v.parentId === host.id && containsPoint(orig.path, v.x, v.y),
          )
          .map((v) => ({ x: v.x, y: v.y }));
      divide(w, atlas, host, s, { x: p.x, y: p.y });
      (w.divisions ||= []).push({
        id: s.id,
        host: host.id,
        x: p.x,
        y: p.y,
        hx: host.x,
        hy: host.y,
        guard,
      });
      s.owner = s.initialOwner;
    } else if (moved && !containsPoint(areaFor(w, atlas, s.id).path, p.x, p.y))
      formError("Merkez kendi kontrol bölgesinde olmalı.");
    if (moved && !creating) s.source = "edited";
    s.x = p.x;
    s.y = p.y;
    if (creating) w.settlements.push(s);
    title = name + (creating ? " haritaya eklendi" : " düzenlendi");
    sid = s.id;
    visibleTargets = [s.id];
  } else if (type === "campaign") {
    w.name = textValue(p.name, 1, 80, "Senaryo adı");
    w.date = textValue(p.date, 1, 60, "Kampanya tarihi");
    title = "Kampanya bilgileri güncellendi";
  } else if (type === "snapshot") {
    title = textValue(p.name, 1, 80, "Senaryo adı");
  } else if (type === "restore" || type === "undo") {
    if (!overrides.restore) formError("Kayıt bulunamadı.");
    result = structuredClone(overrides.restore);
    title = type === "undo" ? "Son işlem geri alındı" : "Kayıt geri yüklendi";
    message =
      "Kayıt #" + overrides.restoreRev + (message ? " · " + message : "");
  } else if (type === "backup_restore") {
    if (!overrides.restore) formError("Yedek eksik.");
    result = overrides.restore;
    title = "Yedek geri yüklendi";
    message = overrides.backupName;
  } else if (type === "reset") {
    result = seedWorld(atlas);
    title = "Başlangıç haritasına dönüldü";
  } else if (type === "import") {
    result = validateWorld(p.world, atlas);
    title = "Senaryo içe aktarıldı";
  } else formError("Bilinmeyen siyasi işlem.", 400);
  const changes = [];
  const countTransfers = [
    "conquest",
    "village_owner",
    "kingdom_merge",
    "kingdom_delete",
    "settlement_edit",
  ].includes(type);
  if (
    countTransfers ||
    ["reset", "restore", "backup_restore", "undo", "import"].includes(type)
  ) {
    const prev = pointsById(current),
      after = pointsById(result);
    for (const s of result.settlements) {
      if (!prev[s.id]) continue;
      const from = ownerOf(prev[s.id], prev),
        to = ownerOf(s, after);
      if (from === to) continue;
      changes.push({
        id: s.id,
        name: s.name,
        from,
        to,
        fromName: titleOf(current, from),
        toName: titleOf(result, to),
      });
      if (countTransfers) {
        (result.counts[from] ||= [0, 0])[1]++;
        (result.counts[to] ||= [0, 0])[0]++;
      }
    }
  }
  return {
    world: result,
    event: {
      type,
      title,
      sid,
      actor,
      moment: stamp,
      note: message,
      from: old,
      to: next,
      fromName: old ? titleOf(current, old) : null,
      toName: next ? titleOf(result, next) : null,
      changes,
      targets: visibleTargets,
      gameDate: result.date,
    },
  };
}
