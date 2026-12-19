const { GuestSession } = require("../model/GuestSession");
const { User } = require("../model/User");
const { Wallet } = require("../model/Wallet");
const { WalletTransaction } = require("../model/WalletTransaction");
const { HoldingsModel } = require("../model/HoldingsModel");
const { PositionsModel } = require("../model/PositionsModel");
const { OrdersModel } = require("../model/OrdersModel");
const { Watchlist } = require("../model/Watchlist");
const { PortfolioSnapshot } = require("../model/PortfolioSnapshot");
const { ensureWallet } = require("./walletService");
const { runTransaction } = require("./transactions");

const GUEST_SECONDS = 24 * 60 * 60;
const GUEST_BALANCE_PAISE = 10000000;
const safeGuest = (guest) => ({ id: String(guest._id), name: "Guest", isGuest: true, expiresAt: guest.expiresAt });

async function createGuest() {
  return runTransaction(async (session) => {
    const expiresAt = new Date(Date.now() + GUEST_SECONDS * 1000);
    const guest = new GuestSession({ expiresAt });
    if (await User.exists({ _id: guest._id }).session(session)) throw new Error("Identity collision");
    await guest.save({ session });
    await ensureWallet(guest._id, { initialBalancePaise: GUEST_BALANCE_PAISE }, session);
    return guest;
  });
}

async function cleanupExpiredGuests({ now = new Date(), limit = 25 } = {}) {
  const candidates = await GuestSession.find({ isGuest: true, expiresAt: { $lte: now } })
    .sort({ expiresAt: 1 }).limit(limit).select("_id").lean();
  let removed = 0;
  for (const candidate of candidates) {
    const deleted = await runTransaction(async (session) => {
      const guest = await GuestSession.findOneAndUpdate(
        { _id: candidate._id, isGuest: true, expiresAt: { $lte: now } },
        { $inc: { writeFence: 1 } }, { session, returnDocument: "after" }
      );
      if (!guest || await User.exists({ _id: guest._id }).session(session)) return false;
      const filter = { userId: guest._id };
      // The ledger is immutable through the application. Only this expired-guest cleanup
      // may remove its rows, after verifying the guest identity in the same transaction.
      await WalletTransaction.collection.deleteMany(filter, { session });
      for (const model of [HoldingsModel, PositionsModel, OrdersModel, Watchlist, PortfolioSnapshot, Wallet]) {
        await model.deleteMany(filter, { session });
      }
      await GuestSession.deleteOne({ _id: guest._id, isGuest: true }, { session });
      return true;
    });
    if (deleted) removed++;
  }
  return removed;
}

module.exports = { GUEST_SECONDS, GUEST_BALANCE_PAISE, safeGuest, createGuest, cleanupExpiredGuests };
