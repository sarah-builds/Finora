# Phase 1: Authentication and data ownership

## Local configuration

Copy `frontend/.env.example` to `frontend/.env` and `dashboard/.env.example` to `dashboard/.env` if those files do not exist. Merge `backend/.env.example` into your existing `backend/.env`, preserving your MongoDB URI. Keep the files private and replace the backend secret before starting.

| File | Variable | Local value |
| --- | --- | --- |
| `backend/.env` | `MONGO_URL` | Your MongoDB connection URI, for example `mongodb://localhost:27017/finora` |
| `backend/.env` | `JWT_SECRET` | A new random secret of at least 32 bytes |
| `backend/.env` | `ALLOWED_ORIGINS` | `http://localhost:3000,http://localhost:3001` |
| `backend/.env` | `PORT` | `8080` |
| `backend/.env` | `NODE_ENV` | `development` |
| `backend/.env` | `TRUST_PROXY_HOPS` | `0` |
| `frontend/.env` | `REACT_APP_API_URL` | `http://localhost:8080` |
| `frontend/.env` | `REACT_APP_DASHBOARD_URL` | `http://localhost:3001` |
| `dashboard/.env` | `REACT_APP_API_URL` | `http://localhost:8080` |
| `dashboard/.env` | `REACT_APP_FRONTEND_URL` | `http://localhost:3000` |
| `dashboard/.env` | `PORT` | `3001` |

Generate the secret locally with `node -e "console.log(require('crypto').randomBytes(48).toString('base64'))"` and paste the result into `backend/.env`. Enter your own MongoDB URI and credentials there. Never put either secret in a `REACT_APP_` variable; CRA embeds those values in the browser bundle.

Use `localhost` for all three services. The host-only cookie is HttpOnly and SameSite=Lax; development uses HTTP and production adds Secure. Origins include the port and must match exactly. Mutating API requests require an allowed `Origin` header, including requests from command line clients.

## Run

From `D:\Finora`, open three PowerShell terminals after starting MongoDB:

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

## Manual verification

1. Open `http://localhost:3000` and register an account. Confirm the dashboard opens with your name and initials.
2. Refresh the dashboard. Open Orders, Holdings, Positions, Funds and Apps.
3. Save a buy order from a watchlist item after entering a positive quantity and price. Check Orders.
4. Sign out from the profile menu. Open `http://localhost:3001/holdings` and confirm it redirects to login.
5. Sign in again, then register a second account. Confirm its orders, holdings and positions do not show the first account's records. New accounts start without holdings or positions.

## API and data

`POST /api/auth/register` accepts name, email and password; `POST /api/auth/login` accepts email and password. Both set an eight hour cookie. `GET /api/auth/me` returns the safe user profile; `POST /api/auth/logout` clears the cookie. JWTs are not stored in browser storage. Logout clears the browser cookie; previously copied tokens remain valid until expiry, so rotate the secret if it is compromised.

The existing `/allholdings`, `/allposition` and `/newOrder` endpoints require a session. `GET /api/orders` lists the current user's orders. Ownership comes from the verified session. Existing documents without `userId` remain in MongoDB and are excluded from normal queries. No records are automatically assigned, deleted or migrated. Review ownership separately before any deliberate migration and back up the database first.

## Tests

Run `npm test` in `backend`, and `npm test -- --watchAll=false --runInBand` in each React app. Backend tests start an isolated temporary MongoDB using `mongodb-memory-server`; its first run may download a MongoDB binary. They never load `backend/.env` or connect to `MONGO_URL`. Run `npm run build` in each React app for production builds.

## Production

Set `NODE_ENV=production`, a strong secret from your secret manager, the production MongoDB URI, and exact HTTPS origins in `ALLOWED_ORIGINS`. Set the three public CRA URLs before building, then redeploy the builds when those URLs change. Serve the frontend, dashboard and API over HTTPS on the same site (for example `www.example.com`, `app.example.com`, `api.example.com`). The cookie is host-only to the API. This configuration assumes same-site deployment; unrelated sites require a separately reviewed cookie and CSRF design.

Set `TRUST_PROXY_HOPS` only to the known number of trusted reverse proxies. Use a shared rate limit store when scaling to multiple API instances; the included limiter is process local. Configure database access and backups, TLS termination, and secret rotation in the deployment environment. Configure the static hosts to serve each React app's `index.html` for its client routes.
