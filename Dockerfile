# syntax=docker/dockerfile:1

# Full (non-slim) Debian-based Node image on purpose: Prisma's query engine
# needs OpenSSL, and this avoids the musl/alpine and slim-image footguns.
FROM node:20-bookworm AS deps
WORKDIR /app
COPY package.json package-lock.json ./
# Needed here too: npm ci triggers the "postinstall" -> "prisma generate" script.
COPY prisma ./prisma
RUN npm ci

FROM node:20-bookworm AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npx prisma generate
RUN npm run build

FROM node:20-bookworm AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000

RUN addgroup --system --gid 1001 nodejs \
    && adduser --system --uid 1001 nextjs

# Full node_modules (not Next's "standalone" output) so `prisma` CLI is
# available at runtime to sync the schema on container start.
# --chown per copy (rather than one `RUN chown -R` afterward) - a recursive
# chown over the whole node_modules tree is slow and, on some Docker
# Desktop/WSL2 setups, unreliable (I/O errors partway through).
COPY --from=builder --chown=nextjs:nodejs /app/node_modules ./node_modules
COPY --from=builder --chown=nextjs:nodejs /app/package.json ./package.json
COPY --from=builder --chown=nextjs:nodejs /app/prisma ./prisma
COPY --from=builder --chown=nextjs:nodejs /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next ./.next
COPY --chown=nextjs:nodejs docker-entrypoint.sh ./docker-entrypoint.sh

RUN chmod +x ./docker-entrypoint.sh

USER nextjs
EXPOSE 3000

ENTRYPOINT ["./docker-entrypoint.sh"]
CMD ["npm", "start", "--", "-p", "3000", "-H", "0.0.0.0"]
