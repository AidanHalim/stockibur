# 1. Base image
# Full Node 20 image (Debian based) for maximum compatibility
FROM node:20 AS base

# 2. Dependencies
FROM base AS deps
WORKDIR /app

# CHANGE: Explicitly set HOME to /tmp to fix "mkdir /nonexistent" EACCES errors
ENV HOME=/tmp

# Copy package files
COPY package.json package-lock.json* ./

# CHANGE: Copy the prisma folder BEFORE running npm ci so postinstall works
COPY prisma ./prisma/

# Networking fixes:
# - HTTP registry (sometimes helps with strict firewalls, though HTTPS is standard)
# - High timeouts for slow connections
# - Progress bar disabled to save I/O
RUN npm config set registry https://registry.npmjs.org/ \
    && npm config set fetch-retries 10 \
    && npm config set fetch-retry-mintimeout 100000 \
    && npm config set fetch-retry-maxtimeout 600000 \
    && npm config set progress=false

# Use npm ci (clean install)
RUN npm ci

# 3. Builder
FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .

# CHANGE: Ensure HOME is set here too just in case
ENV HOME=/tmp

# Generate Prisma Client
RUN npx prisma generate

# Build Next.js
RUN npm run build

# 4. Runner
FROM base AS runner
WORKDIR /app

ENV NODE_ENV=production

# Don't run as root
RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs

# Copy necessary files for standalone mode
COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

USER nextjs

EXPOSE 3000

ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

CMD ["node", "server.js"]