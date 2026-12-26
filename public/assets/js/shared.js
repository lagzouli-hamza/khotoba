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
  { id: "emerald", name: "Royal Emerald", sub: "Or & Émeraude", swatch: "linear-gradient(135deg,#0f4a3a,#062a20)" },
  { id: "ivory", name: "Warm Ivory", sub: "Ivoire & Champagne", swatch: "linear-gradient(135deg,#fffdf8,#ead9b8)" },
  { id: "midnight", name: "Midnight Blue", sub: "Nuit & Argent", swatch: "linear-gradient(135deg,#1d2c4d,#090f1d)" },
  { id: "terracotta", name: "Terracotta", sub: "Ocre & Rose Gold", swatch: "linear-gradient(135deg,#9a4a37,#4c1d14)" },
];

export const DEFAULT_EVENT = {
  lang: "fr",
  theme: "emerald",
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

const CREST = `<svg class="k-crest" viewBox="0 0 100 40" fill="none" stroke="currentColor" stroke-width="1.4">
  <path d="M10 32 Q30 32 50 6 Q70 32 90 32"/><path d="M26 34 Q50 20 74 34" opacity=".55"/>
  <circle cx="50" cy="6" r="2.6" fill="currentColor"/><circle cx="10" cy="32" r="2" fill="currentColor"/><circle cx="90" cy="32" r="2" fill="currentColor"/></svg>`;
const STAR = `<svg viewBox="0 0 20 20" fill="currentColor"><path d="M10 0l2.6 7.4L20 10l-7.4 2.6L10 20l-2.6-7.4L0 10l7.4-2.6z"/></svg>`;

/** HTML de la carte (le conteneur .k-card est créé par l'appelant). */
export function cardInnerHTML(ev, guestName = "") {
  const p = PRESETS[ev.lang] || PRESETS.fr;
  const heading = ev.kind === "henna" ? HENNA_HEADING[ev.lang] || HENNA_HEADING.fr : p.heading;
  return `
    <div class="k-card__pattern"></div>
    <div class="k-card__frame">
      ${CREST}
      <div class="k-bismillah" data-reveal>${BISMILLAH}</div>
      <div class="k-heading" data-reveal>${esc(heading)}</div>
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
  el.className = `k-card theme-${ev.theme || "emerald"}`;
  el.dir = ev.lang === "ar" ? "rtl" : "ltr";
  el.innerHTML = cardInnerHTML(ev, guestName);
}
