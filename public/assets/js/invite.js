// Page invité: ouverture animée (enveloppe + sceau), carte, compte à rebours, QR, RSVP.
/* global confetti, QRCode, html2canvas */
import { sb, esc, BRANCH, DEFAULT_EVENT, cardHeading, formatDate, renderCard } from "./shared.js";
import { mountDoor } from "./door.js";

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const guestId = params.get("id");
const sendId = params.get("s"); // lien d'un envoi: copie figée de l'invitation
const isPreview = params.get("preview") === "1";

const T = {
  fr: {
    personal: "Invitation personnelle pour", open: "Ouvrir l'invitation", dear: "Cher invité",
    countdown: "Le grand jour dans", d: "Jours", h: "Heures", m: "Min", s: "Sec", maps: "Voir l'itinéraire",
    pass: "Votre pass d'entrée", passHint: "Présentez ce QR code à l'entrée",
    rsvpTitle: "Serez-vous des nôtres ?", yes: "Je serai là", no: "Je ne pourrai pas", party: "Combien serez-vous, vous compris ?",
    confirmed: "Merci ! Votre présence est confirmée ✨", declined: "Merci pour votre réponse 🙏",
    sending: "Envoi…", error: "Une erreur est survenue, réessayez.", notFound: "Invitation introuvable.",
    doorTap: "Touchez la porte pour l'ouvrir", downloadPass: "Télécharger mon pass (QR)",
    download: "Télécharger l'invitation", preview: "Aperçu — les réponses ne sont pas enregistrées",
  },
  ar: {
    personal: "دعوة شخصية إلى", open: "افتح الدعوة", dear: "ضيفنا الكريم",
    countdown: "باقي على اليوم الموعود", d: "أيام", h: "ساعات", m: "دقائق", s: "ثواني", maps: "الموقع على الخريطة",
    pass: "بطاقة الدخول", passHint: "يرجى تقديم هذا الرمز عند الدخول",
    rsvpTitle: "هل ستشاركنا فرحتنا؟", yes: "سأحضر بإذن الله", no: "أعتذر عن الحضور", party: "كم سيكون عددكم، أنتم ضمنهم؟",
    confirmed: "شكراً! تم تأكيد حضوركم ✨", declined: "شكراً على ردكم 🙏",
    sending: "جارٍ الإرسال…", error: "حدث خطأ، حاول مرة أخرى.", notFound: "الدعوة غير موجودة.",
    doorTap: "المس الباب لفتحه", downloadPass: "تحميل بطاقة الدخول",
    download: "تحميل الدعوة", preview: "معاينة — لا يتم حفظ الردود",
  },
  darija: {
    personal: "Da3wa chakhsiya l", open: "7ell l invitation", dear: "Daifna l3aziz",
    countdown: "Ba9i l nhar l kbir", d: "Ayam", h: "Sa3at", m: "D9aye9", s: "Tawani", maps: "Chouf l blassa f Maps",
    pass: "Pass dyal dkhoul", passHint: "Werri had QR code f lbab",
    rsvpTitle: "Wach ghadi tji m3ana ?", yes: "Ah, ghadi nji", no: "Smahli, ma n9derch", party: "Ch7al ghadi tkouno, nta/nti m7soub ?",
    confirmed: "Choukran! T-confirma l7odour dyalk ✨", declined: "Choukran 3la jawab dyalk 🙏",
    sending: "Kan-sift…", error: "Kayn chi mochkil, 3awd jreb.", notFound: "Had l invitation ma kaynach.",
    doorTap: "Brk 3la lbab bach y7l", downloadPass: "Telecharger l pass (QR)",
    download: "Telecharger l invitation", preview: "Aperçu — l jawab ma kayt-sjelch",
  },
};

let ev = { ...DEFAULT_EVENT };
let guest = { name: "", phone: "", status: "En attente" };
let t = T.fr;
let eventAt = null;

// ---------------- Poussière dorée (canvas) ----------------
function startDust() {
  const c = $("dust");
  const ctx = c.getContext("2d");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let w, h, parts;
  const color = getComputedStyle(document.body).getPropertyValue("--gold").trim() || "#d9b55a";
  const resize = () => {
    w = c.width = innerWidth * devicePixelRatio;
    h = c.height = innerHeight * devicePixelRatio;
    parts = Array.from({ length: Math.min(70, Math.floor(innerWidth / 9)) }, () => ({
      x: Math.random() * w, y: Math.random() * h,
      r: (Math.random() * 1.6 + 0.4) * devicePixelRatio,
      vy: -(Math.random() * 0.25 + 0.05) * devicePixelRatio,
      vx: (Math.random() - 0.5) * 0.15 * devicePixelRatio,
      a: Math.random() * Math.PI * 2,
    }));
  };
  resize();
  addEventListener("resize", resize);
  ctx.fillStyle = color;
  const tick = () => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = color;
    for (const p of parts) {
      p.y += p.vy; p.x += p.vx; p.a += 0.02;
      if (p.y < -10) { p.y = h + 10; p.x = Math.random() * w; }
      ctx.globalAlpha = 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(p.a));
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    if (!reduce) requestAnimationFrame(tick);
  };
  tick();
}

// ---------------- Données ----------------
async function loadData() {
  if (isPreview) {
    try { ev = { ...ev, ...JSON.parse(localStorage.getItem("khotoba_preview") || "{}") }; } catch {}
    guest.name = "Invité";
    return true;
  }
  if (sendId) {
    const { data, error } = await sb.rpc("get_send", { p_send: sendId });
    if (error || !data) return false;
    ev = { ...ev, ...(data.event || {}) };
    guest = { ...guest, ...data.guest, party: data.party };
    return true;
  }
  if (guestId) {
    const { data, error } = await sb.rpc("get_invitation", { p_guest: guestId });
    if (error || !data) return false;
    ev = { ...ev, ...(data.event || {}) };
    guest = { ...guest, ...data.guest };
    return true;
  }
  // Ancien format de lien (?guest=&bride=...)
  const map = { bride: "brideName", groom: "groomName", families: "families", date: "eventDate", time: "eventTime", venue: "venue", maps: "mapsLink", msg: "customMessage" };
  for (const [k, v] of Object.entries(map)) if (params.get(k)) ev[v] = params.get(k);
  guest.name = params.get("guest") || "";
  guest.phone = params.get("phone") || "";
  return true;
}

function applyText() {
  t = T[ev.lang] || T.fr;
  document.documentElement.lang = ev.lang === "ar" ? "ar" : "fr";
  document.body.dir = ev.lang === "ar" ? "rtl" : "ltr";
  document.body.className = `theme-${ev.theme || "olivier"} locked`;
  document.querySelectorAll("[data-t]").forEach((el) => (el.textContent = t[el.dataset.t] || ""));
}

function render() {
  applyText();
  const b = (ev.brideName || " ").trim();
  const g = (ev.groomName || " ").trim();
  $("introGuest").textContent = guest.name || t.dear;
  $("introHeading").textContent = cardHeading(ev);
  $("introNames").textContent = `${b.split(" ")[0]} & ${g.split(" ")[0]}`;
  document.querySelectorAll(".seal .half").forEach((el) => (el.innerHTML = sealSVG(`${b[0] || ""}&${g[0] || ""}`)));
  document.querySelectorAll(".decor i").forEach((el) => (el.innerHTML = BRANCH));

  renderCard($("card"), ev, guest.name);
  renderCard($("flyCard"), ev, guest.name); // la même carte, dans l'enveloppe

  if (/^https?:\/\//i.test(ev.mapsLink || "")) {
    $("mapsBtn").href = ev.mapsLink;
    $("placeName").textContent = ev.venue || "";
    $("mapsBtn").hidden = false;
  }

  // Texte court: qrcode.js ne gère que les petits contenus
  const qrText = sendId ? `KHOTOBA:${sendId}` : guestId ? `KHOTOBA:${guestId}` : `KHOTOBA|${guest.name || "Invite"}|${ev.eventDate}`;
  $("qrcode").innerHTML = "";
  try {
    new QRCode($("qrcode"), { text: qrText, width: 168, height: 168, colorDark: "#111111", colorLight: "#ffffff", correctLevel: QRCode.CorrectLevel.M });
  } catch (e) {
    console.warn("QR:", e.message);
  }
  $("qrName").textContent = guest.name || t.dear;
  $("qrEvent").textContent = [`${b.split(" ")[0]} & ${g.split(" ")[0]}`, formatDate(ev.eventDate, ev.lang), ev.eventTime].filter(Boolean).join(" · ");

  eventAt = new Date(`${ev.eventDate}T${ev.eventTime || "00:00"}:00`);
  tickCountdown();
  if (guest.status === "Confirmé") setRsvpUI("Confirmé");
  else if (guest.status === "Décliné") setRsvpUI("Décliné");

  // Révélation en cascade
  document.querySelectorAll("#content .panel, #downloadBtn").forEach((el, i) => {
    el.style.transitionDelay = `${0.15 + i * 0.12}s`;
  });
}

function tickCountdown() {
  const diff = eventAt ? eventAt.getTime() - Date.now() : 0;
  if (!(diff > 0)) {
    $("countdownPanel").hidden = true; // date passée ou absente
    return;
  }
  const pad = (n) => String(Math.floor(n)).padStart(2, "0");
  $("cdD").textContent = pad(diff / 86400000);
  $("cdH").textContent = pad((diff / 3600000) % 24);
  $("cdM").textContent = pad((diff / 60000) % 60);
  $("cdS").textContent = pad((diff / 1000) % 60);
}

// ---------------- Ouverture ----------------
// Cire coulée: bord irrégulier, anneau pressé, initiales des fiancés
function sealSVG(mono) {
  const pts = Array.from({ length: 48 }, (_, i) => {
    const a = (i / 48) * Math.PI * 2;
    const r = 55 + 2.6 * Math.sin(a * 5 + 0.6) + 1.9 * Math.sin(a * 8 + 2);
    return [60 + r * Math.cos(a), 60 + r * Math.sin(a)];
  });
  const mid = (p, q) => `${((p[0] + q[0]) / 2).toFixed(1)} ${((p[1] + q[1]) / 2).toFixed(1)}`;
  const blob = `M${mid(pts[47], pts[0])}` + pts.map((p, i) => `Q${p[0].toFixed(1)} ${p[1].toFixed(1)} ${mid(p, pts[(i + 1) % 48])}`).join("") + "Z";
  return `<svg viewBox="0 0 120 120">
    <defs>
      <radialGradient id="wax" cx="34%" cy="28%" r="85%"><stop offset="0" style="stop-color:var(--seal1)"/><stop offset=".55" style="stop-color:var(--seal2)"/><stop offset="1" style="stop-color:var(--seal3)"/></radialGradient>
      <linearGradient id="press" x1="0" y1="0" x2="1" y2="1"><stop offset="0" style="stop-color:var(--seal3)"/><stop offset=".5" style="stop-color:var(--seal2)"/><stop offset="1" style="stop-color:var(--seal1)"/></linearGradient>
    </defs>
    <path d="${blob}" transform="translate(1.5 5)" fill="#2a1804" opacity=".28"/>
    <path d="${blob}" fill="url(#wax)"/>
    <circle cx="60" cy="60" r="41" fill="url(#press)" opacity=".55"/>
    <circle cx="60" cy="60" r="41" fill="none" stroke="url(#press)" stroke-width="3"/>
    <circle cx="60" cy="60" r="35" fill="none" style="stroke:var(--seal3)" stroke-width="1" opacity=".5"/>
    <g text-anchor="middle" font-family="Playfair Display, Aref Ruqaa, serif" font-weight="600" font-size="25" direction="ltr">
      <text x="60.8" y="69.8" style="fill:var(--seal1)" opacity=".8">${esc(mono)}</text>
      <text x="60" y="69" style="fill:var(--seal3)">${esc(mono)}</text>
    </g>
  </svg>`;
}

let opened = false;
function gold() {
  const s = getComputedStyle(document.body);
  return [s.getPropertyValue("--seal1").trim(), s.getPropertyValue("--seal2").trim(), "#ffffff", s.getPropertyValue("--gold").trim()];
}

// Confettis sur les côtés: les prénoms restent lisibles
function celebrate() {
  const colors = gold();
  const base = { particleCount: 45, spread: 55, startVelocity: 42, colors, disableForReducedMotion: true };
  confetti({ ...base, angle: 65, origin: { x: 0, y: 0.75 } });
  confetti({ ...base, angle: 115, origin: { x: 1, y: 0.75 } });
}

// Ouverture "Porte marocaine": la scène est en haut de la page, le reste apparaît après le texte
function startDoor() {
  const content = $("content");
  content.classList.add("porte");
  $("intro").hidden = true;
  document.querySelector('#downloadBtn [data-t="download"]').dataset.t = "downloadPass";
  applyText();
  document.querySelectorAll("#content .panel").forEach((el, i) => (el.style.transitionDelay = `${0.15 + i * 0.12}s`));
  mountDoor($("doorHost"), ev, guest.name, {
    hint: t.doorTap,
    onDone: () => {
      document.body.classList.remove("locked");
      content.classList.add("show");
      confetti({ particleCount: 70, spread: 80, startVelocity: 30, origin: { y: 0.4 }, colors: gold() });
    },
  });
}

function showContent() {
  $("intro").hidden = true;
  document.body.classList.remove("locked");
  $("content").classList.add("show");
  celebrate();
}

// 1) le sceau se brise -> 2) le rabat se lève -> 3) l'enveloppe glisse vers le bas
// pendant que la carte monte exactement à sa place dans la page.
function openInvitation() {
  if (opened) return;
  opened = true;
  navigator.vibrate?.(30);
  const intro = $("intro");
  const env = $("envelope");
  if (!env.animate || matchMedia("(prefers-reduced-motion: reduce)").matches) return showContent();
  intro.classList.add("opening");
  const q = (sel) => env.querySelector(sel);
  const run = (el, frames, duration, delay = 0, easing = "ease") => el.animate(frames, { duration, delay, easing, fill: "both" });

  // --- Sceau
  const half = (el, dir) => run(el, [
    { transform: "none", opacity: 1, easing: "ease-out" },
    { transform: `translate(${dir * 11}px, -6px) rotate(${dir * 7}deg)`, opacity: 1, offset: 0.28, easing: "cubic-bezier(0.5, 0, 0.9, 0.6)" },
    { opacity: 1, offset: 0.75 },
    { transform: `translate(${dir * 60}px, ${Math.round(innerHeight * 0.5)}px) rotate(${dir * 80}deg)`, opacity: 0 },
  ], 1000, 60);
  half(q(".seal .left"), -1);
  half(q(".seal .right"), 1);

  // --- Rabat: se lève vers nous puis passe au-dessus de l'écran
  run(q(".env-flap"), [{ transform: "rotateX(0deg)" }, { transform: "rotateX(100deg)" }], 800, 560, "cubic-bezier(0.5, 0, 0.75, 0.6)");

  // --- Carte: dépasse un peu dans l'enveloppe, puis monte à sa place
  const target = $("card").getBoundingClientRect();
  const fly = $("flyCard");
  fly.style.width = `${target.width}px`;
  fly.style.visibility = "visible";
  const s0 = 0.93, inset = (target.width * (1 - s0)) / 2, low = target.top + innerHeight * 0.13;
  const at = (x, y, s) => ({ transform: `translate(${x}px, ${y}px) scale(${s})` });
  const T_OUT = 1250, D_OUT = 1650, ease = "cubic-bezier(0.55, 0, 0.15, 1)";
  const last = run(fly, [at(target.left + inset, low, s0), at(target.left, target.top, 1)], D_OUT, T_OUT, ease);
  run(q(".env-front"), [{ transform: "none" }, { transform: "translateY(112%)" }], D_OUT, T_OUT, ease);
  run(q(".env-back"), [{ opacity: 1 }, { opacity: 0 }], D_OUT * 0.7, T_OUT + D_OUT * 0.2, "linear");
  last.onfinish = showContent;
}

$("envelope").addEventListener("click", openInvitation); // le sceau et le bouton sont dedans

// ---------------- RSVP ----------------
function setRsvpUI(status) {
  $("rsvpYes").classList.toggle("chosen", status === "Confirmé");
  $("rsvpNo").classList.toggle("chosen", status === "Décliné");
  $("rsvpMsg").textContent = status === "Confirmé" ? t.confirmed : t.declined;
  // Les anciens liens (?id=) ne gèrent pas le nombre de personnes
  $("party").hidden = status !== "Confirmé" || !(sendId || isPreview);
  renderParty();
}

// Nombre de personnes: enregistré tout seul, un court instant après le dernier appui
const PARTY_MAX = 20;
function renderParty() {
  const n = guest.party || 1;
  $("partyN").textContent = n;
  $("partyLess").disabled = n <= 1;
  $("partyMore").disabled = n >= PARTY_MAX;
}
function changeParty(d) {
  guest.party = Math.min(PARTY_MAX, Math.max(1, (guest.party || 1) + d));
  renderParty();
  if (isPreview) return;
  clearTimeout(changeParty._t);
  $("rsvpMsg").textContent = t.sending;
  changeParty._t = setTimeout(async () => {
    const sent = guest.party;
    const { data, error } = await sb.rpc("submit_send_rsvp", { p_send: sendId, p_status: "Confirmé", p_party: sent });
    if (sent === guest.party) $("rsvpMsg").textContent = error || !data ? t.error : t.confirmed;
  }, 450);
}
$("partyLess").addEventListener("click", () => changeParty(-1));
$("partyMore").addEventListener("click", () => changeParty(1));

async function sendRsvp(status) {
  clearTimeout(changeParty._t);
  if (status === "Décliné") guest.party = null;
  if (isPreview || !(guestId || sendId)) {
    setRsvpUI(status);
    return;
  }
  $("rsvpMsg").textContent = t.sending;
  const { data, error } = sendId
    ? await sb.rpc("submit_send_rsvp", { p_send: sendId, p_status: status })
    : await sb.rpc("submit_rsvp", { p_guest: guestId, p_status: status });
  if (error || !data) {
    $("rsvpMsg").textContent = t.error;
    return;
  }
  setRsvpUI(status);
  if (status === "Confirmé") confetti({ particleCount: 90, spread: 80, origin: { y: 0.8 }, colors: gold() });
}
$("rsvpYes").addEventListener("click", () => sendRsvp("Confirmé"));
$("rsvpNo").addEventListener("click", () => sendRsvp("Décliné"));

// ---------------- Téléchargement ----------------
$("downloadBtn").addEventListener("click", async () => {
  const bg = getComputedStyle(document.body).getPropertyValue("--page").trim();
  // Carte + pass l'un sous l'autre (la porte n'a pas de carte: pass seul)
  const parts = ev.opening === "porte" ? [$("passPanel")] : [$("card"), $("passPanel")];
  const shots = [];
  for (const el of parts) shots.push(await html2canvas(el, { scale: 2, useCORS: true, backgroundColor: bg, y: -24, height: el.offsetHeight + 48 }));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(...shots.map((c) => c.width)) + 80;
  canvas.height = shots.reduce((n, c) => n + c.height, 0);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  let y = 0;
  for (const c of shots) { ctx.drawImage(c, 40, y); y += c.height; }
  // html2canvas laisse le QR vide: on le redessine à sa place (le pass est la dernière image)
  const pass = $("passPanel").getBoundingClientRect(), qr = $("qrcode").getBoundingClientRect();
  const top = canvas.height - shots.at(-1).height;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage($("qrcode").querySelector("canvas"), 40 + (qr.left - pass.left) * 2, top + (qr.top - pass.top + 24) * 2, qr.width * 2, qr.height * 2);
  const a = document.createElement("a");
  a.download = `invitation-${(guest.name || "khotoba").replace(/\s+/g, "_")}.png`;
  a.href = canvas.toDataURL("image/png");
  a.click();
});

// ---------------- Init ----------------
(async () => {
  const ok = await loadData();
  render();
  startDust();
  $("loader").classList.add("hide");
  if (isPreview) {
    $("previewBanner").textContent = t.preview;
    $("previewBanner").hidden = false;
    setTimeout(() => ($("previewBanner").hidden = true), 5000);
  }
  if (!ok) {
    $("intro").hidden = false;
    $("envelope").hidden = true;
    $("introError").textContent = t.notFound;
    $("introError").hidden = false;
    return;
  }
  if (ev.opening === "porte") startDoor();
  else $("intro").hidden = false;
  setInterval(tickCountdown, 1000);
})();
