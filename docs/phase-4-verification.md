# Phase 4 browser and release checklist

The [guest paper-trading guide](guest-paper-trading.md) covers the current guest access screen and simplified navigation.

Use a local replica set and demo market mode. Run the three applications as described in the README. Use two newly registered test accounts.

## Navigation and sessions

- Open the website and visit Home, About, Features and Pricing. Check the mobile menu at a narrow viewport.
- Select Try Demo. Verify the dashboard opens a guest session in the same tab. Open the dashboard directly without a session to check the access screen.
- Follow Sign Up, register, and confirm the dashboard opens. Sign out and repeat using Login.
- Visit a protected dashboard route directly while signed out. Sign in and confirm the original allowed route opens.
- Refresh the dashboard. Confirm the session remains active.
- Open Login and Sign Up while signed in. Confirm both return to the dashboard.
- Select the dashboard logo and Back to Website. Confirm both open the website in the same tab.
- Sign out from the profile menu. Use Back and refresh a protected route. Confirm the dashboard requires login.
- In a test environment, expire the cookie or session and request a protected page. Confirm the login redirect and no private content.
- Try a login URL with `returnTo=https://evil.example` and with `returnTo=//evil.example`. Confirm the destination stays on the configured dashboard.

## Security and financial regression

- In browser developer tools, inspect the session cookie for HttpOnly and SameSite. On HTTPS production, also verify Secure.
- Confirm private API requests without a session return 401. Verify a copied test session stops working after logout.
- Check an unapproved Origin and a state-changing request without Origin. Both should return 403.
- Confirm repeated failed login attempts are throttled. Inspect responses and server logs for accidental secrets.
- With account A, add a watchlist stock, buy shares, then sell part of the holding. Verify the wallet, ledger, cost basis and P&L.
- Attempt an unaffordable buy and an oversell. Confirm no balance or holding changes. Retry an order using the same idempotency key and verify it executes only once.
- Sign in as account B. Check that wallet, orders, holdings, watchlist, analytics and snapshots are independent.
- Confirm demo labels and timestamps on quotes and charts. Check unavailable data states with the provider disabled or mocked in tests.
- Stop the API in development. Confirm the UI shows an error or retry state and recovers after restarting it.

## Deployment

- Check `/health` and `/ready` and verify readiness returns 503 when the database is unavailable.
- Check HTTPS, exact allowed origins, SPA refresh routes, cookie behavior and static security headers on the actual domains.
- Review the GitHub Actions jobs and current dependency audit reports before release.
