// Parcours de départ: 1) prénoms  2) type d'invitation  3) détails (date, lieu, message)
/* global lucide */
import { esc, PRESETS, DEFAULT_EVENT, defaultMessage, formatDate, renderCard } from "./shared.js";

const $ = (id) => document.getElementById(id);
const NAME_KEYS = ["brideName", "groomName", "families"];
const DETAIL_KEYS = ["eventDate", "eventTime", "venue", "mapsLink", "customMessage"];

const pick = (o, keys) => Object.fromEntries(keys.map((k) => [k, o?.[k] || ""]));
const isDemoNames = (d) => d.brideName === DEFAULT_EVENT.brideName && d.groomName === DEFAULT_EVENT.groomName;
const isDemoDetails = (d) => d.venue === DEFAULT_EVENT.venue && d.eventDate === DEFAULT_EVENT.eventDate;

export const hasNames = (d) => !!(d?.namesSaved && d.brideName && d.groomName);
/** Une invitation est prête quand la date, l'heure et le lieu sont vraiment remplis. */
export const isReady = (d) => !!(d && d.eventDate && d.eventTime && d.venue && (d.ready || !isDemoDetails(d)));

/**
 * ctx: { KINDS, invitations, getCouple(), saveCouple(names), saveDetails(kind, details), open(kind) }
 * saveCouple / saveDetails renvoient un message d'erreur, ou null.
 */
export function createSetup(ctx) {
  const el = $("setup");
  let step = 1;
  let kind = "khotoba";
  let draft = {};

  // Prénoms déjà enregistrés, sinon ceux d'une ancienne invitation (jamais les prénoms de démo)
  function knownNames() {
    const couple = ctx.getCouple();
    if (hasNames(couple)) return pick(couple, NAME_KEYS);
    const old = Object.values(ctx.invitations).map((i) => i.data).find((d) => d.brideName && !isDemoNames(d));
    return pick(old, NAME_KEYS);
  }

  function startDetails(k) {
    kind = k;
    const d = ctx.invitations[k].data;
    draft = { ...d, ...pick(ctx.getCouple(), NAME_KEYS), kind: k };
    if (!isReady(d)) {
      if (isDemoDetails(d)) Object.assign(draft, { eventDate: "", eventTime: "", venue: "", mapsLink: "" });
      const isPreset = !d.customMessage || Object.values(PRESETS).some((p) => p.message === d.customMessage);
      if (isPreset) draft.customMessage = defaultMessage(draft.lang, k);
    }
    go(3);
  }

  function go(n) {
    step = n;
    render();
    el.scrollTop = 0;
  }

  const stepper = () => `<ol class="su-steps">${["Les fiancés", "Le type", "Les détails"]
    .map((t, i) => `<li class="${i + 1 === step ? "on" : i + 1 < step ? "done" : ""}" ${i + 1 === step ? 'aria-current="step"' : ""}><b>${i + 1 < step ? "✓" : i + 1}</b><span>${t}</span></li>`)
    .join("")}</ol>`;

  const input = (key, label, attrs = "", value = "") =>
    `<div><label class="field-label" for="su_${key}">${label}</label><input id="su_${key}" name="${key}" class="field" value="${esc(value)}" ${attrs} /></div>`;

  const optional = '<span class="su-opt">(optionnel)</span>';

  function viewNames() {
    const n = knownNames();
    return `<form id="suForm" class="su-box panel">
      <h1>Qui se fiance ?</h1>
      <p class="su-sub">Ces prénoms seront gardés et utilisés sur vos deux invitations. Vous pourrez les modifier quand vous voulez.</p>
      <div class="su-grid">
        ${input("brideName", "La mariée (l3roussa)", 'required maxlength="80" placeholder="Ex : Salma"', n.brideName)}
        ${input("groomName", "Le marié (l3ris)", 'required maxlength="80" placeholder="Ex : Youssef"', n.groomName)}
      </div>
      ${input("families", `Familles ${optional}`, 'maxlength="120" placeholder="Ex : Familles Benjelloun & El Amrani"', n.families)}
      <p id="suError" class="su-error" role="alert"></p>
      <div class="su-actions">
        ${hasNames(ctx.getCouple()) ? '<button type="button" class="btn btn-ghost" data-go="2">Annuler</button>' : ""}
        <button type="submit" class="btn btn-primary">Enregistrer et continuer</button>
      </div>
    </form>`;
  }

  function viewKinds() {
    const c = ctx.getCouple();
    return `<div class="su-box su-wide">
      <div class="su-couple panel">
        <div><small>Les fiancés</small><p>${esc(c.brideName)} &amp; ${esc(c.groomName)}</p></div>
        <button type="button" class="btn btn-ghost" data-go="1"><i data-lucide="pencil" class="w-4 h-4"></i>Modifier</button>
      </div>
      <h1>Quelle invitation ?</h1>
      <p class="su-sub">Choisissez une carte. Vous pourrez préparer l'autre plus tard, avec les mêmes prénoms.</p>
      <div class="su-kinds">${Object.entries(ctx.KINDS).map(([k, v]) => {
        const d = ctx.invitations[k].data;
        const ready = isReady(d);
        return `<div class="su-kind panel">
          <button type="button" class="su-kind-main" data-kind="${k}">
            <span class="su-kind-top"><span class="su-icon"><i data-lucide="${v.icon}"></i></span><span class="badge ${ready ? "b-green" : "b-gray"}">${ready ? "Prête" : "À compléter"}</span></span>
            <strong>${v.label}</strong>
            <span class="su-kind-sub">${ready ? esc([formatDate(d.eventDate, "fr"), d.eventTime, d.venue].filter(Boolean).join(" · ")) : v.pitch}</span>
            <span class="su-kind-cta">${ready ? "Ouvrir : invités et design" : "Choisir cette carte"} →</span>
          </button>
          ${ready ? `<button type="button" class="su-kind-edit" data-edit="${k}">Modifier la date, le lieu ou le message</button>` : ""}
        </div>`;
      }).join("")}</div>
    </div>`;
  }

  function viewDetails() {
    const v = ctx.KINDS[kind];
    return `<div class="su-details">
      <form id="suForm" class="su-box panel">
        <h1>${v.label}</h1>
        <p class="su-sub">Remplissez les détails, la carte se met à jour en direct.</p>
        <div class="su-grid">
          ${input("eventDate", "Date", 'type="date" required', draft.eventDate)}
          ${input("eventTime", "Heure", 'type="time" required', draft.eventTime)}
        </div>
        ${input("venue", "Lieu", 'required maxlength="160" placeholder="Ex : Villa Les Oliviers, Tanger"', draft.venue)}
        ${input("mapsLink", `Lien Google Maps ${optional}`, 'type="url" placeholder="https://maps.google.com/..."', draft.mapsLink)}
        <div>
          <div class="su-msg-head">
            <label class="field-label" for="su_customMessage">Message</label>
            <div class="seg" role="group" aria-label="Langue de la carte">
              ${[["fr", "Français"], ["ar", "العربية"], ["darija", "Darija"]].map(([id, t]) => `<button type="button" data-lang="${id}" class="${draft.lang === id ? "active" : ""}" aria-pressed="${draft.lang === id}">${t}</button>`).join("")}
            </div>
          </div>
          <textarea id="su_customMessage" name="customMessage" rows="5" class="field" dir="auto" required>${esc(draft.customMessage)}</textarea>
        </div>
        <p id="suError" class="su-error" role="alert"></p>
        <div class="su-actions">
          <button type="button" class="btn btn-ghost" data-go="2">Retour</button>
          <button type="submit" class="btn btn-primary">Enregistrer et ajouter les invités</button>
        </div>
      </form>
      <div class="su-preview"><div id="suCard"></div></div>
    </div>`;
  }

  function render() {
    el.innerHTML = `<div class="su-inner">${stepper()}${step === 1 ? viewNames() : step === 2 ? viewKinds() : viewDetails()}</div>`;
    if (step === 3) renderCard($("suCard"), draft);
    lucide.createIcons();
  }

  el.addEventListener("input", (e) => {
    if (step !== 3 || !DETAIL_KEYS.includes(e.target.name)) return;
    draft[e.target.name] = e.target.value;
    renderCard($("suCard"), draft);
  });

  el.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.go) return go(Number(b.dataset.go));
    if (b.dataset.edit) return startDetails(b.dataset.edit);
    if (b.dataset.kind) {
      const k = b.dataset.kind;
      return isReady(ctx.invitations[k].data) ? close(k) : startDetails(k);
    }
    if (b.dataset.lang) {
      // Le message suit la langue, sauf si l'utilisateur a écrit le sien
      const auto = draft.customMessage === defaultMessage(draft.lang, kind) || !draft.customMessage.trim();
      draft.lang = b.dataset.lang;
      if (auto) draft.customMessage = defaultMessage(draft.lang, kind);
      $("su_customMessage").value = draft.customMessage;
      el.querySelectorAll("[data-lang]").forEach((x) => {
        x.classList.toggle("active", x === b);
        x.setAttribute("aria-pressed", x === b);
      });
      renderCard($("suCard"), draft);
    }
  });

  el.addEventListener("submit", async (e) => {
    e.preventDefault();
    const values = Object.fromEntries([...new FormData(e.target)].map(([k, v]) => [k, v.trim()]));
    const required = step === 1 ? ["brideName", "groomName"] : ["eventDate", "eventTime", "venue", "customMessage"];
    if (required.some((k) => !values[k])) return ($("suError").textContent = "Remplissez les champs obligatoires.");
    const submit = e.target.querySelector("[type=submit]");
    submit.disabled = true;
    const error = step === 1
      ? await ctx.saveCouple(values)
      : await ctx.saveDetails(kind, { ...values, lang: draft.lang, ready: true });
    submit.disabled = false;
    if (error) return ($("suError").textContent = "Enregistrement impossible : " + error);
    if (step === 1) go(2);
    else close(kind);
  });

  function hide() {
    el.classList.add("hidden");
    document.body.style.overflow = "";
  }

  function close(k) {
    hide();
    ctx.open(k);
  }

  return {
    hide,
    show(n = hasNames(ctx.getCouple()) ? 2 : 1) {
      el.classList.remove("hidden");
      document.body.style.overflow = "hidden";
      go(n);
    },
    details(k) {
      this.show(2);
      startDetails(k);
    },
  };
}
