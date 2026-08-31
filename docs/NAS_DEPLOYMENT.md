# Self-hosting on a Synology NAS (with internet access)

This moves Stockibur off Vercel + Supabase onto your own Synology NAS, reachable
from outside your home network over HTTPS.

Pieces involved:
- **Container Manager** (Synology's Docker app) runs the app + a Postgres container.
- **Synology's reverse proxy** terminates HTTPS and forwards to the app container.
- **DDNS + a Let's Encrypt cert** give you a real hostname with a valid cert.
- Your **Supabase data** gets dumped and restored into the new Postgres container.

---

## 0. Requirements

- DSM 7.2+ with **Container Manager** installed (Package Center).
- Admin access to your router (for port forwarding).
- Docker available on your PC to run `pg_dump`/`pg_restore` in a throwaway
  container (see step 1) - no local Postgres client install needed.

---

## 1. Export your data from Supabase

Use the **Session pooler** connection string, not the **Transaction pooler**
one (port `6543`) your app currently uses in `DATABASE_URL` - `pg_dump` needs
a plain session connection, which the transaction pooler doesn't give it
(confirmed: dumping through 6543 fails outright). The Session pooler runs on
the same pooler host, just port `5432`, and works fine.

1. In the Supabase dashboard: **Project Settings → Database → Connection
   string**, copy the "URI" under **Session pooler** (port `5432`). It looks
   like `postgresql://postgres.<project-ref>:<password>@<pooler-host>:5432/postgres`.
   (The "Direct connection" option works too if you have it, but the Session
   pooler is guaranteed reachable since it's the same host your app already
   uses.)
2. **Match your `pg_dump` version to your Supabase Postgres version**, or
   the dump aborts immediately with a "server version mismatch" error. Check
   yours in the dashboard (**Project Settings → Infrastructure**) - it was
   Postgres 17 as of writing this, hence `postgres:17-alpine` below; adjust
   if yours differs.
3. Only dump the `public` schema - Supabase's own `auth`/`storage`/`realtime`/
   `vault` schemas are its own infrastructure (this app has its own custom
   login, not Supabase Auth) and won't restore cleanly onto a plain Postgres
   container anyway.

   Run this from your PC (no local `pg_dump` install needed - it runs inside
   a throwaway container):
   ```bash
   docker run --rm postgres:17-alpine pg_dump \
     "postgresql://postgres.<project-ref>:<password>@<pooler-host>:5432/postgres" \
     --schema=public --format=custom --no-owner --no-acl \
     > stockibur_backup.dump
   ```
   `--no-owner --no-acl` avoids restore errors about Supabase-specific roles
   your NAS's Postgres won't have.
4. Sanity-check it before moving on - list the contents without restoring
   anything:
   ```bash
   docker run --rm -v "$(pwd):/dump" postgres:17-alpine \
     pg_restore --list /dump/stockibur_backup.dump | grep "TABLE public"
   ```
   You should see exactly your six Prisma models: `User`, `Trade`,
   `LotMatch`, `Portfolio`, `TickerPrice`, `PasswordResetToken`.
5. Copy `stockibur_backup.dump` to the NAS (e.g. via File Station, or `scp`).

---

## 2. Get the app onto the NAS

1. Enable SSH on the NAS (Control Panel → Terminal & SNMP) if not already, and
   SSH in.
2. Clone the repo somewhere persistent, e.g. `/volume1/docker/stockibur`:
   ```bash
   git clone https://github.com/AidanHalim/stockibur.git /volume1/docker/stockibur
   cd /volume1/docker/stockibur
   git checkout nas-self-hosting   # or main, once this branch is merged
   ```
3. Create your real `.env` from the template:
   ```bash
   cp .env.example .env
   ```
   Edit `.env` and fill in:
   - `POSTGRES_PASSWORD` - a new random password (this DB never talks to Supabase again).
   - `APP_SECRET` - generate with `openssl rand -base64 32`.
   - `APP_URL` - the public hostname you'll set up in step 4, e.g. `https://stockibur.yourdomain.com`.
   - `GMAIL_SMTP_USER` / `GMAIL_SMTP_PASS` - an [app password](https://myaccount.google.com/apppasswords) for the Gmail account that sends password-reset emails.

---

## 3. Build and start the containers

```bash
cd /volume1/docker/stockibur
docker compose up -d --build
```

This builds the app image and starts Postgres + the app. On first boot the app
container runs `prisma db push` against the **empty** new database, creating
the schema. Check it came up:
```bash
docker compose logs -f app
```

---

## 4. Restore your Supabase data

With the empty schema already in place, restore your data into it:
```bash
docker cp stockibur_backup.dump stockibur-db:/tmp/stockibur_backup.dump
docker exec -it stockibur-db pg_restore -U $POSTGRES_USER -d $POSTGRES_DB \
  --no-owner --no-acl --clean --if-exists /tmp/stockibur_backup.dump
```
(`$POSTGRES_USER`/`$POSTGRES_DB` are whatever you put in `.env` - substitute
the literal values, or `export $(cat .env | xargs)` first.)

`--clean --if-exists` drops the auto-created empty tables before restoring, so
you end up with exactly what was in Supabase. Restart the app afterward so it
reconnects cleanly:
```bash
docker compose restart app
```

At this point the app is running. From the NAS itself (or an SSH tunnel -
the container is bound to `127.0.0.1`, not the LAN), `curl localhost:3000/login`
should return a 200. That only proves the server booted, though: the session
cookie is set with `Secure`, so **login will not actually work until HTTPS is
live** (steps 5-7) - a real browser silently drops a `Secure` cookie received
over plain HTTP. Don't be alarmed if login looks broken before then.

---

## 5. DDNS - get yourself a public hostname

1. **Control Panel → External Access → DDNS → Add**.
2. Pick Synology's free DDNS (`your-name.synology.me`) or add your own domain
   if you use a provider like Cloudflare/Namecheap (point an A record at your
   public IP, or use their DDNS API if your IP isn't static).

---

## 6. Certificate

1. **Control Panel → Security → Certificate → Add → Let's Encrypt**.
2. Enter the hostname from step 5 (e.g. `stockibur.your-name.synology.me`).
   DSM handles the HTTP-01 challenge and auto-renewal itself.
   - This requires **port 80** reachable from the internet at least during
     issuance/renewal - see the port forwarding step below.

---

## 7. Reverse proxy

**Control Panel → Login Portal → Advanced → Reverse Proxy → Create**:
- Source: Protocol `HTTPS`, Hostname `stockibur.your-name.synology.me`, Port `443`, enable HSTS if you want.
- Destination: Protocol `HTTP`, Hostname `localhost`, Port `3000`.
- Under the source's **Custom Header** tab, add the `Upgrade`/`Connection`
  WebSocket headers (Synology has a one-click "WebSocket" preset) - not
  strictly required by this app today, but harmless to enable.
- Assign the certificate from step 6 to this rule (Control Panel → Security →
  Certificate → Configure → map the hostname to that cert).

---

## 8. Router port forwarding

Forward, on your router, to the NAS's internal LAN IP:
- **443 → 443** (HTTPS, required, always)
- **80 → 80** (HTTP, required for Let's Encrypt issuance/renewal - DSM will
  otherwise fail to renew the cert every ~90 days)

Do **not** forward port 3000 - the app should only be reachable through the
reverse proxy, not directly.

---

## 9. Test it

From outside your home network (e.g. phone on mobile data), visit
`https://stockibur.your-name.synology.me`. Log in, confirm data matches what
was in Supabase, and test the password-reset email flow end to end (it now
depends on `APP_URL` being your real hostname, and on your Gmail app password
working from your home IP).

---

## Ongoing

- **Back up the Postgres volume** (`./data/postgres`) - Hyper Backup, or a
  cron'd `pg_dump` copied off-NAS. RAID is not a backup.
- **Updating the app**:
  ```bash
  cd /volume1/docker/stockibur
  git pull
  docker compose up -d --build
  ```
  (this re-runs `prisma db push` automatically on the new container's start.)
- **Decommissioning Supabase**: once you've confirmed the NAS instance is
  solid for a few days, pause/delete the Supabase project and update DNS.
