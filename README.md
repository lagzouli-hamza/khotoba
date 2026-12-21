# Khotoba Invite Studio

Créateur d'invitations de fiançailles marocaines (FR / العربية / Darija).

- **Frontend** : HTML statique dans `public/` (Tailwind CDN), déployé sur **Vercel**.
- **Backend** : **Supabase** (Auth email + Postgres + Realtime). Schéma : `supabase/schema.sql`.

## Fonctionnement
1. Connexion / création de compte (email + mot de passe).
2. Personnaliser l'invitation (noms, date, lieu, thème, langue) → sauvegarde auto dans Supabase.
3. Ajouter des invités (un par un ou en masse : `Nom, Téléphone, Email`).
4. Bouton **WhatsApp** → ouvre WhatsApp avec le message + lien personnel `invite.html?id=<uuid>`.
5. L'invité ouvre le lien → statut **Vu ✓✓**, il confirme / décline → le tableau se met à jour en direct.

## Structure
```
public/                  site statique (Vercel)
  index.html             dashboard (connexion, invités, design)
  invite.html            page invité (ouverture animée, RSVP, QR)
  assets/css/            tailwind.css (généré), app.css, card.css, invite.css
  assets/js/             config.js, shared.js (Supabase + carte), dashboard.js, invite.js
  assets/vendor/         supabase-js, lucide, html2canvas, qrcode, confetti (servis en local)
api/                     fonctions Vercel (envoi WhatsApp via API, webhook)
bot/                     bot WhatsApp (Baileys, scan QR) — hébergé sur Railway
supabase/schema.sql      tables, RLS, fonctions
src/tailwind.css         entrée Tailwind
```

## Local
```bash
npm run dev         # http://localhost:3000
npm run build:css   # régénère public/assets/css/tailwind.css après modif des classes
```

## Config
`public/assets/js/config.js` contient l'URL Supabase + la clé *publishable* (publique, protégée par RLS).

## Envoi automatique WhatsApp
`api/send-invite.js` (fonction Vercel) envoie l'invitation sans ouvrir WhatsApp, si l'une de ces configs est dans *Vercel › Settings › Environment Variables* :

- **Meta WhatsApp Cloud API (officiel)** : `WHATSAPP_TOKEN`, `PHONE_NUMBER_ID`, et `WHATSAPP_TEMPLATE` (template approuvé, corps avec `{{1}}` nom invité, `{{2}}` couple, `{{3}}` lien), `WHATSAPP_TEMPLATE_LANG` (défaut `fr`).
- **Green-API** (WhatsApp lié par QR code) : `GREEN_API_ID`, `GREEN_API_TOKEN` (optionnel `GREEN_API_URL`).

Sans config, le bouton ouvre WhatsApp (wa.me) avec le message prêt.

### Webhook (Vu ✓✓ + réponses 1/2)
Green-API › instance › Settings : `webhookUrl = https://khotoba-invite.vercel.app/api/wa-webhook`, `webhookUrlToken = <secret>`, activer *outgoing message status* et *incoming messages*.

## Bot WhatsApp local (scan QR, recommandé)
Envoi 100% automatique depuis le numéro du client, avec **Vu ✓✓** (ticks bleus) et réponses **1 / 2**.

Hébergé sur **Railway** (dossier `bot/`, Dockerfile, volume sur `/app/.wwebjs_auth` pour garder la session). En local (Node 20+) :
```bash
cd bot
copy .env.example .env      # (ou cp) puis mettre email + mot de passe du site
npm install
npm start
```
Scanner le QR (terminal ou bouton **WhatsApp** en haut du dashboard) avec WhatsApp du client.
Ensuite, le bouton WhatsApp de chaque invité envoie automatiquement via le bot.
