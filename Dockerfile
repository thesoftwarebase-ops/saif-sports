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
RUN apk add --no-cache su-exec \
  && addgroup -S nodejs && adduser -S nextjs -G nodejs \
  && mkdir -p /app/uploads && chown nextjs:nodejs /app/uploads
# Local media volume + ImageKit -> local migration & orphan cleanup scripts
# (run inside the container: `node scripts/migrate-media.mjs [--apply]`,
#  `node scripts/cleanup-media.mjs [--delete]`).
COPY --from=builder --chown=nextjs:nodejs /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/scripts/migrate-media.mjs ./scripts/migrate-media.mjs
COPY --from=builder --chown=nextjs:nodejs /app/scripts/cleanup-media.mjs ./scripts/cleanup-media.mjs
COPY --from=builder --chown=nextjs:nodejs /app/lib/local-media.js ./lib/local-media.js
# Entrypoint repairs the mounted uploads-volume ownership, then drops to nextjs.
COPY --from=builder --chown=root:root /app/scripts/docker-entrypoint.sh /usr/local/bin/saif-entrypoint
RUN chmod 755 /usr/local/bin/saif-entrypoint
USER nextjs
EXPOSE 3000
ENTRYPOINT ["saif-entrypoint"]
CMD ["node", "server.js"]
