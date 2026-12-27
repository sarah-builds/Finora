const { test } = require("node:test");
const assert = require("node:assert/strict");
const { interpretQuestion, buildInsight, UNSUPPORTED } = require("../services/portfolioInsightsService");

const overview = { observedAt: "2025-01-10T12:00:00Z", source: "demo", valuationComplete: true,
  portfolioValuePaise: 10000, walletBalancePaise: 5000, investedCostPaise: 9000,
  realizedPnlPaise: 200, unrealizedPnlPaise: 1000, combinedPnlPaise: 1200,
  positions: [{ symbol: "INFY", valid: true, qty: 3, marketValuePaise: 6000, pnlPaise: 800, quote: { pricePaise: 2000 } },
    { symbol: "TCS", valid: true, qty: 2, marketValuePaise: 4000, pnlPaise: 200, quote: { pricePaise: 2000 } }] };

test("common question variations resolve to supported intents", () => {
  for (const q of ["What's my portfolio value?", "How much is my portfolio worth?", "Show current investment value."]) {
    assert.equal(interpretQuestion(q), "value");
  }
  assert.equal(interpretQuestion("Which stock has the highest allocation?"), "largest");
  assert.equal(interpretQuestion("What is my smallest holding?"), "smallest");
  assert.equal(interpretQuestion("How much realized profit have I made?"), "realized");
  assert.equal(interpretQuestion("What is my unrealized P&L?"), "unrealized");
  assert.equal(interpretQuestion("How many shares of INFY do I own?"), "holdingDetail");
  assert.equal(interpretQuestion("What changed in my portfolio recently?"), "periodChange");
  assert.equal(interpretQuestion("Will my portfolio value rise tomorrow?"), "unsupported");
  assert.equal(interpretQuestion("Why is my portfolio down?"), "decline");
  assert.equal(buildInsight("unsupported").answer, UNSUPPORTED);
});

test("value and P&L distinguish cash, realized and unrealized amounts", () => {
  const value = buildInsight("value", { overview });
  assert.equal(value.metrics[0].value, 10000);
  assert.equal(value.metrics[1].value, 5000);
  assert.equal(value.metrics[2].value, 15000);
  assert.equal(interpretQuestion("What is my portfolio value including cash?"), "value");
  assert.match(value.answer, /total account value/);
  assert.equal(buildInsight("value", { overview: { ...overview, portfolioValuePaise: null } }).metrics.length, 1);
  assert.ok(value.limitations.includes("Market prices are simulated."));
  assert.equal(buildInsight("realized", { overview }).metrics[0].value, 200);
  assert.match(buildInsight("realized", { overview }).answer, /Net realized trading P&L/);
  assert.match(buildInsight("realized", { overview }).limitations.join(" "), /not gross/);
  assert.equal(buildInsight("unrealized", { overview }).metrics[0].value, 1000);
  assert.equal(buildInsight("combined", { overview }).metrics[0].value, 1200);
});

test("allocation ranks invested value and handles empty or incomplete portfolios", () => {
  assert.match(buildInsight("largest", { overview }).answer, /INFY.*60.00%/);
  assert.match(buildInsight("smallest", { overview }).answer, /TCS.*40.00%/);
  assert.equal(buildInsight("concentration", { overview }).metrics[1].value, 0.52);
  const detail = buildInsight("holdingDetail", { overview, symbol: "INFY" });
  assert.deepEqual(detail.metrics.map((m) => m.value), [3, 6000, 2000, 800]);
  assert.match(buildInsight("largest", { overview: { ...overview, portfolioValuePaise: 0, positions: [] } }).answer, /no invested/);
  assert.match(buildInsight("largest", { overview: { ...overview, valuationComplete: false } }).answer, /unavailable/);
});

test("trading counts, profits and losses use recorded executions", () => {
  const trading = { buy: 4, sell: 2, profit: 500, loss: -100, pnlComplete: true, recent: [] };
  const result = buildInsight("trading", { overview, trading });
  assert.deepEqual(result.metrics.map((m) => m.value), [4, 2, 500, -100]);
  assert.match(buildInsight("activity", { overview, trading }).answer, /no executed orders/);
});

test("history requires actual comparable observations", () => {
  const snapshots = ["2025-01-01", "2025-01-08"].map((date, i) => ({
    snapshotDate: date, observedAt: date + "T06:30:00Z", totalAssetValuePaise: i ? 12000 : 10000, source: "demo" }));
  assert.match(buildInsight("weeklyChange", { overview, snapshots }).answer, /20.00%/);
  assert.match(buildInsight("weeklyChange", { overview, snapshots: snapshots.slice(1) }).answer, /insufficient/);
  assert.match(buildInsight("periodChange", { overview, snapshots: [] }).answer, /At least two/);
  assert.match(buildInsight("riskHistory", { overview, snapshots: [] }).answer, /insufficient/);
  assert.equal(buildInsight("riskHistory", { overview, snapshots: [] }).metrics.length, 0);
});

test("modeled holding risk is explicitly labelled synthetic", () => {
  const result = buildInsight("riskContribution", { overview });
  assert.equal(result.dataSource.history, "synthetic");
  assert.equal(result.metrics.length, 2);
  assert.ok(result.limitations.some((s) => s.includes("synthetic history")));
});

test("future values and currency conversion requests are unsupported", () => {
  for (const q of ["What is my portfolio value next year?", "Predict my portfolio value in 5 years",
    "What is my portfolio value in USD?", "Convert my portfolio value to euros", "What is my portfolio worth in ¥?"]) {
    assert.equal(interpretQuestion(q), "unsupported", q);
  }
});

test("comparisons use only the latest compatible source series", () => {
  const snapshots = ["2025-01-01", "2025-01-08", "2025-01-15"].map((date, i) => ({
    snapshotDate: date, observedAt: date + "T06:30:00Z", totalAssetValuePaise: [10000, 12000, 11000][i],
    source: i ? "other" : "demo" }));
  const period = buildInsight("periodChange", { overview, snapshots });
  assert.equal(period.metrics.find((m) => m.label === "Account value change").value, -1000);
  assert.deepEqual(period.dataSource.history, ["other"]);
  assert.match(period.limitations.join(" "), /not comparable/);
  const mixed = buildInsight("weeklyChange", { overview, snapshots: snapshots.slice(0, 2) });
  assert.equal(mixed.metrics.length, 0);
  assert.match(mixed.answer, /insufficient comparable/);
  assert.equal(buildInsight("riskHistory", { overview, snapshots: snapshots.slice(0, 2) }).metrics.length, 0);
  assert.equal(buildInsight("periodChange", { overview, snapshots: snapshots.map((s) => ({ ...s, source: null })) }).metrics.length, 0);
});

test("decline answers require a recorded decrease and never use trading P&L as proof", () => {
  const snapshots = ["2025-01-01", "2025-01-02"].map((date, i) => ({
    snapshotDate: date, observedAt: date + "T06:30:00Z", totalAssetValuePaise: i ? 9000 : 10000, source: "demo" }));
  const decline = buildInsight(interpretQuestion("Why is my portfolio down?"), { overview, snapshots });
  assert.match(decline.answer, /declined/);
  assert.equal(decline.metrics.find((m) => m.label === "Account value change").value, -1000);
  const rising = snapshots.map((s, i) => ({ ...s, totalAssetValuePaise: i ? 11000 : 10000 }));
  assert.match(buildInsight("decline", { overview, snapshots: rising }).answer, /No decline is established/);
  assert.match(buildInsight("decline", { overview, snapshots: [] }).answer, /comparable recorded snapshots/);
});
