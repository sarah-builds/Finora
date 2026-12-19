const { Types } = require("mongoose");
const { HoldingsModel } = require("../model/HoldingsModel");
const { OrdersModel } = require("../model/OrdersModel");
const { WalletTransaction } = require("../model/WalletTransaction");
const { PortfolioSnapshot } = require("../model/PortfolioSnapshot");
const { ensureWallet } = require("./walletService");
const { runOwnedTransaction } = require("./transactions");
const { instrument } = require("../market/catalogue");
const { assertSafe } = require("./financialMath");
const { legacyCost } = require("./tradingService");

function financialDate(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
  const part = (type) => parts.find((p) => p.type === type).value;
  return part("year") + "-" + part("month") + "-" + part("day");
}
async function portfolioOverview(userId, config, quotes) {
  const observedAt = new Date();
  const data = await runOwnedTransaction(userId, async (session) => {
    const wallet = await ensureWallet(userId, config, session);
    const holdings = await HoldingsModel.find({ userId }).session(session).lean();
    const realized = await OrdersModel.aggregate([
      { $match: { userId: new Types.ObjectId(userId), mode: "SELL", status: "EXECUTED" } },
      { $group: { _id: null, total: { $sum: "$realizedPnlPaise" } } },
    ]).session(session);
    const recentOrders = await OrdersModel.find({ userId }).sort({ _id: -1 }).limit(5).session(session).lean();
    const ledger = await WalletTransaction.aggregate([
      { $match: { userId: new Types.ObjectId(userId), walletId: wallet._id } },
      { $group: { _id: "$type", total: { $sum: "$amountPaise" } } },
    ]).session(session);
    return { wallet, holdings, realized: realized[0]?.total || 0, recentOrders, ledger };
  });
  const symbols = data.holdings.map((h) => h.symbol || instrument(h.name)?.symbol).filter(Boolean);
  const values = await quotes.getQuotes([...new Set(symbols)]);
  const bySymbol = new Map(values.map((q) => [q.symbol, q]));
  let cost = 0, value = 0, valid = true;
  const positions = data.holdings.map((h) => {
    const symbol = h.symbol || instrument(h.name)?.symbol;
    const quote = bySymbol.get(symbol);
    if (!Number.isSafeInteger(h.qty) || h.qty <= 0 || (!Number.isSafeInteger(h.costBasisPaise) && !Number.isFinite(h.avg))) {
      valid = false; return { symbol, name: h.name, qty: h.qty, valid: false };
    }
    const basis = legacyCost(h);
    cost = assertSafe(cost + basis);
    const priced = quote && quote.tradeable === true && Number.isSafeInteger(quote.pricePaise) && quote.pricePaise > 0;
    if (!priced) { valid = false; return { symbol, name: h.name, qty: h.qty, costBasisPaise: basis, valid: false }; }
    const marketValue = assertSafe(quote.pricePaise * h.qty);
    value = assertSafe(value + marketValue);
    return { symbol, name: h.name, qty: h.qty, costBasisPaise: basis, marketValuePaise: marketValue,
      pnlPaise: marketValue - basis, returnPercent: basis ? (marketValue - basis) / basis * 100 : null,
      quote, valid: true };
  });
  const unrealized = valid ? value - cost : null;
  const combined = valid ? data.realized + unrealized : null;
  return { observedAt, investedCostPaise: valid || positions.every((p) => p.costBasisPaise != null) ? cost : null,
    portfolioValuePaise: valid ? value : null, walletBalancePaise: data.wallet.availableBalancePaise,
    initialBalancePaise: data.wallet.initialBalancePaise, realizedPnlPaise: data.realized,
    unrealizedPnlPaise: unrealized, combinedPnlPaise: combined,
    totalAssetValuePaise: valid ? assertSafe(value + data.wallet.availableBalancePaise) : null,
    combinedReturnPercent: combined == null || !data.wallet.initialBalancePaise ? null : combined / data.wallet.initialBalancePaise * 100,
    valuationComplete: valid, positions, recentOrders: data.recentOrders,
    ledgerTotals: Object.fromEntries(data.ledger.map((row) => [row._id, row.total])),
    source: quotes.getProviderStatus?.().provider || "unknown",
    sourceTimestamps: [...new Set(values.filter((q) => q.timestamp).map((q) => q.timestamp))] };
}
function allocation(overview) {
  if (!overview.valuationComplete || !overview.portfolioValuePaise) return [];
  const rows = overview.positions.map((p) => {
    const exact = p.marketValuePaise / overview.portfolioValuePaise * 10000;
    return { symbol: p.symbol, name: p.name, valuePaise: p.marketValuePaise, units: Math.floor(exact), remainder: exact % 1 };
  });
  let remaining = 10000 - rows.reduce((n, r) => n + r.units, 0);
  for (const row of [...rows].sort((a, b) => b.remainder - a.remainder)) {
    if (remaining-- <= 0) break;
    row.units++;
  }
  for (const row of rows) { row.percent = row.units / 100; delete row.units; delete row.remainder; }
  return rows;
}
function performers(overview) {
  if (!overview.valuationComplete) return { best: [], worst: [], highestValue: [], positive: [], negative: [] };
  const rows = overview.positions.filter((p) => p.valid);
  const ranked = rows.filter((p) => p.returnPercent != null);
  return { best: [...ranked].sort((a, b) => b.returnPercent - a.returnPercent).slice(0, 5),
    worst: [...ranked].sort((a, b) => a.returnPercent - b.returnPercent).slice(0, 5),
    highestValue: [...rows].sort((a, b) => b.marketValuePaise - a.marketValuePaise).slice(0, 5),
    positive: rows.filter((p) => p.pnlPaise > 0).sort((a, b) => b.pnlPaise - a.pnlPaise).slice(0, 5),
    negative: rows.filter((p) => p.pnlPaise < 0).sort((a, b) => a.pnlPaise - b.pnlPaise).slice(0, 5) };
}
async function recordSnapshot(userId, config, quotes, suppliedOverview) {
  const overview = suppliedOverview || await portfolioOverview(userId, config, quotes);
  if (!overview.valuationComplete) return null;
  const observedAt = overview.observedAt;
  const snapshotDate = financialDate(observedAt);
  const fields = { observedAt, portfolioValuePaise: overview.portfolioValuePaise, investedCostPaise: overview.investedCostPaise,
    walletBalancePaise: overview.walletBalancePaise, realizedPnlPaise: overview.realizedPnlPaise,
    unrealizedPnlPaise: overview.unrealizedPnlPaise, totalAssetValuePaise: overview.totalAssetValuePaise,
    source: overview.source, sourceTimestamps: overview.sourceTimestamps };
  return runOwnedTransaction(userId, async (session) => {
    const existing = await PortfolioSnapshot.findOne({ userId, snapshotDate }).session(session);
    if (existing && existing.observedAt >= observedAt) return existing;
    if (existing) { Object.assign(existing, fields); return existing.save({ session }); }
    const [created] = await PortfolioSnapshot.create([{ userId, snapshotDate, ...fields }], { session });
    return created;
  });
}
module.exports = { financialDate, portfolioOverview, allocation, performers, recordSnapshot };
