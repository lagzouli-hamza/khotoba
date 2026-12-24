// Dashboard — Khotoba Invite Studio
/* global lucide, html2canvas, QRCode */
import { sb, esc, PRESETS, THEMES, OPENINGS, DEFAULT_EVENT, BISMILLAH, formatDate, renderCard } from "./shared.js";

const $ = (id) => document.getElementById(id);
const FIELDS = ["brideName", "groomName", "families", "eventDate", "eventTime", "venue", "mapsLink", "customMessage"];
const BOT_FRESH_MS = 45000;

let currentUser = null;
let eventId = null;
let eventData = { ...DEFAULT_EVENT };
let guests = [];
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
  saveState._t = setTimeout(async () => {
    const { error } = await sb.from("events").update({ data: eventData, updated_at: new Date().toISOString() }).eq("id", eventId);
    $("saveState").textContent = error ? "Erreur d'enregistrement" : "Enregistré automatiquement";
    if (error) toast("❌ " + error.message);
  }, 600);
}

async function updateGuest(id, fields) {
  const { error } = await sb.from("guests").update(fields).eq("id", id);
  if (error) toast("❌ " + error.message);
  return !error;
}

const inviteLinkFor = (g) => `${location.origin}/invite.html?id=${g.id}`;
const cleanPhone = (p) => String(p || "").replace(/[^0-9]/g, "");
const initials = (name) => String(name || "?").trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

// ---------------- Rendu: en-tête + carte ----------------
function renderHeader() {
  $("eventTitle").textContent = `${eventData.brideName || "—"} & ${eventData.groomName || "—"}`;
  $("eventSubtitle").textContent = [formatDate(eventData.eventDate, "fr"), eventData.eventTime, eventData.venue].filter(Boolean).join(" · ");
  localStorage.setItem("khotoba_preview", JSON.stringify(eventData));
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
  document.querySelectorAll("#doorLookSeg button").forEach((b) => b.classList.toggle("active", b.dataset.look === (eventData.doorLook || "")));
  icons();
}

function renderPreview() {
  renderCard($("invitationCard"), eventData, previewGuestName);
  $("previewGuestBadge").classList.toggle("hidden", !previewGuestName);
  $("previewGuestBadge").classList.toggle("inline-flex", !!previewGuestName);
  $("previewGuestBadgeText").textContent = previewGuestName;
}

function syncForm() {
  FIELDS.forEach((k) => ($(k).value = eventData[k] || ""));
}

// ---------------- Rendu: invités ----------------
function statusBadges(g) {
  const out = [];
  if (g.send_requested) out.push('<span class="badge b-amber b-pulse">Envoi en cours</span>');
  else if (g.wa_error && !g.wa_message_id && !g.sent) out.push(`<span class="badge b-red" title="${esc(g.wa_error)}">Échec d'envoi</span>`);
  if (g.seen) out.push('<span class="badge b-blue">Vu ✓✓</span>');
  else if (g.sent) out.push('<span class="badge b-green">Envoyé ✓</span>');
  else if (!g.send_requested && !g.wa_error) out.push('<span class="badge b-gray">Non envoyé</span>');
  return out.join("");
}

function visibleGuests() {
  const q = search.toLowerCase();
  return guests.filter((g) => {
    if (q && !`${g.name} ${g.phone} ${g.email}`.toLowerCase().includes(q)) return false;
    if (filter === "unsent") return !g.sent;
    if (filter === "sent") return g.sent;
    if (filter === "Confirmé" || filter === "Décliné") return g.status === filter;
    return true;
  });
}

function renderGuests() {
  const list = visibleGuests();
  $("guestList").innerHTML = list.map((g) => `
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
      <div class="col-status flex flex-wrap items-center gap-1.5">
        <select class="rsvp-select" data-action="status">
          ${["En attente", "Confirmé", "Décliné"].map((s) => `<option ${g.status === s ? "selected" : ""}>${s}</option>`).join("")}
        </select>
        ${statusBadges(g)}
      </div>
      <div class="flex items-center justify-end gap-1">
        <button class="btn btn-wa !px-3 !py-2 !text-[13px]" data-action="send" ${g.send_requested ? "disabled" : ""} title="Envoyer l'invitation par WhatsApp">
          <i data-lucide="send" class="w-3.5 h-3.5"></i><span class="hidden sm:inline">${g.sent ? "Renvoyer" : "Envoyer"}</span>
        </button>
        <button class="icon-btn" data-action="copy" title="Copier le lien"><i data-lucide="link" class="w-4 h-4"></i></button>
        <button class="icon-btn" data-action="preview" title="Aperçu sur la carte"><i data-lucide="eye" class="w-4 h-4"></i></button>
        <button class="icon-btn danger" data-action="delete" title="Supprimer"><i data-lucide="trash-2" class="w-4 h-4"></i></button>
      </div>
    </div>`).join("");

  $("emptyState").classList.toggle("hidden", list.length > 0);
  const filtered = guests.length > 0;
  $("emptyState").querySelector("p.font-semibold").textContent = filtered ? "Aucun résultat" : "Aucun invité";
  $("emptyState").querySelector("p.text-sm").textContent = filtered
    ? "Essayez un autre filtre ou une autre recherche."
    : "Ajoutez votre premier invité avec le formulaire ci-dessus.";

  $("statTotal").textContent = guests.length;
  $("tabGuestCount").textContent = guests.length;
  $("statSent").textContent = guests.filter((g) => g.sent).length;
  $("statSeen").textContent = guests.filter((g) => g.seen).length;
  $("statConfirmed").textContent = guests.filter((g) => g.status === "Confirmé").length;
  $("statDeclined").textContent = guests.filter((g) => g.status === "Décliné").length;
  icons();
}

// ---------------- Envoi WhatsApp ----------------
function botOnline() {
  return botRow && botRow.state === "authorized" && Date.now() - new Date(botRow.last_seen).getTime() < BOT_FRESH_MS;
}

function buildWhatsAppText(g) {
  return (
    `✨ *Invitation Personnelle — Khotoba*\n\n` +
    `Salam *${g.name}*,\n\n` +
    `Vous avez reçu une invitation spéciale de la part de *${eventData.brideName} & ${eventData.groomName}* 💍\n\n` +
    `👇 *Cliquez sur ce lien pour ouvrir votre invitation, récupérer votre QR Code et confirmer votre présence :*\n` +
    inviteLinkFor(g)
  );
}

let waApiConfigured = null;
async function checkWaApi() {
  if (waApiConfigured !== null) return waApiConfigured;
  try {
    const r = await fetch("/api/send-invite");
    waApiConfigured = r.ok && (await r.json()).configured === true;
  } catch {
    waApiConfigured = false;
  }
  return waApiConfigured;
}

async function sendInvite(g) {
  if (cleanPhone(g.phone).length < 9) return toast("⚠️ Numéro de téléphone incomplet");

  // 1) Bot WhatsApp (QR) -> file d'attente dans Supabase
  if (botOnline()) {
    if (await updateGuest(g.id, { send_requested: true, wa_error: null })) toast(`⏳ Envoi à ${g.name} en cours…`);
    return;
  }
  // 2) API WhatsApp (Vercel)
  if (await checkWaApi()) {
    const { data: s } = await sb.auth.getSession();
    try {
      const r = await fetch("/api/send-invite", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${s.session?.access_token || ""}` },
        body: JSON.stringify({ guestId: g.id }),
      });
      const res = await r.json();
      toast(res.success ? `✅ Invitation envoyée à ${g.name}` : `❌ ${res.error}`);
    } catch {
      toast("❌ Erreur de connexion");
    }
    return;
  }
  // 3) Fallback: ouvrir WhatsApp
  window.open(`https://wa.me/${cleanPhone(g.phone)}?text=${encodeURIComponent(buildWhatsAppText(g))}`, "_blank");
  if (!g.sent) await updateGuest(g.id, { sent: true, sent_at: new Date().toISOString() });
}

async function sendAll() {
  const todo = guests.filter((g) => !g.sent && !g.send_requested && cleanPhone(g.phone).length >= 9);
  if (!todo.length) return toast("Tous les invités ont déjà reçu l'invitation.");
  if (!botOnline()) return toast("⚠️ Connectez d'abord WhatsApp (bouton en haut).");
  if (!confirm(`Envoyer l'invitation à ${todo.length} invité(s) ?\nLes messages partent un par un, quelques secondes d'intervalle.`)) return;
  const { error } = await sb.from("guests").update({ send_requested: true, wa_error: null }).in("id", todo.map((g) => g.id));
  toast(error ? "❌ " + error.message : `⏳ ${todo.length} invitation(s) en file d'envoi`);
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
    const res = await sb.from("events").insert({ data: DEFAULT_EVENT }).select().single();
    if (res.error) return toast("❌ " + res.error.message);
    data = res.data;
  }
  eventId = data.id;
  eventData = { ...DEFAULT_EVENT, ...(data.data || {}) };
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

async function startApp(user) {
  if (currentUser) return;
  currentUser = user;
  $("authScreen").classList.add("hidden");
  $("userEmail").textContent = user.email;
  $("userAvatar").textContent = initials(user.email);
  $("userBox").classList.replace("hidden", "flex");
  await loadOrCreateEvent();
  syncForm();
  renderEditor();
  renderPreview();
  renderHeader();
  await loadGuests();
  subscribeGuests();
  loadBot();
}

// ---------------- Événements ----------------
document.querySelectorAll(".tab").forEach((t) =>
  t.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((x) => x.classList.toggle("active", x === t));
    $("tab-guests").classList.toggle("hidden", t.dataset.tab !== "guests");
    $("tab-design").classList.toggle("hidden", t.dataset.tab !== "design");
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
    eventData.customMessage = PRESETS[b.dataset.preset].message;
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
  if (!confirm("Réinitialiser le design de l'invitation ?")) return;
  eventData = { ...DEFAULT_EVENT };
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
      return sendInvite(g);
    case "copy":
      return copyText(inviteLinkFor(g), "🔗 Lien copié");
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
  if (e.target.dataset.action !== "status") return;
  const g = guests.find((x) => x.id === e.target.closest("[data-id]").dataset.id);
  if (!g) return;
  g.status = e.target.value;
  updateGuest(g.id, { status: g.status });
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

$("sendAllBtn").addEventListener("click", sendAll);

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
