const { test } = require("node:test");
const assert = require("node:assert/strict");
const { runBacktest, simpleMovingAverage, MIN_CANDLES } = require("../services/backtestService");
const { generateHistory } = require("../market/syntheticHistory");
const { builtInDatasets, loadDataset } = require("../routes/backtests");

function candles(closes, opens = {}) {
  return closes.map((close, i) => {
    const open = opens[i] ?? close;
    return { timestamp: new Date(Date.UTC(2025, 0, i + 1)).toISOString(), openPaise: open,
      highPaise: Math.max(open, close), lowPaise: Math.min(open, close), closePaise: close, volume: 1 };
  });
}
test("SMA uses only completed values and requires warmup", () => {
  assert.deepEqual(simpleMovingAverage([1, 2, 3, 4], 3), [null, null, 2, 3]);
  assert.throws(() => runBacktest(candles(Array(51).fill(100)), 1000), /52 candles/);
  assert.equal(MIN_CANDLES, 52);
});
test("crossovers execute at the next open with whole shares and conserved cash", () => {
  const data = candles([...Array(50).fill(100), 110, 80, 90], { 51: 120, 52: 90 });
  const result = runBacktest(data, 1000);
  assert.deepEqual(result.trades.map((t) => [t.side, t.qty, t.pricePaise]), [["BUY", 8, 120], ["SELL", 8, 90]]);
  assert.equal(result.trades[0].timestamp, data[51].timestamp);
  assert.equal(result.trades[1].timestamp, data[52].timestamp);
  assert.equal(result.summary.finalEquityPaise, 760);
  assert.equal(result.summary.realizedPnlPaise, -240);
  assert.equal(result.summary.unrealizedPnlPaise, 0);
  assert.equal(result.summary.totalReturnPercent.toFixed(2), "-24.00");
  assert.equal(result.summary.maxDrawdownPercent.toFixed(2), "32.00");
  assert.equal(result.summary.winRatePercent, 0);
  assert.equal(result.strategy.brokeragePaise, 0);
  assert.equal(result.strategy.slippagePaise, 0);
  for (const point of result.equityCurve) {
    assert.ok(point.cashPaise >= 0 && Number.isSafeInteger(point.shares) && point.shares >= 0);
  }
  const prefix = runBacktest(data.slice(0, 52), 1000);
  assert.deepEqual(prefix.trades, result.trades.slice(0, 1));
  assert.deepEqual(prefix.priceSeries, result.priceSeries.slice(0, 52));
  assert.equal(prefix.summary.openPosition.shares, 8);
  assert.equal(prefix.summary.unrealizedPnlPaise, -320);
  assert.equal(prefix.summary.finalEquityPaise, 680);
  assert.deepEqual(result, runBacktest(data, 1000));
});
test("no crossover or insufficient cash never creates a short or a fabricated win rate", () => {
  const flat = runBacktest(candles(Array(60).fill(100)), 1000);
  assert.equal(flat.trades.length, 0);
  assert.equal(flat.summary.winRatePercent, null);
  assert.equal(flat.summary.finalEquityPaise, 1000);
  const down = runBacktest(candles([...Array(50).fill(100), 80, 70, 60]), 1000);
  assert.equal(down.trades.length, 0);
  const noCash = runBacktest(candles([...Array(50).fill(100), 110, 120]), 1);
  assert.equal(noCash.trades.length, 0);
  assert.throws(() => runBacktest(generateHistory("INFY"), 0), /Starting capital/);
});
test("repeated crossings do not pyramid or sell more shares than held", () => {
  const data = candles([...Array(50).fill(100), 110, 80, 110, 80, 110, 80, 110, 80, 110, 80, 100]);
  const result = runBacktest(data, 1000);
  let held = 0;
  for (const trade of result.trades) {
    if (trade.side === "BUY") { assert.equal(held, 0); held = trade.qty; }
    else { assert.equal(trade.qty, held); held = 0; }
  }
});
test("winning closed trades produce the expected win rate and realized profit", () => {
  const result = runBacktest(candles([...Array(50).fill(100), 110, 80, 90], { 51: 120, 52: 150 }), 1000);
  assert.equal(result.summary.winningTrades, 1);
  assert.equal(result.summary.losingTrades, 0);
  assert.equal(result.summary.winRatePercent, 100);
  assert.equal(result.summary.realizedPnlPaise, 240);
  assert.equal(result.summary.finalEquityPaise, 1240);
});
test("built-in datasets use published versions and malformed selections fail", async () => {
  const selected = builtInDatasets().find((d) => d.symbol === "INFY");
  const loaded = await loadDataset(null, selected);
  assert.equal(loaded.candles.length, 500);
  assert.equal(loaded.metadata.source, "synthetic");
  await assert.rejects(loadDataset(null, { type: "synthetic", symbol: "UNKNOWN", version: selected.version }));
  await assert.rejects(loadDataset(null, { type: "csv", id: "invalid" }));
});
