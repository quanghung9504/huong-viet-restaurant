# Stage 1: Build TypeScript backend & Prisma Client
FROM node:20-alpine AS builder

RUN apk add --no-cache openssl
WORKDIR /app

COPY package.json package-lock.json ./
COPY server/package.json ./server/
COPY client/package.json ./client/

RUN npm ci --workspace=server --include-workspace-root

COPY server/prisma ./server/prisma
COPY server/tsconfig.json ./server/tsconfig.json
COPY server/src ./server/src

RUN npx --workspace=server prisma generate
RUN npm run build --workspace=server

# Stage 2: Production runtime
FROM node:20-alpine AS runner

RUN apk add --no-cache openssl wget
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=5000

COPY package.json package-lock.json ./
COPY server/package.json ./server/
COPY client/package.json ./client/

RUN npm ci --omit=dev --workspace=server --include-workspace-root \
  && npm install --no-save prisma@5.21.1 \
  && npm cache clean --force

COPY server/prisma ./server/prisma
COPY server/scripts/docker_sync_and_seed.cjs ./server/scripts/docker_sync_and_seed.cjs
COPY server/docker-entrypoint.sh ./server/docker-entrypoint.sh
COPY --from=builder /app/server/dist ./server/dist

RUN npx --workspace=server prisma generate \
  && sed -i 's/\r$//' /app/server/docker-entrypoint.sh \
  && chmod +x /app/server/docker-entrypoint.sh

WORKDIR /app/server
EXPOSE 5000

HEALTHCHECK --interval=15s --timeout=5s --start-period=30s --retries=3 \
  CMD sh -c 'wget -qO- "http://127.0.0.1:${PORT:-5000}/api/v1/health" >/dev/null 2>&1 || exit 1'

ENTRYPOINT ["/app/server/docker-entrypoint.sh"]
CMD ["node", "dist/server.js"]
