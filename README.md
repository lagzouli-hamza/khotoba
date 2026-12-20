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

## Local
```bash
npm run dev   # http://localhost:3000
```

## Config
`public/config.js` contient l'URL Supabase + la clé *publishable* (publique, protégée par RLS).

## Envoi automatique WhatsApp
`api/send-invite.js` (fonction Vercel) envoie l'invitation sans ouvrir WhatsApp, si l'une de ces configs est dans *Vercel › Settings › Environment Variables* :

- **Meta WhatsApp Cloud API (officiel)** : `WHATSAPP_TOKEN`, `PHONE_NUMBER_ID`, et `WHATSAPP_TEMPLATE` (template approuvé, corps avec `{{1}}` nom invité, `{{2}}` couple, `{{3}}` lien), `WHATSAPP_TEMPLATE_LANG` (défaut `fr`).
- **Green-API** (WhatsApp lié par QR code) : `GREEN_API_ID`, `GREEN_API_TOKEN` (optionnel `GREEN_API_URL`).

Sans config, le bouton ouvre WhatsApp (wa.me) avec le message prêt.

### Webhook (Vu ✓✓ + réponses 1/2)
Green-API › instance › Settings : `webhookUrl = https://khotoba-invite.vercel.app/api/wa-webhook`, `webhookUrlToken = <secret>`, activer *outgoing message status* et *incoming messages*.

## Bot WhatsApp local (scan QR, recommandé)
Envoi 100% automatique depuis le numéro du client, avec **Vu ✓✓** (ticks bleus) et réponses **1 / 2**.

Sur un PC (Windows/Mac/Linux, Node 18+), PC allumé pendant l'envoi :
```bash
cd bot
copy .env.example .env      # (ou cp) puis mettre email + mot de passe du site
npm install
npm start
```
Scanner le QR (terminal ou bouton **WhatsApp** en haut du dashboard) avec WhatsApp du client.
Ensuite, le bouton WhatsApp de chaque invité envoie automatiquement via le bot.
