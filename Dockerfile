# syntax=docker/dockerfile:1

# ---------- Builder ----------
FROM node:22-alpine AS builder
WORKDIR /app

# Use the committed lockfile. Resolving this tree from scratch with bare
# `npm install` crashes npm 10's Arborist ("Cannot read properties of null
# (reading 'edgesOut')"); `npm ci` is deterministic and matches CI.
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

# ---------- Runner ----------
FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV HOSTNAME=0.0.0.0
ENV PORT=3000
RUN addgroup -S nodejs && adduser -S nextjs -G nodejs
COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
USER nextjs
EXPOSE 3000
CMD ["node", "server.js"]
