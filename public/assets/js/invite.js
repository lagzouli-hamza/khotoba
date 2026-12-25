// Page invité: ouverture animée (enveloppe + sceau), carte, compte à rebours, QR, RSVP.
/* global confetti, QRCode, html2canvas */
import { sb, DEFAULT_EVENT, renderCard } from "./shared.js";
import { mountDoor } from "./door.js";

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const guestId = params.get("id");
const sendId = params.get("s"); // lien d'un envoi: copie figée de l'invitation
const isPreview = params.get("preview") === "1";

const T = {
  fr: {
    personal: "Invitation personnelle", khotoba: "Khotoba", dear: "Cher invité", tap: "Touchez le sceau pour ouvrir",
    countdown: "Le grand jour dans", d: "Jours", h: "Heures", m: "Min", s: "Sec", maps: "Voir l'itinéraire",
    pass: "Votre pass d'entrée", passHint: "Présentez ce QR code à l'entrée",
    rsvpTitle: "Serez-vous des nôtres ?", yes: "Je serai là ✨", no: "Je ne pourrai pas",
    confirmed: "Merci ! Votre présence est confirmée ✨", declined: "Merci pour votre réponse 🙏",
    sending: "Envoi…", error: "Une erreur est survenue, réessayez.", notFound: "Invitation introuvable.",
    doorTap: "Touchez la porte pour l'ouvrir", downloadPass: "Télécharger mon pass (QR)",
    download: "Télécharger l'invitation", preview: "Aperçu — les réponses ne sont pas enregistrées",
  },
  ar: {
    personal: "دعوة شخصية", khotoba: "خطوبة", dear: "ضيفنا الكريم", tap: "المس الختم لفتح الدعوة",
    countdown: "باقي على اليوم الموعود", d: "أيام", h: "ساعات", m: "دقائق", s: "ثواني", maps: "الموقع على الخريطة",
    pass: "بطاقة الدخول", passHint: "يرجى تقديم هذا الرمز عند الدخول",
    rsvpTitle: "هل ستشاركنا فرحتنا؟", yes: "سأحضر بإذن الله ✨", no: "أعتذر عن الحضور",
    confirmed: "شكراً! تم تأكيد حضوركم ✨", declined: "شكراً على ردكم 🙏",
    sending: "جارٍ الإرسال…", error: "حدث خطأ، حاول مرة أخرى.", notFound: "الدعوة غير موجودة.",
    doorTap: "المس الباب لفتحه", downloadPass: "تحميل بطاقة الدخول",
    download: "تحميل الدعوة", preview: "معاينة — لا يتم حفظ الردود",
  },
  darija: {
    personal: "Da3wa chakhsiya", khotoba: "Khotoba", dear: "Daifna l3aziz", tap: "Brk 3la l khatm bach tft7",
    countdown: "Ba9i l nhar l kbir", d: "Ayam", h: "Sa3at", m: "D9aye9", s: "Tawani", maps: "Chouf l blassa f Maps",
    pass: "Pass dyal dkhoul", passHint: "Werri had QR code f lbab",
    rsvpTitle: "Wach ghadi tji m3ana ?", yes: "Ah, ghadi nji ✨", no: "Smahli, ma n9derch",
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
    guest = { ...guest, ...data.guest };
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
  document.body.className = `theme-${ev.theme || "emerald"} locked`;
  document.querySelectorAll("[data-t]").forEach((el) => (el.textContent = t[el.dataset.t] || ""));
}

function render() {
  applyText();
  const b = (ev.brideName || " ").trim();
  const g = (ev.groomName || " ").trim();
  $("introGuest").textContent = guest.name || t.dear;
  $("letterNames").textContent = `${b.split(" ")[0]} & ${g.split(" ")[0]}`;
  const mono = `${b[0] || ""}&${g[0] || ""}`;
  $("monoL").textContent = mono;
  $("monoR").textContent = mono;

  renderCard($("card"), ev, guest.name);

  if (/^https?:\/\//i.test(ev.mapsLink || "")) {
    $("mapsBtn").href = ev.mapsLink;
    $("mapsBtn").hidden = false;
  }

  // Texte court: qrcode.js ne gère que les petits contenus
  const qrText = sendId ? `KHOTOBA:${sendId}` : guestId ? `KHOTOBA:${guestId}` : `KHOTOBA|${guest.name || "Invite"}|${ev.eventDate}`;
  $("qrcode").innerHTML = "";
  try {
    new QRCode($("qrcode"), { text: qrText, width: 132, height: 132, colorDark: "#111111", colorLight: "#ffffff", correctLevel: QRCode.CorrectLevel.M });
  } catch (e) {
    console.warn("QR:", e.message);
  }
  $("qrName").textContent = guest.name || t.dear;

  eventAt = new Date(`${ev.eventDate}T${ev.eventTime || "00:00"}:00`);
  tickCountdown();
  if (guest.status === "Confirmé") setRsvpUI("Confirmé");
  else if (guest.status === "Décliné") setRsvpUI("Décliné");

  // Révélation en cascade
  document.querySelectorAll("#content [data-reveal], #content .panel").forEach((el, i) => {
    el.style.transitionDelay = `${0.35 + i * 0.12}s`;
  });
}

function tickCountdown() {
  const diff = eventAt ? eventAt.getTime() - Date.now() : 0;
  if (!(diff > 0)) {
    $("countdownPanel").querySelector(".countdown").style.display = "none";
    return;
  }
  const pad = (n) => String(Math.floor(n)).padStart(2, "0");
  $("cdD").textContent = pad(diff / 86400000);
  $("cdH").textContent = pad((diff / 3600000) % 24);
  $("cdM").textContent = pad((diff / 60000) % 60);
  $("cdS").textContent = pad((diff / 1000) % 60);
}

// ---------------- Ouverture ----------------
let opened = false;
function gold() {
  const s = getComputedStyle(document.body);
  return [s.getPropertyValue("--seal1").trim(), s.getPropertyValue("--seal2").trim(), "#ffffff", s.getPropertyValue("--gold").trim()];
}

function celebrate() {
  const colors = gold();
  confetti({ particleCount: 120, spread: 100, startVelocity: 38, origin: { y: 0.35 }, colors, shapes: ["circle", "square"] });
  setTimeout(() => {
    confetti({ particleCount: 60, angle: 60, spread: 60, origin: { x: 0, y: 0.7 }, colors });
    confetti({ particleCount: 60, angle: 120, spread: 60, origin: { x: 1, y: 0.7 }, colors });
  }, 350);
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

function openInvitation() {
  if (opened) return;
  opened = true;
  const intro = $("intro");
  intro.classList.add("opening");
  navigator.vibrate?.(30);

  // 1) le sceau se brise -> 2) le rabat s'ouvre -> 3) la lettre sort -> 4) la carte apparaît
  setTimeout(() => confetti({ particleCount: 40, spread: 55, startVelocity: 22, origin: { y: 0.55 }, colors: gold(), scalar: 0.8, ticks: 120 }), 250);
  setTimeout(() => intro.classList.add("revealing"), 2000);
  setTimeout(() => {
    intro.classList.add("gone");
    document.body.classList.remove("locked");
    $("content").classList.add("show");
    celebrate();
  }, 2350);
}

$("seal").addEventListener("click", (e) => { e.stopPropagation(); openInvitation(); });
$("envelope").addEventListener("click", openInvitation);
$("envelope").addEventListener("keydown", (e) => (e.key === "Enter" || e.key === " ") && openInvitation());

// ---------------- RSVP ----------------
function setRsvpUI(status) {
  $("rsvpYes").classList.toggle("chosen", status === "Confirmé");
  $("rsvpNo").classList.toggle("chosen", status === "Décliné");
  $("rsvpMsg").textContent = status === "Confirmé" ? t.confirmed : t.declined;
}

async function sendRsvp(status) {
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
  const target = ev.opening === "porte" ? $("passPanel") : $("captureArea");
  const canvas = await html2canvas(target, { scale: 2, useCORS: true, backgroundColor: bg });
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
    $("introGuest").textContent = t.notFound;
    $("envelope").style.display = "none";
    document.querySelector(".intro-hint").style.display = "none";
    return;
  }
  if (ev.opening === "porte") startDoor();
  else $("intro").hidden = false;
  setInterval(tickCountdown, 1000);
})();
