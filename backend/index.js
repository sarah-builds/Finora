require("dotenv").config();

const mongoose = require("mongoose");
const { loadConfig } = require("./config");
const { createApp } = require("./app");
const { User } = require("./model/User");
const { Wallet } = require("./model/Wallet");
const { WalletTransaction } = require("./model/WalletTransaction");
const { HoldingsModel } = require("./model/HoldingsModel");
const { OrdersModel } = require("./model/OrdersModel");
const { verifyTransactionSupport } = require("./services/transactions");
const { createMarketDataService } = require("./market/marketDataService");
const { Watchlist } = require("./model/Watchlist");
const { PortfolioSnapshot } = require("./model/PortfolioSnapshot");
const { GuestSession } = require("./model/GuestSession");
const { BacktestRun } = require("./model/BacktestRun");
const { cleanupExpiredGuests } = require("./services/guestService");

function startupErrorDetails(error) {
  const secrets = Object.entries(process.env)
    .filter(([name, value]) => value && /MONGO|DATABASE|DB_|USER|PASS|SECRET|TOKEN|API[_-]?KEY|CREDENTIAL|PRIVATE|AUTH/i.test(name))
    .map(([, value]) => value);
  if (process.env.MONGO_URL) {
    secrets.push(process.env.MONGO_URL);
    try {
      const uri = new URL(process.env.MONGO_URL);
      for (const credential of [uri.username, uri.password]) {
        if (!credential) continue;
        secrets.push(credential);
        try { secrets.push(decodeURIComponent(credential)); } catch { /* Keep the encoded form. */ }
      }
    } catch { /* The URI validation error itself must not expose its value. */ }
  }
  const redact = (value) => {
    let text = value == null ? "" : String(value);
    for (const secret of [...new Set(secrets)].sort((a, b) => b.length - a.length)) {
      if (secret.length >= 3) text = text.split(secret).join("[REDACTED]");
    }
    return text;
  };
  return {
    name: redact(error?.name || "Error"),
    code: redact(error?.code),
    codeName: redact(error?.codeName),
    message: redact(error?.message || error),
  };
}

function logStartupFailure(stage, error, diagnostics = {}) {
  console.error(`MongoDB startup ${stage} failed: ${JSON.stringify({ ...startupErrorDetails(error), ...diagnostics })}`);
}

async function transactionHelloPresence() {
  try {
    const hello = await mongoose.connection.db.admin().command({ hello: 1 });
    return {
      helloResponseReceived: true,
      hasSetName: Object.prototype.hasOwnProperty.call(hello, "setName"),
      hasMsg: Object.prototype.hasOwnProperty.call(hello, "msg"),
      hasLogicalSessionTimeoutMinutes: Object.prototype.hasOwnProperty.call(hello, "logicalSessionTimeoutMinutes"),
    };
  } catch {
    return {
      helloResponseReceived: false,
      hasSetName: false,
      hasMsg: false,
      hasLogicalSessionTimeoutMinutes: false,
    };
  }
}

async function start() {
  let config;
  try { config = loadConfig(); } catch (error) {
    console.error(`Invalid backend configuration: ${error.message}`);
    process.exit(1);
  }
  try {
    await mongoose.connect(config.mongoUrl, { serverSelectionTimeoutMS: 5000 });
  } catch (error) {
    logStartupFailure("connection", error);
    process.exit(1);
  }
  try {
    await verifyTransactionSupport();
  } catch (error) {
    logStartupFailure("transaction support verification", error, await transactionHelloPresence());
    process.exit(1);
  }
  try {
    // Ensure the unique email index exists before accepting registrations.
    await Promise.all([User.init(), Wallet.init(), WalletTransaction.init(), HoldingsModel.init(), OrdersModel.init(), Watchlist.init(), PortfolioSnapshot.init(), GuestSession.init(), BacktestRun.createIndexes()]);
  } catch (error) {
    logStartupFailure("model index initialization", error);
    process.exit(1);
  }
  const server = createApp({ ...config, requestLogging: true }, { quoteProvider: createMarketDataService(config.marketData) })
    .listen(config.port, () => console.log(`Finora API listening on port ${config.port}`));
  let cleaning = false;
  async function cleanGuests() {
    if (cleaning) return;
    cleaning = true;
    try {
      for (let n = 0; n < 4; n++) if (await cleanupExpiredGuests() < 25) break;
    } catch { console.error("Expired guest cleanup failed."); }
    finally { cleaning = false; }
  }
  void cleanGuests();
  const cleanupTimer = setInterval(cleanGuests, config.guestCleanupSeconds * 1000);
  cleanupTimer.unref();
  for (const signal of ["SIGTERM", "SIGINT"]) process.once(signal, () => {
    clearInterval(cleanupTimer);
    server.close(async () => { await mongoose.disconnect(); process.exit(0); });
  });
}

start().catch(() => {
  console.error("Finora API could not start. Check required configuration and MongoDB connectivity.");
  process.exit(1);
});
