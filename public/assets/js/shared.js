// Code partagé: client Supabase, textes (FR / AR / Darija), rendu de la carte.
/* global supabase */

export const sb = supabase.createClient(
  window.KHOTOBA_CONFIG.SUPABASE_URL,
  window.KHOTOBA_CONFIG.SUPABASE_KEY,
);

export const BISMILLAH = "بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ";

export const PRESETS = {
  fr: {
    heading: "Invitation aux Fiançailles",
    guestLabel: "Spécialement pour",
    labels: { date: "Date", time: "Heure", venue: "Lieu" },
    message:
      "C'est avec une immense joie que nous vous convions à partager ce moment précieux et à célébrer notre Khotoba entourés de nos familles et amis.",
  },
  ar: {
    heading: "دعوة لحضور حفل الخطوبة",
    guestLabel: "دعوة خاصة إلى",
    labels: { date: "التاريخ", time: "الساعة", venue: "المكان" },
    message:
      "بكل مشاعر الفرح والسرور، نتشرف بدعوتكم لمشاركتنا فرحة خطوبتنا، راجين من الله أن يديم المودة والرحمة بيننا. حضوركم يزيد فرحتنا بهجة.",
  },
  darija: {
    heading: "Mrahba bikom f lkhotoba dyalna",
    guestLabel: "Da3wa khassa l",
    labels: { date: "Nhar", time: "Sa3a", venue: "Blassa" },
    message:
      "B'kol farah o soror kan3ardou 3likom bach tcharfouna f l'khotoba dyalna. L'woujoud dyalkom ghad yfarrahna bzaf, mrahba o alf mrahba!",
  },
};

const HENNA_MESSAGES = {
  fr: "C'est avec une immense joie que nous vous convions à partager avec nous la soirée du henné, entourés de nos familles et amis.",
  ar: "بكل مشاعر الفرح والسرور، نتشرف بدعوتكم لمشاركتنا فرحة حفل الحناء. حضوركم يزيد فرحتنا بهجة.",
  darija: "B'kol farah o soror kan3ardou 3likom bach tcharfouna f lilt l7enna dyalna. L'woujoud dyalkom ghad yfarrahna bzaf, mrahba o alf mrahba!",
};

/** Message proposé selon la langue et le type d'invitation. */
export function defaultMessage(lang, kind) {
  return (kind === "henna" ? HENNA_MESSAGES[lang] : PRESETS[lang]?.message) || PRESETS.fr.message;
}

const HENNA_HEADING = { fr: "Soirée du Henné", ar: "حفل الحناء", darija: "Lilt l7enna" };

export const THEMES = [
  { id: "olivier", name: "Olivier", sub: "Crème, vert & cuivre", swatch: "linear-gradient(135deg,#fbf6ea 0 45%,#1b4332 45% 78%,#b5532f 78%)" },
  { id: "emerald", name: "Royal Emerald", sub: "Or & Émeraude", swatch: "linear-gradient(135deg,#0f4a3a,#062a20)" },
  { id: "ivory", name: "Warm Ivory", sub: "Ivoire & Champagne", swatch: "linear-gradient(135deg,#fffdf8,#ead9b8)" },
  { id: "midnight", name: "Midnight Blue", sub: "Nuit & Argent", swatch: "linear-gradient(135deg,#1d2c4d,#090f1d)" },
  { id: "terracotta", name: "Terracotta", sub: "Ocre & Rose Gold", swatch: "linear-gradient(135deg,#9a4a37,#4c1d14)" },
];

export const DEFAULT_EVENT = {
  lang: "fr",
  theme: "olivier",
  brideName: "Salma Benjelloun",
  groomName: "Youssef El Amrani",
  families: "Familles Benjelloun & El Amrani",
  eventDate: "2026-12-26",
  eventTime: "19:00",
  venue: "Villa Les Oliviers, Tanger",
  mapsLink: "https://maps.google.com/?q=Tangier,Morocco",
  customMessage: PRESETS.fr.message,
  opening: "porte", // "porte" (par défaut) | "envelope"
  doorLook: "", // couleurs de la porte: "" (selon le thème) | "creme" | "vert" | "rose"
};

// Nouveau compte: rien de la démo, l'utilisateur remplit ses propres infos
export const NEW_EVENT = {
  ...DEFAULT_EVENT,
  brideName: "", groomName: "", families: "",
  eventDate: "", eventTime: "", venue: "", mapsLink: "", customMessage: "",
};

export const OPENINGS = [
  { id: "envelope", name: "Enveloppe & sceau", sub: "Le sceau se brise, la carte sort" },
  { id: "porte", name: "Porte marocaine", sub: "La porte s'ouvre sur un salon" },
];

export function esc(v) {
  return String(v ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[c]);
}

export function formatDate(dateStr, lang, opts = {}) {
  if (!dateStr) return "";
  const d = new Date(dateStr + "T12:00:00");
  try {
    return d.toLocaleDateString(lang === "ar" ? "ar-MA" : "fr-FR", {
      weekday: opts.short ? undefined : "long",
      day: "numeric",
      month: opts.short ? "short" : "long",
      year: "numeric",
    });
  } catch {
    return dateStr;
  }
}

// Rameau d'olivier (tige + feuilles + baies), pousse du coin haut gauche vers le bas droite
export const BRANCH = (() => {
  const P = [[2, 4], [46, 14], [84, 44], [104, 98]]; // courbe de Bézier de la tige
  const at = (t) => {
    const u = 1 - t, b = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
    return [0, 1].map((i) => P.reduce((n, q, k) => n + q[i] * b[k], 0));
  };
  const leaf = (x, y, deg, len) =>
    `<path transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${deg.toFixed(0)}) scale(${(len / 24).toFixed(2)})" d="M0 0C5 -6 15 -7 24 0C15 6 5 5 0 0Z"/>`;
  let leaves = "", berries = "";
  for (let i = 1; i <= 8; i++) {
    const t = i / 8.6, [x, y] = at(t), [x2, y2] = at(t + 0.01);
    const dir = (Math.atan2(y2 - y, x2 - x) * 180) / Math.PI, len = 27 - i * 1.5;
    leaves += leaf(x, y, dir - 46, len) + leaf(x, y, dir + 46, len * 0.92);
    if (i % 3 === 0) berries += `<circle cx="${(x + 5).toFixed(1)}" cy="${(y - 9).toFixed(1)}" r="2.6"/>`;
  }
  const [ex, ey] = at(1);
  leaves += leaf(ex, ey, 74, 17);
  return `<svg viewBox="0 0 124 124" fill="currentColor" aria-hidden="true"><path d="M${P[0]}C${P[1]} ${P[2]} ${P[3]}" fill="none" stroke="currentColor" stroke-width="1.3"/>${leaves}${berries}</svg>`;
})();

const CREST = `<svg class="k-crest" viewBox="0 0 100 40" fill="none" stroke="currentColor" stroke-width="1.4">
  <path d="M10 32 Q30 32 50 6 Q70 32 90 32"/><path d="M26 34 Q50 20 74 34" opacity=".55"/>
  <circle cx="50" cy="6" r="2.6" fill="currentColor"/><circle cx="10" cy="32" r="2" fill="currentColor"/><circle cx="90" cy="32" r="2" fill="currentColor"/></svg>`;
const STAR = `<svg viewBox="0 0 20 20" fill="currentColor"><path d="M10 0l2.6 7.4L20 10l-7.4 2.6L10 20l-2.6-7.4L0 10l7.4-2.6z"/></svg>`;

export function cardHeading(ev) {
  return ev.kind === "henna" ? HENNA_HEADING[ev.lang] || HENNA_HEADING.fr : (PRESETS[ev.lang] || PRESETS.fr).heading;
}

/** HTML de la carte (le conteneur .k-card est créé par l'appelant). */
export function cardInnerHTML(ev, guestName = "") {
  const p = PRESETS[ev.lang] || PRESETS.fr;
  return `
    <div class="k-card__pattern"></div>
    <div class="k-corner k-corner--l">${BRANCH}</div>
    <div class="k-corner k-corner--r">${BRANCH}</div>
    <div class="k-card__frame">
      ${CREST}
      <div class="k-bismillah" data-reveal>${BISMILLAH}</div>
      <div class="k-heading" data-reveal>${esc(cardHeading(ev))}</div>
      ${ev.families ? `<div class="k-families" data-reveal>${esc(ev.families)}</div>` : '<div style="height:14px"></div>'}
      <div data-reveal>
        <div class="k-name">${esc(ev.brideName || "—")}</div>
        <div class="k-amp"><span class="l"></span><span class="a">&amp;</span><span class="l"></span></div>
        <div class="k-name">${esc(ev.groomName || "—")}</div>
      </div>
      ${guestName ? `<div data-reveal><span class="k-guest">${esc(p.guestLabel)} : <b>${esc(guestName)}</b></span></div>` : ""}
      <p class="k-message" data-reveal>${esc(ev.customMessage)}</p>
      <div class="k-divider" data-reveal><span></span>${STAR}<span></span></div>
      <div class="k-details" data-reveal>
        <div class="k-detail"><small>${esc(p.labels.date)}</small><div>${esc(formatDate(ev.eventDate, ev.lang, { short: true }))}</div></div>
        <div class="k-detail"><small>${esc(p.labels.time)}</small><div>${esc(ev.eventTime)}</div></div>
        <div class="k-detail"><small>${esc(p.labels.venue)}</small><div>${esc(ev.venue)}</div></div>
      </div>
    </div>`;
}

export function renderCard(el, ev, guestName = "") {
  el.className = `k-card theme-${ev.theme || "olivier"}`;
  el.dir = ev.lang === "ar" ? "rtl" : "ltr";
  el.innerHTML = cardInnerHTML(ev, guestName);
}
