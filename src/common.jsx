import React, { useEffect, useRef } from "react";
import {
  X,
  Landmark,
  Castle,
  House,
  Shield,
  Swords,
  ScrollText,
  Flag,
  Archive,
  Route,
  History,
  Check,
} from "lucide-react";
export const typeNames = { town: "Şehir", castle: "Kale", village: "Köy" };
export const typeIcons = { town: Landmark, castle: Castle, village: House };
export const statuses = {
  normal: "Normal",
  siege: "Kuşatma altında",
  blockade: "Abluka altında",
  battle: "Çatışma devam ediyor",
  contested: "Kontrol tartışmalı",
  captured: "Fetih tamamlandı",
};
export const activeSiege = (s) =>
  ["siege", "blockade", "battle", "contested"].includes(s.siege?.status);
export const fmt = (n) =>
  Number(n || 0).toLocaleString("tr-TR", { maximumFractionDigits: 1 });
export const percent = (n) =>
  "%" +
  Number(n || 0).toLocaleString("tr-TR", {
    maximumFractionDigits: 1,
    minimumFractionDigits: 1,
  });
export const dateFmt = (s) =>
  s
    ? new Intl.DateTimeFormat("tr-TR", {
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Europe/Istanbul",
      }).format(new Date(s))
    : "";
export const owner = (s, by) =>
  s.type === "village"
    ? s.override === "independent"
      ? "independent"
      : s.override || by[s.parentId]?.owner
    : s.owner;
export const normalize = (s) =>
  String(s || "")
    .toLocaleLowerCase("tr")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replaceAll("ı", "i");
export const crest = (k) => "/assets/" + (k?.emblem || "brand") + ".svg";
export const eventIcon = (t) =>
  t === "conquest"
    ? Swords
    : t === "siege"
      ? Shield
      : t.startsWith("kingdom")
        ? Flag
        : t === "snapshot"
          ? Archive
          : t === "undo" || t === "restore"
            ? History
            : t === "start"
              ? Flag
              : ScrollText;
export function IconButton({ label, children, ...rest }) {
  return (
    <button
      type="button"
      className="iconbtn"
      aria-label={label}
      title={label}
      {...rest}
    >
      {children}
    </button>
  );
}
export function RealmName({ k, small }) {
  return k ? (
    <span className={"realm-name" + (small ? " small" : "")}>
      <i style={{ background: k.color }} />
      {k.name}
    </span>
  ) : (
    <span>—</span>
  );
}
export function Modal({
  title,
  onClose,
  children,
  wide = false,
  suspended = false,
}) {
  const dialog = useRef(null);
  useEffect(() => {
    const d = dialog.current;
    if (d && !d.open && !suspended) d.showModal();
    return () => {
      if (d?.open) d.close();
    };
  }, [suspended]);
  return (
    <dialog
      ref={dialog}
      className={wide ? "modal wide" : "modal"}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialog.current) {
          const r = dialog.current.getBoundingClientRect();
          if (
            e.clientX < r.left ||
            e.clientX > r.right ||
            e.clientY < r.top ||
            e.clientY > r.bottom
          )
            onClose();
        }
      }}
    >
      <div className="modal-head">
        <h2>{title}</h2>
        <IconButton label="Pencereyi kapat" onClick={onClose}>
          <X />
        </IconButton>
      </div>
      <div className="modal-body">{children}</div>
    </dialog>
  );
}
export async function apiFetch(path, body, signal) {
  const opts =
    body === undefined
      ? { signal }
      : {
          method: "POST",
          credentials: "same-origin",
          headers: {
            "Content-Type": "application/json",
            "X-Campaign-Request": "1",
          },
          body: JSON.stringify(body),
          signal,
        };
  const res = await fetch("/api/" + path, opts);
  let data;
  try {
    data = await res.json();
  } catch {
    throw Error("Sunucu bağlantısı kesildi.");
  }
  if (!res.ok) {
    const e = Error(data.error || "İstek tamamlanamadı.");
    e.status = res.status;
    throw e;
  }
  return data;
}
export function EventInfo({ e }) {
  const I = eventIcon(e.type);
  return (
    <>
      <span className={"event-ico " + e.type}>
        <I size={17} />
      </span>
      <span className="event-copy">
        <strong>{e.title}</strong>
        <small>
          {e.fromName && e.toName ? e.fromName + " → " + e.toName + " · " : ""}
          {e.gameDate || "Kampanya"} · {e.actor}
        </small>
      </span>
    </>
  );
}
