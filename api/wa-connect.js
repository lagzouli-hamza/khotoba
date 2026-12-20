// Link WhatsApp to Green-API with a pairing code (no QR needed) + check connection state.
// GET  -> { state }                       (requires logged-in user)
// POST { phone } -> { code }              (enter the code in WhatsApp > Linked devices > Link with phone number)
const SUPABASE_URL = "https://einzgptjngiuioszpqxq.supabase.co";
const SUPABASE_KEY = "sb_publishable_A_KwRRAUoa51T2MR3z1QKw_64Y1rPhV";

async function isLoggedIn(req) {
  const jwt = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!jwt) return false;
  const r = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${jwt}` },
  });
  return r.ok;
}

function green(method) {
  const base = process.env.GREEN_API_URL || "https://api.green-api.com";
  return `${base}/waInstance${process.env.GREEN_API_ID}/${method}/${process.env.GREEN_API_TOKEN}`;
}

module.exports = async (req, res) => {
  if (!process.env.GREEN_API_ID || !process.env.GREEN_API_TOKEN)
    return res.status(503).json({ error: "Green-API non configurée" });
  if (!(await isLoggedIn(req))) return res.status(401).json({ error: "Non connecté" });

  try {
    if (req.method === "GET") {
      const r = await fetch(green("getStateInstance"));
      const d = await r.json().catch(() => ({}));
      return res.status(200).json({ state: d.stateInstance || "unknown" });
    }
    if (req.method === "POST") {
      const phone = String(req.body?.phone || "").replace(/[^0-9]/g, "");
      if (phone.length < 9) return res.status(400).json({ error: "Numéro invalide" });
      const r = await fetch(green("getAuthorizationCode"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phoneNumber: Number(phone) }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.status) return res.status(502).json({ error: d.message || "Impossible d'obtenir le code" });
      return res.status(200).json({ code: d.code });
    }
  } catch (e) {
    return res.status(502).json({ error: e.message });
  }
  return res.status(405).json({ error: "Method not allowed" });
};
