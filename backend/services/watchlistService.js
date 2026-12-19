const { Watchlist } = require("../model/Watchlist");
const { User } = require("../model/User");
const { instrument } = require("../market/catalogue");
const { MarketError } = require("../market/errors");
const { runOwnedTransaction } = require("./transactions");

async function changeWatchlist(userId, symbol, add, limit = 50) {
  const i = instrument(symbol);
  if (!i || !i.active) throw new MarketError("Unsupported instrument.", 400);
  return runOwnedTransaction(userId, async (session) => {
    // Serialize changes for this user so concurrent additions cannot exceed the limit.
    await User.updateOne({ _id: userId }, { $inc: { watchlistVersion: 1 } }, { session });
    const existing = await Watchlist.findOne({ userId, symbol: i.symbol }).session(session);
    if (add && !existing) {
      if (await Watchlist.countDocuments({ userId }).session(session) >= limit) throw new MarketError("Watchlist limit reached.", 409);
      await Watchlist.create([{ userId, symbol: i.symbol, exchange: i.exchange }], { session });
    } else if (!add && existing) {
      await Watchlist.deleteOne({ _id: existing._id, userId }, { session });
    }
    return { symbol: i.symbol, saved: add };
  });
}
async function getWatchlist(userId, quotes) {
  const rows = await Watchlist.find({ userId }).sort({ createdAt: 1, _id: 1 }).lean();
  const prices = await quotes.getQuotes(rows.map((r) => r.symbol));
  const bySymbol = new Map(prices.map((q) => [q.symbol, q]));
  return rows.map((r) => ({ ...r, instrument: instrument(r.symbol), quote: bySymbol.get(r.symbol) || null }));
}
module.exports = { changeWatchlist, getWatchlist };
