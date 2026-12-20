const express = require("express");
const cors = require("cors");
const path = require("path");
const { Client, LocalAuth, MessageMedia, Poll } = require("whatsapp-web.js");
const qrcode = require("qrcode-terminal");

const app = express();
app.use(cors());
app.use(express.json({ limit: "15mb" }));
app.use(express.static(path.join(__dirname, "public")));

let isReady = false;

// Hna kan-khzno l'statut dyal kol invité (key = phone clean ex: 2126XXXXXXXX)
const guestTracking = {};
// Map bin messageId -> phone
const messageToPhone = {};

const client = new Client({
  authStrategy: new LocalAuth(),
  puppeteer: {
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  },
});

client.on("qr", (qr) => {
  console.log("\n--- SCANNER HAD L QR CODE B WHATSAPP DYALK ---");
  qrcode.generate(qr, { small: true });
});

client.on("ready", () => {
  isReady = true;
  console.log("\n✅ WhatsApp m-connecté w wajed bach y-sift!");
});

client.on("disconnected", () => {
  isReady = false;
  console.log("⚠️ WhatsApp t-déconnecta!");
});

// 1. Tracking dyal "Vu / Seen" (message_ack)
// ack: 1 = Envoyé, 2 = Reçu (2 ticks gris), 3 = Vu (2 ticks bleus)
client.on("message_ack", (msg, ack) => {
  const phone = messageToPhone[msg.id._serialized];
  if (!phone) return;
  if (!guestTracking[phone]) guestTracking[phone] = {};
  guestTracking[phone].ack = ack;
  if (ack >= 3) {
    guestTracking[phone].seen = true;
    console.log(`👀 ${phone} chaf l'invitation (Vu)`);
  }
});

// 2. Tracking dyal l'jawab b message (1 / 2)
client.on("message", async (msg) => {
  try {
    const contact = await msg.getContact();
    const phone = (contact.number || msg.from.replace(/@.*/, "")).replace(
      /[^0-9]/g,
      "",
    );
    const text = (msg.body || "").trim().toLowerCase();

    if (!guestTracking[phone]) return;

    console.log(`📩 Jawab men ${phone}: "${text}"`);

    if (
      text === "1" ||
      text.includes("oui") ||
      text.includes("nji") ||
      text.includes("confirm")
    ) {
      guestTracking[phone].status = "Confirmé";
      await msg.reply(
        "Barak Allahou fikom! T-sjel l'7oudour dyalkom ✅ Mrahba bikom!",
      );
      console.log(`✅ ${phone} conferma bli ghad yji`);
    } else if (
      text === "2" ||
      text.includes("non") ||
      text.includes("la") ||
      text.includes("désolé")
    ) {
      guestTracking[phone].status = "Décliné";
      await msg.reply("Machi mochkil, choukran 3la l'jawab dyalkom 🙏");
      console.log(`❌ ${phone} ghal ma ghadiش yji`);
    }
  } catch (e) {
    console.error("Error reading message:", e);
  }
});

// 3. Tracking dyal l'click f Poll (Bouton de confirmation)
// 3. Tracking dyal l'click f Poll (Bouton de confirmation)
client.on("vote_update", (vote) => {
  try {
    // Njibo nemra mn ID dyal l'Poll (ahsan men vote.voter li kay-ji @lid)
    const pollId = vote.parentMessage?.id?._serialized;
    const voterFromId = (vote.voter || "")
      .replace(/@.*/, "")
      .replace(/[^0-9]/g, "");
    const phone = messageToPhone[pollId] || voterFromId;

    const selected = vote.selectedOptions?.[0]?.name || "";
    console.log(`🗳️ Vote mn ${phone}: "${selected}"`);

    if (!selected || !guestTracking[phone]) return;

    if (selected.includes("Oui")) {
      guestTracking[phone].status = "Confirmé";
      console.log(`✅ ${phone} clicka f Poll: Oui, je viens`);
    } else if (selected.includes("Non")) {
      guestTracking[phone].status = "Décliné";
      console.log(`❌ ${phone} clicka f Poll: Non, je ne peux pas`);
    }
  } catch (e) {
    console.error("Error reading vote:", e);
  }
});

client.initialize();

// Route bach t-sift tswira + message + Poll (Sondage)
// Route bach t-sift ghir message khfif + lien dyal invite.html
app.post("/api/send-invite", async (req, res) => {
  if (!isReady) {
    return res.status(503).json({ success: false, error: "WhatsApp baqi ma m-connectésh" });
  }

  const { phone, guestName, brideName, groomName, inviteLink } = req.body;
  if (!phone || !inviteLink) {
    return res.status(400).json({ success: false, error: "Phone ola lien naqsin" });
  }

  try {
    const cleanPhone = phone.replace(/[^0-9]/g, "");
    const chatId = `${cleanPhone}@c.us`;

    const textMessage =
      `✨ *Invitation Personnelle — Khotoba*\n\n` +
      `Salam *${guestName || ""}*,\n\n` +
      `Vous avez reçu une invitation spéciale de la part de *${brideName} & ${groomName}* 💍\n\n` +
      `👇 *Cliquez sur ce lien pour ouvrir votre invitation, récupérer votre QR Code et confirmer votre présence :*\n` +
      `${inviteLink}`;

    const sentMsg = await client.sendMessage(chatId, textMessage);

    messageToPhone[sentMsg.id._serialized] = cleanPhone;
    guestTracking[cleanPhone] = {
      sent: true,
      seen: false,
      ack: 1,
      status: "En attente",
    };

    res.json({ success: true });
  } catch (err) {
    console.error("Error sending:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});


// Route bach l'frontend y-qra l'updates (Vu + RSVP) kol 3 secondes
app.get("/api/status", (req, res) => {
  res.json(guestTracking);
});

// Route bach invite.html y-sift RSVP directement
app.post("/api/rsvp", (req, res) => {
  const { phone, status } = req.body;
  if (!phone || !status) return res.status(400).json({ success: false });

  const cleanPhone = phone.replace(/[^0-9]/g, "");
  if (!guestTracking[cleanPhone])
    guestTracking[cleanPhone] = { sent: true, seen: true };
  guestTracking[cleanPhone].seen = true;
  guestTracking[cleanPhone].status = status;

  console.log(`🌐 RSVP Web mn ${cleanPhone}: ${status}`);
  res.json({ success: true });
});

const PORT = 3000;
app.listen(PORT, () => {
  console.log(`Server khdam 3la: http://localhost:${PORT}`);
});
