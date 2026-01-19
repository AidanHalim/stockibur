# Lot Tracker – Public Readiness Checklist

## 1. Auth & User Model
- [ ] `User` model has **unique username** field (required at registration).
- [ ] Passwords are hashed with a modern algo (bcrypt/argon2) in a single helper (e.g. `lib/auth.ts`).
- [ ] All DB queries use the **current userId from session** (no remaining uses of `DEFAULT_USER_ID`).
- [ ] Login, register, and logout API handlers are covered by basic happy-path tests.

## 2. Account Recovery (Username)
- [ ] Implement `POST /api/auth/forgot-password`:
  - Accepts username, generates time-limited reset token, stores it in DB.
- [ ] Implement `POST /api/auth/reset-password`:
  - Accepts token + new password, validates token, updates password, invalidates token.
- [ ] Username sending wired to a provider (Resend / Postmark / etc.) with at least:
  - [ ] Password reset username template.
- [ ] “Forgot password?” link present on login page and wired to these endpoints.

## 3. Security & Validation
- [ ] All write APIs (`/api/trades`, `/api/lot-matches`, `/api/positions/*`, auth routes) validate input types and ranges server-side.
- [ ] Lot matching endpoints verify **ownership** of trades and prevent cross-user access.
- [ ] Sessions use HTTP-only cookies with secure / sameSite settings appropriate for production.
- [ ] Basic rate limiting on login endpoint (per IP + per username/username).

## 4. DB & Performance
- [ ] Indexes exist for common queries:
  - [ ] `Trade(userId, side, ticker, datetime)`
  - [ ] `LotMatch(buyTradeId)` and `LotMatch(sellTradeId)`
  - [ ] `TickerPrice(userId, ticker)`
- [ ] `dashboard` and `analytics` pages render without obvious N+1 queries.
- [ ] Production build (`npm run build && npm start`) is used in deploy, not `next dev`.

## 5. UX & Mobile
- [ ] All main pages (`/dashboard`, `/analytics`, `/history`, auth pages) are usable on a small mobile viewport.
- [ ] Forms show clear error and success states (no raw JSON errors).
- [ ] Loading states/spinners exist for data-heavy sections (inventory, analytics).

## 6. Monitoring, Backups, Legal
- [ ] At least one error-logging mechanism in place (e.g. console + Vercel logs, or Sentry).
- [ ] Regular Postgres backups configured (Supabase + optional export to NAS).
- [ ] Basic **Privacy Policy** and **Terms of Use** pages exist and are linked in the UI/footer.

## 7. PWA / “App-like” Behaviour (optional, for Play Store / installable)
- [ ] `manifest.json` exists with name, icons, start_url, theme/background colors.
- [ ] Service worker configured for basic PWA behaviour (Next/PWA or custom).
- [ ] Lighthouse shows app is installable (PWA checklist mostly green).
