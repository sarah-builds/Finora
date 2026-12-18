# Phase 2 paper trading

Finora executes simulated market orders using a server controlled catalogue. Prices are static examples and have no connection to an exchange. No bank transfer or payment service is involved.

## Configuration

The backend uses the Phase 1 environment settings. Add the following optional value to `backend/.env` if you want to change the starting balance.

```env
INITIAL_VIRTUAL_BALANCE_INR=100000
```

The default is ₹1,00,000. The value must be positive, with at most two decimal places. It applies when a wallet is first created. Changing it does not reset existing wallets. New registrations create a wallet and initial credit in the registration transaction. Existing users receive their wallet on first access.

MongoDB transactions require a replica set or sharded cluster. At startup the backend checks the server topology and initializes the required indexes. A standalone server causes startup to fail. The configured connection was checked with a read-only topology command and reported a replica set during implementation. The test suite also runs a real single member replica set in memory.

For a new local database, install MongoDB and start a separate replica set in a terminal. Choose a directory that does not contain another running database.

```powershell
New-Item -ItemType Directory -Force -Path D:\FinoraData\rs0
mongod --replSet rs0 --bind_ip localhost --port 27017 --dbpath D:\FinoraData\rs0
```

In another terminal, initialize it once.

```powershell
mongosh --host localhost --port 27017 --eval 'rs.initiate({_id:"rs0",members:[{_id:0,host:"localhost:27017"}]})'
mongosh --host localhost --port 27017 --eval 'rs.status()'
```

Wait for the member to become PRIMARY. Set `MONGO_URL=mongodb://localhost:27017/finora?replicaSet=rs0` in `backend/.env`. Stop any other server using port 27017 first. Existing data is not copied into the new directory. For an existing standalone database, back it up and follow MongoDB's replica set conversion procedure. Atlas replica set connection strings also work. Keep credentials in the backend environment.

No new packages are needed beyond the Phase 1 dependencies. The backend creates unique indexes for wallet ownership, order idempotency keys, holding symbols per user, and initial credits and order ledger links. Startup requires permission to create indexes. Resolve any duplicate indexed records through a reviewed backup and reconciliation process before starting.

## Run

Start MongoDB, then run these commands in separate terminals.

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

Use the Phase 1 localhost settings and open http://localhost:3000. Tests run with `npm test` in the backend and `npm test -- --watchAll=false --runInBand` in each React app. The backend tests start an isolated replica set and may download the MongoDB binary on the first run. They never load the configured database URI. Run `npm run build` in both React apps.

## Trading and API

The dashboard loads quotes from `GET /api/quotes`. Select Buy in the watchlist, or Sell from Holdings or the watchlist when shares are owned. Enter a whole quantity from 1 to 10,000 and review the indicative value. Confirmation submits the symbol, side and quantity with an idempotency key. The server obtains the price and user ID independently.

`POST /newOrder` and `POST /api/trades` accept `symbol`, `mode` and `qty`. The older `name` field is also accepted as a symbol. `POST /api/trades/sell` forces the sell side. All require the `Idempotency-Key` header and the Phase 1 session cookie. Client prices and user IDs are ignored. A repeated key with the same order returns the stored result. Reusing a key for different order details returns 409. A business rejection returns 422 and records a rejected order. Invalid input returns 400 without an order. Rejected orders have no financial ledger entry.

`GET /api/wallet` returns the available balance and totals. `GET /api/wallet/transactions` returns up to 100 entries and a `nextCursor` for subsequent requests. `GET /api/orders` returns the user's orders. `GET /allholdings` returns the user's holdings with current demo prices and calculated values. `GET /allposition` retains the existing positions semantics. All endpoints require authentication.

## Precision and consistency

Prices, balances, order totals and holding cost bases are stored as integer paise. The displayed average is total cost divided by quantity. A buy adds its full cost to the holding cost basis. A partial sale allocates cost proportionally, rounded to the nearest paisa with halves rounded up. The remaining cost is the original cost less the allocated amount. A final sale consumes the remaining cost. This can move the displayed average by a fraction of a paisa after a partial sale.

Realized P&L is sale proceeds less allocated cost. Unrealized P&L is the current demo value less remaining cost. Return percentage uses remaining cost as the denominator. Monetary totals are calculated on the server. The rupee fields on orders and holdings remain available for compatibility.

Wallet changes, holding changes, executed orders and ledger entries commit in one MongoDB transaction. Unique indexes and transaction retries handle concurrent requests. The ledger is append only through the application. A failed operation leaves the financial records unchanged. If a response is lost, use Check order in the dialog to retry the same key. If the dialog has been closed, inspect Orders before submitting again.

Existing records without an owner remain inaccessible. Existing owned holdings matching a catalogue name can be converted to the new cost basis on their first trade. Records with incomplete values or duplicate names need manual reconciliation. Existing orders without execution status appear as legacy orders. Positions remain separate and are not generated by paper market trades.

## Manual checks

1. Register a new account and open Funds. Verify the initial balance is ₹1,00,000 and there is one initial credit.
2. Buy 2 INFY at the displayed ₹1,555.45. The estimated cost is ₹3,110.90 and the remaining balance is ₹96,889.10.
3. Open Holdings and confirm quantity 2 and average ₹1,555.45. Sell 1 share. The balance becomes ₹98,444.55 and one share remains.
4. Sell the last share. The holding disappears while both orders and their ledger entries remain.
5. Attempt to buy more than the available balance. Confirm the order is rejected and the balance stays unchanged.
6. Sign in with a second account. Confirm its wallet, holdings and history are independent.
7. Refresh the dashboard and confirm the session and balances persist.

## Scope

Prices are static demo quotes. Live quotes, limit order monitoring, pending order cancellation, intraday positions and brokerage integration are outside Phase 2. Orders execute immediately or are rejected.
