require("dotenv").config();

const mongoose = require("mongoose");
const { loadConfig } = require("./config");
const { createApp } = require("./app");
const { User } = require("./model/User");

async function start() {
  let config;
  try { config = loadConfig(); } catch (error) {
    console.error(`Invalid backend configuration: ${error.message}`);
    process.exit(1);
  }
  try {
    await mongoose.connect(config.mongoUrl);
    // Ensure the unique email index exists before accepting registrations.
    await User.init();
  } catch {
    console.error("MongoDB connection or index initialization failed. Check MONGO_URL and database access.");
    process.exit(1);
  }
  createApp(config).listen(config.port, () => console.log(`Finora API listening on port ${config.port}`));
}

start().catch(() => {
  console.error("Finora API could not start. Check required configuration and MongoDB connectivity.");
  process.exit(1);
});
