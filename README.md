# Stockibur

A precision portfolio tracker that calculates profit and loss at the individual lot level, giving you exact PnL instead of the average-cost-basis approximation most tools rely on.

**Live demo:** [stockibur.vercel.app](https://stockibur.vercel.app)

![Stockibur dashboard](./public/stockibur-preview.png)

## The problem

Most portfolio trackers calculate profit and loss using **average cost basis**: they blend all your purchases of a stock into a single average price. That's simple, but it hides what actually happened. If you bought shares at several different prices over time and then sold some, average cost basis can't tell you the real gain or loss on the specific shares you sold.

Stockibur solves this with **per-lot allocation**. Every purchase is tracked as its own lot, and when you sell, you choose exactly which lot the sale draws from. The result is precise, true-to-reality profit and loss for every position, the way it actually occurred rather than an approximation.

![Stockibur per-lot allocation](./public/stockibur-preview2.png)

## Features

- **Per-lot tracking** — every buy is recorded as a distinct lot with its own price and quantity
- **Manual lot allocation on sale** — map each sell against specific buy lots for exact PnL
- **Multiple ways to add data** — enter trades manually, import from an Excel (.xlsx) file, or restore from a JSON backup
- **Data backup and restore** — export your portfolio to a JSON file and restore it later, so your records are portable and never locked in
- **User accounts** — multi-user support with secure login and password reset via email

## Tech stack

- **Framework:** Next.js (App Router)
- **Language:** TypeScript
- **Database / ORM:** Prisma
- **Deployment:** Vercel (see [docs/NAS_DEPLOYMENT.md](./docs/NAS_DEPLOYMENT.md) for self-hosting on a Synology NAS instead)

## Running locally

```bash
# 1. Clone the repository
git clone https://github.com/AidanHalim/stockibur.git
cd stockibur

# 2. Install dependencies
npm install

# 3. Set up environment variables
# Create a .env file in the project root and add your database
# connection string and any auth/email variables (see .env.example if present):
#   DATABASE_URL="your-database-connection-string"

# 4. Apply the database schema
npx prisma migrate dev

# 5. Start the development server
npm run dev
```

The app will be available at [http://localhost:3000](http://localhost:3000).

## Why I built it

I built Stockibur because the portfolio tools I was using couldn't answer a simple question: what was my actual gain on the specific shares I sold? Average cost basis smoothed over the detail I cared about, so I decided to build the tool I wanted, from the data model up to a deployed, working product I use myself.