const mongoose = require("mongoose");
const { GuestSession } = require("../model/GuestSession");
const { User } = require("../model/User");
class SessionExpiredError extends Error {}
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
async function runOwnedTransaction(userId, work) {
  return runTransaction(async (session) => {
    // Serialize guest writes with cleanup. An expired or deleted guest cannot recreate records.
    const guest = await GuestSession.findOneAndUpdate(
      { _id: userId, isGuest: true, expiresAt: { $gt: new Date() } },
      { $inc: { writeFence: 1 } }, { session, returnDocument: "after" }
    );
    if (!guest && !await User.exists({ _id: userId }).session(session)) throw new SessionExpiredError();
    return work(session);
  });
}
module.exports = { runTransaction, runOwnedTransaction, SessionExpiredError, verifyTransactionSupport };
