// Khotoba — bot WhatsApp local (scan QR), relié au site via Supabase.
// 1) cp .env.example .env  (mettre email + mot de passe du site)
// 2) npm install
// 3) npm start  -> scanner le QR (terminal ou dashboard) avec WhatsApp du client
require("dotenv").config();
const { createClient } = require("@supabase/supabase-js");
const { Client, LocalAuth } = require("whatsapp-web.js");
const qrcode = require("qrcode-terminal");

const SUPABASE_URL = "https://einzgptjngiuioszpqxq.supabase.co";
const SUPABASE_KEY = "sb_publishable_A_KwRRAUoa51T2MR3z1QKw_64Y1rPhV";
const SITE_URL = (process.env.SITE_URL || "https://khotoba-invite.vercel.app").replace(/\/$/, "");

const sb = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false } });
let owner = null;
let ready = false;
let state = "starting";
let lastQr = null;
let sending = false;

async function heartbeat(extra = {}) {
  if (!owner) return;
  const { error } = await sb.from("wa_bot").upsert({
    owner,
    state,
    qr: state === "qr" ? lastQr : null,
    last_seen: new Date().toISOString(),
    ...extra,
  });
  if (error) console.error("heartbeat:", error.message);
}

function withTimeout(promise, ms, label) {
  return Promise.race([
    promise,
    new Promise((_, rej) => setTimeout(() => rej(new Error(`${label}: timeout ${ms / 1000}s`)), ms)),
  ]);
}

function cleanPhone(p) {
  return String(p || "").replace(/[^0-9]/g, "");
}

function buildText(guest, ev) {
  const link = `${SITE_URL}/invite.html?id=${guest.id}`;
  return (
    `✨ *Invitation Personnelle — Khotoba*\n\n` +
    `Salam *${guest.name}*,\n\n` +
    `Vous avez reçu une invitation spéciale de la part de *${ev.brideName || ""} & ${ev.groomName || ""}* 💍\n\n` +
    `👇 *Cliquez sur ce lien pour ouvrir votre invitation, récupérer votre QR Code et confirmer votre présence :*\n` +
    link +
    `\n\n✅ Répondez *1* pour confirmer votre présence, ou *2* si vous ne pouvez pas venir.`
  );
}

let client = null;

// Chromium kay-khlli lock files f session mlli kaytsedd b9sse7 (redeploy) -> n7ydouhom
function clearChromiumLocks() {
  const fs = require("fs");
  const path = require("path");
  const dir = path.join(__dirname, ".wwebjs_auth", "session");
  for (const f of ["SingletonLock", "SingletonCookie", "SingletonSocket"]) {
    try { fs.rmSync(path.join(dir, f), { force: true }); } catch {}
  }
}

function startClient() {
clearChromiumLocks();
client = new Client({
  authStrategy: new LocalAuth(),
  puppeteer: {
    headless: true,
    executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || undefined,
    args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage"],
  },
});

client.on("qr", (qr) => {
  state = "qr";
  lastQr = qr;
  console.log("\n--- SCANNI HAD L QR B WHATSAPP (Appareils connectés) ---");
  qrcode.generate(qr, { small: true });
  console.log("(L QR kayban ta f dashboard d site, bouton WhatsApp lfo9)\n");
  heartbeat();
});

// WhatsApp Web y9der y7ll popup (alert/confirm) li kay-blocki l page -> n-sddouh automatiquement
function guardDialogs() {
  const page = client.pupPage;
  if (!page || page.__dialogGuard) return;
  page.__dialogGuard = true;
  page.on("dialog", async (d) => {
    console.log(`🪟 Popup f WhatsApp Web (${d.type()}): ${d.message()}`);
    try { await d.accept(); } catch {}
  });
  page.on("pageerror", (e) => console.log("pageerror:", e.message));
}
client.on("authenticated", () => { console.log("🔑 authenticated"); guardDialogs(); });
client.on("loading_screen", (p, m) => { guardDialogs(); console.log(`⌛ loading ${p}% ${m || ""}`); });

client.on("ready", async () => {
  guardDialogs();
  // N-tsennaw WhatsApp Web ykml sync (getState = CONNECTED) 9bel ma n-siftou
  console.log("⌛ ready — kan-tsenna WhatsApp ykml sync...");
  for (let i = 0; i < 60; i++) {
    const st = await withTimeout(client.getState(), 10000, "getState").catch(() => null);
    if (st === "CONNECTED") break;
    await new Promise((r) => setTimeout(r, 5000));
  }
  ready = true;
  state = "authorized";
  lastQr = null;
  const me = client.info?.wid?.user || null;
  console.log(`✅ WhatsApp m-connecté (${me}) — l bot wajed bach y-sift!`);
  await heartbeat({ phone: me });
});

client.on("change_state", (s) => console.log("🔄 WhatsApp state:", s));
client.on("auth_failure", (m) => console.log("❌ auth_failure:", m));

client.on("disconnected", async (r) => {
  ready = false;
  state = "offline";
  console.log("⚠️ WhatsApp t-déconnecta:", r, "— restart n9i dyal l bot");
  await heartbeat({ phone: null }).catch(() => {});
  try { await client.destroy(); } catch {}
  process.exit(1); // Railway kay3awd ylanci l bot (client wa7d, bla conflit)
});

// Vu (ticks zr9in): ack 3 = lu
client.on("message_ack", async (msg, ack) => {
  if (ack < 2) return;
  const id = msg.id?._serialized;
  const patch = ack >= 3 ? { seen: true, seen_at: new Date().toISOString() } : {};
  if (!Object.keys(patch).length) return;
  const { data } = await sb.from("guests").update(patch).eq("wa_message_id", id).eq("seen", false).select("name");
  if (data?.length) console.log(`👀 ${data[0].name} chaf l message (Vu)`);
});

// Jawab b 1 / 2
client.on("message", async (msg) => {
  try {
    if (!msg.from.endsWith("@c.us")) return;
    const contact = await msg.getContact();
    const phone = cleanPhone(contact.number || msg.from);
    const t = (msg.body || "").trim().toLowerCase();
    let status = null;
    if (t === "1" || t.startsWith("oui") || t.includes("nji") || t.includes("confirm") || ["ah", "iyeh", "yes", "ok"].includes(t)) status = "Confirmé";
    else if (t === "2" || t.startsWith("non") || t.includes("désolé") || t.includes("desole") || ["la", "no"].includes(t)) status = "Décliné";
    if (!status) return;

    const { data: rows } = await sb.from("guests").select("id, name, phone").eq("sent", true);
    const g = (rows || []).filter((r) => cleanPhone(r.phone) === phone);
    if (!g.length) return;
    await sb.from("guests").update({
      status, seen: true, seen_at: new Date().toISOString(), responded_at: new Date().toISOString(),
    }).in("id", g.map((x) => x.id));
    console.log(`📩 ${g[0].name}: ${status}`);
    await msg.reply(status === "Confirmé"
      ? "Barak Allahou fikom! T-sjel l'7oudour dyalkom ✅ Mrahba bikom!"
      : "Machi mochkil, choukran 3la l'jawab dyalkom 🙏");
  } catch (e) {
    console.error("message:", e.message);
  }
});

client.initialize();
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
  await heartbeat({ phone: null });
  try { await withTimeout(client.logout(), 20000, "logout"); } catch (e) { console.error("logout:", e.message); }
  try { await client.destroy(); } catch {}
  process.exit(1); // restart -> QR jdid ghadi ytla3 f site
}

// Kol 3 secondes: n9lbo 3la invités li tclicka 3lihom WhatsApp f site
async function processQueue() {
  if (!ready || sending) return;
  sending = true;
  try {
    const { data: queue, error } = await sb
      .from("guests")
      .select("id, name, phone, events(data)")
      .eq("send_requested", true)
      .order("created_at", { ascending: true })
      .limit(5);
    if (error) throw error;
    for (const guest of queue || []) {
      const phone = cleanPhone(guest.phone);
      try {
        if (phone.length < 9) throw new Error("numéro invalide");
        const st = await withTimeout(client.getState(), 10000, "getState").catch((e) => e.message);
        console.log(`⏳ Kan-sift l ${guest.name} (${phone})... [state: ${st}]`);
        let chatId = `${phone}@c.us`;
        try {
          const numberId = await withTimeout(client.getNumberId(phone), 15000, "getNumberId");
          if (numberId === null) throw new Error("had nemra ma 3ndhach WhatsApp");
          if (numberId?._serialized) chatId = numberId._serialized;
        } catch (e) {
          if (/ma 3ndhach/.test(e.message)) throw e;
          console.warn(`⚠️ ${e.message} — n-jarrbo direct ${chatId}`);
        }
        const sent = await withTimeout(
          client.sendMessage(chatId, buildText(guest, guest.events?.data || {}), { sendSeen: false }),
          30000,
          "sendMessage",
        );
        await sb.from("guests").update({
          send_requested: false, sent: true, sent_at: new Date().toISOString(), wa_message_id: sent.id._serialized, wa_error: null,
        }).eq("id", guest.id);
        console.log(`✅ T-siftat l ${guest.name} (${phone})`);
      } catch (e) {
        console.error(`❌ ${guest.name}: ${e.message}`);
        await sb.from("guests").update({ send_requested: false, wa_error: e.message }).eq("id", guest.id);
      }
      await new Promise((r) => setTimeout(r, 4000 + Math.random() * 3000)); // bchwiya bach ma ytblokach l compte
    }
  } catch (e) {
    console.error("queue:", e.message);
  } finally {
    sending = false;
  }
}

(async () => {
  const { data, error } = await sb.auth.signInWithPassword({
    email: process.env.KHOTOBA_EMAIL,
    password: process.env.KHOTOBA_PASSWORD,
  });
  if (error) {
    console.error("❌ Login Supabase ma nj7ch: chouf KHOTOBA_EMAIL / KHOTOBA_PASSWORD f .env —", error.message);
    process.exit(1);
  }
  owner = data.user.id;
  console.log(`🔐 Connecté au site: ${data.user.email}`);
  await heartbeat();
  startClient();
  setInterval(processQueue, 3000);
  setInterval(checkCommand, 3000);
  setInterval(() => heartbeat(), 15000);
})();

process.on("SIGINT", async () => {
  state = "offline";
  await heartbeat();
  process.exit(0);
});
