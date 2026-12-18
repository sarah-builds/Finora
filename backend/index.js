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

async function start() {
  let config;
  try { config = loadConfig(); } catch (error) {
    console.error(`Invalid backend configuration: ${error.message}`);
    process.exit(1);
  }
  try {
    await mongoose.connect(config.mongoUrl);
    await verifyTransactionSupport();
    // Ensure the unique email index exists before accepting registrations.
    await Promise.all([User.init(), Wallet.init(), WalletTransaction.init(), HoldingsModel.init(), OrdersModel.init(), Watchlist.init(), PortfolioSnapshot.init()]);
  } catch {
    console.error("MongoDB must support transactions. Check the replica set connection and index permissions.");
    process.exit(1);
  }
  createApp(config, { quoteProvider: createMarketDataService(config.marketData) }).listen(config.port, () => console.log(`Finora API listening on port ${config.port}`));
}

start().catch(() => {
  console.error("Finora API could not start. Check required configuration and MongoDB connectivity.");
  process.exit(1);
});
