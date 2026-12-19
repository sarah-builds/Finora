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
const { cleanupExpiredGuests } = require("./services/guestService");

async function start() {
  let config;
  try { config = loadConfig(); } catch (error) {
    console.error(`Invalid backend configuration: ${error.message}`);
    process.exit(1);
  }
  try {
    await mongoose.connect(config.mongoUrl, { serverSelectionTimeoutMS: 5000 });
    await verifyTransactionSupport();
    // Ensure the unique email index exists before accepting registrations.
    await Promise.all([User.init(), Wallet.init(), WalletTransaction.init(), HoldingsModel.init(), OrdersModel.init(), Watchlist.init(), PortfolioSnapshot.init(), GuestSession.init()]);
  } catch {
    console.error("MongoDB must support transactions. Check the replica set connection and index permissions.");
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
