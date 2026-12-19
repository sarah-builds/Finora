# Guest paper trading

## Experience

The website at `http://localhost:3000` offers Try Demo and Try Paper Trading. The dashboard is at `http://localhost:3001`. These origins come from `REACT_APP_DASHBOARD_URL` in `frontend/.env.local` and `REACT_APP_FRONTEND_URL` in `dashboard/.env.local`. Both applications use `REACT_APP_API_URL` for the API.

Try Demo checks the existing session first. A registered user opens the dashboard with their existing account. A guest resumes the existing session. An unauthenticated visitor creates a guest session. Opening the dashboard directly displays Log In, Sign Up and Continue as Guest. Refreshing never creates a guest automatically.

The dashboard navigation contains Overview, Watchlist, Holdings, Orders, Funds and Analytics. The logo links to the website. Visit Website and Logout are in the profile menu. The old Positions URL redirects to Holdings. Existing position records remain untouched.

## Identity and permissions

The API creates a random MongoDB ObjectId in the separate `GuestSession` collection and initializes a wallet with ₹1,00,000 and one initial ledger credit in the same transaction. Guest funds use this fixed amount regardless of the registered-account starting balance setting.

The API signs a 24-hour guest JWT and sets the same HttpOnly cookie used for registered sessions. Production cookies remain Secure and follow the configured SameSite policy. The signed token identifies the guest type. The API checks the guest record, expiry and session version on each authenticated request. The browser cannot choose an identity.

Guests use the same authenticated, owner-scoped trading, watchlist, wallet and analytics services as registered users. Guests have no password or email and cannot log in through the registered-account endpoint. Registration creates a new permanent account and wallet. Guest records never transfer. Logging out revokes the guest session immediately. The old guest data remains eligible for cleanup at its original expiry.

## Retention and cleanup

Access expires 24 hours after creation, even if cleanup has not run. The API checks expiry against the database. Guest-owned writes are fenced against cleanup and expiry. An expired session cannot recreate records.

The API runs cleanup at startup and periodically while the process is running. Each expired guest is verified and removed together with its wallet, ledger, holdings, positions, orders, watchlist and snapshots in one transaction. Registered users are explicitly checked and excluded. Cleanup uses bounded batches and can resume after a failure. The cleanup interval is not a precise deletion deadline.

For sleeping or serverless hosting, schedule `npm run cleanup:guests` from `backend` against the same database using a reliable external scheduler. Monitor cleanup failures and backlog. Database backups can retain deleted records until their own retention period ends. No MongoDB TTL index deletes the guest document alone.

## Configuration

The optional settings in `backend/.env` are

```env
GUEST_CREATION_RATE_LIMIT=10
GUEST_CLEANUP_INTERVAL_SECONDS=60
```

Creation is limited per IP to the configured number of requests per 15 minutes. The limiter is process-local. Multiple API instances need shared rate limiting and correctly configured `TRUST_PROXY_HOPS`. The cleanup interval accepts 10–3600 seconds. The creation limit accepts 1–1000. Guest lifetime is fixed at 24 hours.

## Manual verification

1. Open the website in a private browser window and select Try Demo. Confirm the dashboard shows Guest Demo and ₹1,00,000.
2. Refresh. Search for Infosys, add and remove it from Watchlist, then open its stock details.
3. Buy two shares, sell one, and inspect Holdings, Orders, Funds and Analytics.
4. Open a second private browser profile and start another demo. Confirm its balance, watchlist and history are independent.
5. Select Create permanent account from the guest profile. Read the transfer notice, register, and verify the new account has a fresh wallet and no guest history.
6. Log out and sign in again. Confirm the registered wallet persists. Log out of the second guest and confirm its old session cannot access private APIs.
7. For expiry testing, use the isolated automated tests. They expire a guest, run cleanup and verify registered and other guest records remain.
