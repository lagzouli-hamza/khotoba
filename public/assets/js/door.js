// Ouverture "Porte marocaine": deux battants sculptés s'ouvrent sur un salon éclairé de lanternes,
// puis le texte de l'invitation apparaît. Tout est dessiné en SVG; chaque image = fonction du temps t.
import { esc } from "./shared.js";

const P = (d, a = "") => `<path d="${d}" ${a}/>`;
const G = (x, y, s, c) => `<g transform="translate(${x} ${y}) scale(${s})">${c}</g>`;

// Arc polylobé marocain, du pied gauche au sommet puis au pied droit
function arch(cx, top, hw, spring, foot, n = 5) {
  const h = spring - top - hw * 0.16;
  const pt = [];
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * 1.36;
    pt.push([hw * Math.cos(a), spring - h * Math.sin(a)]);
  }
  let d = `M${cx - hw} ${foot}L${cx - hw} ${spring}`;
  for (let i = 1; i <= n; i++) {
    const r = Math.hypot(pt[i][0] - pt[i - 1][0], pt[i][1] - pt[i - 1][1]) * 0.56;
    d += `A${r} ${r} 0 0 1 ${cx - pt[i][0]} ${pt[i][1]}`;
  }
  const [ex, ey] = pt[n];
  d += `Q${cx - ex * 0.25} ${ey - 4} ${cx} ${top}Q${cx + ex * 0.25} ${ey - 4} ${cx + ex} ${ey}`;
  for (let i = n - 1; i >= 0; i--) {
    const r = Math.hypot(pt[i][0] - pt[i + 1][0], pt[i][1] - pt[i + 1][1]) * 0.56;
    d += `A${r} ${r} 0 0 1 ${cx + pt[i][0]} ${pt[i][1]}`;
  }
  return d + `L${cx + hw} ${foot}`;
}

// Trait sculpté: ombre, lumière, puis corps
const carve = (d, w = 10) =>
  P(d, `fill="none" stroke="var(--d-sh)" stroke-width="${w}" opacity=".55" transform="translate(${w * 0.35} ${w * 0.5})"`) +
  P(d, `fill="none" stroke="var(--d-hi)" stroke-width="${w}" transform="translate(${-w * 0.25} ${-w * 0.35})"`) +
  P(d, `fill="none" stroke="var(--d-wall)" stroke-width="${w * 0.8}"`);

function star(r, k = 0.72, n = 8) {
  let d = "";
  for (let i = 0; i < n * 2; i++) {
    const a = (i * Math.PI) / n;
    const q = i % 2 ? r * k : r;
    d += (i ? "L" : "M") + (q * Math.sin(a)).toFixed(1) + " " + (-q * Math.cos(a)).toFixed(1);
  }
  return d + "Z";
}
const box = (x, y, w, h) => `M${x} ${y}h${w}v${h}h${-w}Z`;

const defs = (id) => `<defs>
<linearGradient id="${id}gold" x1="0" x2="1"><stop offset="0" stop-color="#8a5520"/><stop offset=".3" stop-color="#f3cf83"/><stop offset=".55" stop-color="#c98d3a"/><stop offset="1" stop-color="#74431a"/></linearGradient>
<radialGradient id="${id}glow"><stop offset="0" stop-color="#ffd27a" stop-opacity=".95"/><stop offset=".35" stop-color="#ffbe5c" stop-opacity=".4"/><stop offset="1" stop-color="#ffb347" stop-opacity="0"/></radialGradient>
<linearGradient id="${id}leaf" x1="0" x2="1"><stop offset="0" stop-color="var(--d-wall2)"/><stop offset=".12" stop-color="var(--d-wall)"/><stop offset=".8" stop-color="var(--d-wall)"/><stop offset="1" stop-color="var(--d-hi)"/></linearGradient>
<pattern id="${id}zel" width="120" height="120" patternUnits="userSpaceOnUse"><g fill="none" stroke="var(--d-sh)" stroke-width="2.5"><path d="${star(44, 0.76)}" transform="translate(60 60)"/><path d="${star(22, 0.6)}" transform="translate(60 60)"/><path d="M60 16V0M60 104v16M16 60H0M104 60h16M91 29L120 0M29 29L0 0M29 91L0 120M91 91l29 29"/></g></pattern>
<pattern id="${id}dam" width="64" height="64" patternUnits="userSpaceOnUse"><g fill="none" stroke="var(--d-cloth2)" stroke-width="2.4"><path d="M32 6C46 20 46 40 32 58C18 40 18 20 32 6ZM32 20c5 7 5 16 0 24c-5-8-5-17 0-24M0 38c10-2 14-10 14-18M64 38c-10-2-14-10-14-18"/></g></pattern>
<linearGradient id="${id}wall" x2="0" y2="1"><stop offset="0" stop-color="var(--d-wall2)"/><stop offset=".2" stop-color="var(--d-wall)"/><stop offset=".62" stop-color="var(--d-hi)"/><stop offset="1" stop-color="var(--d-wall)"/></linearGradient>
<radialGradient id="${id}niche" cx=".5" cy=".28" r=".85"><stop offset="0" stop-color="#fff0c9"/><stop offset=".4" stop-color="#f6cf96"/><stop offset="1" stop-color="var(--d-cloth2)"/></radialGradient>
<linearGradient id="${id}glass" x2="0" y2="1"><stop offset="0" stop-color="#fff6cf"/><stop offset=".6" stop-color="#ffc04d"/><stop offset="1" stop-color="#d97a1d"/></linearGradient>
<linearGradient id="${id}seat" x2="0" y2="1"><stop offset="0" stop-color="var(--d-hi)"/><stop offset=".35" stop-color="var(--d-cloth)"/><stop offset="1" stop-color="var(--d-cloth2)"/></linearGradient></defs>`;

// ---------- Battants de la porte ----------
function door(id) {
  const big = arch(540, 70, 462, 640, 1800, 6);
  const inn = arch(540, 150, 392, 650, 1740, 6);
  let s = defs(id) + `<rect width="1080" height="1920" fill="var(--d-wall)"/><rect width="540" height="1920" fill="url(#${id}leaf)"/><g transform="translate(1080) scale(-1 1)"><rect width="540" height="1920" fill="url(#${id}leaf)"/></g>`;
  s += P(box(22, 22, 1036, 1876) + big + "Z", `fill="url(#${id}zel)" fill-rule="evenodd" opacity=".6"`);
  s += carve(box(22, 22, 1036, 1876), 12) + carve(big + "Z", 20) + carve(inn + "Z", 8);
  for (const x of [425, 655]) {
    s += carve(`M${x - 62} 345V1735M${x + 62} 345V1735`, 6);
    for (let y = 440; y < 1700; y += 150) {
      if (y > 880 && y < 1120) continue;
      s += G(x, y, 1, carve(star(50, 0.74), 6) + P(star(24, 0.6), 'fill="var(--d-acc)" opacity=".82"') + P(star(9, 0.6), 'fill="#f0cb84"'));
      if (y + 75 < 1690 && !(y > 800 && y < 1120)) s += G(x, y + 75, 1, P("M0-14L14 0L0 14L-14 0Z", 'fill="var(--d-sh)" opacity=".6"'));
    }
    // heurtoir
    s += G(x, 965, 1,
      P("M-34 24a62 62 0 1 0 68 0", 'fill="none" stroke="#3b1d0c" stroke-width="17" opacity=".25" transform="translate(9 14)"') +
      P(star(50, 0.8), `fill="url(#${id}gold)" stroke="#6d3f17" stroke-width="2"`) +
      P("M-34 24a62 62 0 1 0 68 0", 'fill="none" stroke="#6d3f17" stroke-width="19"') +
      P("M-34 24a62 62 0 1 0 68 0", `fill="none" stroke="url(#${id}gold)" stroke-width="14"`) +
      `<circle r="25" fill="url(#${id}gold)" stroke="#6d3f17" stroke-width="2"/><circle cx="-7" cy="-8" r="7" fill="#fff1c9"/>`);
  }
  for (const x of [256, 824]) {
    s += G(x, 930, 1, carve(star(84, 0.76), 8) + carve(star(54, 0.6), 6) + P(star(30, 0.6), 'fill="var(--d-acc)" opacity=".82"') + P(star(13, 0.6), 'fill="#f0cb84"'));
    s += carve(arch(x, 1170, 84, 1290, 1660, 4) + "Z", 7);
  }
  s += P("M540 0V1920", 'stroke="#6b4a35" stroke-width="5"') + P("M545 0V1920", 'stroke="var(--d-hi)" stroke-width="3"');
  return s;
}

// ---------- Décor ----------
const lantern = (id) =>
  "<g>" +
  P("M-10-150a10 12 0 1 1 20 0a10 12 0 1 1-20 0", 'fill="none" stroke="#8a5520" stroke-width="6"') +
  P("M0-136C10-112 44-104 50-76H-50C-44-104-10-112 0-136Z", `fill="url(#${id}gold)"`) +
  P("M-58-76H58L52-62H-52Z", `fill="url(#${id}gold)" stroke="#74431a" stroke-width="2"`) +
  P("M-50-62H50L38 46H-38Z", `fill="url(#${id}glass)"`) +
  P("M-50-62L-38 46M50-62L38 46M-17-62L-13 46M17-62L13 46M-46-24H46", 'fill="none" stroke="#7b4a1c" stroke-width="6"') +
  P("M-34-62Q-33-44-46-40M34-62Q33-44 46-40M-17-46Q0-70 17-46", 'fill="none" stroke="#7b4a1c" stroke-width="5"') +
  P("M-46 46H46L56 66H-56Z", `fill="url(#${id}gold)" stroke="#74431a" stroke-width="2"`) +
  "</g>";

const candle = (x, y, h, i) =>
  `<g transform="translate(${x} ${y})"><circle class="gl" data-i="${i}" cy="${-h - 26}" r="62" fill="url(#sglow)"/><rect x="-9" y="${-h}" width="18" height="${h}" rx="3" fill="url(#sgold)"/><path d="M-9 ${-h}h18v16q-6 14-9 2q-5 8-9-4Z" fill="#fff0cf"/><g transform="translate(0 ${-h})"><path class="fl" data-i="${i}" d="M0-46C13-26 11-4 0-2C-11-4-13-26 0-46Z" fill="#ffdf83" stroke="#ff9e34" stroke-width="3"/></g><path d="M-24 0h48l-8 14h-32Z" fill="url(#sgold)"/></g>`;

function fringe(x0, x1, y, h) {
  let d = "";
  for (let x = x0; x <= x1; x += 13) d += `M${x} ${y}v${h - ((x / 13) % 2 | 0) * 7}`;
  return P(d, 'stroke="var(--d-cloth2)" stroke-width="6" stroke-linecap="round"') + P(`M${x0 - 6} ${y}H${x1 + 6}`, 'stroke="#c08c45" stroke-width="7"');
}

function scene(monogram) {
  const top = arch(540, 46, 500, 430, 1722, 6);
  const n = arch(540, 1178, 388, 1440, 1700, 5);
  let s = defs("s") + `<rect width="1080" height="1920" fill="url(#swall)"/>`;
  s += P(top + "H1080V0H0V1722Z", 'fill="url(#szel)" opacity=".42" fill-rule="evenodd"') + carve(top, 18) + carve(arch(540, 84, 466, 440, 1722, 6), 6);
  s += P(n + "Z", 'fill="url(#sniche)"') + carve(n, 20);
  s += P("M0 1722H1080V1920H0Z", 'fill="var(--d-cloth2)"') + P("M0 1722H1080V1734H0Z", 'fill="var(--d-sh)" opacity=".5"');
  // tapis
  s += P("M150 1770H930L1040 1920H40Z", 'fill="var(--d-acc)"') + P("M176 1784H904L996 1906H84Z", 'fill="none" stroke="#efc983" stroke-width="5"');
  for (let i = 0; i < 9; i++) s += G(172 + i * 92, 1862, 0.62, P(star(40, 0.7), 'fill="#efc983"') + P(star(20, 0.6), 'fill="var(--d-acc)"'));
  // lanterne suspendue
  s += `<circle class="gl" data-i="0" cx="540" cy="1352" r="300" fill="url(#sglow)"/><g class="hang">` + P("M540 1190V1252", 'stroke="#8a5520" stroke-width="5"') + G(540, 1390, 0.92, lantern("s")) + "</g>";
  // bougies
  s += [[96, 1640, 210, 1], [148, 1640, 140, 2], [196, 1640, 90, 3], [984, 1640, 210, 4], [932, 1640, 140, 5], [884, 1640, 90, 6]].map((a) => candle(...a)).join("");
  // salon
  const cloth = (d, o = 0.75) => P(d, 'fill="url(#sseat)" stroke="var(--d-cloth2)" stroke-width="3"') + P(d, `fill="url(#sdam)" opacity="${o}"`);
  s += P("M90 1800H990V1816H90Z", 'fill="#3b1d0c" opacity=".25"');
  for (const x of [232, 440, 648])
    s += cloth(`M${x + 16} 1512H${x + 184}Q${x + 206} 1512 ${x + 204} 1536L${x + 200} 1636H${x}L${x - 4} 1536Q${x - 6} 1512 ${x + 16} 1512Z`) + P(`M${x + 6} 1524Q${x + 100} 1534 ${x + 194} 1524`, 'fill="none" stroke="#c08c45" stroke-width="4"');
  for (const [x, r] of [[262, -9], [818, 9]])
    s += `<g transform="translate(${x} 1574) rotate(${r + 45})"><rect x="-52" y="-52" width="104" height="104" rx="12" fill="var(--d-acc)"/><rect x="-40" y="-40" width="80" height="80" rx="6" fill="none" stroke="#efc983" stroke-width="4"/><path d="${star(28, 0.62)}" fill="#efc983"/></g>`;
  s += cloth("M196 1626H884Q900 1626 900 1644V1716H180V1644Q180 1626 196 1626Z") + P("M190 1640H890", 'stroke="var(--d-hi)" stroke-width="5" opacity=".8"');
  s += cloth("M170 1712H910V1762H170Z", 0.5) + fringe(176, 908, 1762, 40);
  for (const m of [1, -1])
    s += `<g transform="${m > 0 ? "" : "translate(1080) scale(-1 1)"}">` + cloth("M88 1580Q90 1548 130 1548H176Q214 1548 214 1588V1766H88Z") + P("M88 1580Q90 1548 130 1548H176Q214 1548 214 1588Q150 1604 88 1580Z", 'fill="var(--d-hi)" opacity=".55"') + fringe(92, 212, 1766, 36) + "</g>";
  // pouf avec le monogramme
  s += `<ellipse cx="282" cy="1884" rx="120" ry="16" fill="#3b1d0c" opacity=".3"/><g transform="translate(276 1772)"><circle cx="9" cy="5" r="112" fill="#74431a"/><circle r="112" fill="url(#sgold)"/><circle r="99" fill="var(--d-cloth)"/><path d="${star(95, 0.76)}" fill="var(--d-hi)" stroke="#c08c45" stroke-width="4"/><text text-anchor="middle" y="16" font-family="Pinyon Script,cursive" fill="var(--d-acc)" font-size="${Math.min(56, 300 / Math.max(monogram.length, 1))}">${esc(monogram)}</text></g>`;
  // table à thé
  s += G(792, 1790, 1,
    `<ellipse cy="98" rx="86" ry="14" fill="#3b1d0c" opacity=".3"/>` +
    P("M-26-40H26Q20 20 60 92Q0 108-60 92Q-20 20-26-40Z", 'fill="url(#sgold)"') +
    `<ellipse cy="-46" rx="122" ry="21" fill="#74431a"/><ellipse cy="-54" rx="122" ry="20" fill="url(#sgold)"/><ellipse cy="-56" rx="100" ry="13" fill="#e9bd6b"/>` +
    G(0, -62, 1,
      P("M-30 0Q-52-34-30-62Q-14-76-12-96H12Q14-76 30-62Q52-34 30 0Z", 'fill="url(#sgold)" stroke="#74431a" stroke-width="2"') +
      P("M-14-96Q0-134 14-96ZM-4-130a4 6 0 1 1 8 0a4 6 0 1 1-8 0", 'fill="url(#sgold)"') +
      P("M36-30Q64-34 66-70Q68-88 84-90", 'fill="none" stroke="#c98d3a" stroke-width="12" stroke-linecap="round"') +
      P("M-30-66Q-76-70-68-34Q-62-14-40-20", 'fill="none" stroke="#a96f2b" stroke-width="9"') +
      P("M-40-34Q0-22 40-34", 'fill="none" stroke="#74431a" stroke-width="3"')) +
    [-88, -64, 70, 94].map((x, i) => G(x, -52 + (i % 2) * 8, 1, P("M-13-44H13L9 0H-9Z", 'fill="#fff3da" opacity=".9"') + P("M-11-28H11L9 0H-9Z", 'fill="#c46a1f"') + P("M-13-38H13", 'stroke="#c08c45" stroke-width="4"'))).join(""));
  // lanternes au sol
  for (const [x, y, k, i] of [[70, 1800, 1.05, 7], [150, 1846, 0.72, 8], [1002, 1800, 1.05, 9], [930, 1850, 0.72, 10]])
    s += `<ellipse cx="${x}" cy="${y + 68 * k}" rx="${66 * k}" ry="${11 * k}" fill="#3b1d0c" opacity=".3"/><circle class="gl" data-i="${i}" cx="${x}" cy="${y}" r="${130 * k}" fill="url(#sglow)"/>` + G(x, y, k, lantern("s"));
  return s + '<g class="txt"></g><g class="dust"></g>';
}

// ---------- Texte ----------
function wrap(t, n) {
  const o = [""];
  for (const w of String(t || "").split(/\s+/)) {
    const l = o[o.length - 1];
    if (l && (l + " " + w).length > n) o.push(w);
    else o[o.length - 1] = l ? l + " " + w : w;
  }
  return o;
}
const T = (k, y, size, t, a = "") => `<text class="r" data-k="${k}" x="540" y="${y}" text-anchor="middle" font-size="${size}" ${a}>${esc(t)}</text>`;

const LABELS = {
  fr: { welcome: "Marhba bikoum", forGuest: "Pour", at: "à", locale: "fr-FR" },
  darija: { welcome: "Marhba bikoum", forGuest: "L", at: "m3a", locale: "fr-FR" },
  ar: { welcome: "مرحبا بكم", forGuest: "إلى", at: "على", locale: "ar-MA" },
};

function textLayer(ev, guestName) {
  const L = LABELS[ev.lang] || LABELS.fr;
  const ar = ev.lang === "ar";
  const body = `font-family="${ar ? "Cairo," : ""}Bellefair,Georgia,serif" fill="var(--d-ink)"`;
  const script = `font-family="${ar ? "Aref Ruqaa," : ""}Pinyon Script,cursive" fill="var(--d-acc)"`;
  const d = ev.eventDate ? new Date(ev.eventDate + "T12:00") : null;
  const f = (o) => (d ? d.toLocaleDateString(L.locale, o) : "");
  const first = (n) => String(n || "").trim().split(/\s+/)[0] || "";

  let s = T(0, 236, 42, "بارك الله لكما وبارك عليكما وجمع بينكما في خير", 'direction="rtl" font-family="Aref Ruqaa,serif" font-weight="700" fill="var(--d-ink)"');
  s += T(1, 350, 100, L.welcome, script);
  if (guestName) s += T(1, 418, 40, `${L.forGuest} ${guestName}`, `${body} font-style="italic" opacity=".85"`);
  wrap(ev.customMessage, ar ? 46 : 40).slice(0, 4).forEach((l, i) => (s += T(2, 486 + i * 46, ar ? 34 : 38, l, body + (ar ? ' direction="rtl"' : ""))));
  const couple = `${first(ev.brideName)} & ${first(ev.groomName)}`;
  s += T(3, 772, Math.min(150, 1700 / Math.max(couple.length, 1)), couple, script);
  s += T(4, 852, 36, f({ month: "long" }), body) + T(4, 938, 92, d ? d.getDate() : "", body) + T(4, 984, 36, d ? d.getFullYear() : "", body);
  const time = ev.eventTime ? `${L.at} ${String(ev.eventTime).replace(":", "h")}` : "";
  s += `<g class="r" data-k="4" fill="var(--d-ink)" font-family="Bellefair,Georgia,serif" font-size="38" text-anchor="middle"><path d="M250 878H450M250 942H450M630 878H830M630 942H830" stroke="var(--d-acc)" stroke-width="2.5"/><text x="350" y="922">${esc(f({ weekday: "long" }))}</text><text x="730" y="922">${esc(time)}</text></g>`;
  const [place, ...rest] = String(ev.venue || "").split(",");
  s += T(5, 1062, 50, place.trim(), body.replace("--d-ink", "--d-acc")) + T(5, 1110, 36, rest.join(",").trim(), body);
  return s;
}

// ---------- Décor photo réaliste (salon marocain) ----------
// Photo 9:16 (assets/img/salon-henna.jpg), coordonnées ramenées au repère 1080x1920
function photoScene(monogram) {
  const glow = (x, y, r, i) => `<circle class="gl" data-i="${i}" cx="${x}" cy="${y}" r="${r}" fill="url(#sglow)" style="mix-blend-mode:screen"/>`;
  return `<defs><radialGradient id="sglow"><stop offset="0" stop-color="#ffd27a" stop-opacity=".55"/><stop offset=".4" stop-color="#ffbe5c" stop-opacity=".18"/><stop offset="1" stop-color="#ffb347" stop-opacity="0"/></radialGradient></defs>
    <image href="/assets/img/salon-henna.jpg" x="0" y="0" width="1080" height="1920" preserveAspectRatio="xMidYMid slice"/>
    ${glow(540, 1300, 150, 0)}${glow(86, 1770, 110, 7)}${glow(164, 1815, 80, 8)}${glow(993, 1770, 110, 9)}${glow(914, 1815, 80, 10)}
    ${glow(114, 1368, 55, 1)}${glow(157, 1385, 45, 2)}${glow(921, 1385, 45, 5)}${glow(964, 1368, 55, 4)}
    <text x="303" y="1745" text-anchor="middle" font-family="Pinyon Script,cursive" fill="#3d3a1c" font-size="${Math.min(66, 330 / Math.max(monogram.length, 1))}">${esc(monogram)}</text>
    <g class="txt"></g><g class="dust"></g>`;
}

function photoText(ev, guestName) {
  const L = LABELS[ev.lang] || LABELS.fr;
  const ar = ev.lang === "ar";
  const ink = 'fill="#4a4620"';
  const body = `font-family="${ar ? "Cairo," : ""}Bellefair,Georgia,serif" ${ink}`;
  const script = `font-family="${ar ? "Aref Ruqaa," : ""}Pinyon Script,cursive" ${ink}`;
  const d = ev.eventDate ? new Date(ev.eventDate + "T12:00") : null;
  const f = (o) => (d ? d.toLocaleDateString(L.locale, o) : "");
  const first = (n) => String(n || "").trim().split(/\s+/)[0] || "";
  let s = T(0, 424, 40, "بارك الله لكما وبارك عليكما وجمع بينكما في خير", `direction="rtl" font-family="Aref Ruqaa,serif" font-weight="700" ${ink}`);
  s += T(1, 528, 96, L.welcome, script);
  if (guestName) s += T(1, 596, 38, `${L.forGuest} ${guestName}`, body);
  wrap(ev.customMessage, ar ? 44 : 40).slice(0, 3).forEach((l, i) => (s += T(2, 652 + i * 40, ar ? 31 : 33, l, body + (ar ? ' direction="rtl"' : ""))));
  const couple = `${first(ev.brideName)} & ${first(ev.groomName)}`;
  s += T(3, 862, Math.min(118, 1500 / Math.max(couple.length, 1)), couple, script);
  s += T(4, 914, 30, f({ month: "long" }), body) + T(4, 982, 74, d ? d.getDate() : "", body) + T(4, 1018, 30, d ? d.getFullYear() : "", body);
  const time = ev.eventTime ? `${L.at} ${String(ev.eventTime).replace(":", "h")}` : "";
  s += `<g class="r" data-k="4" ${ink} font-family="Bellefair,Georgia,serif" font-size="32" text-anchor="middle"><path d="M290 932H460M290 990H460M620 932H790M620 990H790" stroke="#6b6430" stroke-width="2.2"/><text x="375" y="972">${esc(f({ weekday: "long" }))}</text><text x="705" y="972">${esc(time)}</text></g>`;
  const [place, ...rest] = String(ev.venue || "").split(",");
  s += T(5, 1068, 42, place.trim(), body) + T(5, 1106, 30, rest.join(",").trim(), body);
  return s;
}

// ---------- Montage ----------
const LOOKS = { olivier: "creme", emerald: "vert", midnight: "vert", ivory: "creme", terracotta: "rose" };
const ease = (x) => {
  x = Math.max(0, Math.min(1, x));
  return x * x * (3 - 2 * x);
};
const AT = [2.6, 3.3, 4.0, 4.8, 5.8, 6.7];

/**
 * Monte la scène dans `host`. Renvoie { open() }. `onDone` est appelé quand tout le texte est apparu.
 */
export function mountDoor(host, ev, guestName, { onDone, hint = "" } = {}) {
  const photo = ev.hennaScene === "photo";
  const look = ev.doorLook || (photo ? "creme" : LOOKS[ev.theme] || "creme");
  host.innerHTML = `
    <div class="door-stage" data-look="${look}" role="button" tabindex="0" aria-label="${esc(hint)}">
      <svg class="door-scene" viewBox="0 0 1080 1920"></svg>
      <svg class="door-leaf door-l" viewBox="0 0 540 1920"></svg>
      <svg class="door-leaf door-r" viewBox="540 0 540 1920"></svg>
      <div class="door-hint">${esc(hint)}</div>
    </div>`;
  const stage = host.firstElementChild;
  const q = (s) => stage.querySelector(s);
  const first = (n) => String(n || "").trim()[0] || "";
  const mono = `${first(ev.brideName)}&${first(ev.groomName)}`;
  q(".door-scene").innerHTML = photo ? photoScene(mono) : scene(mono);
  const leaf = (id) => photo
    ? `<image href="/assets/img/porte-henna.jpg" x="0" y="0" width="1080" height="1920" preserveAspectRatio="none"/><rect x="${id === "l" ? 532 : 540}" width="8" height="1920" fill="#000" opacity=".12"/>`
    : door(id);
  q(".door-l").innerHTML = leaf("l");
  q(".door-r").innerHTML = leaf("r");
  q(".txt").innerHTML = photo ? photoText(ev, guestName) : textLayer(ev, guestName);

  const L = q(".door-l");
  const R = q(".door-r");
  const texts = [...stage.querySelectorAll(".txt .r")];
  const glows = [...stage.querySelectorAll(".gl")];
  const flames = [...stage.querySelectorAll(".fl")];
  const hang = q(".hang");
  const dustG = q(".dust");
  const dust = Array.from({ length: 26 }, (_, i) => ({ x: (i * 397) % 1080, y: (i * 613) % 1500, s: 3 + (i % 4), v: 14 + (i % 5) * 7, p: i * 1.7 }));
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

  let opening = null; // performance.now() du clic
  let done = false;

  function draw(t, w) {
    const o = ease((t - 0.4) / 2.4);
    const deg = o * 104;
    L.style.transform = `rotateY(${-deg}deg)`;
    R.style.transform = `rotateY(${deg}deg)`;
    L.style.visibility = R.style.visibility = deg >= 90 ? "hidden" : "";
    for (const e of texts) {
      const k = ease((t - AT[e.dataset.k]) / 1.1);
      e.setAttribute("opacity", k);
      e.setAttribute("transform", `translate(0 ${(1 - k) * 24})`);
    }
    for (const e of glows) e.setAttribute("opacity", 0.78 + 0.16 * Math.sin(w * 2.1 + e.dataset.i * 1.9) + 0.06 * Math.sin(w * 7.3 + +e.dataset.i));
    for (const e of flames) e.setAttribute("transform", `skewX(${5 * Math.sin(w * 5 + e.dataset.i * 2)}) scale(1 ${1 + 0.1 * Math.sin(w * 8 + e.dataset.i * 3)})`);
    hang?.setAttribute("transform", `rotate(${1.8 * Math.sin(w * 1.3)} 540 1190)`);
    dustG.innerHTML = dust
      .map((p) => `<circle cx="${(p.x + 18 * Math.sin(w * 0.6 + p.p)).toFixed(1)}" cy="${(1700 - ((p.y + w * p.v) % 1500)).toFixed(1)}" r="${p.s}" fill="#e0a544" opacity="${(o * (0.3 + 0.25 * Math.sin(w * 1.5 + p.p))).toFixed(2)}"/>`)
      .join("");
    if (!done && t > AT[5] + 1.2) {
      done = true;
      onDone?.();
    }
  }

  const t0 = performance.now();
  function loop(now) {
    const w = calm ? 0 : (now - t0) / 1000;
    const t = opening === null ? 0 : (now - opening) / 1000;
    draw(t, w);
    requestAnimationFrame(loop);
  }
  draw(0, 0);
  requestAnimationFrame(loop);

  function open() {
    if (opening !== null) return;
    stage.classList.add("is-open");
    opening = calm ? performance.now() - 20000 : performance.now();
  }
  stage.addEventListener("click", open);
  stage.addEventListener("keydown", (e) => (e.key === "Enter" || e.key === " ") && open());
  return { open, stage };
}
