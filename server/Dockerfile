FROM node:24-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY server ./server
COPY scripts ./scripts
COPY vendors ./vendors
COPY metadata-index.json ./
COPY web-app ./web-app
RUN mkdir -p /var/lib/snippet-library && chown node:node /var/lib/snippet-library
ENV NODE_ENV=production HOST=0.0.0.0 DATABASE_PATH=/var/lib/snippet-library/library.sqlite
USER node
EXPOSE 3000
CMD ["node", "server/index.js"]
