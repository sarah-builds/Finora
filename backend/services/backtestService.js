const STRATEGY = Object.freeze({ name: "sma-crossover", fastPeriod: 20, slowPeriod: 50, longOnly: true,
  brokeragePaise: 0, slippagePaise: 0, execution: "next-open", positionSizing: "all-available-cash" });
const MIN_CANDLES = STRATEGY.slowPeriod + 2;
const MAX_CANDLES = 2000;
class BacktestError extends Error {
  constructor(message) { super(message); this.status = 400; }
}
function safe(value) {
  if (!Number.isSafeInteger(value)) throw new BacktestError("Dataset values exceed supported accounting precision.");
  return value;
}
function simpleMovingAverage(values, period) {
  if (!Number.isInteger(period) || period < 1) throw new BacktestError("Invalid moving average period.");
  let sum = 0;
  return values.map((value, i) => {
    sum += value;
    if (i >= period) sum -= values[i - period];
    return i < period - 1 ? null : sum / period;
  });
}
function runBacktest(candles, initialCapitalPaise) {
  if (!Number.isSafeInteger(initialCapitalPaise) || initialCapitalPaise < 1 || initialCapitalPaise > 1e12) {
    throw new BacktestError("Starting capital must be between 1 paise and ₹10,000,000,000.");
  }
  if (!Array.isArray(candles) || candles.length < MIN_CANDLES) {
    throw new BacktestError(`At least ${MIN_CANDLES} candles are required for SMA 20/50 and next-open execution.`);
  }
  if (candles.length > MAX_CANDLES) throw new BacktestError("Dataset exceeds 2,000 candles.");
  candles.forEach((c, i) => {
    const prices = [c.openPaise, c.highPaise, c.lowPaise, c.closePaise];
    if (!prices.every((v) => Number.isSafeInteger(v) && v > 0 && v <= 1e12) || c.highPaise < Math.max(c.openPaise, c.closePaise) ||
        c.lowPaise > Math.min(c.openPaise, c.closePaise) || !Number.isFinite(Date.parse(c.timestamp)) ||
        (i && Date.parse(c.timestamp) <= Date.parse(candles[i - 1].timestamp))) {
      throw new BacktestError("Dataset must contain ordered, valid OHLC candles.");
    }
  });
  const closes = candles.map((c) => c.closePaise);
  const fast = simpleMovingAverage(closes, STRATEGY.fastPeriod), slow = simpleMovingAverage(closes, STRATEGY.slowPeriod);
  let cash = initialCapitalPaise, shares = 0, entry = 0, realized = 0, peak = cash, maxDrawdown = 0;
  let pending = null;
  const trades = [], curve = [], prices = [];
  for (let i = 0; i < candles.length; i++) {
    const c = candles[i];
    if (pending === "BUY" && shares === 0) {
      const qty = Math.floor(cash / c.openPaise);
      if (qty > 0) {
        cash = safe(cash - safe(qty * c.openPaise)); shares = qty; entry = c.openPaise;
        trades.push({ timestamp: c.timestamp, side: "BUY", qty, pricePaise: entry, realizedPnlPaise: null });
      }
    } else if (pending === "SELL" && shares > 0) {
      const pnl = safe(safe(c.openPaise - entry) * shares);
      cash = safe(cash + safe(c.openPaise * shares)); realized = safe(realized + pnl);
      trades.push({ timestamp: c.timestamp, side: "SELL", qty: shares, pricePaise: c.openPaise, realizedPnlPaise: pnl });
      shares = 0; entry = 0;
    }
    pending = null;
    const marketValue = safe(shares * c.closePaise), equity = safe(cash + marketValue);
    peak = Math.max(peak, equity); maxDrawdown = Math.max(maxDrawdown, (peak - equity) / peak);
    curve.push({ timestamp: c.timestamp, cashPaise: cash, shares, equityPaise: equity });
    prices.push({ timestamp: c.timestamp, closePaise: c.closePaise, sma20Paise: fast[i], sma50Paise: slow[i] });
    // A completed close can only schedule a fill at the following open.
    if (i >= STRATEGY.slowPeriod && i < candles.length - 1) {
      if (fast[i - 1] <= slow[i - 1] && fast[i] > slow[i]) pending = "BUY";
      else if (fast[i - 1] >= slow[i - 1] && fast[i] < slow[i]) pending = "SELL";
    }
  }
  const last = candles.at(-1), unrealized = safe(shares * safe(last.closePaise - entry));
  const finalEquity = curve.at(-1).equityPaise;
  const closed = trades.filter((t) => t.side === "SELL"), wins = closed.filter((t) => t.realizedPnlPaise > 0).length;
  const losses = closed.filter((t) => t.realizedPnlPaise < 0).length;
  return { strategy: STRATEGY, initialCapitalPaise, summary: { finalEquityPaise: finalEquity,
    totalReturnPercent: (finalEquity / initialCapitalPaise - 1) * 100, closedTrades: closed.length,
    winningTrades: wins, losingTrades: losses, breakevenTrades: closed.length - wins - losses,
    winRatePercent: closed.length ? wins / closed.length * 100 : null, maxDrawdownPercent: maxDrawdown * 100,
    realizedPnlPaise: realized, unrealizedPnlPaise: unrealized, cashPaise: cash,
    openPosition: shares ? { shares, averageEntryPaise: entry, markPricePaise: last.closePaise } : null },
    trades, equityCurve: curve, priceSeries: prices, evaluationCandles: candles.length - STRATEGY.slowPeriod };
}
module.exports = { runBacktest, simpleMovingAverage, BacktestError, STRATEGY, MIN_CANDLES, MAX_CANDLES };
