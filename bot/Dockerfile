# Bot WhatsApp Khotoba (Baileys, bla Chromium) — pour Railway, Render, VPS...
FROM node:22-slim
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev --no-audit --no-fund
COPY bot.js ./
# Session WhatsApp gardée ici (volume monté sur /app/.wwebjs_auth pour ne pas rescanner)
CMD ["node", "bot.js"]
