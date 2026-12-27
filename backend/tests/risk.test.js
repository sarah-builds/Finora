const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { snapshotRisk, concentration, riskContributions, resolveHoldingInstrument } = require("../services/riskAnalyticsService");
const { generateHistory, DAYS, VERSION } = require("../market/syntheticHistory");
const { VERSIONS } = require("../market/syntheticVersions");
const { parseDatasetCsv } = require("../market/datasetCsv");
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-10, `${a} != ${b}`);
function dailySnapshots(count) {
  return Array.from({ length: count }, (_, i) => {
    const observedAt = new Date(Date.UTC(2025, 0, 1 + i, 6, 30));
    return { snapshotDate: observedAt.toISOString().slice(0, 10), observedAt, totalAssetValuePaise: 10000 + i * i, source: "demo" };
  });
}
test("annualization requires 30 approximately daily returns", () => {
  const short = snapshotRisk(dailySnapshots(30));
  assert.equal(short.volatilityAnnual, null);
  assert.equal(short.sharpe, null);
  assert.match(short.unavailableReason, /30/);
  const enough = snapshotRisk(dailySnapshots(31).reverse());
  assert.equal(enough.validDailyReturnCount, 30);
  assert.ok(Number.isFinite(enough.volatilityAnnual));
  assert.ok(Number.isFinite(enough.sharpe));
  const flat = dailySnapshots(31).map((s) => ({ ...s, totalAssetValuePaise: 100 }));
  assert.equal(snapshotRisk(flat).sharpe, null);
  assert.match(snapshotRisk(flat).unavailableReason, /zero/);
});
test("short, long and missing intervals prevent annualization while preserving observed drawdown", () => {
  const rows = dailySnapshots(31);
  for (const pair of [
    [{ snapshotDate: "2025-01-01", observedAt: "2025-01-01T23:59:00+05:30" },
      { snapshotDate: "2025-01-02", observedAt: "2025-01-02T00:01:00+05:30" }],
    [{ snapshotDate: "2025-01-01", observedAt: "2025-01-01T00:00:00+05:30" },
      { snapshotDate: "2025-01-03", observedAt: "2025-01-03T00:00:00+05:30" }],
    [{ snapshotDate: "2025-01-01", observedAt: "2025-01-01T00:01:00+05:30" },
      { snapshotDate: "2025-01-02", observedAt: "2025-01-02T23:59:00+05:30" }],
  ]) {
    const result = snapshotRisk(pair.map((p, i) => ({ ...p, totalAssetValuePaise: i ? 75 : 100 })));
    assert.equal(result.validDailyReturnCount, 0);
    assert.equal(result.volatilityAnnual, null);
    near(result.maxDrawdown, 0.25);
  }
  rows.splice(15, 1);
  assert.equal(snapshotRisk(rows).sharpe, null);
  assert.equal(snapshotRisk(dailySnapshots(31).map((s) => ({ ...s, observedAt: null }))).sharpe, null);
});
test("canonical holdings aggregate before concentration and contributions", () => {
  assert.equal(resolveHoldingInstrument({ name: "Infosys" }).instrumentId, "NSE:INFY");
  assert.equal(resolveHoldingInstrument({ symbol: "infy", exchange: "NSE" }).instrumentId, "NSE:INFY");
  assert.equal(resolveHoldingInstrument({ symbol: "INFY", exchange: "OTHER" }), null);
  const result = concentration({ valuationComplete: true, portfolioValuePaise: 100, positions: [
    { symbol: "INFY", instrumentId: "NSE:INFY", valid: true, marketValuePaise: 30 },
    { symbol: "INFY", instrumentId: "NSE:INFY", valid: true, marketValuePaise: 30 },
    { symbol: "TCS", instrumentId: "NSE:TCS", valid: true, marketValuePaise: 40 },
  ] });
  near(result.concentrationIndex, 0.52);
  assert.equal(result.weights.length, 2);
  const series = Array.from({ length: 51 }, (_, i) => ({ timestamp: String(i), closePaise: i % 2 ? 110 : 100 }));
  const modeled = riskContributions(result.weights, new Map([["NSE:INFY", series], ["NSE:TCS", series]]));
  assert.equal(modeled.contributions.length, 2);
  near(modeled.contributions.find((r) => r.symbol === "INFY").fractionOfRisk, 0.6);
  const distinct = concentration({ valuationComplete: true, portfolioValuePaise: 100, positions: [
    { symbol: "A", instrumentId: "NSE:A", valid: true, marketValuePaise: 60 },
    { symbol: "A", instrumentId: "OTHER:A", valid: true, marketValuePaise: 40 },
  ] });
  assert.equal(distinct.weights.length, 2);
});
test("modeled contribution fractions and annualized values match identical return series", () => {
  const series = Array.from({ length: 51 }, (_, i) => ({ timestamp: String(i).padStart(3, "0"), closePaise: i % 2 ? 110 : 100 }));
  const result = riskContributions([{ symbol: "A", weight: 0.6 }, { symbol: "B", weight: 0.4 }], new Map([["A", series], ["B", series]]));
  const returns = series.slice(1).map((p, i) => p.closePaise / series[i].closePaise - 1);
  const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
  const annual = Math.sqrt(returns.reduce((a, r) => a + (r - mean) ** 2, 0) / (returns.length - 1) * 252);
  near(result.annualVolatility, annual);
  near(result.contributions[0].fractionOfRisk, 0.6);
  near(result.contributions[0].annualVolatilityContribution, annual * 0.6);
  near(result.contributions[1].fractionOfRisk, 0.4);
});
test("published synthetic version is reproducible and immutable", () => {
  const rows = generateHistory("INFY", VERSION);
  assert.equal(rows.length, DAYS);
  assert.deepEqual(rows, generateHistory("INFY", VERSION));
  assert.notDeepEqual(rows, generateHistory("TCS", VERSION));
  assert.throws(() => generateHistory("INFY", "synthetic-v999"));
  assert.throws(() => generateHistory("UNKNOWN", VERSION));
  // Changing a published definition or algorithm requires a new version and a new fingerprint.
  const symbols = Object.keys(VERSIONS["synthetic-v1"].basePrices);
  const fingerprint = createHash("sha256").update(JSON.stringify(symbols.map((symbol) => [symbol, generateHistory(symbol, "synthetic-v1")]))).digest("hex");
  assert.equal(fingerprint, "972a4a82a7b5d48777db878eb7de5aa1828a4d9a4f620244fff13f321b376b38");
  rows.forEach((r, i) => {
    assert.ok(r.highPaise >= Math.max(r.openPaise, r.closePaise));
    assert.ok(r.lowPaise <= Math.min(r.openPaise, r.closePaise) && r.lowPaise > 0 && r.volume >= 0);
    if (i) assert.ok(r.timestamp > rows[i - 1].timestamp);
  });
});
test("CSV validates dates, duplicate rows, OHLC and volume", () => {
  const header = "date,open,high,low,close,volume\n";
  const rows = parseDatasetCsv(header + "2025-01-02,10,12,9,11,100\n2025-01-01,9,11,8,10,0");
  assert.equal(rows[0].openPaise, 900);
  for (const invalid of ["2025-02-30,10,12,9,11,1", "2025-01-01,10,9,8,11,1",
    "2025-01-01,10,12,11,11,1", "2025-01-01,10,12,9,11,-1", "2025-01-01,10,12,9,11,1\n2025-01-01,10,12,9,11,1"]) {
    assert.throws(() => parseDatasetCsv(header + invalid));
  }
});
