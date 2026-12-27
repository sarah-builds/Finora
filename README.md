# Finora: Paper Trading, Risk Analytics and Strategy Backtesting

[![Live demo](https://img.shields.io/badge/live%20demo-finora--six--sepia.vercel.app-0E1116?style=flat-square)](https://finora-six-sepia.vercel.app/)
![React](https://img.shields.io/badge/React-frontend-1F4FD8?style=flat-square)
![Node.js](https://img.shields.io/badge/Node.js-Express-1F4FD8?style=flat-square)
![MongoDB](https://img.shields.io/badge/MongoDB-Atlas-1F4FD8?style=flat-square)

A full-stack stock-trading simulator. Practise investing with virtual money, see how risky your portfolio is, and test a trading strategy on historical data, all without risking a rupee.

> **Educational project.** Finora does not place real trades, hold real money or give investment advice. Prices and history come from a simulated data provider and are **not** real NSE/BSE data.

**[Open the live app](https://finora-six-sepia.vercel.app/)** · **[Dashboard](https://finora-six-sepia.vercel.app/app)** · **[API health check](https://finora-5ly7.onrender.com/ready)**

<!-- Replace with a real screenshot or a short GIF of the dashboard -->
![Finora dashboard](docs/screenshots/dashboard.png)

## Contents

- [Try it in 2 minutes](#try-it-in-2-minutes)
- [Highlights](#highlights)
- [Features](#features)
- [Tech stack](#tech-stack)
- [Architecture](#architecture)
- [Design decisions](#design-decisions)
- [Run it locally](#run-it-locally)
- [Testing](#testing)
- [API overview](#api-overview)
- [Known limitations](#known-limitations)
- [Roadmap](#roadmap)

## Try it in 2 minutes

No sign-up needed.

1. Open the [dashboard](https://finora-six-sepia.vercel.app/app) and start a **guest session**.
2. Place a **buy order** from the watchlist, then check **Holdings**, **Orders** and the wallet ledger.
3. Open **Analytics** to see allocation, volatility, drawdown and Sharpe ratio.
4. Open the **Backtester**, pick a symbol and run the SMA 20/50 strategy to see the equity curve and trade list.
5. Ask the **Portfolio Insights Assistant** something like "What is my allocation?"

> The backend runs on Render's free tier and sleeps when idle. The first request after a quiet period can take up to a minute while it wakes up.

## Highlights

- **Correct money handling.** Cash, holdings and the order record update together inside MongoDB transactions, so a trade either fully happens or not at all.
- **Honest analytics.** Volatility and Sharpe ratio need at least 30 valid daily returns. With less history, Finora shows an "insufficient history" state instead of inventing a number.
- **A realistic backtester.** Signals use completed candle closes and orders fill at the next candle's open, which avoids look-ahead bias. Backtests are isolated and never touch your wallet or holdings.
- **Deterministic synthetic data.** Historical prices are generated reproducibly and versioned (`synthetic-v1`), so results can be repeated.
- **Safe CSV import.** Uploaded datasets are validated for dates, duplicates, prices, volume and OHLC consistency, and kept separate from trading records.
- **Secure sessions.** JWT authentication in HttpOnly cookies, with same-origin API routing through Vercel.
- **Insights without a paid API.** The assistant is plain JavaScript that interprets a fixed set of questions and calculates answers from your own data.

## Features

### Paper trading
- Guest demo sessions and registered accounts
- Virtual wallet, buy and sell orders, order history and wallet transactions
- Holdings with portfolio valuation
- Watchlists with simulated quotes

### Portfolio analytics and risk
- Asset allocation and per-holding performance
- Portfolio snapshots and historical performance
- Volatility, maximum drawdown, Sharpe ratio, concentration and holding-level risk contributions

### Historical data and CSV import
- Synthetic OHLC history for the supported demo symbols
- CSV import with validation (up to 256 KB and 2,000 rows, prices in rupees)

```csv
date,open,high,low,close,volume
2025-01-01,100,105,98,103,1000
2025-01-02,103,108,101,106,1250
```

### Strategy backtester
- Long-only SMA 20/50 crossover
- Whole shares only, no short selling, no leverage, zero fees and zero slippage
- Equity curve, trade history, win rate, returns and drawdown
- Saved runs; open positions are valued at the final close

### Portfolio Insights Assistant
- Answers questions about portfolio value, cash, holdings, allocation, P&L, trading activity, past changes and available risk metrics
- Says so when there is not enough data
- Not an LLM and not a general chatbot: it supports a fixed set of question types and cannot predict prices or explain news

## Tech stack

| Layer | Technology |
|---|---|
| Landing website | React, JavaScript, CSS |
| Dashboard | React, JavaScript, Chart.js |
| Backend API | Node.js, Express |
| Database | MongoDB Atlas, Mongoose |
| Auth | JWT in HttpOnly cookies |
| Hosting | Vercel (website and dashboard), Render (backend) |

## Dashboard Preview

<p align="center">
  <img src="docs/screenshots/finora-dashboard.gif" alt="Finora dashboard walkthrough" width="100%" />
</p>

## Architecture

```mermaid
flowchart TD
    U[Browser]
    U --> WEB[React landing website]
    U --> DASH[React dashboard]
    WEB -->|same-origin API requests| VPROXY[Vercel routing]
    DASH -->|same-origin API requests| VPROXY
    VPROXY --> API[Express API on Render]
    API --> AUTH[Auth and request middleware]
    AUTH --> ROUTES[API routes]
    ROUTES --> SERVICES[Application services]
    SERVICES --> DB[(MongoDB Atlas)]
    SERVICES --> MARKET[Demo market data provider]
    SERVICES --> RISK[Risk analytics]
    SERVICES --> BT[Backtesting engine]
    SERVICES --> INSIGHTS[Insights service]
```

```text
Finora/
├── backend/     Express API, models, routes, services, tests
├── frontend/    Public landing website
├── dashboard/   Guest and logged-in trading dashboard
├── docs/        Project and deployment docs, screenshots
└── vercel.json  Vercel routing configuration
```

## Design decisions

| Decision | Reason |
|---|---|
| MongoDB transactions for trades | Wallet, holdings and orders must never get out of sync. |
| Backtests run in isolation | Experiments must not change real paper-trading state. |
| Signal on close, fill at next open | Avoids using information that was not yet available. |
| Show "insufficient history" instead of a value | A missing metric is better than a made-up one. |
| Synthetic, versioned data | Repeatable results and no licensing issues with market data. |
| Same-origin routing through Vercel | Lets HttpOnly cookies work without cross-site cookie problems. |

## Run it locally

**You need:** Node.js (see `.nvmrc`; deployed on 22.19.0), npm, Git, and a MongoDB deployment that supports replica-set transactions (a local replica set or an Atlas cluster).

```bash
git clone https://github.com/sarah-builds/Finora.git
cd Finora

# install each app
(cd backend && npm ci)
(cd frontend && npm ci)
(cd dashboard && npm ci)
```

Create `backend/.env` with your own development values. Never commit it, and never point development at a production database.

```env
NODE_ENV=development
PORT=8080
MONGO_URL=<your-development-mongodb-connection-string>
JWT_SECRET=<long-random-development-secret>
ALLOWED_ORIGINS=http://localhost:3000,http://localhost:3001
MARKET_DATA_PROVIDER=demo
COOKIE_SAME_SITE=lax
```

Start each app in its own terminal:

```bash
cd backend   && npm start            # API on :8080
cd frontend  && npm start            # website on :3000
cd dashboard && PORT=3001 npm start  # dashboard on :3001
```

On Windows PowerShell, set the dashboard port with `$env:PORT = "3001"` before `npm start`.

The dashboard is served under the `/app/` base path in production. Point its API client at your local backend, and make sure paths such as `/api/portfolio/overview` don't get `/api` added twice.

## Testing

```bash
cd backend   && npm test
cd frontend  && CI=true npm test -- --watchAll=false
cd dashboard && CI=true npm test -- --watchAll=false
```

Use a separate test database, never production. Build checks: `npm run build` in `frontend/` and `dashboard/`.

## API overview

Representative endpoints. The route files are the source of truth for schemas and auth rules.

| Area | Method | Endpoint | Purpose |
|---|---|---|---|
| Portfolio | GET | `/api/portfolio/overview` | Current portfolio overview |
| Portfolio | GET | `/api/portfolio/performance` | Recorded performance |
| Portfolio | POST | `/api/portfolio/insights` | Ask a supported portfolio question |
| Risk | GET | `/api/portfolio/risk` | Risk summary |
| Datasets | POST | `/api/datasets` | Import an OHLC CSV |
| Datasets | GET | `/api/datasets` | List accessible datasets |
| Datasets | GET | `/api/datasets/:id` | Get one dataset |
| Backtests | GET | `/api/backtests/datasets` | List datasets available for backtests |
| Backtests | POST | `/api/backtests` | Run and save a backtest |
| Backtests | GET | `/api/backtests` | List saved runs |
| Backtests | GET | `/api/backtests/:id` | Get one saved run |

Deployment: the website and dashboard deploy on Vercel, the API on Render, and data lives in MongoDB Atlas. Set production environment variables in the hosting dashboards, never in Git, and make sure the allowed origins match the deployed Vercel origin. The health endpoint is `/ready`.

## Known limitations

- Quotes and OHLC history are synthetic, not live exchange data.
- The backtester supports one strategy (long-only SMA 20/50) with no fees or slippage, and synthetic results say nothing about real-world profit.
- Risk numbers depend on how many snapshots exist. Drawdown can't see declines between snapshots, and holding-level risk contributions are estimates based on synthetic returns and current weights. Sharpe uses an assumed 4% annual risk-free rate and a 365-day convention.
- The assistant understands a limited set of questions and is not LLM-powered.
- Render's free tier sleeps when idle, so background timers don't run while it is stopped.
- Expired guest datasets are not yet cleaned up automatically.
- There has been no independent security audit, and account isolation has not been formally verified yet.

## Roadmap

- Limit and stop-loss paper orders, with execution timing clearly documented
- More integration tests, including account-isolation tests
- Automatic cleanup of expired guest data
- More backtesting strategies and historical datasets

## Disclaimer

Finora is an educational paper-trading project. It is not a brokerage and does not provide financial, investment, tax or legal advice. Synthetic and user-uploaded datasets may be incomplete or inaccurate, and backtests do not guarantee future performance.
