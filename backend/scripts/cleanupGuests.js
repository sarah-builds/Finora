require("dotenv").config();
const mongoose = require("mongoose");
const { loadConfig } = require("../config");
const { verifyTransactionSupport } = require("../services/transactions");
const { cleanupExpiredGuests } = require("../services/guestService");

async function main() {
  const config = loadConfig();
  await mongoose.connect(config.mongoUrl, { serverSelectionTimeoutMS: 5000 });
  await verifyTransactionSupport();
  let total = 0;
  for (;;) {
    const count = await cleanupExpiredGuests();
    total += count;
    if (count < 25) break;
  }
  console.log(`Expired guest cleanup completed. Removed ${total} sessions.`);
}
main().catch(() => { console.error("Guest cleanup failed."); process.exitCode = 1; })
  .finally(() => mongoose.disconnect());
