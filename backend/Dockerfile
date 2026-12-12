FROM node:24-bookworm-slim

RUN apt-get update && apt-get install -y python3 make g++ \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY --chown=node:node package*.json ./
RUN npm install --omit=dev

RUN node -e "import('better-sqlite3').then(({ default: Database }) => { const db = new Database(':memory:'); console.log('SQLite OK:', db.prepare('SELECT 1 AS ok').get()); })"

COPY --chown=node:node . .
RUN mkdir -p /app/data && chown -R node:node /app

USER node

ENV NODE_ENV=production
ENV PORT=7860

EXPOSE 7860

CMD ["npm", "start"]