const error = document.getElementById("error");
const panel = document.getElementById("panel");
const login = document.getElementById("login");
const format = (n) =>
  new Intl.NumberFormat("tr-TR").format(Number(n) || 0);
let financeLoadId = 0;

function escapeHtml(v) {
  const d = document.createElement("div");
  d.textContent = String(v);
  return d.innerHTML;
}

function render(d) {
  login.hidden = true;
  panel.hidden = false;
  const troops = (d.troops || [])
    .map(
      (t) =>
        `<li><span>${format(t.count)}</span>${escapeHtml(t.type)}</li>`,
    )
    .join("");
  const training = d.training
    ? `<article class="allocation-stat allocation-cities"><span>Aylık eğitim talimatı</span><strong>${format(d.training.monthlySoldiers)} ${escapeHtml(d.training.troopType)} · ${format(d.training.monthlyCost)} dinar/ay</strong></article>`
    : "";
  const finance = d.finance || {};
  panel.innerHTML = `
    <div class="allocation-grid">
      <article class="allocation-stat"><span>Alokasyon</span><strong>${escapeHtml(d.name)}</strong></article>
      <article class="allocation-stat"><span>Krallık</span><strong>${escapeHtml(d.faction || "Atanmadı")}</strong></article>
      <article class="allocation-stat"><span>Klan</span><strong>${escapeHtml(d.clan || "Atanmadı")}</strong></article>
      <article class="allocation-stat"><span>Klan hazinesi</span><strong>${format(d.money)} dinar</strong></article>
      <article class="allocation-stat"><span>Asker miktarı</span><strong>${format(d.soldiers)}</strong></article>
      <article class="allocation-stat"><span>Arazi geliri</span><strong>${format(d.revenue)} dinar/tur</strong></article>
      <article class="allocation-stat"><span>Toplam gider</span><strong>${format(d.expense)} dinar/tur</strong></article>
      <article class="allocation-stat"><span>Net gelir</span><strong>${format(d.revenue - d.expense)} dinar/tur</strong></article>
      <article class="allocation-stat"><span>Gelir hesabı</span><strong>${format(finance.incomeCity)} şehir · ${format(finance.incomeCastle)} kale · ${format(finance.incomeVillage)} köy</strong></article>
      <article class="allocation-stat"><span>Ordu maaşı</span><strong>${format(finance.fieldWages)} dinar · ${format(d.soldiers)} asker</strong></article>
      <article class="allocation-stat"><span>Garnizon maaşı</span><strong>${format(finance.garrisonWages)} dinar · yaklaşık ${format(finance.garrison)} asker</strong></article>
      <article class="allocation-stat allocation-cities"><span>Bakım giderleri</span><strong>${format(finance.cityMaintenance)} şehir · ${format(finance.castleMaintenance)} kale · ${format(finance.villageMaintenance)} köy</strong></article>
      <article class="allocation-stat allocation-cities"><span>Şehirler</span><strong>${escapeHtml(d.cities || "Şehir yok")}</strong></article>
      <article class="allocation-stat allocation-cities"><span>Kaleler</span><strong>${escapeHtml(d.castles || "Kale yok")}</strong></article>
      <article class="allocation-stat allocation-cities"><span>Birlik dağılımı</span><ul class="allocation-troops">${troops || "<li>Birlik bilgisi yok</li>"}</ul></article>
      ${training}
      <article class="allocation-stat allocation-cities"><span>Asker alım tarifesi</span><ul class="allocation-troops">
        <li><span>20</span>Acemi / Gönüllü · dinar</li>
        <li><span>40</span>Tecrübeli asker · dinar</li>
        <li><span>70</span>Kıdemli asker · dinar</li>
        <li><span>120</span>Seçkin asker · dinar</li>
        <li><span>180</span>Elit asker · dinar</li>
      </ul></article>
    </div>
    <section class="allocation-finance">
      <h2>Mali işlemler</h2>
      <form class="form" id="finance-form">
        <label>Alıcı alokasyon
          <select name="recipientId" required disabled>
            <option value="">Alıcılar yükleniyor…</option>
          </select>
        </label>
        <label>İşlem türü
          <select name="kind">
            <option value="transfer">Transfer (%2, en az 10, en fazla 500 dinar ücret)</option>
            <option value="trade">Ticaret (%2, en az 10, en fazla 500 dinar ücret)</option>
            <option value="tribute">Haraç (ücretsiz)</option>
            <option value="gift">Hediye (ücretsiz)</option>
            <option value="subsidy">Sübvansiyon (ücretsiz)</option>
            <option value="mercenary">Paralı asker (ücretsiz)</option>
          </select>
        </label>
        <label>Tutar (en az 50 dinar)
          <input name="amount" type="number" min="50" max="1000000000000" step="1" required />
        </label>
        <p id="finance-fee" class="allocation-note">İşlem ücreti: 10 dinar</p>
        <label>Not (isteğe bağlı)
          <input name="note" maxLength="500" />
        </label>
        <p id="finance-message" class="allocation-error" role="status"></p>
        <button class="primary" type="submit" disabled>İşlemi gönder</button>
      </form>
      <h3>Son mali hareketler</h3>
      <ul id="finance-ledger" class="allocation-ledger"><li>Defter yükleniyor…</li></ul>
    </section>
    <div class="allocation-actions"><button class="secondary" id="logout" type="button">Güvenli çıkış</button></div>`;
  document.getElementById("logout").onclick = async () => {
    await fetch("/api/delegate/logout", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-campaign-request": "1",
      },
      body: "{}",
    });
    location.reload();
  };
  void loadFinance();
}

async function get(path) {
  const response = await fetch(path, {
    headers: { "x-campaign-request": "1" },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Error(data.error || "Bilgiler yüklenemedi.");
  return data;
}

async function loadFinance() {
  const loadId = ++financeLoadId;
  try {
    const [recipients, ledger] = await Promise.all([
      get("/api/finance/recipients"),
      get("/api/finance/ledger"),
    ]);
    if (loadId !== financeLoadId) return;
    const form = document.getElementById("finance-form"),
      recipientSelect = form.elements.recipientId,
      submit = form.querySelector('button[type="submit"]'),
      message = document.getElementById("finance-message"),
      ledgerElement = document.getElementById("finance-ledger");
    recipientSelect.innerHTML =
      '<option value="">Alıcı seçin</option>' +
      recipients.items
        .map(
          (recipient) =>
            `<option value="${escapeHtml(recipient.id)}">${escapeHtml(recipient.name)}</option>`,
        )
        .join("");
    recipientSelect.disabled = recipients.items.length === 0;
    submit.disabled = recipients.items.length === 0;
    ledgerElement.innerHTML = ledger.items.length
      ? ledger.items
          .map(
            (entry) =>
              `<li>${escapeHtml(entry.kind)} · ${escapeHtml(entry.counterparty || "Maaş/gelir işlemi")} · ${format(entry.amount)} dinar${entry.fee ? ` (ücret ${format(entry.fee)})` : ""} · bakiye ${format(entry.balanceAfter)}${entry.details?.note ? ` · ${escapeHtml(entry.details.note)}` : ""}</li>`,
          )
          .join("")
      : "<li>Henüz mali hareket yok.</li>";
    const updateFee = () => {
      const amount = Number(form.elements.amount.value),
        kind = form.elements.kind.value,
        fee =
          kind === "transfer" || kind === "trade"
            ? Math.min(500, Math.max(10, Math.round(amount * 0.02)))
            : 0;
      document.getElementById("finance-fee").textContent =
        "İşlem ücreti: " + format(fee) + " dinar";
    };
    form.elements.kind.addEventListener("change", updateFee);
    form.elements.amount.addEventListener("input", updateFee);
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      message.textContent = "";
      submit.disabled = true;
      const data = Object.fromEntries(new FormData(form));
      try {
        await post("/api/finance/transfer", {
          ...data,
          amount: Number(data.amount),
          requestId:
            crypto.randomUUID?.() ||
            Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
              byte.toString(16).padStart(2, "0"),
            ).join(""),
        });
        const updated = await get("/api/delegate/me");
        render(updated);
        document.getElementById("finance-message").textContent =
          "Mali işlem tamamlandı.";
      } catch (error) {
        message.textContent = error.message;
        submit.disabled = false;
      }
    });
  } catch (error) {
    if (loadId !== financeLoadId) return;
    const message = document.getElementById("finance-message");
    if (message) message.textContent = error.message;
  }
}

async function post(path, data) {
  const r = await fetch(path, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-campaign-request": "1",
    },
    body: JSON.stringify(data),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Error(d.error || "İşlem gerçekleştirilemedi.");
  return d;
}

document.getElementById("login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  error.textContent = "";
  const p = Object.fromEntries(new FormData(e.currentTarget));
  try {
    render(await post("/api/delegate/login", p));
  } catch (x) {
    error.textContent = x.message;
  }
});

fetch("/api/delegate/me")
  .then((r) => (r.ok ? r.json() : null))
  .then((d) => d && render(d))
  .catch(() => {});
