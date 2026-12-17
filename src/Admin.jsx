import React, { useEffect, useState } from "react";
import {
  LockKeyhole,
  Swords,
  Shield,
  Flag,
  Archive,
  Check,
  MapPin,
  Download,
  Undo2,
  Upload,
  Plus,
  UserRoundPlus,
  AlertCircle,
  LoaderCircle,
  Coins,
} from "lucide-react";
import {
  apiFetch,
  Modal,
  RealmName,
  owner,
  typeNames,
  statuses,
  crest,
  dateFmt,
} from "./common.jsx";
export function Login({ session, close, done }) {
  const [err, E] = useState(""),
    [busy, B] = useState(false);
  async function submit(e) {
    e.preventDefault();
    const vals = Object.fromEntries(new FormData(e.currentTarget));
    B(true);
    E("");
    try {
      const v = await apiFetch(session.canSetup ? "setup" : "login", vals);
      done(v);
    } catch (e) {
      E(e.message);
    } finally {
      B(false);
    }
  }
  return (
    <Modal
      title={session.canSetup ? "Kriz ekibini kur" : "Kriz ekibi girişi"}
      onClose={close}
    >
      <form onSubmit={submit} className="form">
        <div className="form-caption">
          <LockKeyhole />
          {session.canSetup
            ? "İlk yönetici hesabını site sahibi oluşturur."
            : "Resmî harita işlemleri için yönetici hesabınla giriş yap."}
        </div>
        <label>
          Kullanıcı adı
          <input
            name="username"
            autoComplete="username"
            required
            minLength="3"
            maxLength="40"
            autoFocus
          />
        </label>
        <label>
          Şifre
          <input
            name="password"
            type="password"
            required
            minLength={session.canSetup ? 4 : 1}
            maxLength="200"
            autoComplete={
              session.canSetup ? "new-password" : "current-password"
            }
          />
        </label>
        {session.canSetup && <small>En az 4 karakter kullanın.</small>}
        {err && (
          <p role="alert" className="error">
            {err}
          </p>
        )}
        <button className="primary" disabled={busy}>
          {busy
            ? "Bağlanıyor…"
            : session.canSetup
              ? "Yönetici hesabını oluştur"
              : "Giriş yap"}
        </button>
      </form>
    </Modal>
  );
}
const sections = [
  ["land", "Toprak", Swords],
  ["kingdom", "Krallık", Flag],
  ["place", "Yerleşim", MapPin],
  ["delegation", "Alokasyonlar", UserRoundPlus],
  ["finance", "Maliye", Coins],
  ["system", "Genel", Archive],
];
const modes = {
  land: [
    ["conquest", "Şehir veya kale fethet"],
    ["siege", "Kuşatma durumunu değiştir"],
    ["village_owner", "Özel köy sahipliği"],
  ],
  kingdom: [
    ["kingdom_create", "Yeni krallık kur"],
    ["kingdom_edit", "Krallığı düzenle"],
    ["kingdom_merge", "İki krallığı birleştir"],
    ["kingdom_delete", "Krallığı sil"],
  ],
  place: [
    ["settlement_edit", "Yerleşim düzenle"],
    ["settlement_create", "Yerleşim ekle"],
  ],
  delegation: [
    ["delegate_create", "Yeni alokasyon aç"],
    ["delegate_edit", "Alokasyonu düzenle"],
    ["delegate_reset", "Şifreyi değiştir"],
    ["delegate_recruit", "Köylerden asker topla"],
    ["delegate_training", "Aylık eğitim talimatı"],
  ],
  finance: [
    ["payroll", "Gelir-gider tablosu"],
    ["finance_ledger", "Mali hareket defteri"],
  ],
  system: [
    ["campaign", "Kampanya adı ve tarihi"],
    ["snapshot", "Senaryo kaydet"],
    ["restore", "Senaryo veya yedek yükle"],
    ["backup", "Bağımsız yedek al"],
    ["backup_restore", "Bağımsız yedekten dön"],
    ["undo", "Son işlemi geri al"],
    ["export", "Veri dışa aktar"],
    ["import", "Veri içe aktar"],
    ["reset", "Başlangıç haritasına dön"],
    ["admin", "Yönetici hesabı ekle"],
  ],
};
const labels = {
  conquest: "Fethi onayla",
  siege: "Durumu kaydet",
  village_owner: "Sahipliği kaydet",
  kingdom_create: "Krallığı kur",
  kingdom_edit: "Değişiklikleri kaydet",
  kingdom_merge: "Krallıkları birleştir",
  kingdom_delete: "Krallığı sil",
  settlement_create: "Yerleşimi ekle",
  settlement_edit: "Yerleşimi kaydet",
  delegate_create: "Alokasyonu oluştur",
  delegate_edit: "Alokasyonu kaydet",
  delegate_reset: "Yeni şifreyi kaydet",
  delegate_recruit: "Asker toplama isteğini gönder",
  delegate_training: "Eğitim talimatını kaydet",
  payroll: "Bu ay gelir ve giderleri işle",
  campaign: "Kampanyayı güncelle",
  snapshot: "Senaryoyu kaydet",
  restore: "Haritayı geri yükle",
  undo: "Son işlemi geri al",
  import: "Senaryoyu içe aktar",
  reset: "Başlangıç haritasını yükle",
  admin: "Yönetici ekle",
  backup: "Yedeği oluştur",
  backup_restore: "Yedeği yükle",
};
function RealmSelect({ w, ...rest }) {
  return (
    <select {...rest}>
      {w.kingdoms.map((k) => (
        <option key={k.id} value={k.id}>
          {k.name}
        </option>
      ))}
    </select>
  );
}
function SitesSelect({ options, ...rest }) {
  return (
    <select {...rest}>
      {[...options]
        .sort((a, b) => a.name.localeCompare(b.name, "tr"))
        .map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
    </select>
  );
}
export function Admin({
  w,
  by,
  realms,
  rev,
  selected,
  currentAdmin,
  initialTab = "land",
  close,
  apply,
  notify,
  pick,
  picked,
  suspended,
}) {
  const [tab, T] = useState(initialTab),
    [mode, M] = useState(modes[initialTab][0][0]),
    [id, I] = useState(""),
    [rid, R] = useState(w.kingdoms[0].id),
    [kind, K] = useState("town"),
    [color, C] = useState("#748ca3"),
    [stash, S] = useState(null),
    [err, E] = useState(""),
    [busy, B] = useState(false),
    [archive, A] = useState({ saved: [], days: [] }),
    [backups, BA] = useState([]),
    [delegates, DL] = useState([]),
    [delegateId, DI] = useState(""),
    [adminAccounts, AA] = useState([]),
    [recruitmentRows, RR] = useState([]),
    [recruitmentPreview, RP] = useState(null),
    [recruitmentResult, RResult] = useState(null),
    [selectedVillages, SV] = useState([]),
    [villageSearch, VS] = useState(""),
    [financeReport, FR] = useState(null),
    [financeLedger, FL] = useState([]),
    [generatedPassword, GP] = useState(""),
    [file, F] = useState(null),
    [formKey, U] = useState(0),
    [pos, P] = useState(null);
  const forts = w.settlements.filter(
      (s) => s.type !== "village" && !s.disabled,
    ),
    villages = w.settlements.filter((s) => s.type === "village" && !s.disabled);
  const opts =
    mode === "village_owner"
      ? villages
      : tab === "place"
        ? w.settlements
        : forts;
  const s =
      by[id] && opts.some((o) => o.id === id)
        ? by[id]
        : opts.find((o) => o.id === selected) || opts[0],
    k = realms[rid] || w.kingdoms[0];
  const delegate = delegates.find((item) => item.id === delegateId);
  const own = s ? owner(s, by) : null,
    isNew = mode === "settlement_create",
    formId = [
      tab,
      mode,
      s?.id,
      k.id,
      kind,
      delegateId,
      formKey,
      delegates.length,
      JSON.stringify(delegate?.training || null),
    ].join("/");
  useEffect(() => {
    I("");
    E("");
    S(null);
    F(null);
    P(null);
  }, [mode]);
  useEffect(() => {
    if (mode === "kingdom_edit") C(k.color);
    else if (mode === "kingdom_create") C("#748ca3");
  }, [mode, k.id]);
  useEffect(() => {
    let active = true;
    if (mode === "restore")
      apiFetch("checkpoints")
        .then(A)
        .catch((e) => E(e.message));
    if (mode === "backup_restore")
      apiFetch("backups")
        .then((v) => BA(v.items))
        .catch((e) => E(e.message));
    if (tab === "delegation")
      apiFetch("delegates")
        .then((v) => {
          DL(v.items);
          if (!delegateId && v.items[0]) DI(v.items[0].id);
        })
        .catch((e) => E(e.message));
    if (tab === "system" && mode === "admin")
      apiFetch("admins")
        .then((v) => AA(v.items))
        .catch((e) => E(e.message));
    if (tab === "finance" && mode === "payroll")
      apiFetch("finance/summary")
        .then(FR)
        .catch((e) => E(e.message));
    if (tab === "finance" && mode === "finance_ledger")
      apiFetch("finance/ledger")
        .then((v) => FL(v.items))
        .catch((e) => E(e.message));
    if (tab === "delegation" && mode === "delegate_recruit" && delegateId)
      apiFetch("recruitment?delegateId=" + encodeURIComponent(delegateId))
        .then((v) => {
          if (active) {
            RR(v.items);
            RP(v);
          }
        })
        .catch((e) => {
          if (active) E(e.message);
        });
    return () => {
      active = false;
    };
  }, [mode, rev, tab, formKey, delegateId]);
  useEffect(() => {
    SV([]);
    RResult(null);
    VS("");
  }, [mode, delegateId]);
  useEffect(() => {
    if (picked) P(picked);
  }, [picked]);
  function randomPassword() {
    const chars =
      "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    GP(Array.from(bytes, (n) => chars[n % chars.length]).join(""));
  }
  const changeTab = (t) => {
    T(t);
    M(modes[t][0][0]);
    E("");
    S(null);
  };
  function read(e) {
    e.preventDefault();
    const p = Object.fromEntries(new FormData(e.currentTarget));
    E("");
    if (mode === "export") return;
    if (
      mode === "kingdom_edit" ||
      mode === "kingdom_merge" ||
      mode === "kingdom_delete"
    )
      p.id = k.id;
    if (
      ["conquest", "siege", "village_owner", "settlement_edit"].includes(mode)
    )
      p.id = s.id;
    if (mode === "kingdom_create" || mode === "kingdom_edit") p.color = color;
    if (tab === "place") {
      p.x = Number(p.x);
      p.y = Number(p.y);
      p.kind = kind;
      p.disabled = !!p.disabled;
    }
    if (mode === "village_owner" && p.owner === "follow") {
      p.follow = true;
      delete p.owner;
    }
    if (mode === "restore") p.rev = Number(p.rev);
    if (mode === "import") {
      if (!file) {
        E("Önce bir Calradia senaryo dosyası seçin.");
        return;
      }
      p.world = file.world;
    }
    if (mode.startsWith("delegate_")) {
      p.action = mode.replace("delegate_", "");
      if (mode !== "delegate_create") p.id = delegateId;
    }
    if (mode === "delegate_recruit") {
      if (!selectedVillages.length) {
        E("Asker toplamak için en az bir köy seçin.");
        return;
      }
      if (!recruitmentPreview) {
        E("Köy listesi yüklenemedi; tekrar deneyin.");
        return;
      }
      p.delegateId = delegateId;
      p.villageIds = selectedVillages;
      p.rev = recruitmentPreview?.revision;
    }
    if (mode === "delegate_training") {
      p.delegateId = delegateId;
      p.monthlySoldiers = Number(p.monthlySoldiers);
      p.monthlyCost = Number(p.monthlyCost);
    }
    if (mode === "payroll")
      p.requestId =
        crypto.randomUUID?.() ||
        Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
          b.toString(16).padStart(2, "0"),
        ).join("");
    S({ type: mode, payload: p, rev });
  }
  async function submit() {
    B(true);
    E("");
    try {
      if (stash.type === "delegate_recruit") {
        const result = await apiFetch("recruitment", stash.payload);
        RResult(result);
        SV([]);
        notify(
          `${result.recruited} asker alındı; ${result.totalCost} dinar harcandı.`,
        );
      } else if (stash.type === "delegate_training") {
        const result = await apiFetch("training", stash.payload);
        notify(
          result.enabled
            ? "Aylık eğitim talimatı kaydedildi."
            : "Aylık eğitim talimatı kaldırıldı.",
        );
      } else if (stash.type === "payroll") {
        const result = await apiFetch("finance/payroll", stash.payload);
        notify(
          `Gelir ${result.income} · gider ${result.expenses} · net ${result.net} dinar işlendi.`,
        );
      } else if (stash.type.startsWith("delegate_")) {
        const r = await apiFetch("delegates", stash.payload);
        if (r.password)
          notify(
            stash.payload.action === "reset"
              ? "Yeni şifre: " + r.password
              : "Alokasyon şifresi: " + r.password,
          );
        else notify("Alokasyon kaydedildi.");
      } else if (stash.type === "backup") {
        await apiFetch("backup", stash.payload);
        notify("Bağımsız yedek kaydedildi.");
      } else if (stash.type === "admin") {
        await apiFetch("admins", stash.payload);
        notify("Kriz ekibi hesabı eklendi.");
      } else if (stash.type === "admin_delete") {
        await apiFetch("admins/delete", stash.payload);
        notify("Yönetici hesabı silindi.");
      } else await apply(stash.type, stash.payload, stash.rev);
      S(null);
      U((v) => v + 1);
    } catch (e) {
      E(e.message);
      S(null);
    } finally {
      B(false);
    }
  }
  const confirmText =
    stash?.type === "admin_delete"
      ? stash.payload.username +
        " hesabı ve açık oturumları silinecek. Bu işlem geri alınamaz."
      : stash?.type === "delegate_recruit"
        ? `${stash.payload.villageIds.length} köy için ayrı asker zarları atılacak. Bütçe yetmezse kısmi alım yapılır.`
      : stash?.type === "delegate_training"
        ? stash.payload.monthlySoldiers
          ? `Her kampanya ayında ${stash.payload.monthlySoldiers} asker eğitilecek; ${stash.payload.monthlyCost} dinar yalnızca hazine yeterliyse kesilecek.`
          : "Bu alokasyonun aylık eğitim talimatı kaldırılacak."
      : stash?.type === "payroll"
        ? `${financeReport?.campaignDate || "Bu kampanya ayı"} için ${financeReport?.items.length || 0} alokasyonun geliri ve gideri deftere işlenecek.`
      : stash?.type === "conquest"
      ? s.name +
        " ve bağlı " +
        w.settlements.filter((v) => v.parentId === s.id).length +
        " köy " +
        realms[stash.payload.owner]?.name +
        " yönetimine geçecek."
      : stash?.type === "reset"
        ? "Altı başlangıç krallığı ve ilk sahiplikler geri yüklenecek. Önceki siyasi kayıtlar tarihçeden erişilebilir."
        : ["restore", "undo", "import"].includes(stash?.type)
          ? "Seçilen siyasi durum güncel harita olarak kaydedilecek. Delegeler yeni durumu görecek."
          : stash?.type === "kingdom_delete" || stash?.type === "kingdom_merge"
            ? k.name +
              " kapanacak. Mevcut topraklar, seçtiğin krallığa aktarılacak."
            : "Bu işlem kampanya kayıtlarına uygulanacak.";
  return (
    <Modal
      title="Kriz masası"
      suspended={suspended}
      wide
      onClose={() => {
        if (!busy) close();
      }}
    >
      <div className="admin-tabs">
        {sections.map(([v, l, Icon]) => (
          <button
            key={v}
            onClick={() => changeTab(v)}
            className={tab === v ? "active" : ""}
          >
            <Icon size={16} />
            {l}
          </button>
        ))}
      </div>
      <div className="form">
        <label>
          İşlem
          <select value={mode} onChange={(e) => M(e.target.value)}>
            {modes[tab].map(([v, l]) => (
              <option value={v} key={v}>
                {l}
              </option>
            ))}
          </select>
        </label>
      </div>
      <form className="form" onSubmit={read} key={formId}>
        {tab === "land" && s && (
          <>
            <label>
              Yerleşim
              <SitesSelect
                options={opts}
                value={s.id}
                onChange={(e) => I(e.target.value)}
              />
            </label>
            <div className="current-owner">
              <span>Mevcut sahip</span>
              <RealmName k={realms[own]} />
            </div>
            {mode === "siege" ? (
              <>
                <label>
                  Durum
                  <select
                    name="status"
                    defaultValue={s.siege?.status || "siege"}
                  >
                    {Object.entries(statuses).map(([v, l]) => (
                      <option key={v} value={v}>
                        {l}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Saldıran krallık
                  <select name="attacker">
                    {w.kingdoms
                      .filter((k) => k.id !== own)
                      .map((k) => (
                        <option key={k.id} value={k.id}>
                          {k.name}
                        </option>
                      ))}
                  </select>
                </label>
              </>
            ) : (
              <label>
                {mode === "village_owner" ? "Köyün yönetimi" : "Yeni sahip"}
                <select name="owner">
                  {mode === "village_owner" && (
                    <>
                      <option value="follow">Bağlı yerleşimi takip et</option>
                      <option value="independent">Bağımsız bölge</option>
                    </>
                  )}
                  {w.kingdoms
                    .filter((k) => mode === "village_owner" || k.id !== own)
                    .map((k) => (
                      <option key={k.id} value={k.id}>
                        {k.name}
                      </option>
                    ))}
                </select>
              </label>
            )}
            <label>
              Olay notu <small>(isteğe bağlı)</small>
              <textarea name="note" maxLength="500" rows="2" />
            </label>
          </>
        )}
        {tab === "kingdom" && (
          <>
            {mode !== "kingdom_create" && (
              <label>
                Krallık
                <RealmSelect
                  w={w}
                  value={k.id}
                  onChange={(e) => R(e.target.value)}
                />
              </label>
            )}
            {["kingdom_create", "kingdom_edit"].includes(mode) ? (
              <>
                <div className="form-grid">
                  <label>
                    Krallık adı
                    <input
                      name="name"
                      required
                      maxLength="60"
                      defaultValue={mode === "kingdom_edit" ? k.name : ""}
                    />
                  </label>
                  <label>
                    Kısaltma
                    <input
                      name="abbr"
                      required
                      maxLength="8"
                      defaultValue={mode === "kingdom_edit" ? k.abbr : ""}
                    />
                  </label>
                </div>
                <div className="form-grid">
                  <label>
                    Krallık rengi
                    <span className="color-row">
                      <input
                        type="color"
                        value={
                          /^#[0-9a-f]{6}$/i.test(color) ? color : "#748ca3"
                        }
                        onChange={(e) => C(e.target.value)}
                      />
                      <input
                        aria-label="HEX renk kodu"
                        value={color}
                        pattern="#[a-fA-F0-9]{6}"
                        onChange={(e) => C(e.target.value)}
                      />
                    </span>
                  </label>
                  <label>
                    Arma
                    <select
                      name="emblem"
                      defaultValue={
                        mode === "kingdom_edit" ? k.emblem : "brand"
                      }
                    >
                      {Object.entries({
                        brand: "Sefer pusulası",
                        empire: "Çift başlı kartal",
                        vlandia: "Aslan",
                        battania: "Geyik",
                        sturgia: "Kuzgun",
                        khuzait: "At",
                        aserai: "Palmiye",
                      }).map(([v, l]) => (
                        <option key={v} value={v}>
                          {l}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <label>
                  Açıklama
                  <textarea
                    name="description"
                    maxLength="500"
                    defaultValue={mode === "kingdom_edit" ? k.description : ""}
                  />
                </label>
              </>
            ) : (
              <label>
                Toprakları devralan krallık
                <select name="target">
                  {mode === "kingdom_delete" && (
                    <option value="">Toprağı yoksa sahipsiz bırak</option>
                  )}
                  {w.kingdoms
                    .filter((r) => r.id !== k.id)
                    .map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                </select>
              </label>
            )}
          </>
        )}
        {tab === "place" && (
          <>
            {!isNew && (
              <label>
                Yerleşim
                <SitesSelect
                  options={opts}
                  value={s.id}
                  onChange={(e) => {
                    I(e.target.value);
                    P(null);
                  }}
                />
              </label>
            )}
            {isNew && (
              <label>
                Tür
                <select value={kind} onChange={(e) => K(e.target.value)}>
                  {Object.entries(typeNames).map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <div className="form-grid">
              <label>
                Yerleşim adı
                <input
                  name="name"
                  required
                  defaultValue={isNew ? "" : s.name}
                  maxLength="90"
                />
              </label>
              <label>
                Başlangıç sahibi
                <RealmSelect
                  w={w}
                  name="initialOwner"
                  defaultValue={
                    isNew ? w.kingdoms[0].id : realms[s.initialOwner]?.id || own
                  }
                />
              </label>
            </div>
            {((isNew && kind === "village") ||
              (!isNew && s.type === "village")) && (
              <label>
                Bağlı şehir veya kale
                <SitesSelect
                  name="parentId"
                  options={forts}
                  defaultValue={
                    isNew
                      ? forts.find((v) => v.id === selected)?.id || forts[0].id
                      : s.parentId
                  }
                />
              </label>
            )}
            {isNew && kind !== "village" && (
              <label>
                Bölgesi bölünecek şehir veya kale
                <SitesSelect
                  name="host"
                  options={forts}
                  defaultValue={
                    pos?.host ||
                    forts.find((v) => v.id === selected)?.id ||
                    forts[0].id
                  }
                  key={pos?.host}
                />
              </label>
            )}
            <div className="form-grid" key={pos?.x + "-" + pos?.y}>
              <label>
                X koordinatı
                <input
                  type="number"
                  required
                  name="x"
                  step="any"
                  defaultValue={pos?.x ?? (isNew ? "" : s.x)}
                />
              </label>
              <label>
                Y koordinatı
                <input
                  name="y"
                  type="number"
                  required
                  step="any"
                  defaultValue={pos?.y ?? (isNew ? "" : s.y)}
                />
              </label>
            </div>
            <button type="button" className="secondary" onClick={pick}>
              <MapPin size={15} />
              Haritadan konum seç
            </button>
            <label className="check">
              <input
                name="disabled"
                type="checkbox"
                defaultChecked={!isNew && s.disabled}
              />
              Yerleşimi devre dışı bırak
            </label>
          </>
        )}
        {tab === "delegation" && (
          <>
            {mode !== "delegate_create" && (
              <label>
                Alokasyon
                <select
                  value={delegateId}
                  onChange={(e) => DI(e.target.value)}
                  required
                >
                  {Array.from(new Set(delegates.map((d) => d.faction || "Diğer")))
                    .map((faction) => (
                      <optgroup key={faction} label={faction}>
                        {delegates
                          .filter(
                            (d) => (d.faction || "Diğer") === faction,
                          )
                          .map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.name}
                              {d.clan ? ` · ${d.clan}` : ""}
                            </option>
                          ))}
                      </optgroup>
                    ))}
                </select>
              </label>
            )}
            {(mode === "delegate_create" || mode === "delegate_edit") && (
              <>
                <label>
                  Alokasyon adı
                  <input
                    name="name"
                    required
                    minLength="2"
                    maxLength="90"
                    defaultValue={
                      mode === "delegate_edit"
                        ? delegates.find((d) => d.id === delegateId)?.name || ""
                        : ""
                    }
                  />
                </label>
                <div className="form-grid">
                  <label>
                    Askerlerin krallığı
                    <select
                      name="realmId"
                      required
                      defaultValue={
                        mode === "delegate_edit"
                          ? delegates.find((d) => d.id === delegateId)
                              ?.realmId || w.kingdoms[0].id
                          : w.kingdoms[0].id
                      }
                    >
                      {w.kingdoms.map((kingdom) => (
                        <option key={kingdom.id} value={kingdom.id}>
                          {kingdom.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Listede görünen krallık adı
                    <input
                      name="faction"
                      maxLength="80"
                      defaultValue={
                        mode === "delegate_edit"
                          ? delegates.find((d) => d.id === delegateId)?.faction ||
                            ""
                          : ""
                      }
                    />
                    <small>Asker alımında kullanılan krallık seçiminden bağımsızdır.</small>
                  </label>
                  <label>
                    Klan
                    <input
                      name="clan"
                      maxLength="80"
                      defaultValue={
                        mode === "delegate_edit"
                          ? delegates.find((d) => d.id === delegateId)?.clan ||
                            ""
                          : ""
                      }
                    />
                  </label>
                </div>
                <div className="form-grid">
                  <label>
                    Para
                    <input
                      name="money"
                      type="number"
                      min="-1000000000000"
                      max="1000000000000"
                      defaultValue={
                        delegates.find((d) => d.id === delegateId)?.money || 0
                      }
                    />
                  </label>
                  <label>
                    Asker miktarı
                    <input
                      name="soldiers"
                      type="number"
                      min="0"
                      defaultValue={
                        delegates.find((d) => d.id === delegateId)?.soldiers ||
                        0
                      }
                    />
                  </label>
                </div>
                <div className="current-owner">
                  <span>Hesaplanan gelir · {delegate?.finance?.income || 0}</span>
                  <span>
                    Hesaplanan gider · {delegate?.finance?.expenses || 0}
                  </span>
                </div>
                <label>
                  Şehirler
                  <textarea
                    name="cities"
                    rows="2"
                    maxLength="1000"
                    placeholder="Şehir adlarını virgülle ayırın"
                    defaultValue={
                      delegates.find((d) => d.id === delegateId)?.cities || ""
                    }
                  />
                </label>
                <label>
                  Kaleler
                  <textarea
                    name="castles"
                    rows="2"
                    maxLength="1000"
                    placeholder="Kale adlarını virgülle ayırın"
                    defaultValue={
                      delegates.find((d) => d.id === delegateId)?.castles || ""
                    }
                  />
                </label>
                <label>
                  Birlik dağılımı
                  <textarea
                    name="troops"
                    rows="6"
                    placeholder={"Örn.\n120 İmparatorluk Piyadesi\n80 İmparatorluk Okçusu"}
                    defaultValue={
                      mode === "delegate_edit"
                        ? (delegates
                            .find((d) => d.id === delegateId)
                            ?.troops || [])
                            .map((t) => `${t.count} ${t.type}`)
                            .join("\n")
                        : ""
                    }
                  />
                  <small>Her satırda asker sayısı ve birlik türü; toplam asker miktarına eşit olmalı.</small>
                </label>
              </>
            )}
            {mode === "delegate_recruit" && (
              <>
                <div className="form-caption">
                  <Swords size={16} />
                  {recruitmentPreview
                    ? `${recruitmentPreview.delegate.name} · ${recruitmentPreview.campaignDate} · ${recruitmentPreview.delegate.money} dinar · ${recruitmentPreview.delegate.soldiers} asker`
                    : "Köy listesi yükleniyor…"}
                </div>
                <label>
                  Köy ara
                  <input
                    value={villageSearch}
                    onChange={(e) => VS(e.target.value)}
                    placeholder="Köy adı"
                  />
                </label>
                <section className="admin-account-list">
                  <h3>
                    Asker toplanacak köyler ({selectedVillages.length}/40)
                  </h3>
                  {recruitmentRows
                    .filter((village) =>
                      village.name
                        .toLocaleLowerCase("tr")
                        .includes(villageSearch.toLocaleLowerCase("tr")),
                    )
                    .sort((a, b) => a.name.localeCompare(b.name, "tr"))
                    .map((village) => (
                      <label className="check" key={village.id}>
                        <input
                          type="checkbox"
                          checked={selectedVillages.includes(village.id)}
                          disabled={
                            !selectedVillages.includes(village.id) &&
                            selectedVillages.length >= 40
                          }
                          onChange={(e) =>
                            SV((current) =>
                              e.target.checked
                                ? [...current, village.id]
                                : current.filter((id) => id !== village.id),
                            )
                          }
                        />
                        <span>
                          {village.name} ·{" "}
                          {village.relation === "friendly"
                            ? "dost"
                            : village.relation === "enemy"
                              ? "düşman"
                              : "bağımsız"}{" "}
                          · en fazla {village.cap} · {village.tierName} (
                          {village.unitCost} dinar/asker)
                        </span>
                      </label>
                    ))}
                </section>
                <small>
                  Her köy için ayrı 1–üst sınır zar atılır. Alınmayan köyler her
                  kampanya ayında bir kıdem seviyesi kazanır; elit seviyesi
                  aşılmaz.
                </small>
                {recruitmentResult && (
                  <section className="admin-account-list" aria-live="polite">
                    <h3>
                      Sonuç: {recruitmentResult.recruited} asker ·{" "}
                      {recruitmentResult.totalCost} dinar
                    </h3>
                    {recruitmentResult.items.map((item, index) => (
                      <div key={`${item.village}-${index}`}>
                        {item.village}: {item.recruited}/{item.requested}{" "}
                        {item.tierName} · {item.totalCost} dinar
                      </div>
                    ))}
                  </section>
                )}
              </>
            )}
            {mode === "delegate_training" && (
              <>
                <div className="form-caption">
                  Her kampanya ayında otomatik uygulanacak eğitim emrini
                  belirleyin. Hazine belirtilen tutara yetmezse o ay eğitim
                  atlanır; sonraki ay tekrar denenir.
                </div>
                <div className="form-grid">
                  <label>
                    Aylık yetiştirilecek asker
                    <input
                      name="monthlySoldiers"
                      type="number"
                      min="0"
                      max="1000000000"
                      required
                      defaultValue={
                        delegates.find((d) => d.id === delegateId)?.training
                          ?.monthlySoldiers || 0
                      }
                    />
                  </label>
                  <label>
                    Aylık kesilecek dinar
                    <input
                      name="monthlyCost"
                      type="number"
                      min="0"
                      max="1000000000000"
                      required
                      defaultValue={
                        delegates.find((d) => d.id === delegateId)?.training
                          ?.monthlyCost || 0
                      }
                    />
                  </label>
                </div>
                <label>
                  Birlik adı
                  <input
                    name="troopType"
                    maxLength="100"
                    defaultValue={
                      delegates.find((d) => d.id === delegateId)?.training
                        ?.troopType || ""
                    }
                    placeholder="Örn. Eğitimli İmparatorluk Piyadesi"
                  />
                </label>
                <small>
                  Asker miktarını 0 yapıp kaydederseniz talimat kaldırılır.
                </small>
              </>
            )}
            {mode === "delegate_create" && (
              <label>
                Delege şifresi
                <input
                  name="password"
                  value={generatedPassword}
                  onChange={(e) => GP(e.target.value)}
                  minLength="8"
                  maxLength="200"
                  placeholder="Boş bırakılırsa otomatik üretilir"
                />
              </label>
            )}
            {mode === "delegate_reset" && (
              <label>
                Yeni şifre
                <input
                  name="password"
                  value={generatedPassword}
                  onChange={(e) => GP(e.target.value)}
                  minLength="8"
                  maxLength="200"
                  placeholder="Boş bırakılırsa otomatik üretilir"
                />
              </label>
            )}
            {(mode === "delegate_create" || mode === "delegate_reset") && (
              <button
                type="button"
                className="secondary"
                onClick={randomPassword}
              >
                Rastgele şifre üret
              </button>
            )}
          </>
        )}
        {tab === "finance" && (
          <>
            {mode === "payroll" && financeReport && (
              <section className="admin-account-list">
                <h3>
                  Gelir-gider özeti · {financeReport.campaignDate}
                </h3>
                <p>
                  Bu ayın ödemesi:{" "}
                  {financeReport.payrollProcessed
                    ? `işlendi (${dateFmt(financeReport.payrollAt)})`
                    : "henüz işlenmedi"}
                </p>
                <p>
                  Toplam gelir {financeReport.totals.income} · toplam gider{" "}
                  {financeReport.totals.expenses} · net{" "}
                  {financeReport.totals.net} dinar
                </p>
                <ul>
                  {financeReport.items.map((item) => (
                    <li key={item.id}>
                      <strong>{item.name}</strong> · {item.finance.cityCount}{" "}
                      şehir · {item.finance.castleCount} kale ·{" "}
                      {item.finance.villageCount} köy · gelir{" "}
                      {item.finance.income} · gider {item.finance.expenses} ·
                      net {item.finance.net} · hazine {item.money}
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {mode === "finance_ledger" && (
              <section className="admin-account-list">
                <h3>Mali hareketler</h3>
                {financeLedger.length ? (
                  <ul>
                    {financeLedger.map((entry) => (
                      <li key={entry.id}>
                        {dateFmt(entry.createdAt)} · {entry.delegate} ·{" "}
                        {entry.kind} · {entry.amount} dinar
                        {entry.fee ? ` · ücret ${entry.fee}` : ""}
                        {entry.counterparty
                          ? ` · karşı taraf ${entry.counterparty}`
                          : ""}
                        {entry.details?.income != null
                          ? ` · gelir ${entry.details.income}, gider ${entry.details.expenses}`
                          : ""}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p>Henüz mali hareket yok.</p>
                )}
              </section>
            )}
          </>
        )}
        {tab === "system" && (
          <>
            {mode === "campaign" && (
              <div className="form-grid">
                <label>
                  Senaryo adı
                  <input
                    name="name"
                    defaultValue={w.name}
                    required
                    maxLength="80"
                  />
                </label>
                <label>
                  Kampanya tarihi
                  <input
                    name="date"
                    defaultValue={w.date}
                    required
                    maxLength="60"
                  />
                </label>
              </div>
            )}
            {mode === "backup_restore" && (
              <label>
                Bağımsız yedek
                <select required name="key">
                  <option value="">Yedek seçin</option>
                  {backups.map((b) => (
                    <option key={b.key} value={b.key}>
                      {b.name} · {dateFmt(b.time)} · #{b.rev}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {["snapshot", "backup"].includes(mode) && (
              <label>
                Kayıt adı
                <input
                  required
                  name="name"
                  placeholder="Örn. Birinci günün sonu"
                  maxLength="80"
                />
              </label>
            )}
            {mode === "restore" && (
              <label>
                Geri yüklenecek kayıt
                <select required name="rev">
                  <option value="">Kayıt seçin</option>
                  {archive.saved
                    .filter((e) => e.rev < rev)
                    .map((e) => (
                      <option key={e.rev} value={e.rev}>
                        {e.title} · #{e.rev}
                      </option>
                    ))}
                  {archive.days
                    .filter((d) => d.rev < rev)
                    .map((d) => (
                      <option key={d.day} value={d.rev}>
                        Otomatik yedek · {d.day} · #{d.rev}
                      </option>
                    ))}
                </select>
              </label>
            )}
            {mode === "export" && (
              <a href="/api/export" download className="primary">
                <Download size={16} />
                Güncel senaryoyu indir (.json)
              </a>
            )}
            {mode === "import" && (
              <label>
                Senaryo dosyası
                <input
                  type="file"
                  accept=".json,application/json"
                  onChange={async (e) => {
                    try {
                      const f = e.target.files[0];
                      if (!f) return;
                      if (f.size > 1400000)
                        throw Error("Dosya 1,4 MB sınırını aşıyor.");
                      const v = JSON.parse(await f.text());
                      if (v.format !== "calradia-scenario/1")
                        throw Error("Calradia senaryo dosyası seçin.");
                      F(v);
                      E("");
                    } catch (x) {
                      F(null);
                      E(x.message);
                    }
                  }}
                />
              </label>
            )}
            {mode === "undo" && (
              <p>Güncel kayıt #{rev}. Bir önceki siyasi duruma döner.</p>
            )}
            {mode === "admin" && (
              <>
                <label>
                  Yeni yönetici adı
                  <input
                    required
                    name="username"
                    autoComplete="off"
                    pattern="[A-Za-z0-9_.-]{3,40}"
                  />
                </label>
                <label>
                  Yeni şifre
                  <input
                    required
                    name="password"
                    type="password"
                    minLength="4"
                    maxLength="200"
                    autoComplete="new-password"
                  />
                </label>
                <section className="admin-account-list">
                  <h3>Kayıtlı yönetici kullanıcı adları ({adminAccounts.length})</h3>
                  {adminAccounts.length ? (
                    <ul>
                      {adminAccounts.map((account) => (
                        <li key={account.username}>
                          <span>{account.username}</span>
                          {account.username.toLowerCase() ===
                          currentAdmin?.toLowerCase() ? (
                            <small> (aktif oturum)</small>
                          ) : (
                            <button
                              type="button"
                              className="secondary"
                              onClick={() =>
                                S({
                                  type: "admin_delete",
                                  payload: { username: account.username },
                                  rev,
                                })
                              }
                            >
                              Hesabı sil
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p>Henüz yönetici hesabı bulunamadı.</p>
                  )}
                  <small>Güvenlik için parolalar ve parola hashleri burada gösterilmez.</small>
                </section>
              </>
            )}
          </>
        )}
        {err && (
          <p role="alert" className="error">
            {err}
          </p>
        )}
        {stash ? (
          <div className="confirm-box" role="alert">
            <strong>İşlemi onayla</strong>
            <p>{confirmText}</p>
            <div className="button-row">
              <button
                type="button"
                className="secondary"
                disabled={busy}
                onClick={() => S(null)}
              >
                Vazgeç
              </button>
              <button
                type="button"
                className="primary"
                disabled={busy}
                onClick={submit}
              >
                {busy ? "Kaydediliyor…" : "Onayla ve kaydet"}
              </button>
            </div>
          </div>
        ) : (
          mode !== "export" &&
          mode !== "finance_ledger" && (
            <button
              className="primary"
              disabled={
                (mode === "undo" && rev === 0) ||
                (mode === "payroll" &&
                  (!financeReport || financeReport.payrollProcessed))
              }
            >
              {mode === "payroll" && financeReport?.payrollProcessed
                ? "Bu ay işlendi"
                : labels[mode]}
            </button>
          )
        )}
      </form>
    </Modal>
  );
}
