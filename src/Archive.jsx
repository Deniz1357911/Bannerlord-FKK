import React, { useEffect, useState } from "react";
import {
  Archive as ArchiveIcon,
  History,
  Map,
  ScrollText,
  GitCompareArrows,
  Landmark,
  Castle,
  House,
  Flag,
  Shield,
  ArrowLeft,
} from "lucide-react";
import {
  Modal,
  apiFetch,
  EventInfo,
  dateFmt,
  owner,
  crest,
  percent,
  fmt,
} from "./common.jsx";
export function Chronicle({ close, sid, name, view, world, rev }) {
  const [rows, A] = useState([]),
    [more, M] = useState(false),
    [err, E] = useState(""),
    [busy, B] = useState(false),
    [comp, C] = useState(null);
  async function load(before, replace = false) {
    B(true);
    E("");
    try {
      const d = await apiFetch(
        "history?limit=30&before=" +
          before +
          (sid ? "&sid=" + encodeURIComponent(sid) : ""),
      );
      A((old) => (replace ? d.events : old.concat(d.events)));
      M(d.more);
    } catch (e) {
      E(e.message);
    } finally {
      B(false);
    }
  }
  useEffect(() => {
    load(rev + 1, true);
  }, [sid, rev]);
  async function compare(e) {
    B(true);
    E("");
    try {
      const prev = (await apiFetch("state?rev=" + e.rev)).world,
        old = Object.fromEntries(prev.settlements.map((s) => [s.id, s])),
        now = Object.fromEntries(world.settlements.map((s) => [s.id, s])),
        newK = Object.fromEntries(
          [...world.kingdoms, ...world.retired].map((x) => [x.id, x.name]),
        ),
        oldK = Object.fromEntries(
          [...prev.kingdoms, ...prev.retired].map((x) => [x.id, x.name]),
        );
      const changes = Object.keys({ ...old, ...now }).flatMap((id) => {
        const s = now[id],
          v = old[id],
          a = v ? owner(v, old) : null,
          b = s ? owner(s, now) : null;
        return a !== b
          ? [
              {
                name: s?.name || v.name,
                from: oldK[a] || "Yeni yerleşim",
                to: newK[b] || "Kaldırıldı",
              },
            ]
          : [];
      });
      C({ e, changes });
    } catch (x) {
      E(x.message);
    } finally {
      B(false);
    }
  }
  return (
    <Modal
      title={sid ? name + " · tarihçe" : "Sefer tarihçesi"}
      wide
      onClose={close}
    >
      {comp ? (
        <>
          <button className="text-btn" onClick={() => C(null)}>
            <ArrowLeft size={15} />
            Tarihçeye dön
          </button>
          <h3>Sahiplik karşılaştırması</h3>
          <div className="compare-title">
            #{comp.e.rev} {comp.e.gameDate} → #{rev} {world.date}
          </div>
          <p>
            {comp.changes.length
              ? comp.changes.length + " yerleşimin sahibi değişti."
              : "İki kayıtta da bütün yerleşimlerin sahibi aynı."}
          </p>
          {comp.changes.length > 0 && (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Yerleşim</th>
                    <th>Önceki sahip</th>
                    <th>Güncel sahip</th>
                  </tr>
                </thead>
                <tbody>
                  {comp.changes.map((s) => (
                    <tr key={s.name}>
                      <td>{s.name}</td>
                      <td>{s.from}</td>
                      <td>{s.to}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      ) : (
        <>
          {!rows.length && !busy && (
            <p>
              {sid
                ? "Bu yerleşim için siyasi işlem kaydedilmedi."
                : "Henüz bir kayıt yok."}
            </p>
          )}
          <div className="history-list">
            {rows.map((e) => (
              <article key={e.rev}>
                <div className="history-line">
                  <EventInfo e={e} />
                  <time>
                    {dateFmt(e.moment)}
                    <small>#{e.rev}</small>
                  </time>
                </div>
                {e.note && <p>{e.note}</p>}
                {e.changes?.length > 0 && (
                  <details>
                    <summary>{e.changes.length} yerleşimin devir kaydı</summary>
                    {e.changes.map((c) => (
                      <p key={c.id}>
                        {c.name} · {c.fromName} → {c.toName}
                      </p>
                    ))}
                  </details>
                )}
                <div className="event-buttons">
                  <button onClick={() => view(e.rev)}>
                    <Map size={14} />
                    Haritada gör
                  </button>
                  {e.rev < rev && (
                    <button disabled={busy} onClick={() => compare(e)}>
                      <GitCompareArrows size={14} />
                      Güncelle karşılaştır
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
          {more && (
            <button
              className="secondary"
              disabled={busy}
              onClick={() => load(rows.at(-1).rev)}
            >
              Daha eski kayıtlar
            </button>
          )}
        </>
      )}
      {busy && <p>Yükleniyor…</p>}
      {err && <p className="error">{err}</p>}
    </Modal>
  );
}
export function Statistics({ w, stats, captures, close, focus }) {
  return (
    <Modal title="Krallık istatistikleri" wide onClose={close}>
      <div className="area-summary">
        {w.kingdoms.map((k) => (
          <i
            key={k.id}
            style={{ width: stats[k.id].percent + "%", background: k.color }}
            title={k.name}
          />
        ))}
      </div>
      <div className="table-wrap">
        <table className="stats-table">
          <thead>
            <tr>
              {[
                "Krallık",
                "Şehir",
                "Kale",
                "Köy",
                "Toplam",
                "Kara payı",
                "Alan¹",
                "+ / −",
                "Kuşatma",
              ].map((t) => (
                <th key={t}>{t}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[...w.kingdoms]
              .sort((a, b) => stats[b.id].area - stats[a.id].area)
              .map((k) => {
                const s = stats[k.id];
                return (
                  <tr key={k.id}>
                    <td>
                      <span className="table-realm">
                        <img src={crest(k)} alt="" />
                        {k.name}
                      </span>
                    </td>
                    <td>{s.town}</td>
                    <td>{s.castle}</td>
                    <td>{s.village}</td>
                    <td>{s.town + s.castle + s.village}</td>
                    <td>{percent(s.percent)}</td>
                    <td>{fmt(s.area)}</td>
                    <td>
                      {s.won} / {s.lost}
                    </td>
                    <td>{s.sieges}</td>
                  </tr>
                );
              })}
          </tbody>
        </table>
      </div>
      <p className="caption">
        ¹ Alanlar tahmini kontrol poligonlarının harita birimi² cinsinden
        ölçümüdür. Paylar, yönetilebilir toplam kara alanına göredir.
      </p>
      <h3>Son fetihler</h3>
      {captures.length ? (
        captures.map((e) => (
          <button
            className="history-line touch"
            key={e.rev}
            onClick={() => focus(e.sid)}
          >
            <EventInfo e={e} />
          </button>
        ))
      ) : (
        <p className="muted">Kampanyada henüz fetih kaydı yok.</p>
      )}
    </Modal>
  );
}
export function Sources({ close }) {
  return (
    <Modal title="Atlas kaynakları" onClose={close}>
      <div className="sources">
        <h3>Calradia, 1084</h3>
        <p>
          Ana oyun haritasındaki 53 şehir, 67 kale ve 273 köy, oyun
          koordinatlarına yerleştirildi. Köy bağlantıları ve başlangıç sahipleri
          ikinci bir veri aktarımıyla karşılaştırıldı.
        </p>
        <p>
          Arazi rölyefi, ana oyunun yükseklik ve gezinme verilerinden yeniden
          çizildi. İmparatorluğun üç oyun fraksiyonu bu MUN senaryosunda aynı
          krallığa bağlıdır.
        </p>
        <h3>Kontrol bölgeleri</h3>
        <p>
          Şehir, kale ve bağlı köylerden karada ölçülen mesafeler, tahmini idare
          sınırlarını belirler. Denizler, akarsular, göller ve gezinme ağı
          dışındaki alanlar kara payının hesabına girmez.
        </p>
        <p>
          Yerleşim dosyalarındaki gravürler ve armalar temsilîdir. Mount &amp;
          Blade II: Bannerlord, TaleWorlds Entertainment’a aittir.
        </p>
        <p>
          <a
            target="_blank"
            rel="noreferrer"
            href="https://github.com/Nobody-zz/awake-calradia-research-atlas"
          >
            AWAKE Calradia araştırma atlası
          </a>
          <br />
          <a
            target="_blank"
            rel="noreferrer"
            href="https://bannerlorddb.com/map"
          >
            BannerlordDB yerleşim haritası
          </a>
          <br />
          <a href="/kaynaklar.md" target="_blank">
            Veri sürümü, lisanslar ve doğrulama yöntemi
          </a>
        </p>
      </div>
    </Modal>
  );
}
