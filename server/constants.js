export const REALMS = [
  {
    id: "empire",
    name: "Kalradya İmparatorluğu",
    abbr: "Kİ",
    color: "#9869bb",
    description: "Merkezî Calradia'nın birleşik imparatorluğu.",
  },
  {
    id: "vlandia",
    name: "Vlandiya",
    abbr: "VL",
    color: "#bd6054",
    description: "Calradia'nın batısındaki Vlandiya krallığı.",
  },
  {
    id: "battania",
    name: "Battanya",
    abbr: "BT",
    color: "#849660",
    description: "Batı yaylaları ve ormanlarındaki Battanya krallığı.",
  },
  {
    id: "sturgia",
    name: "Sturgiya",
    abbr: "ST",
    color: "#668eb1",
    description: "Kuzey kıyılarındaki Sturgiya prensliği.",
  },
  {
    id: "khuzait",
    name: "Kuzait",
    abbr: "KZ",
    color: "#5b9c95",
    description: "Doğu bozkırlarının Kuzait hanlığı.",
  },
  {
    id: "aserai",
    name: "Aseray",
    abbr: "AS",
    color: "#cc9953",
    description: "Güney çölleri ve vahalarının Aseray sultanlığı.",
  },
].map((r) => ({ ...r, emblem: r.id }));
export const STATUS = {
  normal: "Normal",
  siege: "Kuşatma altında",
  blockade: "Abluka altında",
  battle: "Çatışma devam ediyor",
  contested: "Kontrol tartışmalı",
  captured: "Fetih tamamlandı",
};
export const TYPES = { town: "Şehir", castle: "Kale", village: "Köy" };
export const ACTIVE = ["siege", "blockade", "battle", "contested"];
export const ASSET_VERSION = "calradia-classic-1084-v1";
export const shapeByFief = (atlas) =>
  Object.fromEntries(atlas.regions.map((r) => [r.settlementId, r]));
export const pointsById = (w) =>
  Object.fromEntries(w.settlements.map((s) => [s.id, s]));
export function ownerOf(s, byId) {
  return s.type === "village"
    ? s.override === "independent"
      ? "independent"
      : s.override || byId[s.parentId]?.owner
    : s.owner;
}
export function seedWorld(atlas) {
  return {
    name: "Büyük Sefer",
    date: "İlkbahar 1084",
    atlas: ASSET_VERSION,
    kingdoms: structuredClone(REALMS),
    retired: [],
    counts: {},
    shapes: {},
    settlements: atlas.settlements.map((s) => ({
      id: s.id,
      name: s.name,
      type: s.type,
      initialOwner: s.initialOwner,
      ...(s.type === "village"
        ? { parentId: s.parentId, override: null }
        : { owner: s.initialOwner }),
      x: s.x,
      y: s.y,
      disabled: false,
      source: s.source || "atlas",
    })),
  };
}
export function formError(message, status = 422) {
  const err = new Error(message);
  err.status = status;
  throw err;
}
export function textValue(v, min, max, label) {
  if (typeof v !== "string" || v.trim().length < min || v.trim().length > max)
    formError(label + " geçersiz.");
  return v.trim();
}
export function getRealm(w, id) {
  const v = w.kingdoms.find((k) => k.id === id);
  if (!v) formError("Krallık bulunamadı.");
  return v;
}
export function getPlace(w, id) {
  const v = w.settlements.find((s) => s.id === id);
  if (!v) formError("Yerleşim bulunamadı.");
  return v;
}
export const timestamp = () => new Date().toISOString();
export const titleOf = (w, id) =>
  id === "independent"
    ? "Bağımsız bölge"
    : [...w.kingdoms, ...w.retired].find((k) => k.id === id)?.name || id;
export function statsFor(w, atlas) {
  const by = pointsById(w),
    regions = shapeByFief(atlas),
    output = Object.fromEntries(
      w.kingdoms.map((k) => [
        k.id,
        {
          id: k.id,
          town: 0,
          castle: 0,
          village: 0,
          area: 0,
          percent: 0,
          sieges: 0,
          won: w.counts[k.id]?.[0] || 0,
          lost: w.counts[k.id]?.[1] || 0,
        },
      ]),
    );
  for (const s of w.settlements) {
    const st = output[ownerOf(s, by)];
    if (!st) continue;
    if (!s.disabled) {
      st[s.type]++;
      if (ACTIVE.includes(s.siege?.status)) st.sieges++;
    }
    if (s.type !== "village")
      st.area += (w.shapes[s.id] || regions[s.id])?.area || 0;
  }
  for (const st of Object.values(output))
    st.percent = (100 * st.area) / atlas.totalLandArea;
  return output;
}
