const { OrdersModel } = require("../model/OrdersModel");
const { HoldingsModel } = require("../model/HoldingsModel");
const { WalletTransaction } = require("../model/WalletTransaction");
const { runOwnedTransaction } = require("./transactions");
const { getWallet, ensureWallet } = require("./walletService");
const { assertSafe, allocateCost } = require("./financialMath");

class TradeError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
function parseTrade(body, key, forcedMode) {
  const symbol = typeof (body.symbol || body.name) === "string" ? (body.symbol || body.name).trim().toUpperCase() : "";
  const mode = forcedMode || body.mode;
  const raw = body.qty ?? body.quantity;
  const qty = typeof raw === "number" ? raw : typeof raw === "string" && /^\d+$/.test(raw) ? Number(raw) : NaN;
  if (!/^[A-Z0-9&]{1,24}$/.test(symbol) || !["BUY", "SELL"].includes(mode) ||
      !Number.isSafeInteger(qty) || qty < 1 || qty > 10000) {
    throw new TradeError(400, "Enter a supported symbol, BUY or SELL, and a quantity from 1 to 10000.");
  }
  if (typeof key !== "string" || !/^[A-Za-z0-9_-]{16,128}$/.test(key)) {
    throw new TradeError(400, "A valid Idempotency-Key header is required.");
  }
  return { symbol, mode, qty, key };
}
function legacyCost(holding) {
  if (Number.isSafeInteger(holding.costBasisPaise)) return holding.costBasisPaise;
  const cost = Math.round((holding.avg || 0) * holding.qty * 100);
  return assertSafe(cost);
}
async function findHolding(userId, quote, session) {
  const current = await HoldingsModel.findOne({ userId, symbol: quote.symbol }).session(session);
  if (current) {
    if (!Number.isSafeInteger(current.qty) || current.qty <= 0 ||
        !Number.isSafeInteger(current.costBasisPaise) || current.costBasisPaise < 0) {
      throw new TradeError(409, "This holding needs reconciliation before trading.");
    }
    return current;
  }
  const legacy = await HoldingsModel.find({ userId, symbol: { $exists: false }, name: quote.name }).session(session).limit(2);
  if (legacy.length > 1) throw new TradeError(409, "This holding needs reconciliation before trading.");
  if (!legacy.length) return null;
  const holding = legacy[0];
  if (!Number.isSafeInteger(holding.qty) || holding.qty <= 0 || !Number.isFinite(holding.avg) || holding.avg < 0) {
    throw new TradeError(409, "This holding needs reconciliation before trading.");
  }
  holding.symbol = quote.symbol;
  holding.costBasisPaise = legacyCost(holding);
  return holding;
}
async function executeTrade(userId, trade, config, quoteProvider) {
  const { symbol, mode, qty, key } = trade;
  const previousOrder = await OrdersModel.findOne({ userId, idempotencyKey: key });
  if (previousOrder) {
    if (previousOrder.symbol !== symbol || previousOrder.mode !== mode || previousOrder.qty !== qty) {
      throw new TradeError(409, "This idempotency key belongs to a different order.");
    }
    return previousOrder;
  }
  const quote = await quoteProvider.getQuote(symbol);
  if (!quote) throw new TradeError(400, "Unsupported stock symbol.");
  if (quote.tradeable === false || !Number.isSafeInteger(quote.pricePaise) || quote.pricePaise <= 0) {
    throw new TradeError(503, "A sufficiently fresh execution quote is unavailable.");
  }
  const totalPaise = assertSafe(quote.pricePaise * qty);
  const quoteMetadata = { quoteProvider: quote.provider, quoteTimestamp: quote.timestamp, quoteFreshness: quote.freshness };
  // Initialize existing accounts independently of trade outcomes.
  await getWallet(userId, config);
  return runOwnedTransaction(userId, async (session) => {
    const previous = await OrdersModel.findOne({ userId, idempotencyKey: key }).session(session);
    if (previous) {
      if (previous.symbol !== symbol || previous.mode !== mode || previous.qty !== qty) {
        throw new TradeError(409, "This idempotency key belongs to a different order.");
      }
      return previous;
    }
    const wallet = await ensureWallet(userId, config, session);
    const holding = await findHolding(userId, quote, session);
    const reject = async (reason) => {
      const [order] = await OrdersModel.create([{ userId, symbol, name: quote.name, mode, qty,
        price: quote.pricePaise / 100, pricePaise: quote.pricePaise, totalPaise, ...quoteMetadata,
        status: "REJECTED", rejectionReason: reason, idempotencyKey: key }], { session });
      return order;
    };
    if (mode === "BUY" && wallet.availableBalancePaise < totalPaise) return reject("Insufficient virtual funds.");
    if (mode === "SELL" && (!holding || holding.qty < qty)) return reject("Insufficient shares to sell.");
    if (mode === "BUY" && (holding?.qty || 0) + qty > 1000000) return reject("Maximum holding quantity exceeded.");
    let realizedPnlPaise;
    if (mode === "BUY") {
      wallet.availableBalancePaise -= totalPaise;
      const target = holding || new HoldingsModel({ userId, symbol, name: quote.name, qty: 0, costBasisPaise: 0 });
      target.costBasisPaise = assertSafe((holding ? legacyCost(holding) : 0) + totalPaise);
      target.qty += qty;
      target.avg = target.costBasisPaise / target.qty / 100;
      target.price = quote.pricePaise / 100;
      await target.save({ session });
    } else {
      const cost = legacyCost(holding);
      const allocated = allocateCost(cost, qty, holding.qty);
      realizedPnlPaise = totalPaise - allocated;
      wallet.availableBalancePaise = assertSafe(wallet.availableBalancePaise + totalPaise);
      holding.qty -= qty;
      holding.costBasisPaise = cost - allocated;
      if (holding.qty === 0) await HoldingsModel.deleteOne({ _id: holding._id, userId }, { session });
      else {
        holding.avg = holding.costBasisPaise / holding.qty / 100;
        holding.price = quote.pricePaise / 100;
        await holding.save({ session });
      }
    }
    await wallet.save({ session });
    const [order] = await OrdersModel.create([{ userId, symbol, name: quote.name, mode, qty,
      price: quote.pricePaise / 100, pricePaise: quote.pricePaise, totalPaise, ...quoteMetadata, status: "EXECUTED",
      executedAt: new Date(), realizedPnlPaise, idempotencyKey: key }], { session });
    await WalletTransaction.create([{ userId, walletId: wallet._id, orderId: order._id,
      type: mode === "BUY" ? "BUY_DEBIT" : "SELL_CREDIT", amountPaise: totalPaise,
      balanceAfterPaise: wallet.availableBalancePaise, description: mode + " " + symbol + " x " + qty }], { session });
    return order;
  });
}
module.exports = { TradeError, parseTrade, executeTrade, legacyCost };
