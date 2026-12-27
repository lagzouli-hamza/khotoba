// Khotoba — bot WhatsApp (scan QR), relié au site via Supabase.
// Version Baileys: connexion directe au serveur WhatsApp (bla Chromium) -> khfif o stable f server.
// 1) cp .env.example .env  (mettre email + mot de passe du site)
// 2) npm install
// 3) npm start  -> scanner le QR (terminal ou dashboard) avec WhatsApp du client
import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";
import makeWASocket, {
  Browsers,
  DisconnectReason,
  fetchLatestBaileysVersion,
  useMultiFileAuthState,
} from "baileys";
import pino from "pino";
import qrcode from "qrcode-terminal";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SUPABASE_URL = "https://vetmwiuhexqnasbmiruj.supabase.co";
const SUPABASE_KEY = "sb_publishable_VVZQk2N6j0arvBO13gZ7ow_91ssiAaD";
const SITE_URL = (process.env.SITE_URL || "https://khotoba-iota.vercel.app").replace(/\/$/, "");
// Session WhatsApp (volume Railway monté sur /app/.wwebjs_auth)
const AUTH_DIR = process.env.WA_AUTH_DIR || path.join(__dirname, ".wwebjs_auth", "baileys");

const sb = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false } });
const logger = pino({ level: process.env.LOG_LEVEL || "warn" });

let owner = null;
let sock = null;
let ready = false;
let state = "starting";
let lastQr = null;
let phoneMe = null;
let sending = false;

async function heartbeat(extra = {}) {
  if (!owner) return;
  const { error } = await sb.from("wa_bot").upsert({
    owner,
    state,
    qr: state === "qr" ? lastQr : null,
    phone: phoneMe,
    last_seen: new Date().toISOString(),
    ...extra,
  });
  if (error) {
    console.error("heartbeat:", error.message);
    if (/row-level security|JWT/i.test(error.message)) await login().catch(() => {});
  }
}

// Session Supabase: on se reconnecte si le jeton a expiré
async function login() {
  const { data, error } = await sb.auth.signInWithPassword({
    email: process.env.KHOTOBA_EMAIL,
    password: process.env.KHOTOBA_PASSWORD,
  });
  if (error) throw error;
  owner = data.user.id;
  return data.user;
}

function withTimeout(promise, ms, label) {
  return Promise.race([
    promise,
    new Promise((_, rej) => setTimeout(() => rej(new Error(`${label}: timeout ${ms / 1000}s`)), ms)),
  ]);
}

function cleanPhone(p) {
  // Numéro collé après le "+212" déjà écrit: "+212 +212 612-345678" -> on garde le dernier
  const raw = String(p || "");
  let d = raw.slice(raw.lastIndexOf("+") + 1).replace(/[^0-9]/g, "");
  if (!d) d = raw.replace(/[^0-9]/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  while (d.startsWith("212212")) d = d.slice(3);
  if (d.startsWith("21200212")) d = d.slice(5);
  if (d.startsWith("2120")) d = "212" + d.slice(4); // +212 06... -> 2126...
  if (d.length === 10 && d.startsWith("0")) d = "212" + d.slice(1); // 06xxxxxxxx -> 2126xxxxxxxx
  return d;
}

function jidToPhone(jid) {
  return String(jid || "").split("@")[0].split(":")[0];
}

function buildText(guest, ev, sendId, kind) {
  const link = `${SITE_URL}/invite.html?s=${sendId}`;
  const title = kind === "henna" ? "Soirée du Henné" : "Khotoba";
  return (
    `✨ *Invitation Personnelle — ${title}*\n\n` +
    `Salam *${guest.name}*,\n\n` +
    `Vous avez reçu une invitation spéciale de la part de *${ev.brideName || ""} & ${ev.groomName || ""}* 💍\n\n` +
    `👇 *Cliquez sur ce lien pour ouvrir votre invitation, récupérer votre QR Code et confirmer votre présence :*\n` +
    link +
    `\n\n✅ Répondez *1* pour confirmer votre présence, ou *2* si vous ne pouvez pas venir.`
  );
}

// Vu ✓✓ sur l'envoi correspondant
async function markSeen(messageId) {
  const now = new Date().toISOString();
  const { data } = await sb.from("sends").update({ seen: true, seen_at: now })
    .eq("wa_message_id", messageId).eq("seen", false).select("id, guests(name)");
  if (data?.length) console.log(`👀 ${data[0].guests?.name || ""} chaf l message (Vu)`);
}

function wipeSession() {
  try { fs.rmSync(AUTH_DIR, { recursive: true, force: true }); } catch {}
}

async function startSock() {
  fs.mkdirSync(AUTH_DIR, { recursive: true });
  const { state: auth, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
  let version;
  try {
    ({ version } = await withTimeout(fetchLatestBaileysVersion(), 10000, "version"));
  } catch {}

  const s = makeWASocket({
    auth,
    version,
    logger,
    browser: Browsers.macOS("Chrome"),
    markOnlineOnConnect: false,
    syncFullHistory: false,
  });
  sock = s;

  s.ev.on("creds.update", saveCreds);

  s.ev.on("connection.update", async (u) => {
    if (s !== sock) return; // socket 9dim
    const { connection, lastDisconnect, qr } = u;
    if (qr) {
      state = "qr";
      lastQr = qr;
      ready = false;
      console.log("\n--- SCANNI HAD L QR B WHATSAPP (Appareils connectés) ---");
      qrcode.generate(qr, { small: true });
      console.log("(L QR kayban ta f dashboard d site, bouton WhatsApp lfo9)\n");
      await heartbeat();
    }
    if (connection === "open") {
      ready = true;
      state = "authorized";
      lastQr = null;
      phoneMe = jidToPhone(s.user?.id) || null;
      console.log(`✅ WhatsApp m-connecté (${phoneMe}) — l bot wajed bach y-sift!`);
      await heartbeat();
    }
    if (connection === "close") {
      ready = false;
      const code = lastDisconnect?.error?.output?.statusCode;
      console.log(`⚠️ Connexion t-sddat (code ${code}): ${lastDisconnect?.error?.message || ""}`);
      if (code === DisconnectReason.loggedOut) {
        console.log("🔌 WhatsApp dar logout — n7ydo session o ntl3o QR jdid");
        state = "starting";
        phoneMe = null;
        await heartbeat();
        wipeSession();
      }
      setTimeout(() => startSock().catch((e) => { console.error("start:", e.message); process.exit(1); }), 3000);
    }
  });

  // Vu (ticks zr9in): status 4 = READ, 5 = PLAYED
  s.ev.on("messages.update", async (updates) => {
    for (const { key, update } of updates) {
      if (!key?.fromMe || !update?.status || update.status < 4) continue;
      await markSeen(key.id);
    }
  });

  s.ev.on("message-receipt.update", async (updates) => {
    for (const { key, receipt } of updates) {
      if (!key?.fromMe || !(receipt?.readTimestamp || receipt?.playedTimestamp)) continue;
      await markSeen(key.id);
    }
  });

  // Jawab b 1 / 2
  s.ev.on("messages.upsert", async ({ messages, type }) => {
    if (type !== "notify") return;
    for (const msg of messages) {
      try {
        const key = msg.key || {};
        if (key.fromMe) continue;
        const jid = key.remoteJid || "";
        if (jid.endsWith("@g.us") || jid === "status@broadcast") continue;
        const pnJid = jid.endsWith("@s.whatsapp.net") ? jid : key.remoteJidAlt || key.senderPn || "";
        const phone = cleanPhone(jidToPhone(pnJid));
        const t = (msg.message?.conversation || msg.message?.extendedTextMessage?.text || "").trim().toLowerCase();
        if (!t || !phone) continue;
        let status = null;
        if (t === "1" || t.startsWith("oui") || t.includes("nji") || t.includes("confirm") || ["ah", "iyeh", "yes", "ok"].includes(t)) status = "Confirmé";
        else if (t === "2" || t.startsWith("non") || t.includes("désolé") || t.includes("desole") || ["la", "no"].includes(t)) status = "Décliné";
        if (!status) continue;

        // Dernier envoi fait à ce numéro -> statut de cette invitation
        const { data: rows } = await sb.from("sends").select("id, sent_at, guests(name, phone)").eq("sent", true).order("sent_at", { ascending: false });
        const hit = (rows || []).find((r) => cleanPhone(r.guests?.phone) === phone);
        if (!hit) continue;
        const now = new Date().toISOString();
        await sb.from("sends").update({ status, seen: true, seen_at: now, responded_at: now }).eq("id", hit.id);
        console.log(`📩 ${hit.guests?.name}: ${status}`);
        await s.sendMessage(jid, {
          text: status === "Confirmé"
            ? "Barak Allahou fikom! T-sjel l'7oudour dyalkom ✅ Mrahba bikom!"
            : "Machi mochkil, choukran 3la l'jawab dyalkom 🙏",
        }, { quoted: msg });
      } catch (e) {
        console.error("message:", e.message);
      }
    }
  });
}

// Bouton "Déconnecter WhatsApp" f site
let handlingCommand = false;
async function checkCommand() {
  if (!owner || handlingCommand) return;
  const { data } = await sb.from("wa_bot").select("command").eq("owner", owner).maybeSingle();
  if (data?.command !== "logout") return;
  handlingCommand = true;
  console.log("🔌 Déconnexion WhatsApp demandée mn site...");
  await sb.from("wa_bot").update({ command: null }).eq("owner", owner);
  ready = false;
  state = "starting";
  phoneMe = null;
  await heartbeat();
  try { await withTimeout(sock.logout(), 15000, "logout"); } catch (e) { console.error("logout:", e.message); }
  wipeSession();
  process.exit(1); // restart -> QR jdid ghadi ytla3 f site
}

// Kol 3 secondes: n9lbo 3la envois li tdemandaw mn site
async function processQueue() {
  if (!ready || sending) return;
  sending = true;
  try {
    const { data: queue, error } = await sb
      .from("sends")
      .select("id, kind, snapshot, guests(id, name, phone)")
      .eq("send_requested", true)
      .order("created_at", { ascending: true })
      .limit(5);
    if (error) throw error;
    for (const job of queue || []) {
      const guest = job.guests || {};
      const phone = cleanPhone(guest.phone);
      try {
        if (phone.length < 11) throw new Error("numéro invalide");
        console.log(`⏳ Kan-sift l ${guest.name} (${phone}) [${job.kind}]...`);
        let jid = `${phone}@s.whatsapp.net`;
        const res = await withTimeout(sock.onWhatsApp(phone), 15000, "onWhatsApp").catch((e) => {
          console.warn(`⚠️ ${e.message} — n-jarrbo direct`);
          return null;
        });
        if (res) {
          const hit = res.find((r) => r.exists);
          if (!hit) throw new Error("had nemra ma 3ndhach WhatsApp");
          jid = hit.jid;
        }
        const sent = await withTimeout(
          sock.sendMessage(jid, { text: buildText(guest, job.snapshot || {}, job.id, job.kind) }),
          30000,
          "sendMessage",
        );
        await sb.from("sends").update({
          send_requested: false, sent: true, sent_at: new Date().toISOString(), wa_message_id: sent?.key?.id || null, wa_error: null,
        }).eq("id", job.id);
        console.log(`✅ T-siftat l ${guest.name} (${phone})`);
      } catch (e) {
        console.error(`❌ ${guest.name}: ${e.message}`);
        await sb.from("sends").update({ send_requested: false, wa_error: e.message }).eq("id", job.id);
      }
      await new Promise((r) => setTimeout(r, 4000 + Math.random() * 3000)); // bchwiya bach ma ytblokach l compte
    }
  } catch (e) {
    console.error("queue:", e.message);
  } finally {
    sending = false;
  }
}

let user;
try {
  user = await login();
} catch (error) {
  console.error("❌ Login Supabase ma nj7ch: chouf KHOTOBA_EMAIL / KHOTOBA_PASSWORD f .env —", error.message);
  process.exit(1);
}
console.log(`🔐 Connecté au site: ${user.email}`);
setInterval(() => login().catch((e) => console.error("relogin:", e.message)), 45 * 60 * 1000);
await heartbeat();
await startSock();
setInterval(processQueue, 3000);
setInterval(checkCommand, 3000);
setInterval(() => heartbeat(), 15000);

for (const sig of ["SIGINT", "SIGTERM"]) {
  process.on(sig, async () => {
    state = "offline";
    await heartbeat().catch(() => {});
    process.exit(0);
  });
}
