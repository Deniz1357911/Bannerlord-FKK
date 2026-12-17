import React, {
  useState,
  useMemo,
  useRef,
  useEffect,
  useCallback,
} from "react";
import { createRoot } from "react-dom/client";
import {
  Map as MapIcon,
  Flag,
  ChartNoAxesColumnIncreasing,
  ScrollText,
  KeyRound,
  LogOut,
  ChevronRight,
  ChevronDown,
  Globe2,
  CalendarDays,
  MapPinned,
  Castle,
  House,
  Landmark,
  Shield,
  Network,
  BookOpen,
  History,
  Swords,
  ArrowLeft,
  Layers3,
  Info,
  Check,
  X,
  LocateFixed,
  Compass,
  WifiOff,
  Clock3,
  Eye,
  PanelLeftOpen,
  PanelRightOpen,
  SlidersHorizontal,
  Feather,
  MapPin,
} from "lucide-react";
import { CampaignMap } from "./Map.jsx";
import { Login, Admin } from "./Admin.jsx";
import { Chronicle, Statistics, Sources } from "./Archive.jsx";
import {
  apiFetch,
  IconButton,
  RealmName,
  typeIcons,
  typeNames,
  statuses,
  owner,
  activeSiege,
  fmt,
  percent,
  crest,
  dateFmt,
  EventInfo,
  Modal,
} from "./common.jsx";
import { statsFor } from "../server/constants.js";

function Realms({ w, stats, choice, choose, openStats, admin, newRealm }) {
  const [expanded, E] = useState(false);
  return (
    <aside className={"panel realms" + (expanded ? " expanded" : "")}>
      <div className="panel-heading">
        <span className="heading-icon">
          <Flag />
        </span>
        <h2>Krallıklar</h2>
        <span className="number">{w.kingdoms.length}</span>
      </div>
      <div className="realm-content">
        <div className="realm-list">
          {w.kingdoms.map((k) => (
            <button
              key={k.id}
              className={"realm-row" + (choice === k.id ? " active" : "")}
              onClick={() => choose(choice === k.id ? null : k.id)}
              aria-pressed={choice === k.id}
            >
              <img src={crest(k)} alt="" />
              <span className="realm-info">
                <strong>{k.name}</strong>
                <span className="realm-bar">
                  <i
                    style={{
                      background: k.color,
                      width: stats[k.id].percent + "%",
                    }}
                  />
                </span>
              </span>
              <span className="share">{percent(stats[k.id].percent)}</span>
            </button>
          ))}
        </div>
        {admin && (
          <button className="link-action" onClick={newRealm}>
            <Flag size={14} />
            Krallık oluştur
          </button>
        )}
        <button className="side-stats" onClick={openStats}>
          <ChartNoAxesColumnIncreasing size={15} />
          İstatistikleri gör
          <ChevronRight size={14} />
        </button>
        <div className="legend">
          <h3>Harita anahtarı</h3>
          {Object.entries(typeIcons).map(([id, I]) => (
            <div key={id}>
              <span className={"marker-key " + id}>
                {id === "town" ? (
                  <Landmark size={12} />
                ) : id === "castle" ? (
                  "◆"
                ) : (
                  "●"
                )}
              </span>
              {typeNames[id]}
            </div>
          ))}
        </div>
      </div>
    </aside>
  );
}
function Inspector({
  s,
  w,
  by,
  realms,
  stats,
  kingdom,
  select,
  openHistory,
  clearRealm,
  atlas,
  edit,
  admin,
  captures,
}) {
  const k = s ? realms[owner(s, by)] : null,
    r = s
      ? w.shapes[s.type === "village" ? s.parentId : s.id] ||
        atlas.regions.find(
          (r) => r.settlementId === (s.type === "village" ? s.parentId : s.id),
        )
      : null;
  const villages = s
      ? w.settlements.filter((v) => v.parentId === s.id && !v.disabled)
      : [],
    old = s
      ? [...w.kingdoms, ...w.retired].find((k) => k.id === s.initialOwner)
      : null;
  return (
    <aside className="panel inspector">
      <div className="panel-heading">
        <span className="heading-icon">
          {kingdom ? <Flag /> : <BookOpen />}
        </span>
        <h2>{kingdom ? "Krallık dosyası" : "Yerleşim dosyası"}</h2>
      </div>
      {kingdom ? (
        <div className="realm-file">
          <div className="large-crest" style={{ "--tint": kingdom.color }}>
            <img src={crest(kingdom)} alt="" />
          </div>
          <div className="detail-body">
            <div className="eyebrow">{kingdom.abbr}</div>
            <h3>{kingdom.name}</h3>
            <p>{kingdom.description}</p>
            <div className="detail-grid">
              {[
                ["Şehir", stats[kingdom.id].town],
                ["Kale", stats[kingdom.id].castle],
                ["Köy", stats[kingdom.id].village],
                ["Kara payı", percent(stats[kingdom.id].percent)],
              ].map(([l, v]) => (
                <div key={l}>
                  <span>{l}</span>
                  <strong>{v}</strong>
                </div>
              ))}
            </div>
            <p className="caption">
              Kazanılan / kaybedilen yerleşim · {stats[kingdom.id].won} /{" "}
              {stats[kingdom.id].lost}
              <br />
              Aktif kuşatma · {stats[kingdom.id].sieges}
            </p>
            <div className="realm-events">
              <h4>Son fetihler</h4>
              {captures
                .filter((e) => e.to === kingdom.id || e.from === kingdom.id)
                .slice(0, 3)
                .map((e) => (
                  <button key={e.rev} onClick={() => select(e.sid, true)}>
                    {e.title}
                  </button>
                ))}
              {!captures.some(
                (e) => e.to === kingdom.id || e.from === kingdom.id,
              ) && <small>Fetih kaydı yok.</small>}
              <h4>Aktif kuşatmalar</h4>
              {w.settlements
                .filter(
                  (p) =>
                    activeSiege(p) &&
                    (p.owner === kingdom.id || p.siege.attacker === kingdom.id),
                )
                .map((p) => (
                  <button key={p.id} onClick={() => select(p.id, true)}>
                    {p.name} · {statuses[p.siege.status]}
                  </button>
                ))}
              {!w.settlements.some(
                (p) =>
                  activeSiege(p) &&
                  (p.owner === kingdom.id || p.siege.attacker === kingdom.id),
              ) && <small>Aktif kuşatma yok.</small>}
            </div>
            <button onClick={clearRealm} className="secondary">
              <ArrowLeft size={14} />
              Yerleşim dosyası
            </button>
          </div>
        </div>
      ) : s ? (
        <>
          <div className="vignette">
            <img
              src={"/assets/" + s.type + ".webp"}
              alt={typeNames[s.type] + " gravürü (temsili)"}
            />
            <span>
              <MapPin size={12} />
              {typeNames[s.type]}
            </span>
          </div>
          <div className="detail-body">
            <div className="detail-title">
              <h3>{s.name}</h3>
              <span className={"status-pill " + (s.siege?.status || "normal")}>
                <i />
                {statuses[s.siege?.status] || "Normal"}
              </span>
            </div>
            <div className="detail-label">Mevcut sahip</div>
            <div className="owner-box">
              <img src={crest(k)} alt="" />
              <strong>
                {owner(s, by) === "independent"
                  ? "Bağımsız bölge"
                  : k?.name}
              </strong>
            </div>
            {s.type === "village" ? (
              <>
                <div className="detail-label">Bağlı merkez</div>
                <button
                  className="village-jump"
                  onClick={() => select(s.parentId, true)}
                >
                  <Castle size={14} />
                  {by[s.parentId]?.name}
                  <ChevronRight size={13} />
                </button>
                <p className="caption">
                  {s.override
                    ? "Özel senaryo sahipliği"
                    : "Sahipliği bağlı merkezden alır."}
                </p>
              </>
            ) : (
              <>
                <div className="detail-label">
                  Bağlı köyler <span>{villages.length}</span>
                </div>
                <div className="villages">
                  {villages.map((v) => (
                    <button key={v.id} onClick={() => select(v.id, true)}>
                      <House size={14} />
                      {v.name}
                    </button>
                  ))}
                  {!villages.length && <small>Bağlı köy yok.</small>}
                </div>
              </>
            )}
            {activeSiege(s) && (
              <div className="siege-info">
                <Swords size={15} />
                <div>
                  <strong>{realms[s.siege.attacker]?.name} kuşatması</strong>
                  <small>{dateFmt(s.siege.start)}</small>
                  {s.siege.note && <p>{s.siege.note}</p>}
                </div>
              </div>
            )}
            <div className="region-line">
              <span>Bölge alanı</span>
              <b>{fmt(r?.area)} br²</b>
            </div>
            <small className="approx">Tahmini kontrol sınırı</small>
            <details className="more-info">
              <summary>Yerleşim bilgileri</summary>
              <p>
                Başlangıç sahibi · {old?.name || s.initialOwner}
                <br />
                Atlas konumu · {fmt(s.x)}, {fmt(s.y)}
                <br />
                {s.source === "atlas"
                  ? "Oyun verisinden doğrulandı"
                  : "Kriz ekibi tarafından düzenlendi"}
              </p>
            </details>
            <button className="outline-gold" onClick={() => openHistory(s)}>
              <History size={15} />
              Yerleşim tarihçesi
            </button>
            {admin && (
              <button
                className="link-action"
                onClick={() => edit(s.type === "village" ? "place" : "land")}
              >
                <KeyRound size={14} />
                Yerleşimi yönet
              </button>
            )}
          </div>
        </>
      ) : (
        <div className="empty-selection">
          <Compass size={30} />
          <h3>Yerleşim seç</h3>
          <p>Haritada bir şehir, kale ya da köye dokun.</p>
        </div>
      )}
    </aside>
  );
}
function App() {
  const [atlas, A] = useState(null),
    [live, L] = useState(null),
    [snapshot, SH] = useState(null),
    [session, S] = useState({ username: null, canSetup: false }),
    [status, C] = useState("connecting"),
    [err, E] = useState("");
  const [selected, Sel] = useState(null),
    [realm, R] = useState(null),
    [focus, F] = useState(null),
    [modal, M] = useState(null),
    [pick, P] = useState(false),
    [picked, PP] = useState(null),
    [toast, T] = useState(""),
    [mobilePanel, MP] = useState(null);
  const [animations, AN] = useState(() => {
    try {
      return (
        localStorage.getItem("calradia-animations") !== "off" &&
        !matchMedia("(prefers-reduced-motion: reduce)").matches
      );
    } catch {
      return true;
    }
  });
  const latestRef = useRef(-1),
    timer = useRef(null),
    historyToken = useRef(0);
  const sync = useCallback(async () => {
    const d = await apiFetch("state");
    if (d.rev >= latestRef.current) {
      latestRef.current = d.rev;
      L(d);
    }
    return d;
  }, []);
  const boot = useCallback(async () => {
    E("");
    try {
      const [a, d, u] = await Promise.all([
        apiFetch("atlas"),
        sync(),
        apiFetch("session"),
      ]);
      A(a);
      S(u);
      Sel(
        (v) =>
          v ||
          d.world.settlements.find((s) => s.name === "Poros" && !s.disabled)
            ?.id ||
          d.world.settlements[0]?.id,
      );
    } catch (e) {
      E(e.message);
    }
  }, [sync]);
  useEffect(() => {
    boot();
    return () => clearTimeout(timer.current);
  }, [boot]);
  const ready = !!live && !!atlas;
  useEffect(() => {
    if (!ready) return;
    let stopped = false,
      healthy = Date.now(),
      es = null,
      fetching = false,
      offline = false,
      cycleAt = 0;
    function good() {
      if (stopped) return;
      healthy = Date.now();
      offline = false;
      C("live");
    }
    async function check(number) {
      if (stopped || fetching) return;
      fetching = true;
      try {
        if (number == null) {
          const h = await apiFetch("head");
          number = h.rev;
        }
        if (number > latestRef.current) await sync();
        if (!stopped) {
          if (offline) C("poll");
          else good();
        }
      } catch {
        if (!stopped) C("offline");
      } finally {
        fetching = false;
      }
    }
    function connect() {
      try {
        es = new EventSource("/api/live?since=" + latestRef.current);
        es.onopen = () => {
          good();
          check(null);
        };
        es.addEventListener("heartbeat", (e) => {
          good();
          check(Number(e.data));
        });
        es.addEventListener("revision", (e) => {
          good();
          check(Number(e.data));
        });
        es.addEventListener("cycle", () => {
          cycleAt = Date.now();
        });
        es.onerror = () => {
          if (stopped || Date.now() - cycleAt < 4500) return;
          offline = true;
          C("connecting");
        };
      } catch {
        offline = true;
        C("poll");
      }
    }
    connect();
    const t = setInterval(() => {
      if (Date.now() - healthy > 9000 || offline) check(null);
    }, 3500);
    const resume = () => {
      if (!document.hidden) check(null);
    };
    window.addEventListener("online", resume);
    document.addEventListener("visibilitychange", resume);
    return () => {
      stopped = true;
      es?.close();
      clearInterval(t);
      window.removeEventListener("online", resume);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [ready, sync]);
  useEffect(() => {
    try {
      localStorage.setItem("calradia-animations", animations ? "on" : "off");
    } catch {}
  }, [animations]);
  const current = snapshot || live,
    w = current?.world,
    by = useMemo(
      () => Object.fromEntries((w?.settlements || []).map((s) => [s.id, s])),
      [w],
    ),
    realms = useMemo(
      () => Object.fromEntries((w?.kingdoms || []).map((k) => [k.id, k])),
      [w],
    ),
    stats = useMemo(() => (w && atlas ? statsFor(w, atlas) : {}), [w, atlas]);
  const notify = useCallback((m) => {
    T(m);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => T(""), 4300);
  }, []);
  const select = (id, center = false) => {
    if (id && !by[id]) return;
    Sel(id);
    R(null);
    if (center && id) F({ id, n: Date.now() });
  };
  const close = () => {
    M(null);
    P(false);
    PP(null);
  };
  async function action(type, payload, expectedRev = latestRef.current) {
    if (snapshot) throw Error("İşlem için canlı haritaya dönün.");
    try {
      const result = await apiFetch("action", {
        type,
        payload,
        rev: expectedRev,
        requestId:
          crypto.randomUUID?.() ||
          Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
            b.toString(16).padStart(2, "0"),
          ).join(""),
      });
      await sync();
      const trainingNotice = (result.trainingResults || [])
        .map((item) =>
          item.trained
            ? `${item.delegate}: ${item.trained} asker, ${item.paid} dinar`
            : `${item.delegate}: hazine yetersiz, ${item.skippedMonths} ay atlandı`,
        )
        .join(" · ");
      notify(
        [result.event?.title || "İşlem kaydedildi.", trainingNotice]
          .filter(Boolean)
          .join(" · "),
      );
    } catch (e) {
      if (e.status === 409) await sync();
      if (e.status === 401) {
        S({ username: null });
        M({ type: "login" });
      }
      throw e;
    }
  }
  async function viewRev(rev) {
    const n = ++historyToken.current;
    try {
      const d = await apiFetch("state?rev=" + rev);
      if (n !== historyToken.current) return;
      SH(d);
      R(null);
      close();
    } catch (e) {
      notify(e.message);
    }
  }
  const showAdmin = (tab = "land") => {
    PP(null);
    M({ type: session.username ? "admin" : "login", tab });
  };
  const enabled = !!session.username && !snapshot,
    s = by[selected] && !by[selected].disabled ? by[selected] : null;
  if (!ready)
    return (
      <div className="loading">
        <img src="/assets/brand.svg" alt="" />
        <h1>Calradia</h1>
        <p>{err || "Sefer haritası açılıyor…"}</p>
        {err && (
          <button onClick={boot} className="primary">
            Tekrar bağlan
          </button>
        )}
      </div>
    );
  const active = w.settlements.filter((s) => !s.disabled),
    sieges = active.filter(activeSiege),
    linkStatus = {
      live: "Canlı bağlantı",
      connecting: "Bağlanıyor",
      poll: "Eşitleniyor",
      offline: "Bağlantı kesildi",
    }[status];
  return (
    <div className="site">
      <header className="mast">
        <div className="mast-inner">
          <button
            className="brand"
            onClick={() => {
              close();
              SH(null);
              MP(null);
            }}
            aria-label="Calradia ana harita"
          >
            <img src="/assets/brand.svg" alt="" />
            <span>
              <b>CALRADIA</b>
              <small>THE GRAND CAMPAIGN</small>
            </span>
          </button>
          <nav className="mainnav" aria-label="Ana menü">
            {[
              [null, "Siyasi harita", MapIcon],
              ["history", "Tarihçe", ScrollText],
              ["stats", "İstatistikler", ChartNoAxesColumnIncreasing],
            ].map(([t, l, I]) => (
              <button
                className={
                  (!t && !["stats", "history"].includes(modal?.type)) ||
                  (t && modal?.type === t)
                    ? "active"
                    : ""
                }
                key={l}
                onClick={() => {
                  if (t) M({ type: t });
                  else {
                    close();
                    SH(null);
                  }
                }}
              >
                <I size={16} />
                <span>{l}</span>
              </button>
            ))}
          </nav>
          <a
            className="nav-allocation"
            href="/delegeler.html"
            title="Delege alokasyonları"
            aria-label="Delege alokasyonları"
          >
            <KeyRound size={16} />
            <span>Alokasyonlar</span>
          </a>
          <div className="account">
            <span className="role">
              <Eye size={14} />
              {session.username || "Delege"}
            </span>
            <button
              className="gold-button"
              onClick={() => {
                if (snapshot) SH(null);
                showAdmin();
              }}
            >
              <KeyRound size={15} />
              {session.username ? "Kriz masası" : "Kriz ekibi"}
            </button>
            {session.username && (
              <IconButton
                label="Oturumu kapat"
                onClick={async () => {
                  try {
                    await apiFetch("logout", {});
                    S({ username: null });
                    close();
                    notify("Yönetici oturumu kapandı.");
                  } catch (e) {
                    notify(e.message);
                  }
                }}
              >
                <LogOut size={16} />
              </IconButton>
            )}
          </div>
        </div>
      </header>
      <main>
        <div className="page-intro">
          <div>
            <div className="campaign-label">
              <i /> MUN KRİZ KOMİTESİ
            </div>
            <h1>Siyasi Harita</h1>
          </div>
          <div className="scenario-bar">
            <span className="live-badge">
              <i className={status === "live" ? "green" : "amber"} />
              {linkStatus}
            </span>
            <div>
              <Flag size={15} />
              <span>
                <small>Aktif senaryo</small>
                <b>{w.name}</b>
              </span>
            </div>
            <div>
              <CalendarDays size={16} />
              <span>
                <small>Kampanya tarihi</small>
                <b>{w.date}</b>
              </span>
            </div>
          </div>
        </div>
        {snapshot && (
          <div className="historic">
            <Clock3 size={16} />
            Geçmiş harita · Kayıt #{snapshot.rev} · {snapshot.world.date}
            <button
              onClick={() => {
                historyToken.current++;
                SH(null);
              }}
            >
              Canlı haritaya dön
            </button>
          </div>
        )}
        <div className="mobile-tabs">
          {[
            [null, "Harita", MapIcon],
            ["left", "Krallıklar", Flag],
            ["right", "Yerleşim", BookOpen],
          ].map(([v, l, I]) => (
            <button
              key={l}
              className={mobilePanel === v ? "active" : ""}
              onClick={() => MP(v)}
            >
              <I size={16} />
              {l}
            </button>
          ))}
        </div>
        <div className={"board " + (mobilePanel || "center")}>
          <Realms
            w={w}
            stats={stats}
            choice={realm}
            choose={(v) => {
              R(v);
              MP(null);
            }}
            openStats={() => M({ type: "stats" })}
            admin={enabled}
            newRealm={() => showAdmin("kingdom")}
          />
          <section className="map-panel panel">
            <div className="map-caption">
              <span>
                <Compass size={18} />
                <strong>Calradia Atlası</strong>
              </span>
              <span>
                <Flag size={13} />
                {w.kingdoms.length} krallık
                <i /> <MapPin size={14} />
                {active.length} yerleşim
              </span>
            </div>
            <CampaignMap
              atlas={atlas}
              w={w}
              by={by}
              realms={realms}
              selected={s?.id}
              realm={realm}
              select={(id, c) => {
                select(id, c);
                if (id && window.innerWidth <= 740) MP("right");
              }}
              focus={focus}
              history={current.history}
              captures={current.captures}
              animations={animations}
              setAnimations={AN}
              pickMode={pick}
              onPoint={(p, id) => {
                const target = by[id];
                const host = target?.type === "village" ? target.parentId : id;
                PP({ host, x: +p.x.toFixed(3), y: +p.y.toFixed(3) });
                P(false);
              }}
            />
            <div className="map-foot">
              <span>
                <Layers3 size={13} />
                Siyasi kontrol bölgeleri
              </span>
              <button onClick={() => M({ type: "sources" })}>
                <Info size={13} />
                Atlas kaynakları
              </button>
            </div>
          </section>
          <Inspector
            captures={current.captures || []}
            s={s}
            w={w}
            by={by}
            realms={realms}
            stats={stats}
            kingdom={realms[realm]}
            select={select}
            atlas={atlas}
            admin={enabled}
            clearRealm={() => R(null)}
            edit={showAdmin}
            openHistory={(s) => M({ type: "history", sid: s.id, name: s.name })}
          />
        </div>
        <div className="activity">
          <section className="bulletin">
            <div className="panel-heading">
              <span className="heading-icon">
                <ScrollText />
              </span>
              <h2>Sefer günlüğü</h2>
              <button
                className="action-link"
                onClick={() => M({ type: "history" })}
              >
                Tarihçeyi aç <ChevronRight size={14} />
              </button>
            </div>
            <div className="bulletin-rows">
              {current.history.slice(0, 3).map((e) => (
                <button
                  key={e.rev}
                  className="history-line"
                  onClick={() => M({ type: "history" })}
                >
                  <EventInfo e={e} />
                  <time>{dateFmt(e.moment)}</time>
                </button>
              ))}
            </div>
          </section>
          <section className="sieges">
            <div className="panel-heading">
              <span className="heading-icon">
                <Swords />
              </span>
              <h2>Aktif kuşatmalar</h2>
              <span className="number">{sieges.length}</span>
            </div>
            {sieges.length ? (
              <div className="siege-list">
                {sieges.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => {
                      select(p.id, true);
                      MP(null);
                    }}
                  >
                    <strong>{p.name}</strong>
                    <span>
                      {realms[p.siege.attacker]?.name} ·{" "}
                      {statuses[p.siege.status]}
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="quiet">
                <Shield size={20} />
                <p>Aktif kuşatma yok.</p>
              </div>
            )}
          </section>
        </div>
      </main>
      <footer>
        <span>
          CALRADIA <i /> THE GRAND CAMPAIGN
        </span>
        <div className="footer-actions">
          <a href="/teslim-raporu.html" target="_blank" rel="noreferrer">
            Teslim raporu
          </a>
          <a href="/Calradia_Kurulum.zip" download>
            Kurulum paketi
          </a>
          <button onClick={() => M({ type: "sources" })}>
            Harita kaynakları
          </button>
        </div>
      </footer>
      {modal?.type === "login" && (
        <Login
          session={session}
          close={close}
          done={(u) => {
            S(u);
            M({ type: "admin", tab: "land" });
            notify("Kriz masası açıldı.");
          }}
        />
      )}
      {modal?.type === "admin" && enabled && (
        <Admin
          w={w}
          by={by}
          realms={realms}
          rev={live.rev}
          selected={selected}
          currentAdmin={session.username}
          initialTab={modal.tab}
          close={close}
          apply={action}
          notify={notify}
          pick={() => {
            P(true);
            MP(null);
          }}
          picked={picked}
          suspended={pick}
        />
      )}
      {modal?.type === "history" && (
        <Chronicle
          close={close}
          sid={modal.sid}
          name={modal.name}
          view={viewRev}
          world={live.world}
          rev={live.rev}
        />
      )}
      {modal?.type === "stats" && (
        <Statistics
          w={w}
          stats={stats}
          captures={current.captures || []}
          close={close}
          focus={(id) => {
            close();
            select(id, true);
            MP(null);
          }}
        />
      )}
      {modal?.type === "sources" && <Sources close={close} />}
      {toast && (
        <div className="toast" role="status">
          <Check size={16} />
          {toast}
          <button onClick={() => T("")} aria-label="Bildirimi kapat">
            <X size={15} />
          </button>
        </div>
      )}
    </div>
  );
}
class Boundary extends React.Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <div className="loading">
        <h1>Calradia</h1>
        <p>Harita görünümü yeniden yüklenmeli.</p>
        <button className="primary" onClick={() => location.reload()}>
          Haritayı yeniden aç
        </button>
      </div>
    ) : (
      this.props.children
    );
  }
}
createRoot(document.getElementById("root")).render(
  <Boundary>
    <App />
  </Boundary>,
);
