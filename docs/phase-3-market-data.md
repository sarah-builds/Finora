# Phase 3 market data and portfolio analytics

## Local setup

Use the existing MongoDB replica set or sharded cluster. Transactions are required for authentication, trading, watchlist limits and snapshots. See [Phase 2 setup](phase-2-paper-trading.md) for local replica-set instructions. Back up existing data before changing database topology. Startup creates the new indexes and requires index creation permission.

Copy `backend/.env.example` to `backend/.env` if you do not already have one. Preserve your existing database and JWT settings. Set a private JWT secret of at least 32 bytes and a replica-set URI such as `mongodb://localhost:27017/finora?replicaSet=rs0`. The defaults below work without a market-data key.

```env
MARKET_DATA_PROVIDER=demo
TWELVE_DATA_API_KEY=
TWELVE_DATA_EXTERNAL_DISPLAY_APPROVED=false
TWELVE_DATA_NSE_APPROVED=false
TWELVE_DATA_QUOTE_FREQUENCY=latest-available
MARKET_DATA_CACHE_TTL_SECONDS=300
MARKET_DATA_MAX_AGE_SECONDS=345600
MARKET_DATA_OPEN_MAX_AGE_SECONDS=900
TWELVE_DATA_CREDITS_PER_MINUTE=8
WATCHLIST_LIMIT=50
```

If the React environment files are missing, copy `frontend/.env.example` to `frontend/.env.local` and `dashboard/.env.example` to `dashboard/.env.local`. The dashboard example sets port 3001. Preserve existing local settings.

Install dependencies and start each application in a separate terminal after starting MongoDB.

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

Open http://localhost:3000 and sign in. The dashboard runs on http://localhost:3001 and the API on http://localhost:8080. For custom ports, set `REACT_APP_API_URL` in both React apps, `REACT_APP_DASHBOARD_URL` in the frontend and `REACT_APP_FRONTEND_URL` in the dashboard. Set `PORT` as needed and update the backend's exact `ALLOWED_ORIGINS` values. Restart the applications after changing environment files.

## Data sources and permissions

Demo mode preserves the Phase 2 catalogue and prices. Quotes and the ten daily OHLC observations are fixed synthetic fixtures with fixed timestamps. They have no connection to exchange observations. Demo trading remains available despite the age of the fixture timestamp. Longer periods show only the available observations.

The optional Twelve Data adapter requests NSE quotes and daily time series through the backend. It verifies the exact symbol, NSE exchange, INR currency and common-stock type using symbol search before requesting data. Legacy HUL and SGBMAY29 have no external mapping. An instrument with no unique verified mapping remains unavailable. A provider account may not cover every catalogue entry or historical range. No account was used to validate live coverage during implementation.

Before enabling external display, review [Twelve Data terms](https://twelvedata.com/terms), [business pricing](https://twelvedata.com/pricing-business), [usage guidance](https://support.twelvedata.com/en/articles/18932660-how-you-can-use-the-data) and the applicable NSE permissions with the provider. Individual or personal subscriptions do not establish permission to display data to other registered users. Obtain a business arrangement covering external display and the applicable India exchange permissions. Confirm permitted data retention, delay, attribution, usage and request limits with the provider. Do not use personal Upstox credentials or scraped prices.

After obtaining those permissions, obtain a key from your Twelve Data account and set the following in `backend/.env` yourself. Never put the key in a React environment variable or share it in chat. Set the credit limit to the amount your agreement permits.

```env
MARKET_DATA_PROVIDER=twelve
TWELVE_DATA_API_KEY=your_private_key
TWELVE_DATA_EXTERNAL_DISPLAY_APPROVED=true
TWELVE_DATA_NSE_APPROVED=true
```

Restart the backend. Startup fails if either approval or the key is missing. The flags record your confirmation and do not grant permission. To return to fixtures, set `MARKET_DATA_PROVIDER=demo` and restart. Provider failures never switch sources automatically.

## Freshness and caching

The backend caches quotes for the configured TTL, coalesces simultaneous requests for the same symbol and batches external quotes within the configured credit budget. Mapping verification consumes provider requests too. The adapter uses timeouts, bounded retries and a cooldown for rate limits or network failures. A failed refresh can return a clearly stale cached quote, which cannot execute a trade or contribute to complete portfolio valuations. If no usable cache exists, the quote is unavailable. Cache and rate-limit state are per process and reset on restart. Multiple instances need shared coordination before production use.

Twelve Data quotes are labelled latest available by default. Set `TWELVE_DATA_QUOTE_FREQUENCY` to `delayed` or `end-of-day` when your agreement specifies that frequency. The setting labels the data and does not change the provider entitlement. Actual delay and coverage depend on the plan and exchange permissions. End-of-day and demo quotes are cached for at least one hour. Daily candles are never described as intraday. When the provider reports the market closed, the maximum quote age defaults to four days. When open or status is unknown, it defaults to 15 minutes. The server rejects quotes outside these windows, so an end-of-day quote may be unavailable for trading during an open session. A long closure can exceed the closed-market window and require a new quote. The demo source follows its separate simulated rules. The history cache lasts at least one hour and the dashboard caches period requests for one minute. No continuous polling is used.

## Portfolio and snapshots

All monetary calculations use integer paise on the server. Remaining invested cost is the sum of active holding cost bases. Holdings value is quantity multiplied by the valid quote price. Unrealized P&L is holdings value less remaining cost. Realized P&L sums executed sell order gains and losses. Combined trading P&L is realized plus unrealized P&L. Total assets are holdings value plus available wallet cash. Sale proceeds are already in cash and are not added again. Combined return uses the wallet's initial virtual balance as its denominator. Individual holding return uses remaining cost. Allocation uses each holding's market value divided by total holdings value, with rounding distributed to make the displayed percentages sum to 100%.

Wallet ledger totals are included in the overview response for reconciliation. An incomplete valuation suppresses aggregate returns, allocation and rankings. Quotes are fetched after the consistent database read, so the valuation is an observation of those records with the returned quote timestamps.

The overview and successful trade responses attempt to record a snapshot after the financial transaction. The latest observation replaces the same user's snapshot for the Asia/Kolkata calendar date. A failed snapshot does not roll back a completed trade. No snapshot is recorded when valuation is incomplete. There is no scheduler or backfill. Days without an overview or trade may be absent. The performance chart plots stored observations as separate points and does not interpolate missing dates. At least two recorded dates are needed for the chart. Demo snapshots reflect actual virtual account records valued with simulated prices.

## API and verification

Authenticated routes include `GET /api/stocks?q=Infosys&limit=20&offset=0`, `GET /api/stocks/INFY`, `GET /api/stocks/INFY/candles?period=1M`, `GET /api/quotes?symbols=INFY,TCS` and `GET /api/market/status`. Watchlist routes are `GET /api/watchlist`, `POST /api/watchlist` with a symbol, and `DELETE /api/watchlist/INFY`. Portfolio routes under `/api/portfolio` provide `overview`, `allocation`, `performers`, `snapshots` and `performance`. All private records are scoped to the authenticated user.

1. In demo mode, search for Infosys or INFY and add it to the watchlist. Refresh and verify it remains saved.
2. Open its detail page, inspect the simulated source and timestamp, and switch chart periods. Longer periods contain only the available fixture candles.
3. Buy shares, inspect Holdings and Funds, then sell a portion. Check that cost, realized P&L and cash agree with Orders and the wallet ledger.
4. Open Summary and Analytics. Check the allocation and rankings. The performance chart needs observations on two different financial dates.
5. Sign in with a second account and verify the watchlist, holdings, orders and snapshots are independent.
6. Remove the stock and verify the empty state if the watchlist is now empty.

Run `npm test` in the backend and `npm test -- --watchAll=false --runInBand` in each React application. Run `npm run build` in both React applications. Backend tests use an isolated in-memory MongoDB replica set and mocked market data. The test runner may download a MongoDB binary on first use.
