// Green-API webhook: updates "Vu" (read receipts) and RSVP from WhatsApp replies.
// In Green-API console set: webhookUrl = https://<site>/api/wa-webhook
// and webhookUrlToken = the shared secret (also stored in Supabase private.settings).
const SUPABASE_URL = "https://einzgptjngiuioszpqxq.supabase.co";
const SUPABASE_KEY = "sb_publishable_A_KwRRAUoa51T2MR3z1QKw_64Y1rPhV";

async function rpc(args) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/wa_webhook`, {
    method: "POST",
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(args),
  });
  return { ok: r.ok, data: await r.json().catch(() => null) };
}

async function replyGreen(chatId, message) {
  if (!process.env.GREEN_API_ID || !process.env.GREEN_API_TOKEN) return;
  const base = process.env.GREEN_API_URL || "https://api.green-api.com";
  await fetch(`${base}/waInstance${process.env.GREEN_API_ID}/sendMessage/${process.env.GREEN_API_TOKEN}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chatId, message }),
  }).catch(() => {});
}

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(200).send("ok");
  const secret =
    (req.headers.authorization || "").replace(/^Bearer\s+/i, "") || req.query?.secret || "";
  const b = req.body || {};
  const base = { p_secret: secret, p_message_id: null, p_phone: null, p_status: null, p_text: null };

  try {
    if (b.typeWebhook === "outgoingMessageStatus") {
      const r = await rpc({ ...base, p_kind: "status", p_message_id: b.idMessage, p_status: b.status });
      if (!r.ok) return res.status(403).json({ ok: false });
    } else if (b.typeWebhook === "incomingMessageReceived") {
      const chatId = b.senderData?.chatId || "";
      if (!chatId.endsWith("@c.us")) return res.status(200).json({ ok: true });
      const md = b.messageData || {};
      const text =
        md.textMessageData?.textMessage || md.extendedTextMessageData?.text || "";
      const phone = chatId.replace(/@.*/, "").replace(/[^0-9]/g, "");
      const r = await rpc({ ...base, p_kind: "reply", p_phone: phone, p_text: text });
      if (!r.ok) return res.status(403).json({ ok: false });
      if (r.data === "confirmed")
        await replyGreen(chatId, "Barak Allahou fikom! T-sjel l'7oudour dyalkom ✅ Mrahba bikom!");
      else if (r.data === "declined")
        await replyGreen(chatId, "Machi mochkil, choukran 3la l'jawab dyalkom 🙏");
    }
  } catch (e) {
    console.error(e);
  }
  return res.status(200).json({ ok: true });
};
