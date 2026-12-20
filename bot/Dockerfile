# Bot WhatsApp Khotoba — pour l'héberger en ligne (Railway, Render, VPS...) sans PC
FROM node:20-slim
RUN apt-get update && apt-get install -y --no-install-recommends chromium fonts-liberation ca-certificates \
  && rm -rf /var/lib/apt/lists/*
ENV PUPPETEER_SKIP_DOWNLOAD=true \
    PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev
COPY bot.js ./
# Session WhatsApp gardée ici (monter un volume sur /app/.wwebjs_auth pour ne pas rescanner)
CMD ["node", "bot.js"]
