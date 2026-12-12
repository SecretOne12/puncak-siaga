FROM node:20-bookworm-slim

RUN apt-get update && apt-get install -y python3 make g++ \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY --chown=node:node package*.json ./
RUN npm install --omit=dev \
    && npm install -g node-gyp \
    && rm -rf node_modules/better-sqlite3/build \
    && (cd node_modules/better-sqlite3 && node-gyp rebuild --release)

COPY --chown=node:node . .
RUN mkdir -p /app/data && chown -R node:node /app

USER node

ENV NODE_ENV=production
ENV PORT=7860

EXPOSE 7860

CMD ["npm", "start"]