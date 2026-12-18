const mongoose = require("mongoose");
async function runTransaction(work) {
  for (let attempt = 0; attempt < 6; attempt++) {
    const session = await mongoose.startSession();
    try {
      return await session.withTransaction(() => work(session), {
        readConcern: { level: "snapshot" }, writeConcern: { w: "majority" }, readPreference: "primary",
      });
    } catch (error) {
      // Concurrent wallet, holding or order creation can race on a unique index.
      const retryableDuplicate = error.code === 11000 && error.keyPattern &&
        ("userId" in error.keyPattern || "idempotencyKey" in error.keyPattern);
      if (!retryableDuplicate || attempt === 5) throw error;
    } finally { await session.endSession(); }
  }
}
async function verifyTransactionSupport() {
  const hello = await mongoose.connection.db.admin().command({ hello: 1 });
  if (!hello.logicalSessionTimeoutMinutes || (!hello.setName && hello.msg !== "isdbgrid")) {
    throw new Error("MongoDB must be a replica set or sharded cluster for transactions");
  }
}
module.exports = { runTransaction, verifyTransactionSupport };
