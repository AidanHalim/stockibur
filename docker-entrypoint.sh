#!/bin/sh
set -e

# This project has no prisma/migrations history (it has always used
# `prisma db push` against Supabase), so keep using db push here rather than
# `migrate deploy`. --accept-data-loss is safe for a solo/home deployment
# where you control schema.prisma yourself; if you ever see it about to drop
# a column you care about, stop and reconcile the schema first.
echo "Syncing database schema (prisma db push)..."
npx prisma db push --accept-data-loss --skip-generate

echo "Starting Stockibur..."
exec "$@"
