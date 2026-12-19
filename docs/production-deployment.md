# Production deployment

## Hosting structure

Deploy three services from the same repository. The website and dashboard can be static sites. Run the API as a persistent Node.js web service. No deployment is performed by this repository.

One example uses a [Render Node web service](https://render.com/docs/deploy-node-express-app) with root directory `backend`, build command `npm ci --omit=dev` and start command `npm start`. Set its [HTTP health check](https://render.com/docs/health-checks) to `/ready`. `/health` checks process liveness and `/ready` checks the database connection. Startup verifies transaction support and initializes indexes.

For [Render static sites](https://render.com/docs/static-sites), use separate roots `frontend` and `dashboard`, build command `npm ci && CI=false npm run build`, publish directory `build`, and an SPA fallback from `/*` to `/index.html` with status 200. The website has existing accessibility lint warnings, so this build setting permits warnings. Tests still run with CI enabled. Alternatively use separate [Vercel Create React App projects](https://vercel.com/docs/frameworks/frontend/create-react-app) with the corresponding root directories and [SPA rewrites](https://vercel.com/docs/routing/rewrites). Set the build environment accordingly. Ensure existing assets are served normally and direct visits to routes such as `/holdings` work.

## Database and environment

Use an Atlas cluster supporting transactions. Create a least-privilege database user with permissions for the application database and index creation. Restrict network access to the API's outbound addresses or use private connectivity. Obtain the driver URI from [Atlas connection setup](https://www.mongodb.com/docs/atlas/driver-connection/). Store it in the API secret manager as `MONGO_URL`. Escape special characters in credentials. Back up existing data before deployment.

Set the following API environment variables using your actual domains and secret manager. The domains below are illustrative.

```env
NODE_ENV=production
PORT=8080
MONGO_URL=<private Atlas connection string>
JWT_SECRET=<private random secret of at least 32 bytes>
ALLOWED_ORIGINS=https://finora.example.com,https://app.finora.example.com
TRUST_PROXY_HOPS=1
COOKIE_SAME_SITE=lax
MARKET_DATA_PROVIDER=demo
TWELVE_DATA_EXTERNAL_DISPLAY_APPROVED=false
TWELVE_DATA_NSE_APPROVED=false
```

Use the hosting platform's `PORT` when supplied. Set `TRUST_PROXY_HOPS` to the verified number of trusted proxy hops for the actual topology. Do not trust arbitrary forwarding headers. Keep `TWELVE_DATA_API_KEY` on the API only if external permissions have been obtained. See the Phase 3 guide for the remaining market settings.

Build the website with `REACT_APP_API_URL=https://api.finora.example.com` and `REACT_APP_DASHBOARD_URL=https://app.finora.example.com`. Build the dashboard with `REACT_APP_API_URL=https://api.finora.example.com` and `REACT_APP_FRONTEND_URL=https://finora.example.com`. These values are embedded at build time. Never put secrets in `REACT_APP_*` variables.

## Cookies and origins

Use HTTPS for all three services. Related subdomains under the same registered domain are generally same-site when using the same scheme. They remain different origins, so list both exact web origins in `ALLOWED_ORIGINS`. The API sets a host-only Secure, HttpOnly cookie with path `/` and SameSite=Lax by default. No shared cookie domain is required.

For genuinely cross-site deployments, `COOKIE_SAME_SITE=none` requires HTTPS and Secure cookies. Browser third-party-cookie restrictions can still prevent authentication. Prefer same-site hosting or a same-site reverse proxy. Verify login, refresh and logout in target browsers. Origin validation remains enabled for every state-changing request.

## Headers and operations

Helmet protects API responses. Configure static-host security headers separately. The website currently loads Bootstrap and Font Awesome from CDN hosts, and React/MUI uses inline styles. Test a Content Security Policy in report-only mode before enforcement. Allow only necessary script, style, font, image and API origins, and consider self-hosting the CDN assets. Do not use a blanket policy that blocks the applications.

Collect structured API logs and alert on readiness failures, elevated 5xx rates and authentication throttling. Logs contain generated request IDs, route patterns, status and duration. They exclude request bodies, cookies and query strings. Rate limiting and market caches are process-local. Multiple API instances need shared rate-limit coordination and provider quota management. Use a secret manager, rotate credentials, and restrict access to logs.

## Dependency review

Run `npm audit` and `npm audit --omit=dev` in each app. The non-forced audit fix updates compatible transitive packages in the React lockfiles. Significant findings remain in the Create React App/Webpack toolchain, including development-server dependencies. Static hosting does not run that development server, but build environments and dependencies still require protection. Do not expose the development server publicly. A compatible full remediation was not available from the non-forced fix. Assess a maintained build-tool migration separately before production release.

The Phase 4 audit reported 2 moderate backend findings in the development dependency tree and 0 with development dependencies omitted. Each React app reported 4 low, 45 moderate, 16 high and 1 critical finding, including with `--omit=dev` because the build toolchain is declared as a production dependency. The critical finding was in `websocket-driver`. These counts reflect the audit database at verification time. Review fresh reports before release.

## Release checks

Run the CI workflow, review the remaining audit findings, confirm backups and test the HTTPS browser flow with two accounts. Verify direct SPA routes, rejected unapproved origins, logout revocation, readiness and a demo trade. External market display must remain disabled until permissions and actual provider coverage are confirmed.
