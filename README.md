# Finora

Finora is an educational stock portfolio and paper-trading platform. Users can create accounts, maintain personal watchlists, trade with virtual funds and review holdings, orders and portfolio analytics. It does not connect to a broker or transfer real money.

## Architecture

The landing website and trading dashboard are separate React applications. Both communicate with the Express API using an HttpOnly session cookie.

```text
Website (frontend) ── navigation ── Dashboard (dashboard)
       │                                  │
       └──── credentialed HTTPS API ──────┘
                         │
                  Express (backend)
                    │           │
             MongoDB          Market provider
          transactions       demo / licensed Twelve Data
```

The website handles registration, login and guest entry. The dashboard checks the session and offers login, signup or guest access when unauthenticated. After authentication it returns to an allowed dashboard path. Logout revokes the current guest session or all sessions for a registered account and returns to the website. See [Guest paper trading](docs/guest-paper-trading.md).

## Stack and features

- Node.js 22.19.0, Express, Mongoose and MongoDB transactions
- React, React Router, Material UI and Chart.js
- Cookie authentication, user-scoped wallets and immutable transaction ledger
- Atomic paper trades, idempotency and integer-paise financial calculations
- Searchable catalogue, personal watchlists, stock charts and portfolio snapshots
- Demo data by default, optional permission-gated Twelve Data integration

## Local setup

Install Node.js 22.19.0 and MongoDB with replica-set support. See [Phase 2 setup](docs/phase-2-paper-trading.md) for a local replica set. A standalone MongoDB server cannot run the financial transactions.

Copy `backend/.env.example` to `backend/.env` if absent. Set `MONGO_URL` to the replica-set URI and `JWT_SECRET` to a private random secret of at least 32 bytes. Keep existing data and secrets when upgrading. Set `MARKET_DATA_PROVIDER=demo` for local use. Copy each React app's `.env.example` to `.env.local` if absent. The examples use ports 3000, 3001 and 8080.

Run each block in a separate terminal after starting MongoDB.

```powershell
cd D:\Finora\backend
npm ci
npm run dev
```

```powershell
cd D:\Finora\frontend
npm ci
npm start
```

```powershell
cd D:\Finora\dashboard
npm ci
npm start
```

Open http://localhost:3000 and select Try Demo or create an account. Guest sessions have independent temporary wallets. Registration creates a permanent wallet. No shared demo credentials are required.

## Verification

Run `npm test` in `backend`. Run `npm test -- --watchAll=false --runInBand` and `npm run build` in both React directories. Backend tests use isolated in-memory MongoDB replica sets and may download a MongoDB binary on first use.

GitHub Actions runs the three applications independently on pushes and pull requests. Open the repository's **Actions** tab, select **Finora CI**, then inspect each application job. CI does not deploy. Use the [Phase 4 verification checklist](docs/phase-4-verification.md) for browser and security checks.

## Security and market data

Cookies are HttpOnly and host-only. Production requires HTTPS and Secure cookies. Mutations require an exact allowed Origin. Registered sessions expire after eight hours and logout invalidates all previously issued sessions for that account. Guest sessions expire after 24 hours and their records are cleaned up as described in the guest guide. Never put secrets in React environment variables.

Demo quotes and ten daily candles are fixed synthetic fixtures. Portfolio snapshots are collected on trades and overview requests. Missing days are not reconstructed. External display requires a licensed business arrangement and applicable NSE approval. See [Phase 3 market data](docs/phase-3-market-data.md) before enabling it.

See [Production deployment](docs/production-deployment.md) for hosting, environment variables, security headers, audit findings and operational limitations.
For the single-project Vercel Services setup, see [Vercel Services deployment](docs/vercel-services-deployment.md).
