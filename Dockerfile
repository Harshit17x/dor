# Dor without the AI model, which needs a Mac. The container reaches the model through "npm run model:serve".
FROM node:26-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev

FROM node:26-bookworm-slim
# Chromium makes the PDF reports and opens shop websites.
RUN apt-get update && apt-get install -y --no-install-recommends chromium fonts-noto-core && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=build --chown=root:root /app/package.json ./
COPY --from=build --chown=root:root /app/node_modules ./node_modules
COPY --from=build --chown=root:root /app/dist ./dist
COPY --from=build --chown=root:root /app/server/src ./server/src
COPY --from=build --chown=root:root /app/shared ./shared
RUN mkdir -p /app/data /keys && chown node:node /app/data /keys
ENV NODE_ENV=production DOR_HOST=0.0.0.0 CHROME_PATH=/usr/bin/chromium DOR_KEY_FILE=/keys/key
USER node
EXPOSE 8787 8788
CMD ["node", "server/src/index.ts"]
