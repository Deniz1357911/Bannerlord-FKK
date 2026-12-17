import React, {
  useState,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useCallback,
} from "react";
import {
  Plus,
  Minus,
  Maximize,
  Minimize,
  Layers,
  LocateFixed,
  Search,
  X,
  ChevronDown,
  Flag,
  Mountain,
  Check,
  Compass,
  Map as MapIcon,
} from "lucide-react";
import {
  IconButton,
  typeIcons,
  typeNames,
  owner,
  normalize,
  activeSiege,
} from "./common.jsx";
const keys = [
  ["political", "Siyasi renkler"],
  ["borders", "Krallık sınırları"],
  ["town", "Şehirler"],
  ["castle", "Kaleler"],
  ["village", "Köyler"],
  ["labels", "Yerleşim adları"],
  ["sieges", "Kuşatmalar"],
  ["recent", "Son fetihler"],
  ["geography", "Yeryüzü şekilleri"],
  ["highlight", "Seçili krallığın toprakları"],
];
const BASE = {
  political: true,
  borders: true,
  town: true,
  castle: true,
  village: true,
  labels: true,
  sieges: true,
  recent: true,
  geography: true,
  highlight: true,
};
const famous = new Set([
  "Poros",
  "Pravend",
  "Marunath",
  "Balgard",
  "Makeb",
  "Sanala",
  "Ortysia",
  "Lycaron",
  "Saneopa",
  "Epicrotea",
  "Husn Fulq",
  "Varcheg",
  "Ortongard",
  "Charas",
  "Quyaz",
  "Amitatys",
]);
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const identifier = (k) => k.toLocaleUpperCase("tr");
function Marker({ s, size, scale, selected, color, showName, war, recent }) {
  const I = typeIcons[s.type],
    d = size * 1.04;
  return (
    <g
      data-place={s.id}
      className={
        "mark " + (selected ? "selected " : "") + (recent ? "conquered" : "")
      }
      transform={"translate(" + s.x + " " + s.y + ") scale(" + 1 / scale + ")"}
      aria-label={s.name}
    >
      <title>{s.name + " · " + typeNames[s.type]}</title>
      <circle r={Math.max(9, size)} fill="transparent" />
      {recent && <circle className="conquest-ring" r={size + 3} />}
      {war && (
        <circle
          r={size + 3}
          stroke="#f47e58"
          strokeDasharray="3 2"
          strokeWidth="2"
          fill="transparent"
        />
      )}
      {selected && (
        <>
          <circle r={size + 6} fill="none" stroke="#fff1b0" strokeWidth="1.5" />
          <circle r={size + 10} fill="none" stroke="#f8d982" opacity=".62" />
        </>
      )}
      {s.type === "town" || selected ? (
        <>
          <circle
            r={size * 0.72}
            fill="#332f25"
            stroke="#f3df9f"
            strokeWidth="1"
          />
          <I
            x={-d / 2}
            y={-d / 2}
            width={d}
            height={d}
            color="#f9e5aa"
            strokeWidth="1.85"
          />
        </>
      ) : s.type === "castle" ? (
        <path
          d={
            "M0 " +
            -size * 0.7 +
            " L" +
            size * 0.64 +
            " 0 0 " +
            size * 0.7 +
            " " +
            -size * 0.64 +
            " 0Z"
          }
          fill={color}
          stroke="#322d24"
          strokeWidth="1.1"
        />
      ) : (
        <circle
          r={size * 0.53}
          fill="#e9dfb9"
          stroke="#4b4432"
          strokeWidth="1"
        />
      )}
      {showName && (
        <text className="place-label" y={size + 10} textAnchor="middle">
          {s.name}
        </text>
      )}
    </g>
  );
}
export function CampaignMap({
  atlas,
  w,
  by,
  realms,
  selected,
  realm,
  select,
  focus,
  history,
  captures,
  animations,
  setAnimations,
  setLayersApi,
  onPoint,
  pickMode,
}) {
  const wrap = useRef(null),
    svg = useRef(null),
    search = useRef(null),
    points = useRef(new Map()),
    moved = useRef(false),
    last = useRef(null),
    frame = useRef(0);
  const [dims, setDims] = useState({ w: 800, h: 600 }),
    [view, setView] = useState({ x: 755, y: 635, k: 1 }),
    viewRef = useRef(view);
  const [layers, setLayers] = useState(() => {
    try {
      return {
        ...BASE,
        ...JSON.parse(localStorage.getItem("calradia-layers-v1") || "{}"),
      };
    } catch {
      return BASE;
    }
  });
  const [open, setOpen] = useState(false),
    [q, setQ] = useState(""),
    [full, setFull] = useState(false);
  const [W, H] = atlas.viewBox.slice(2),
    base = Math.max(dims.w / W, dims.h / H),
    scale = base * view.k;
  const vw = dims.w / scale,
    vh = dims.h / scale;
  const update = useCallback(
    (v) => {
      const k = clamp(v.k, 0.67, 9),
        width = dims.w / (base * k),
        height = dims.h / (base * k);
      const out = {
        k,
        x: clamp(
          v.x,
          Math.min(W * 0.5, 0.4 * width),
          Math.max(W * 0.5, W - 0.4 * width),
        ),
        y: clamp(
          v.y,
          Math.min(H * 0.5, 0.4 * height),
          Math.max(H * 0.5, H - 0.4 * height),
        ),
      };
      viewRef.current = out;
      if (!frame.current)
        frame.current = requestAnimationFrame(() => {
          frame.current = 0;
          setView(viewRef.current);
        });
    },
    [base, dims, W, H],
  );
  useLayoutEffect(() => {
    const el = wrap.current,
      r = new ResizeObserver((entries) => {
        const box = entries[0].contentRect;
        if (box.width && box.height) setDims({ w: box.width, h: box.height });
      });
    r.observe(el);
    return () => {
      r.disconnect();
      cancelAnimationFrame(frame.current);
    };
  }, []);
  const zoom = useCallback(
    (ratio, px = dims.w / 2, py = dims.h / 2) => {
      const v = viewRef.current,
        k = clamp(v.k * ratio, 0.67, 9);
      update({
        k,
        x: v.x + ((px - dims.w / 2) / base) * (1 / v.k - 1 / k),
        y: v.y + ((py - dims.h / 2) / base) * (1 / v.k - 1 / k),
      });
    },
    [dims, base, update],
  );
  useEffect(() => {
    const el = svg.current;
    const wheel = (e) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      zoom(
        Math.exp(-clamp(e.deltaY, -130, 130) * 0.0024),
        e.clientX - rect.left,
        e.clientY - rect.top,
      );
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [zoom]);
  useEffect(() => {
    if (!focus?.id) return;
    const s = by[focus.id];
    if (s) update({ k: Math.max(2.25, viewRef.current.k), x: s.x, y: s.y });
  }, [focus]);
  useEffect(() => {
    try {
      localStorage.setItem("calradia-layers-v1", JSON.stringify(layers));
    } catch {}
  }, [layers]);
  useEffect(() => {
    const esc = (e) => {
      if (e.key === "/" && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) {
        e.preventDefault();
        search.current?.focus();
      }
      if (e.key === "Escape") {
        setOpen(false);
        setQ("");
        setFull(false);
      }
    };
    const fullscreen = () => setFull(!!document.fullscreenElement);
    document.addEventListener("keydown", esc);
    document.addEventListener("fullscreenchange", fullscreen);
    return () => {
      document.removeEventListener("keydown", esc);
      document.removeEventListener("fullscreenchange", fullscreen);
    };
  }, []);
  const shown = useMemo(
    () => w.settlements.filter((s) => !s.disabled),
    [w.settlements],
  );
  const regionMap = useMemo(
    () => Object.fromEntries(atlas.regions.map((r) => [r.settlementId, r])),
    [atlas],
  );
  const shapes = useMemo(
    () => (shown.length ? Object.entries({ ...regionMap, ...w.shapes }) : []),
    [regionMap, w.shapes, shown],
  );
  const hits = q.trim()
    ? shown
        .filter((s) => normalize(s.name).includes(normalize(q)))
        .sort(
          (a, b) =>
            Number(!normalize(a.name).startsWith(normalize(q))) -
            Number(!normalize(b.name).startsWith(normalize(q))),
        )
        .slice(0, 9)
    : [];
  const selectedS = by[selected],
    selectedFief =
      selectedS?.type === "village" ? selectedS.parentId : selected;
  const lastFiefs = useMemo(
    () =>
      new Set(
        (captures || history)
          .filter((e) => e.type === "conquest")
          .slice(0, 5)
          .map((e) => e.sid),
      ),
    [history, captures],
  );
  const labels = useMemo(() => {
    const locs = [],
      order = [...shown]
        .filter(
          (s) =>
            layers[s.type] &&
            (s.type === "town" ||
              view.k >= (s.type === "castle" ? 1.6 : 2.65) ||
              s.id === selected),
        )
        .sort(
          (a, b) =>
            (b.id === selected) - (a.id === selected) ||
            famous.has(b.name) - famous.has(a.name) ||
            (a.type === "town" ? 0 : a.type === "castle" ? 1 : 2) -
              (b.type === "town" ? 0 : b.type === "castle" ? 1 : 2),
        );
    const allowed = new Set();
    for (const s of order) {
      if (view.k < 1.22 && s.id !== selected && !famous.has(s.name)) continue;
      const x = (s.x - view.x) * scale + dims.w / 2,
        y = (s.y - view.y) * scale + dims.h / 2 + 14,
        wd = Math.max(27, Math.min(140, s.name.length * 6.15));
      if (x < 0 || y < 0 || x > dims.w || y > dims.h) continue;
      const box = [x - wd / 2 - 3, y - 9, x + wd / 2 + 3, y + 3];
      if (
        locs.some(
          (r) =>
            box[0] < r[2] && box[2] > r[0] && box[1] < r[3] && box[3] > r[1],
        )
      )
        continue;
      locs.push(box);
      allowed.add(s.id);
    }
    return allowed;
  }, [shown, layers, view, scale, dims, selected]);
  const realmLabels = useMemo(
    () =>
      w.kingdoms
        .map((k) => {
          const ss = shown.filter((s) => s.type === "town" && s.owner === k.id);
          if (!ss.length) return null;
          const x = ss.reduce((v, s) => v + s.x, 0) / ss.length,
            y = ss.reduce((v, s) => v + s.y, 0) / ss.length;
          return { k, x, y: y - 32 };
        })
        .filter(Boolean),
    [w.kingdoms, shown],
  );
  const choose = (s, center = false) => {
    setQ("");
    setOpen(false);
    if (s) select(s.id, center);
  };
  function worldPoint(e) {
    const r = svg.current.getBoundingClientRect(),
      v = viewRef.current;
    return {
      x: v.x + (e.clientX - r.left - dims.w / 2) / (v.k * base),
      y: v.y + (e.clientY - r.top - dims.h / 2) / (v.k * base),
    };
  }
  function down(e) {
    if (e.button !== 0) return;
    setOpen(false);
    setQ("");
    const mp = points.current;
    if (!mp.size) moved.current = false;
    mp.set(e.pointerId, {
      x: e.clientX,
      y: e.clientY,
      sx: e.clientX,
      sy: e.clientY,
    });
    if (mp.size > 1) moved.current = true;
    svg.current.setPointerCapture(e.pointerId);
    last.current = null;
  }
  function move(e) {
    const mp = points.current,
      p = mp.get(e.pointerId);
    if (!p) return;
    const prev = { ...p };
    p.x = e.clientX;
    p.y = e.clientY;
    const pts = [...mp.values()],
      v = viewRef.current;
    if (pts.length === 2) {
      moved.current = true;
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y),
        mx = (pts[0].x + pts[1].x) / 2,
        my = (pts[0].y + pts[1].y) / 2;
      if (last.current && dist > 0) {
        const r = svg.current.getBoundingClientRect(),
          k = clamp((v.k * dist) / Math.max(1, last.current.dist), 0.67, 9);
        update({
          k,
          x:
            v.x +
            (last.current.mx - r.left - dims.w / 2) / (v.k * base) -
            (mx - r.left - dims.w / 2) / (k * base),
          y:
            v.y +
            (last.current.my - r.top - dims.h / 2) / (v.k * base) -
            (my - r.top - dims.h / 2) / (k * base),
        });
      }
      last.current = { dist, mx, my };
      return;
    }
    if (Math.hypot(p.x - p.sx, p.y - p.sy) > 5) moved.current = true;
    if (moved.current)
      update({
        ...v,
        x: v.x - (p.x - prev.x) / (base * v.k),
        y: v.y - (p.y - prev.y) / (base * v.k),
      });
  }
  function up(e, cancel = false) {
    const mp = points.current;
    if (!mp.has(e.pointerId)) return;
    mp.delete(e.pointerId);
    if (svg.current.hasPointerCapture(e.pointerId))
      svg.current.releasePointerCapture(e.pointerId);
    last.current = null;
    if (!cancel && !moved.current && !mp.size) {
      const node = document
        .elementFromPoint(e.clientX, e.clientY)
        ?.closest("[data-place]");
      const id = node?.dataset.place;
      if (pickMode) {
        onPoint(worldPoint(e), id);
        return;
      }
      if (id && by[id] && !by[id].disabled) choose(by[id]);
      else select(null, false);
    }
  }
  async function toggleFull() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await wrap.current.requestFullscreen();
    } catch {
      setFull((v) => !v);
    }
  }
  return (
    <div
      className={
        "map-shell" +
        (full ? " full" : "") +
        (!animations ? " no-animation" : "")
      }
      ref={wrap}
    >
      <svg
        ref={svg}
        className={"atlas-svg" + (pickMode ? " picking" : "")}
        role="img"
        aria-label="Calradia etkileşimli siyasi haritası"
        viewBox={[view.x - vw / 2, view.y - vh / 2, vw, vh].join(" ")}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={(e) => up(e, true)}
      >
        <rect x={-W} y={-H} width={W * 3} height={H * 3} fill="#23464b" />
        {layers.geography && (
          <image
            href="/assets/relief.webp"
            width={W}
            height={H}
            preserveAspectRatio="none"
          />
        )}
        {shapes.map(([id, r]) => {
          const k = realms[by[id]?.owner];
          if (!k) return null;
          const targeted = realm === k.id && layers.highlight;
          return (
            <path
              key={id}
              d={r.path}
              data-place={id}
              fillRule="evenodd"
              fill={
                layers.political
                  ? k.color
                  : layers.geography
                    ? "transparent"
                    : "#a7a689"
              }
              fillOpacity={
                layers.political
                  ? realm && layers.highlight
                    ? targeted
                      ? 0.72
                      : 0.18
                    : 0.48
                  : 1
              }
              stroke={
                selectedFief === id
                  ? "#fff1b5"
                  : targeted
                    ? k.color
                    : layers.borders && view.k > 1.4
                      ? "#5b5c49"
                      : "none"
              }
              strokeWidth={selectedFief === id ? 1.8 : 0.45}
              vectorEffect="non-scaling-stroke"
              className={
                (lastFiefs.has(id) && layers.recent ? "recent-fief " : "") +
                (id === selectedFief ? "picked" : "")
              }
            />
          );
        })}
        {layers.borders && (
          <g
            fill="none"
            stroke="#332d29"
            strokeWidth={1.65 / scale}
            opacity=".88"
            pointerEvents="none"
          >
            {(w.customBorders || atlas.borders)
              .filter((b) => by[b.a]?.owner !== by[b.b]?.owner)
              .map((e, i) => (
                <path key={i} d={e.path} />
              ))}
          </g>
        )}
        {layers.political && layers.labels && view.k < 1.55 && (
          <g className="map-nations" pointerEvents="none">
            {realmLabels.map(({ k, x, y }) => (
              <text
                key={k.id}
                x={x}
                y={y}
                textAnchor="middle"
                fontSize={clamp(13 / scale, 15, 27)}
              >
                {identifier(
                  k.id === "empire" && k.name === "Kalradya İmparatorluğu"
                    ? "Kalradya İmp."
                    : k.name,
                )}
              </text>
            ))}
          </g>
        )}
        {shown
          .filter(
            (s) =>
              layers[s.type] &&
              (s.type !== "village" || view.k >= 1.7 || s.id === selected),
          )
          .sort((a, b) => (a.id === selected) - (b.id === selected))
          .map((s) => (
            <Marker
              key={s.id}
              s={s}
              size={s.type === "town" ? 9 : s.type === "castle" ? 5.2 : 4}
              scale={scale}
              selected={selected === s.id}
              color={realms[owner(s, by)]?.color || "#ddd"}
              showName={layers.labels && labels.has(s.id)}
              war={layers.sieges && activeSiege(s)}
              recent={layers.recent && lastFiefs.has(s.id)}
            />
          ))}
      </svg>
      <div className="map-toolbar">
        <div className="searchbox">
          <Search size={16} />
          <input
            ref={search}
            aria-label="Yerleşim ara"
            value={q}
            placeholder="Yerleşim ara…"
            autoComplete="off"
            onChange={(e) => {
              setQ(e.target.value);
              setOpen(false);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && hits[0]) choose(hits[0], true);
            }}
          />
          {q ? (
            <button aria-label="Aramayı temizle" onClick={() => setQ("")}>
              <X size={14} />
            </button>
          ) : (
            <kbd>/</kbd>
          )}
          {q && (
            <div className="results">
              {hits.length ? (
                hits.map((s) => {
                  const I = typeIcons[s.type];
                  return (
                    <button key={s.id} onClick={() => choose(s, true)}>
                      <I size={15} />
                      <span>{s.name}</span>
                      <small>{typeNames[s.type]}</small>
                    </button>
                  );
                })
              ) : (
                <p>Yerleşim bulunamadı.</p>
              )}
            </div>
          )}
        </div>
        <div className="layer-wrap">
          <button
            className="mapbtn"
            onClick={() => {
              setOpen(!open);
              setQ("");
            }}
            aria-expanded={open}
          >
            <Layers size={16} />
            <span>Katmanlar</span>
            <ChevronDown size={13} />
          </button>
          {open && (
            <div className="layer-menu">
              <strong>Harita katmanları</strong>
              {keys.map(([k, label]) => (
                <label key={k}>
                  <input
                    type="checkbox"
                    checked={layers[k]}
                    onChange={() => setLayers((s) => ({ ...s, [k]: !s[k] }))}
                  />
                  {label}
                </label>
              ))}
              <hr />
              <label>
                <input
                  type="checkbox"
                  checked={animations}
                  onChange={() => setAnimations(!animations)}
                />
                Fetih animasyonları
              </label>
            </div>
          )}
        </div>
      </div>
      {pickMode && (
        <div className="pick-hint">Yeni yerleşimin konumuna dokunun</div>
      )}
      <div className="map-ornament" aria-hidden="true">
        <span>K</span>
        <svg viewBox="0 0 50 52">
          <path
            d="M25 2 31 25 25 49 19 25Z"
            fill="#e2d5a7"
            stroke="#3f402c"
            strokeWidth="1.4"
          />
          <path d="M25 2 25 49 19 25Z" fill="#4c523c" />
          <path d="M5 25 25 21 45 25 25 29Z" fill="#c2b783" stroke="#40432f" />
        </svg>
      </div>
      <div className="map-tools">
        <IconButton label="Yakınlaştır" onClick={() => zoom(1.35)}>
          <Plus />
        </IconButton>
        <IconButton label="Uzaklaştır" onClick={() => zoom(1 / 1.35)}>
          <Minus />
        </IconButton>
        <hr />
        <IconButton
          label="Haritayı ortala"
          onClick={() => update({ x: W / 2, y: H / 2, k: 1 })}
        >
          <LocateFixed />
        </IconButton>
        <IconButton label="Tam ekran" onClick={toggleFull}>
          {full ? <Minimize /> : <Maximize />}
        </IconButton>
      </div>
      <div className="map-meta">
        <span className="scale" />
        <span>{Math.round(55 / (scale * 2))} oyun birimi</span>
      </div>
      <span className="zoom-value">{Math.round(view.k * 100)}%</span>
    </div>
  );
}
