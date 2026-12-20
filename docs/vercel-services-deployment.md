# Vercel Services deployment

This repository uses one Vercel project for the two React applications. The Express API remains a persistent Render web service. MongoDB is not created or moved by this setup; configure the existing transaction-capable MongoDB connection on Render.

## Vercel project import selections

On the monorepo import screen:

1. Select the existing repository and production branch `master`.
2. Set the project Root Directory to the repository root (`./` or `.`). Do not select `frontend/`, `dashboard/`, or `backend/` as the Vercel project root.
3. Choose the **Services** framework preset. The root `vercel.json` defines the two service roots and their independent Create React App build settings. Do not create three Vercel projects from the three detected directories.
4. Do not configure or import `backend/` as a Vercel service. It is not listed under `services`.
5. Leave project-level install, build, and output overrides unset; each React service owns these settings in `vercel.json`.
6. Add `RENDER_BACKEND_URL` as a Vercel environment variable for Production and Preview, using the HTTPS origin Render gives the existing backend (for example, the actual `https://…onrender.com` service origin, with no trailing slash). Do not use a guessed URL. If the Render service does not yet have a URL, finish creating that persistent Render service first, then enter its real URL before relying on API routes.
7. Deploy only when the environment variable and Render origin allowlist are ready. This preparation does not deploy.

The public routing sends `/api/*` and the application's three legacy API paths (`/allholdings`, `/allposition`, `/newOrder`) to the Render origin using Vercel's documented route environment-variable expansion. `/app` and `/app/*` select the dashboard service; other public paths select the website service.

## Render service

Create or use a persistent **Web Service** for the existing `backend/` directory, not a Render static site and not a Vercel service. The repository's production deployment guide specifies root `backend`, install/build command `npm ci --omit=dev`, start command `npm start`, and readiness check `/ready`.

On Render, retain the existing database and set its existing replica-set URI as `MONGO_URL`; set a private `JWT_SECRET` of at least 32 bytes; set `NODE_ENV=production`; and set `ALLOWED_ORIGINS` to the exact Vercel production origin (scheme and host only). Vercel's rewrite makes browser requests same-origin at the Vercel host, so the browser sends the `Origin` of that Vercel host to Express. Add an exact Preview origin only if you intend to test authenticated Preview deployments; do not use an unrestricted wildcard. Keep `COOKIE_SAME_SITE=lax` (the default) and HTTPS. Express already marks production cookies `HttpOnly` and `Secure`; no cookie weakening is needed.

## Application paths and API behavior

- The website stays at `/` and uses React Router's default root basename.
- The dashboard is built with CRA `homepage: /app` and uses React Router basename `/app` in production. Its static assets use `/app/static/...`; service-local rewrites map those asset requests into the dashboard build output, while all other `/app` paths load the dashboard `index.html` for refresh/deep-link support.
- In production both Axios clients default to relative same-origin requests. Do not set `REACT_APP_API_URL` to the Render host; `/api/*` goes through Vercel and the session cookie remains host-only on the browser-visible Vercel origin.
- The website defaults its dashboard destination to `/app` in production. Dashboard login/signup redirects strip the mount prefix from `returnTo` before returning to the website, then restore `/app` when navigating back.
- Guest and registered sessions continue to use the same API-issued HttpOnly cookie. Guest data remains on the existing backend/database and keeps its existing expiry behavior.

## Beta and usage cost

Vercel Services is currently in Beta and is available on all plans. That availability does not make the deployment unconditionally free. Static delivery, transfer, CDN requests, and any applicable service/function usage are subject to the selected plan's quotas and usage terms. Vercel's current Hobby page lists monthly allowances including 100 GB Fast Data Transfer, 10 GB Fast Origin Transfer, 1 million CDN requests, and, for Fluid Compute, 4 CPU-hours, 360 GB-hours provisioned memory, and 1 million function invocations. Exceeding limits can pause Hobby deployments; paid-plan overages can incur charges. Review the current Vercel plan, Services pricing/limits, and account billing settings before importing. Render and the existing database have separate plan/usage terms.

## Local checks

From each React application directory, run `npm ci` and `npm run build`. To validate service routing locally after installing the Vercel CLI, run `vercel dev --local` from the repository root. A real API check also needs a valid `RENDER_BACKEND_URL`; no placeholder URL can validate a live Render connection.
