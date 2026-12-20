// Vercel Serverless Function: sends the personal invitation automatically on WhatsApp.
// Providers (configured with Vercel env vars):
//   1) Meta WhatsApp Cloud API (official): WHATSAPP_TOKEN + PHONE_NUMBER_ID
//      optional WHATSAPP_TEMPLATE (+ WHATSAPP_TEMPLATE_LANG, default "fr")
//      Template body must have 3 variables: {{1}} guest name, {{2}} couple, {{3}} invite link.
//   2) Green-API (QR-code linked WhatsApp): GREEN_API_ID + GREEN_API_TOKEN (+ GREEN_API_URL)
const SUPABASE_URL = "https://einzgptjngiuioszpqxq.supabase.co";
const SUPABASE_KEY = "sb_publishable_A_KwRRAUoa51T2MR3z1QKw_64Y1rPhV";

async function sb(path, jwt, init = {}) {
  const r = await fetch(`${SUPABASE_URL}${path}`, {
    ...init,
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${jwt}`,
      "Content-Type": "application/json",
      ...(init.headers || {}),
    },
  });
  const text = await r.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  return { ok: r.ok, status: r.status, data };
}

function buildText(guest, ev, link) {
  return (
    `✨ *Invitation Personnelle — Khotoba*\n\n` +
    `Salam *${guest.name}*,\n\n` +
    `Vous avez reçu une invitation spéciale de la part de *${ev.brideName || ""} & ${ev.groomName || ""}* 💍\n\n` +
    `👇 *Cliquez sur ce lien pour ouvrir votre invitation, récupérer votre QR Code et confirmer votre présence :*\n` +
    link +
    `\n\n✅ Répondez *1* pour confirmer votre présence, ou *2* si vous ne pouvez pas venir.`
  );
}

async function sendMeta(phone, guest, ev, link) {
  const url = `https://graph.facebook.com/v21.0/${process.env.PHONE_NUMBER_ID}/messages`;
  const tpl = process.env.WHATSAPP_TEMPLATE;
  const body = tpl
    ? {
        messaging_product: "whatsapp",
        to: phone,
        type: "template",
        template: {
          name: tpl,
          language: { code: process.env.WHATSAPP_TEMPLATE_LANG || "fr" },
          components: [
            {
              type: "body",
              parameters: [
                { type: "text", text: guest.name },
                { type: "text", text: `${ev.brideName || ""} & ${ev.groomName || ""}` },
                { type: "text", text: link },
              ],
            },
          ],
        },
      }
    : {
        messaging_product: "whatsapp",
        to: phone,
        type: "text",
        text: { preview_url: true, body: buildText(guest, ev, link) },
      };
  const r = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data?.error?.message || `WhatsApp API ${r.status}`);
  return data?.messages?.[0]?.id || null;
}

async function sendGreen(phone, guest, ev, link) {
  const base = process.env.GREEN_API_URL || "https://api.green-api.com";
  const url = `${base}/waInstance${process.env.GREEN_API_ID}/sendMessage/${process.env.GREEN_API_TOKEN}`;
  const r = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chatId: `${phone}@c.us`, message: buildText(guest, ev, link) }),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok || data.error) throw new Error(data?.message || data?.error || `Green-API ${r.status}`);
  return data.idMessage || null;
}

module.exports = async (req, res) => {
  if (req.method === "GET") {
    const provider = process.env.WHATSAPP_TOKEN && process.env.PHONE_NUMBER_ID
      ? "meta" : process.env.GREEN_API_ID && process.env.GREEN_API_TOKEN ? "green" : null;
    return res.status(200).json({ configured: !!provider, provider });
  }
  if (req.method !== "POST") return res.status(405).json({ success: false, error: "Method not allowed" });

  const jwt = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!jwt) return res.status(401).json({ success: false, error: "Non connecté" });

  const { guestId } = req.body || {};
  if (!guestId) return res.status(400).json({ success: false, error: "guestId manquant" });

  // Load guest + event with the user's own token (RLS: only their guests)
  const g = await sb(`/rest/v1/guests?id=eq.${encodeURIComponent(guestId)}&select=*,events(data)`, jwt);
  if (!g.ok) return res.status(g.status === 401 ? 401 : 500).json({ success: false, error: "Session invalide" });
  const guest = Array.isArray(g.data) ? g.data[0] : null;
  if (!guest) return res.status(404).json({ success: false, error: "Invité introuvable" });

  const phone = (guest.phone || "").replace(/[^0-9]/g, "");
  if (phone.length < 9) return res.status(400).json({ success: false, error: "Numéro invalide" });

  const ev = guest.events?.data || {};
  const origin = req.headers["x-forwarded-host"] ? `https://${req.headers["x-forwarded-host"]}` : "https://khotoba-invite.vercel.app";
  const link = `${origin}/invite.html?id=${guest.id}`;

  let messageId = null;
  try {
    if (process.env.WHATSAPP_TOKEN && process.env.PHONE_NUMBER_ID) messageId = await sendMeta(phone, guest, ev, link);
    else if (process.env.GREEN_API_ID && process.env.GREEN_API_TOKEN) messageId = await sendGreen(phone, guest, ev, link);
    else return res.status(503).json({ success: false, error: "WhatsApp API non configurée" });
  } catch (e) {
    return res.status(502).json({ success: false, error: e.message });
  }

  await sb(`/rest/v1/guests?id=eq.${guest.id}`, jwt, {
    method: "PATCH",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify({ sent: true, sent_at: new Date().toISOString(), wa_message_id: messageId }),
  });
  return res.status(200).json({ success: true });
};
