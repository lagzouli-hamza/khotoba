// Dashboard — Khotoba Invite Studio
/* global lucide, html2canvas, QRCode */
import { sb, esc, PRESETS, THEMES, OPENINGS, DEFAULT_EVENT, NEW_EVENT, BISMILLAH, defaultMessage, formatDate, renderCard } from "./shared.js";
import { createSetup, hasNames, isReady } from "./setup.js";

const $ = (id) => document.getElementById(id);
const FIELDS = ["eventDate", "eventTime", "venue", "mapsLink", "customMessage"];
const BOT_FRESH_MS = 45000;

const KINDS = {
  henna: { label: "Nhar l7enna", icon: "door-open", sub: "Porte marocaine", pitch: "La soirée du henné. La porte marocaine s'ouvre sur le salon.", opening: "porte", hennaScene: "photo" },
  khotoba: { label: "Nhar lkhotoba", icon: "mail", sub: "Enveloppe & sceau", pitch: "Le jour des fiançailles. Le sceau se brise et la carte sort.", opening: "envelope" },
};

let currentUser = null;
let eventId = null;
let couple = {}; // events.data: prénoms partagés par les deux invitations
let kind = localStorage.getItem("khotoba_kind") || "henna";
const invitations = {}; // kind -> { id, data }
let eventData = { ...DEFAULT_EVENT }; // = invitations[kind].data
let guests = [];
let sends = [];
let previewGuestName = "";
let botRow = null;
let filter = "all";
let search = "";

const icons = () => lucide.createIcons();

// ---------------- Toast ----------------
function toast(msg) {
  $("toastMessage").textContent = msg;
  $("toast").classList.add("show");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => $("toast").classList.remove("show"), 3200);
}

// ---------------- Données ----------------
function saveState() {
  renderHeader();
  if (!eventId) return;
  $("saveState").textContent = "Enregistrement…";
  clearTimeout(saveState._t);
  const inv = invitations[kind];
  if (!inv) return;
  saveState._t = setTimeout(async () => {
    const { error } = await sb.from("invitations").update({ data: inv.data, updated_at: new Date().toISOString() }).eq("id", inv.id);
    $("saveState").textContent = error ? "Erreur d'enregistrement" : "Enregistré automatiquement";
    if (error) toast("❌ " + error.message);
  }, 600);
}

const sendLink = (sendId) => `${location.origin}/invite.html?s=${sendId}`;
function cleanPhone(p) {
  let d = String(p || "").replace(/[^0-9]/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.startsWith("2120")) d = "212" + d.slice(4);
  if (d.length === 10 && d.startsWith("0")) d = "212" + d.slice(1);
  return d;
}
// Dernier envoi d'une invitation (kind) à un invité
function lastSend(guestId, k = kind) {
  let best = null;
  for (const x of sends) {
    if (x.guest_id !== guestId || x.kind !== k) continue;
    if (!best || new Date(x.created_at) > new Date(best.created_at)) best = x;
  }
  return best;
}
const initials = (name) => String(name || "?").trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

// ---------------- Rendu: en-tête + carte ----------------
function renderKind() {
  document.querySelectorAll("#kindSwitch button").forEach((b) => b.classList.toggle("active", b.dataset.kind === kind));
}

function renderHeader() {
  renderKind();
  $("eventTitle").textContent = `${eventData.brideName || "—"} & ${eventData.groomName || "—"}`;
  $("coupleNames").textContent = $("eventTitle").textContent;
  $("coupleFamilies").textContent = eventData.families || "";
  $("eventSubtitle").textContent = [formatDate(eventData.eventDate, "fr"), eventData.eventTime, eventData.venue].filter(Boolean).join(" · ");
  localStorage.setItem("khotoba_preview", JSON.stringify({ ...eventData, kind }));
}

function renderEditor() {
  $("themeSelector").innerHTML = THEMES.map((t) => `
    <button type="button" class="theme-opt ${t.id === eventData.theme ? "active" : ""}" data-theme="${t.id}">
      <div class="sw" style="background:${t.swatch}"></div>
      <p class="text-[12px] font-bold truncate">${t.name}</p>
      <p class="text-[11px] text-stone-500 truncate">${t.sub}</p>
    </button>`).join("");
  document.querySelectorAll("#langSeg button").forEach((b) => b.classList.toggle("active", b.dataset.lang === eventData.lang));
  const opening = eventData.opening || "envelope";
  $("openingSelector").innerHTML = OPENINGS.map((o) => `
    <button type="button" class="theme-opt flex items-center gap-3 ${o.id === opening ? "active" : ""}" data-opening="${o.id}">
      <span class="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style="background:#f3efe8"><i data-lucide="${o.id === "porte" ? "door-open" : "mail-open"}" class="w-5 h-5 text-[#8a6a2a]"></i></span>
      <span class="min-w-0"><span class="block text-[13px] font-bold">${o.name}</span><span class="block text-[11.5px] text-stone-500">${o.sub}</span></span>
    </button>`).join("");
  $("doorLookRow").classList.toggle("hidden", opening !== "porte");
  document.querySelectorAll("#sceneSeg button").forEach((b) => b.classList.toggle("active", b.dataset.scene === (eventData.hennaScene || "drawn")));
  document.querySelectorAll("#doorLookSeg button").forEach((b) => b.classList.toggle("active", b.dataset.look === (eventData.doorLook || "")));
  icons();
}

function renderPreview() {
  renderCard($("invitationCard"), { ...eventData, kind }, previewGuestName);
  $("previewGuestBadge").classList.toggle("hidden", !previewGuestName);
  $("previewGuestBadge").classList.toggle("inline-flex", !!previewGuestName);
  $("previewGuestBadgeText").textContent = previewGuestName;
}

function syncForm() {
  FIELDS.forEach((k) => ($(k).value = eventData[k] || ""));
}

// ---------------- Rendu: invités ----------------
function statusBadges(x) {
  if (!x) return '<span class="badge b-gray">Non envoyé</span>';
  const out = [];
  if (x.send_requested) out.push('<span class="badge b-amber b-pulse">Envoi en cours</span>');
  else if (x.wa_error && !x.sent) out.push(`<span class="badge b-red" title="${esc(x.wa_error)}">Échec d'envoi</span>`);
  if (x.seen) out.push('<span class="badge b-blue">Vu ✓✓</span>');
  else if (x.sent) out.push('<span class="badge b-green">Envoyé ✓</span>');
  return out.join("");
}

function visibleGuests() {
  const q = search.toLowerCase();
  return guests.filter((g) => {
    if (q && !`${g.name} ${g.phone} ${g.email}`.toLowerCase().includes(q)) return false;
    const x = lastSend(g.id);
    if (filter === "unsent") return !x?.sent;
    if (filter === "sent") return !!x?.sent;
    if (filter === "Confirmé" || filter === "Décliné") return x?.status === filter;
    return true;
  });
}

function renderGuests() {
  const list = visibleGuests();
  $("guestList").innerHTML = list.map((g) => { const x = lastSend(g.id); return `
    <div class="guest-row" data-id="${g.id}">
      <div class="flex items-center gap-3 min-w-0">
        <span class="avatar">${esc(initials(g.name))}</span>
        <div class="min-w-0">
          <p class="font-semibold truncate">${esc(g.name)}</p>
          <p class="text-xs text-stone-500 truncate md:hidden">${esc(g.phone) || "—"}</p>
        </div>
      </div>
      <div class="col-contact text-[13px] text-stone-600 min-w-0">
        <p class="truncate">${esc(g.phone) || "—"}</p>
        ${g.email ? `<p class="truncate text-xs text-stone-400">${esc(g.email)}</p>` : ""}
      </div>
      <div class="col-link">${statusBadges(x)}</div>
      <div class="col-status">
        <select class="rsvp-select" data-action="status" data-v="${x?.status || "En attente"}" aria-label="Réponse de ${esc(g.name)}" ${x ? "" : 'disabled title="Pas encore envoyé"'}>
          ${["En attente", "Confirmé", "Décliné"].map((st) => `<option ${(x?.status || "En attente") === st ? "selected" : ""}>${st}</option>`).join("")}
        </select>
        ${x?.status === "Confirmé" ? `<label class="party" title="Nombre de personnes"><i data-lucide="users" class="w-3.5 h-3.5"></i><input type="number" data-action="party" min="1" max="20" inputmode="numeric" value="${x.party_size || ""}" placeholder="?" aria-label="Nombre de personnes avec ${esc(g.name)}" /></label>` : ""}
      </div>
      <div class="col-actions">
        <button class="btn btn-wa !px-3 !py-2 !text-[13px]" data-action="send" ${x?.send_requested ? "disabled" : ""} title="Envoyer l'invitation par WhatsApp">
          <i data-lucide="send" class="w-3.5 h-3.5"></i><span class="hidden sm:inline">${x?.sent ? "Renvoyer" : "Envoyer"}</span>
        </button>
        <button class="icon-btn" data-action="copy" ${x ? "" : 'disabled style="opacity:.35"'} title="${x ? "Copier le lien envoyé" : "Pas encore envoyé"}"><i data-lucide="link" class="w-4 h-4"></i></button>
        <button class="icon-btn" data-action="preview" title="Aperçu sur la carte"><i data-lucide="eye" class="w-4 h-4"></i></button>
        <button class="icon-btn danger" data-action="delete" title="Supprimer"><i data-lucide="trash-2" class="w-4 h-4"></i></button>
      </div>
    </div>`; }).join("");

  $("emptyState").classList.toggle("hidden", list.length > 0);
  const filtered = guests.length > 0;
  $("emptyState").querySelector("p.font-semibold").textContent = filtered ? "Aucun résultat" : "Aucun invité";
  $("emptyState").querySelector("p.text-sm").textContent = filtered
    ? "Essayez un autre filtre ou une autre recherche."
    : "Ajoutez votre premier invité avec le formulaire ci-dessus.";

  $("statTotal").textContent = guests.length;
  $("tabGuestCount").textContent = guests.length;
  const latest = guests.map((g) => lastSend(g.id)).filter(Boolean);
  // Vus, confirmés et déclinés se comptent sur les invitations envoyées
  const count = (fn) => latest.filter(fn).length;
  const sent = count((x) => x.sent);
  const bar = (id, n, total) => ($(id).style.width = `${total ? Math.min(100, (n / total) * 100) : 0}%`);
  $("subTotal").textContent = `${sent} envoyée${sent > 1 ? "s" : ""}`;
  bar("barTotal", sent, guests.length);
  for (const [id, n] of [["Seen", count((x) => x.seen)], ["Confirmed", count((x) => x.status === "Confirmé")], ["Declined", count((x) => x.status === "Décliné")]]) {
    $("stat" + id).textContent = n;
    $("sub" + id).textContent = `sur ${sent} envoyée${sent > 1 ? "s" : ""}`;
    bar("bar" + id, n, sent);
  }
  // Sans réponse au nombre, on compte une personne
  const people = latest.filter((x) => x.status === "Confirmé").reduce((n, x) => n + (x.party_size || 1), 0);
  if (people) $("subConfirmed").textContent = `${people} personne${people > 1 ? "s" : ""} au total`;
  icons();
}

// ---------------- Envoi WhatsApp ----------------
function botOnline() {
  return botRow && botRow.state === "authorized" && Date.now() - new Date(botRow.last_seen).getTime() < BOT_FRESH_MS;
}

function buildWhatsAppText(g, sendId, data, k) {
  const title = k === "henna" ? "Soirée du Henné" : "Khotoba";
  return (
    `✨ *Invitation Personnelle — ${title}*\n\n` +
    `Salam *${g.name}*,\n\n` +
    `Vous avez reçu une invitation spéciale de la part de *${data.brideName} & ${data.groomName}* 💍\n\n` +
    `👇 *Cliquez sur ce lien pour ouvrir votre invitation, récupérer votre QR Code et confirmer votre présence :*\n` +
    sendLink(sendId)
  );
}

// ---------- Fenêtre d'envoi: 1) invitation 2) contacts ----------
let sendKind = kind;
const picked = new Set();
let sendQuery = "";

function openSendModal(preselect = null) {
  sendKind = kind;
  picked.clear();
  if (preselect) picked.add(preselect);
  sendQuery = "";
  $("sendSearch").value = "";
  renderSendModal();
  $("sendModal").classList.remove("hidden");
}

function renderSendModal() {
  $("sendKind").innerHTML = Object.entries(KINDS).map(([k, v]) => {
    const d = invitations[k]?.data || {};
    return `<button type="button" class="kind-card ${k === sendKind ? "active" : ""}" data-kind="${k}">
      <span class="kind-name"><i data-lucide="${v.icon}"></i>${v.label}</span>
      <span class="block text-[11.5px] text-stone-500 mt-0.5">${isReady(d) ? esc([formatDate(d.eventDate, "fr", { short: true }), d.eventTime].join(" · ")) : "À compléter"}</span>
    </button>`;
  }).join("");
  const q = sendQuery.toLowerCase();
  const list = guests.filter((g) => !q || `${g.name} ${g.phone}`.toLowerCase().includes(q));
  $("sendList").innerHTML = list.length
    ? list.map((g) => {
        const x = lastSend(g.id, sendKind);
        const bad = cleanPhone(g.phone).length < 11;
        return `<label class="pick-row ${bad ? "opacity-50" : ""}">
          <input type="checkbox" data-id="${g.id}" ${picked.has(g.id) ? "checked" : ""} ${bad ? "disabled" : ""} />
          <span class="avatar !w-8 !h-8 !text-xs">${esc(initials(g.name))}</span>
          <span class="min-w-0 flex-1"><span class="block font-semibold text-sm truncate">${esc(g.name)}</span><span class="block text-xs text-stone-500 truncate">${bad ? "Numéro incomplet" : esc(g.phone)}</span></span>
          ${x ? statusBadges(x) : ""}
        </label>`;
      }).join("")
    : '<p class="p-6 text-center text-sm text-stone-500">Aucun contact. Ajoutez des invités d\'abord.</p>';
  const n = picked.size;
  $("sendConfirmText").textContent = n ? `Envoyer à ${n}` : "Envoyer";
  $("sendConfirm").disabled = !n;
  $("sendHint").textContent = botOnline()
    ? "Envoi automatique depuis votre WhatsApp, un par un."
    : n > 1
      ? "⚠️ Connectez WhatsApp (bouton en haut) pour envoyer à plusieurs."
      : "WhatsApp s'ouvrira avec le message prêt.";
  icons();
}

async function confirmSend() {
  const ids = [...picked].filter((id) => guests.some((g) => g.id === id));
  if (!ids.length) return;
  const inv = invitations[sendKind];
  if (!isReady(inv.data)) {
    toast("Complétez d'abord la date, l'heure et le lieu.");
    $("sendModal").classList.add("hidden");
    setup.details(sendKind);
    return markNav();
  }
  const online = botOnline();
  if (!online && ids.length > 1) return toast("⚠️ Connectez d'abord WhatsApp pour envoyer à plusieurs.");
  // Une copie figée de l'invitation par envoi: le lien restera toujours identique
  const rows = ids.map((guest_id) => ({
    guest_id, invitation_id: inv.id, kind: sendKind, snapshot: { ...inv.data, kind: sendKind }, send_requested: online,
  }));
  const { data, error } = await sb.from("sends").insert(rows).select();
  if (error) return toast("❌ " + error.message);
  data.forEach((d) => !sends.some((x) => x.id === d.id) && sends.push(d));
  $("sendModal").classList.add("hidden");
  if (online) {
    toast(`⏳ ${data.length} invitation(s) en cours d'envoi`);
  } else {
    const d = data[0];
    const g = guests.find((x) => x.id === d.guest_id);
    window.open(`https://wa.me/${cleanPhone(g.phone)}?text=${encodeURIComponent(buildWhatsAppText(g, d.id, inv.data, sendKind))}`, "_blank");
    const now = new Date().toISOString();
    await sb.from("sends").update({ sent: true, sent_at: now }).eq("id", d.id);
    Object.assign(d, { sent: true, sent_at: now });
  }
  if (sendKind !== kind) switchKind(sendKind);
  else renderGuests();
}

async function copyText(text, okMsg) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = Object.assign(document.createElement("textarea"), { value: text });
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
  }
  toast(okMsg);
}

function buildPlainMessage(guestName = "") {
  const p = PRESETS[eventData.lang] || PRESETS.fr;
  const line = "━━━━━━━━━━━━━━━━━━";
  const L = p.labels;
  return [
    `_${BISMILLAH}_`,
    "",
    guestName ? `✨ *${p.guestLabel} : ${guestName}*\n` : null,
    `💍 *${eventData.brideName}  &  ${eventData.groomName}*`,
    eventData.families ? `_${eventData.families}_` : null,
    line,
    "",
    eventData.customMessage,
    "",
    line,
    `📅 *${L.date} :* ${formatDate(eventData.eventDate, eventData.lang)}`,
    `⏰ *${L.time} :* ${eventData.eventTime}`,
    `🏛️ *${L.venue} :* ${eventData.venue}`,
    eventData.mapsLink ? `🗺️ ${eventData.mapsLink}` : null,
    line,
  ].filter((x) => x !== null).join("\n");
}

// ---------------- WhatsApp (bot QR) ----------------
function renderBotState() {
  const fresh = botRow && Date.now() - new Date(botRow.last_seen).getTime() < BOT_FRESH_MS;
  const [label, color] = botOnline()
    ? ["WhatsApp connecté", "bg-emerald-500"]
    : fresh && botRow.state === "qr"
      ? ["Scanner le QR", "bg-amber-500 animate-pulse"]
      : fresh
        ? ["Connexion…", "bg-amber-400 animate-pulse"]
        : ["WhatsApp hors ligne", "bg-stone-300"];
  $("waState").textContent = label;
  $("waDot").className = `w-2 h-2 rounded-full ${color}`;
  if (!$("waModal").classList.contains("hidden")) renderWaModal();
}

let lastQr = null;
function renderWaModal() {
  const body = $("waModalBody");
  const qrEl = $("waQr");
  const fresh = botRow && Date.now() - new Date(botRow.last_seen).getTime() < BOT_FRESH_MS;
  $("waLogoutBtn").classList.toggle("hidden", !botOnline());
  if (botOnline()) {
    lastQr = null;
    qrEl.innerHTML = `<div class="w-16 h-16 rounded-full bg-emerald-50 flex items-center justify-center"><i data-lucide="check" class="w-8 h-8 text-emerald-600"></i></div>`;
    body.innerHTML = `<p class="text-center">WhatsApp est connecté${botRow.phone ? ` au <b class="text-stone-900">+${esc(botRow.phone)}</b>` : ""}.<br/>Les invitations partent automatiquement de ce numéro.</p>`;
  } else if (fresh && botRow.state === "qr" && botRow.qr) {
    body.innerHTML = `<ol class="list-decimal pl-5 space-y-1"><li>Ouvrez WhatsApp sur le téléphone</li><li>Menu ⋮ › <b>Appareils connectés</b></li><li><b>Connecter un appareil</b> et scannez ce code</li></ol>`;
    if (lastQr !== botRow.qr) {
      lastQr = botRow.qr;
      qrEl.innerHTML = "";
      new QRCode(qrEl, { text: botRow.qr, width: 232, height: 232 });
    }
  } else {
    lastQr = null;
    qrEl.innerHTML = `<div class="w-10 h-10 rounded-full border-2 border-stone-200 border-t-emerald-600 animate-spin"></div>`;
    body.innerHTML = `<p class="text-center">${fresh ? "Connexion à WhatsApp en cours…" : "Le service WhatsApp démarre. Le QR code s'affichera ici automatiquement."}</p>`;
  }
  icons();
}

async function loadBot() {
  const { data } = await sb.from("wa_bot").select("*").maybeSingle();
  botRow = data;
  renderBotState();
  sb.channel("bot-live")
    .on("postgres_changes", { event: "*", schema: "public", table: "wa_bot" }, (p) => {
      if (p.new?.owner) botRow = p.new;
      renderBotState();
    })
    .subscribe();
  setInterval(renderBotState, 10000);
}

// ---------------- Chargement ----------------
async function loadOrCreateEvent() {
  let { data, error } = await sb.from("events").select("*").maybeSingle();
  if (error) return toast("❌ " + error.message);
  if (!data) {
    const res = await sb.from("events").insert({ data: NEW_EVENT }).select().single();
    if (res.error) return toast("❌ " + res.error.message);
    data = res.data;
  }
  eventId = data.id;
  couple = data.data || {};
  const base = { ...DEFAULT_EVENT, ...(data.data || {}) };
  const { data: invs } = await sb.from("invitations").select("*").eq("event_id", eventId);
  for (const k of Object.keys(KINDS)) {
    let row = (invs || []).find((r) => r.kind === k);
    if (!row) {
      const res = await sb.from("invitations").insert({ event_id: eventId, kind: k, data: { ...base, opening: KINDS[k].opening, hennaScene: KINDS[k].hennaScene || "drawn" } }).select().single();
      if (res.error) return toast("❌ " + res.error.message);
      row = res.data;
    }
    invitations[k] = { id: row.id, data: { ...DEFAULT_EVENT, opening: KINDS[k].opening, ...(row.data || {}) } };
  }
  if (!invitations[kind]) kind = "henna";
  eventData = invitations[kind].data;
}

// ---------------- Parcours de départ ----------------
const setup = createSetup({
  KINDS,
  invitations,
  getCouple: () => couple,
  // Les prénoms sont enregistrés une fois et recopiés sur les deux invitations.
  // Les invitations déjà envoyées gardent leur copie figée.
  async saveCouple(names) {
    const now = new Date().toISOString();
    for (const inv of Object.values(invitations)) {
      const next = { ...inv.data, ...names };
      const { error } = await sb.from("invitations").update({ data: next, updated_at: now }).eq("id", inv.id);
      if (error) return error.message;
      Object.assign(inv.data, names);
    }
    const nextCouple = { ...couple, ...names, namesSaved: true };
    const { error } = await sb.from("events").update({ data: nextCouple, updated_at: now }).eq("id", eventId);
    if (error) return error.message;
    couple = nextCouple;
    return null;
  },
  async saveDetails(k, details) {
    const inv = invitations[k];
    const { error } = await sb.from("invitations").update({ data: { ...inv.data, ...details }, updated_at: new Date().toISOString() }).eq("id", inv.id);
    if (error) return error.message;
    Object.assign(inv.data, details);
    return null;
  },
  open: (k) => {
    markNav();
    switchKind(k);
  },
});

function switchKind(k) {
  if (!invitations[k]) return;
  if (!isReady(invitations[k].data)) return setup.details(k), markNav();
  kind = k;
  localStorage.setItem("khotoba_kind", k);
  eventData = invitations[k].data;
  previewGuestName = "";
  syncForm();
  renderEditor();
  renderPreview();
  renderHeader();
  renderGuests();
}

async function loadSends() {
  const { data, error } = await sb.from("sends").select("*").order("created_at", { ascending: true });
  if (error) return toast("❌ " + error.message);
  sends = data;
}

async function loadGuests() {
  const { data, error } = await sb.from("guests").select("*").eq("event_id", eventId).order("created_at", { ascending: false });
  if (error) return toast("❌ " + error.message);
  guests = data;
  renderGuests();
}

function subscribeGuests() {
  sb.channel("guests-live")
    .on("postgres_changes", { event: "*", schema: "public", table: "guests", filter: `event_id=eq.${eventId}` }, ({ eventType, new: row, old }) => {
      if (eventType === "DELETE") {
        guests = guests.filter((g) => g.id !== old.id);
      } else {
        const prev = guests.find((g) => g.id === row.id);
        if (prev) {
          if (prev.status !== row.status && row.status !== "En attente") toast(`📩 ${row.name} : ${row.status}`);
          else if (!prev.seen && row.seen) toast(`👀 ${row.name} a vu l'invitation`);
          else if (prev.send_requested && !row.send_requested) toast(row.sent && !row.wa_error ? `✅ Envoyé à ${row.name}` : `❌ Échec d'envoi à ${row.name}`);
          Object.assign(prev, row);
        } else guests.unshift(row);
      }
      renderGuests();
    })
    .subscribe();
}

function subscribeSends() {
  sb.channel("sends-live")
    .on("postgres_changes", { event: "*", schema: "public", table: "sends", filter: `owner=eq.${currentUser.id}` }, ({ eventType, new: row, old }) => {
      if (eventType === "DELETE") sends = sends.filter((x) => x.id !== old.id);
      else {
        const prev = sends.find((x) => x.id === row.id);
        const name = guests.find((x) => x.id === row.guest_id)?.name || "";
        if (prev) {
          if (prev.status !== row.status && row.status !== "En attente") toast(`📩 ${name} : ${row.status}`);
          else if (!prev.seen && row.seen) toast(`👀 ${name} a vu l'invitation`);
          else if (prev.send_requested && !row.send_requested) toast(row.sent ? `✅ Envoyé à ${name}` : `❌ Échec d'envoi à ${name}`);
          Object.assign(prev, row);
        } else sends.push(row);
      }
      renderGuests();
      if (!$("sendModal").classList.contains("hidden")) renderSendModal();
    })
    .subscribe();
}

async function startApp(user) {
  if (currentUser) return;
  currentUser = user;
  $("authScreen").classList.add("hidden");
  $("userEmail").textContent = user.email;
  $("userAvatar").textContent = initials(user.email);
  $("userBox").classList.remove("hidden");
  $("setup").classList.remove("hidden"); // cache le tableau (données de démo) pendant le chargement
  await loadOrCreateEvent();
  if (invitations.henna && invitations.khotoba) setup.show();
  else $("setup").classList.add("hidden");
  markNav();
  syncForm();
  renderEditor();
  renderPreview();
  renderHeader();
  await loadSends();
  await loadGuests();
  subscribeGuests();
  subscribeSends();
  loadBot();
}

// ---------------- Événements ----------------
// Menu: "Accueil" = parcours de départ, sinon l'onglet choisi
let activeTab = "guests";
function markNav() {
  const home = !$("setup").classList.contains("hidden");
  $("openSetupBtn").classList.toggle("active", home);
  document.querySelectorAll(".tab").forEach((x) => x.classList.toggle("active", !home && x.dataset.tab === activeTab));
}

// Rien à montrer tant que les prénoms et les détails de l'invitation manquent
function needsSetup() {
  if (!eventId) return true;
  if (hasNames(couple) && isReady(invitations[kind].data)) return false;
  hasNames(couple) ? setup.details(kind) : setup.show(1);
  markNav();
  return true;
}

document.querySelectorAll(".tab").forEach((t) =>
  t.addEventListener("click", () => {
    if (needsSetup()) return;
    activeTab = t.dataset.tab;
    setup.hide();
    markNav();
    $("stats").hidden = activeTab !== "guests";
    $("tab-guests").classList.toggle("hidden", activeTab !== "guests");
    $("tab-design").classList.toggle("hidden", activeTab !== "design");
    window.scrollTo(0, 0);
  }),
);

FIELDS.forEach((k) =>
  $(k).addEventListener("input", (e) => {
    eventData[k] = e.target.value;
    saveState();
    renderPreview();
  }),
);

$("themeSelector").addEventListener("click", (e) => {
  const b = e.target.closest("[data-theme]");
  if (!b) return;
  eventData.theme = b.dataset.theme;
  saveState();
  renderEditor();
  renderPreview();
});

$("openingSelector").addEventListener("click", (e) => {
  const b = e.target.closest("[data-opening]");
  if (!b) return;
  eventData.opening = b.dataset.opening;
  saveState();
  renderEditor();
});

$("sceneSeg").addEventListener("click", (e) => {
  const b = e.target.closest("[data-scene]");
  if (!b) return;
  eventData.hennaScene = b.dataset.scene;
  saveState();
  renderEditor();
});

$("doorLookSeg").addEventListener("click", (e) => {
  const b = e.target.closest("[data-look]");
  if (!b) return;
  eventData.doorLook = b.dataset.look;
  saveState();
  renderEditor();
});

$("langSeg").addEventListener("click", (e) => {
  const b = e.target.closest("[data-lang]");
  if (!b) return;
  eventData.lang = b.dataset.lang;
  saveState();
  renderEditor();
  renderPreview();
});

document.querySelectorAll(".preset-btn").forEach((b) =>
  b.addEventListener("click", () => {
    eventData.customMessage = defaultMessage(b.dataset.preset, kind);
    $("customMessage").value = eventData.customMessage;
    saveState();
    renderPreview();
  }),
);

$("clearPreviewGuestBtn").addEventListener("click", () => {
  previewGuestName = "";
  renderPreview();
});

$("resetDemoBtn").addEventListener("click", () => {
  if (!confirm("Réinitialiser le design et le message ? Les prénoms, la date et le lieu restent.")) return;
  // Le design seulement: les prénoms, la date et le lieu ne bougent pas
  Object.assign(eventData, {
    theme: DEFAULT_EVENT.theme,
    lang: DEFAULT_EVENT.lang,
    doorLook: DEFAULT_EVENT.doorLook,
    opening: KINDS[kind].opening,
    hennaScene: KINDS[kind].hennaScene || "drawn",
    customMessage: defaultMessage(DEFAULT_EVENT.lang, kind),
  });
  saveState();
  syncForm();
  renderEditor();
  renderPreview();
});

$("downloadPngBtn").addEventListener("click", async () => {
  const canvas = await html2canvas($("invitationCard"), { scale: 2, useCORS: true, backgroundColor: null });
  const a = document.createElement("a");
  a.download = `khotoba-${eventData.brideName}-${eventData.groomName}.png`;
  a.href = canvas.toDataURL("image/png");
  a.click();
  toast("Carte téléchargée");
});

$("copyTextBtn").addEventListener("click", () => copyText(buildPlainMessage(previewGuestName), "Message copié"));

$("guestList").addEventListener("click", async (e) => {
  const btn = e.target.closest("[data-action]");
  const row = e.target.closest("[data-id]");
  if (!btn || !row || btn.dataset.action === "status") return;
  const g = guests.find((x) => x.id === row.dataset.id);
  if (!g) return;
  switch (btn.dataset.action) {
    case "send":
      return openSendModal(g.id);
    case "copy": {
      const x = lastSend(g.id);
      return x ? copyText(sendLink(x.id), "🔗 Lien copié") : toast("Pas encore envoyé");
    }
    case "preview":
      previewGuestName = g.name;
      renderPreview();
      document.querySelector('.tab[data-tab="design"]').click();
      return window.scrollTo({ top: 0, behavior: "smooth" });
    case "delete": {
      if (!confirm(`Supprimer ${g.name} ?`)) return;
      const { error } = await sb.from("guests").delete().eq("id", g.id);
      if (error) return toast("❌ " + error.message);
      guests = guests.filter((x) => x.id !== g.id);
      return renderGuests();
    }
  }
});

$("guestList").addEventListener("change", (e) => {
  const field = e.target.dataset.action;
  if (field !== "status" && field !== "party") return;
  const x = lastSend(e.target.closest("[data-id]").dataset.id);
  if (!x) return;
  if (field === "status") {
    x.status = e.target.value;
    if (x.status !== "Confirmé") x.party_size = null;
  } else {
    const n = Math.round(Number(e.target.value));
    x.party_size = n ? Math.min(20, Math.max(1, n)) : null;
  }
  sb.from("sends").update({ status: x.status, party_size: x.party_size ?? null }).eq("id", x.id).then(({ error }) => error && toast("❌ " + error.message));
  renderGuests();
});

$("searchInput").addEventListener("input", (e) => {
  search = e.target.value.trim();
  renderGuests();
});

$("filterChips").addEventListener("click", (e) => {
  const c = e.target.closest("[data-filter]");
  if (!c) return;
  filter = c.dataset.filter;
  document.querySelectorAll("#filterChips .chip").forEach((x) => x.classList.toggle("active", x === c));
  renderGuests();
});

["sendAllBtn", "navSendBtn"].forEach((id) => $(id).addEventListener("click", () => needsSetup() || openSendModal()));
$("sendModalClose").addEventListener("click", () => $("sendModal").classList.add("hidden"));
$("sendModal").addEventListener("click", (e) => e.target === $("sendModal") && $("sendModal").classList.add("hidden"));
$("sendKind").addEventListener("click", (e) => {
  const b = e.target.closest("[data-kind]");
  if (!b) return;
  sendKind = b.dataset.kind;
  renderSendModal();
});
$("sendList").addEventListener("change", (e) => {
  const id = e.target.dataset.id;
  if (!id) return;
  e.target.checked ? picked.add(id) : picked.delete(id);
  renderSendModal();
});
$("sendSearch").addEventListener("input", (e) => {
  sendQuery = e.target.value.trim();
  renderSendModal();
});
document.querySelectorAll("[data-pick]").forEach((b) =>
  b.addEventListener("click", () => {
    picked.clear();
    const ok = guests.filter((g) => cleanPhone(g.phone).length >= 11);
    if (b.dataset.pick === "all") ok.forEach((g) => picked.add(g.id));
    if (b.dataset.pick === "unsent") ok.filter((g) => !lastSend(g.id, sendKind)?.sent).forEach((g) => picked.add(g.id));
    renderSendModal();
  }),
);
$("sendConfirm").addEventListener("click", confirmSend);
$("kindSwitch").addEventListener("click", (e) => {
  const b = e.target.closest("[data-kind]");
  if (b) switchKind(b.dataset.kind);
});

const showSetup = (n) => {
  if (!eventId) return;
  setup.show(n);
  markNav();
};
$("openSetupBtn").addEventListener("click", () => showSetup());
$("editCoupleBtn").addEventListener("click", () => showSetup(1));

$("addGuestForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = $("guestNameInput").value.trim();
  const phone = $("guestPhoneInput").value.trim();
  const email = $("guestEmailInput").value.trim();
  if (!name) return;
  const { data, error } = await sb.from("guests").insert({ event_id: eventId, name, phone: phone === "+212" ? "" : phone, email }).select().single();
  if (error) return toast("❌ " + error.message);
  if (!guests.some((g) => g.id === data.id)) guests.unshift(data);
  renderGuests();
  e.target.reset();
  $("guestPhoneInput").value = "+212 ";
  $("guestNameInput").focus();
  toast(`${name} ajouté(e)`);
});

$("toggleBulkBtn").addEventListener("click", () => $("bulkPanel").classList.toggle("hidden"));
$("closeBulkBtn").addEventListener("click", () => $("bulkPanel").classList.add("hidden"));
$("importBulkBtn").addEventListener("click", async () => {
  const rows = $("bulkTextarea").value.split("\n").map((l) => l.trim()).filter(Boolean)
    .map((line) => {
      const [name, phone = "", email = ""] = line.split(",").map((s) => s.trim());
      return { event_id: eventId, name, phone, email };
    })
    .filter((r) => r.name);
  if (!rows.length) return;
  const { data, error } = await sb.from("guests").insert(rows).select();
  if (error) return toast("❌ " + error.message);
  data.forEach((d) => !guests.some((g) => g.id === d.id) && guests.unshift(d));
  renderGuests();
  $("bulkTextarea").value = "";
  $("bulkPanel").classList.add("hidden");
  toast(`${data.length} invité(s) importé(s)`);
});

// WhatsApp modal
$("waConnectBtn").addEventListener("click", () => {
  lastQr = null;
  renderWaModal();
  $("waModal").classList.remove("hidden");
});
$("waModalClose").addEventListener("click", () => $("waModal").classList.add("hidden"));
$("waModal").addEventListener("click", (e) => e.target === $("waModal") && $("waModal").classList.add("hidden"));
$("waLogoutBtn").addEventListener("click", async () => {
  if (!confirm("Déconnecter ce numéro WhatsApp ?")) return;
  const { error } = await sb.from("wa_bot").update({ command: "logout" }).eq("owner", currentUser.id);
  toast(error ? "❌ " + error.message : "Déconnexion… un nouveau QR va s'afficher.");
});

// Auth
let authMode = "login";
$("authToggle").addEventListener("click", () => {
  authMode = authMode === "login" ? "signup" : "login";
  const login = authMode === "login";
  $("authTitle").textContent = login ? "Connectez-vous à votre espace." : "Créez votre compte en quelques secondes.";
  $("authSubmit").textContent = login ? "Se connecter" : "Créer le compte";
  $("authToggle").innerHTML = login
    ? 'Pas de compte ? <span class="font-semibold underline">Créer un compte</span>'
    : 'Déjà un compte ? <span class="font-semibold underline">Se connecter</span>';
  $("authMsg").textContent = "";
});
$("authForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("authMsg").textContent = "…";
  const creds = { email: $("authEmail").value.trim(), password: $("authPassword").value, options: { emailRedirectTo: location.origin } };
  const { data, error } = authMode === "login" ? await sb.auth.signInWithPassword(creds) : await sb.auth.signUp(creds);
  if (error) return ($("authMsg").textContent = "❌ " + error.message);
  $("authMsg").textContent = authMode === "signup" && !data.session ? "📧 Vérifiez votre email pour confirmer le compte." : "";
});
$("logoutBtn").addEventListener("click", async () => {
  await sb.auth.signOut();
  location.reload();
});

// ---------------- Init ----------------
syncForm();
renderEditor();
renderPreview();
renderGuests();
sb.auth.getSession().then(({ data }) => (data.session ? startApp(data.session.user) : $("authScreen").classList.remove("hidden")));
sb.auth.onAuthStateChange((_e, session) => session && startApp(session.user));
