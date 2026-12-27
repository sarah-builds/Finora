const { test, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("crypto");
const { MongoMemoryReplSet } = require("mongodb-memory-server");
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");
const request = require("supertest");
const { createApp } = require("../app");
const { User } = require("../model/User");
const { Wallet } = require("../model/Wallet");
const { WalletTransaction } = require("../model/WalletTransaction");
const { HoldingsModel } = require("../model/HoldingsModel");
const { OrdersModel } = require("../model/OrdersModel");
const { Watchlist } = require("../model/Watchlist");
const { PortfolioSnapshot } = require("../model/PortfolioSnapshot");
const { createMarketDataService } = require("../market/marketDataService");
const { DemoMarketDataProvider } = require("../market/demoProvider");
const { TwelveDataProvider, normalizeQuote, normalizeCandles } = require("../market/twelveDataProvider");
const { instrument } = require("../market/catalogue");
const { loadConfig } = require("../config");

const config = { jwtSecret: "isolated-market-test-secret-with-32-bytes", allowedOrigins: ["http://localhost:3000"], watchlistLimit: 2 };
let mongo, app, a, b, prices, fail, calls;
const provider = {
  getProviderStatus: () => ({ provider: "mock" }),
  async getQuotes(items) {
    calls++;
    if (fail) throw new Error("secret provider error");
    return items.map((i) => ({ ...i, pricePaise: prices[i.symbol] || 10000, provider: "mock",
      source: "Test fixture", timestamp: new Date().toISOString() }));
  },
  async getHistoricalCandles(i, period) { return new DemoMarketDataProvider().getHistoricalCandles(i, period); },
};
const service = createMarketDataService({ ttlSeconds: 0.001 }, provider);
const cookie = (user) => "finora_session=" + jwt.sign({}, config.jwtSecret, {
  subject: String(user._id), issuer: "finora", audience: "finora-app", expiresIn: "1h",
});
const req = (method, path, user = a) => request(app)[method](path).set("Origin", config.allowedOrigins[0]).set("Cookie", cookie(user));
const trade = (symbol, mode, qty) => req("post", "/newOrder").set("Idempotency-Key", randomUUID()).send({ symbol, mode, qty });
before(async () => {
  mongo = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: "wiredTiger" } });
  await mongoose.connect(mongo.getUri("market_test"));
  await Promise.all([User.init(), Wallet.init(), WalletTransaction.init(), HoldingsModel.init(), OrdersModel.init(), Watchlist.init(), PortfolioSnapshot.init()]);
  app = createApp(config, { quoteProvider: service });
});
beforeEach(async () => {
  prices = { INFY: 10000, TCS: 20000 }; fail = false; calls = 0;
  const id = randomUUID();
  [a, b] = await User.create([
    { name: "A", email: "a" + id + "@example.com", passwordHash: "test" },
    { name: "B", email: "b" + id + "@example.com", passwordHash: "test" },
  ]);
});
after(async () => { await mongoose.disconnect(); if (mongo) await mongo.stop(); });

test("watchlists persist, are private and enforce unique entries and limits", async () => {
  assert.equal((await request(app).get("/api/watchlist")).status, 401);
  for (let n = 0; n < 2; n++) assert.equal((await req("post", "/api/watchlist").send({ symbol: "INFY", userId: b._id })).status, 200);
  assert.equal((await req("get", "/api/watchlist")).body.items.length, 1);
  assert.equal((await req("get", "/api/watchlist", b)).body.items.length, 0);
  assert.equal((await req("post", "/api/watchlist").send({ symbol: "UNKNOWN" })).status, 404);
  await req("post", "/api/watchlist").send({ symbol: "TCS" });
  assert.equal((await req("post", "/api/watchlist").send({ symbol: "WIPRO" })).status, 409);
  await req("delete", "/api/watchlist/INFY", b);
  assert.equal((await req("get", "/api/watchlist")).body.items.length, 2);
  await req("delete", "/api/watchlist/INFY");
  assert.equal((await req("get", "/api/watchlist")).body.items.length, 1);
});

test("catalogue search validates input and paginates locally", async () => {
  assert.equal((await req("get", "/api/stocks?q=Infosys")).body.instruments[0].symbol, "INFY");
  assert.equal((await req("get", "/api/stocks?q=consultancy")).body.instruments[0].symbol, "TCS");
  assert.equal((await req("get", "/api/stocks?q=inf")).body.instruments[0].symbol, "INFY");
  assert.equal((await req("get", "/api/stocks?q=unknown")).body.total, 0);
  assert.equal((await req("get", "/api/stocks?limit=2&offset=2")).body.instruments.length, 2);
  assert.equal((await req("get", "/api/stocks?limit=999")).status, 400);
  assert.equal((await req("get", "/api/stocks?q=%24where")).status, 400);
  assert.equal(calls, 0);
});

test("portfolio values, realized gains and snapshots use actual owned records", async () => {
  const empty = (await req("get", "/api/portfolio/overview")).body;
  assert.equal(empty.portfolioValuePaise, 0);
  assert.deepEqual(empty.allocation, []);
  await trade("INFY", "BUY", 10);
  await trade("TCS", "BUY", 5);
  prices.INFY = 12000;
  await new Promise((r) => setTimeout(r, 5));
  const sale = await trade("INFY", "SELL", 2);
  assert.equal(sale.status, 200);
  const overview = (await req("get", "/api/portfolio/overview")).body;
  assert.equal(overview.investedCostPaise, 180000);
  assert.equal(overview.portfolioValuePaise, 196000);
  assert.equal(overview.realizedPnlPaise, 4000);
  assert.equal(overview.unrealizedPnlPaise, 16000);
  assert.equal(overview.combinedPnlPaise, 20000);
  assert.equal(overview.totalAssetValuePaise, 10020000);
  assert.equal(overview.ledgerTotals.BUY_DEBIT, 200000);
  assert.equal(overview.ledgerTotals.SELL_CREDIT, 24000);
  assert.equal(sale.body.order.quoteProvider, "mock");
  assert.ok(sale.body.order.quoteTimestamp);
  assert.ok(Math.abs(overview.allocation.reduce((n, p) => n + p.percent, 0) - 100) < 0.001);
  assert.equal(overview.performers.positive[0].symbol, "INFY");
  const snapshots = (await req("get", "/api/portfolio/snapshots")).body.snapshots;
  assert.equal(snapshots.length, 1);
  assert.equal(snapshots[0].totalAssetValuePaise, 10020000);
  assert.deepEqual((await req("get", "/api/portfolio/snapshots?userId=" + a._id, b)).body.snapshots, []);
  assert.equal((await req("get", "/api/portfolio/overview?userId=" + a._id, b)).body.portfolioValuePaise, 0);
});

test("unavailable quotes suppress valuation and prevent trading and snapshots", async () => {
  await trade("INFY", "BUY", 1);
  fail = true;
  await new Promise((r) => setTimeout(r, 5));
  const overview = (await req("get", "/api/portfolio/overview")).body;
  assert.equal(overview.valuationComplete, false);
  assert.equal(overview.unrealizedPnlPaise, null);
  assert.deepEqual(overview.allocation, []);
  assert.deepEqual(overview.performers.best, []);
  assert.equal((await trade("INFY", "BUY", 1)).status, 503);
  assert.equal((await req("get", "/allholdings")).body[0].currentValuePaise, null);
});

test("demo quotes and daily candles are deterministic and labelled", async () => {
  const demo = new DemoMarketDataProvider(), i = instrument("INFY");
  const q = await demo.getQuote(i);
  assert.equal(q.pricePaise, 155545);
  assert.equal(q.freshness, "simulated");
  const candles = await demo.getHistoricalCandles(i, "1W");
  assert.equal(candles.length, 5);
  assert.deepEqual(candles.map((c) => c.timestamp), [...candles.map((c) => c.timestamp)].sort());
  assert.deepEqual(candles, await demo.getHistoricalCandles(i, "1W"));
});

test("cache coalesces requests, marks stale data and backs off after failure", async () => {
  const local = createMarketDataService({ ttlSeconds: 0.001 }, provider);
  await Promise.all([local.getQuote("INFY"), local.getQuote("INFY")]);
  assert.equal(calls, 1);
  await new Promise((r) => setTimeout(r, 5));
  fail = true;
  const stale = await local.getQuote("INFY");
  assert.equal(stale.freshness, "stale");
  assert.equal(stale.tradeable, false);
  await local.getQuote("INFY");
  assert.equal(calls, 2);
});

test("unknown market status uses the conservative freshness threshold", async () => {
  const old = { ...instrument("INFY"), pricePaise: 10000, provider: "mock",
    timestamp: new Date(Date.now() - 3600000).toISOString() };
  const local = createMarketDataService({ openMaxAgeSeconds: 900, maxAgeSeconds: 345600 }, {
    getProviderStatus: () => ({ provider: "mock" }),
    getQuotes: async () => [old],
  });
  assert.equal((await local.getQuote("INFY")).tradeable, false);
  old.marketOpen = false;
  const closed = createMarketDataService({ openMaxAgeSeconds: 900, maxAgeSeconds: 345600 }, {
    getProviderStatus: () => ({ provider: "mock" }),
    getQuotes: async () => [old],
  });
  assert.equal((await closed.getQuote("INFY")).tradeable, true);
});

test("Twelve Data normalizes verified mappings, rejects errors and protects credentials", async () => {
  const i = instrument("INFY"), now = Math.floor(Date.now() / 1000);
  const callsMade = [];
  const fakeFetch = async (url) => {
    callsMade.push(url.pathname);
    let body;
    if (url.pathname === "/symbol_search") body = { data: [{ symbol: "INFY", exchange: "NSE", currency: "INR", instrument_type: "Common Stock" }] };
    else if (url.pathname === "/quote") body = { symbol: "INFY", exchange: "NSE", currency: "INR", close: "1555.45", previous_close: "1500", timestamp: now };
    else body = { meta: { symbol: "INFY", exchange: "NSE", currency: "INR" }, values: [
      { datetime: "2025-01-02", open: "10", high: "12", low: "9", close: "11" },
      { datetime: "2025-01-01", open: "9", high: "11", low: "8", close: "10" },
    ] };
    return { ok: true, status: 200, json: async () => body };
  };
  const external = new TwelveDataProvider({ apiKey: "secret-test-key", creditsPerMinute: 20, fetchImpl: fakeFetch });
  const quote = await external.getQuote(i);
  assert.equal(quote.pricePaise, 155545);
  assert.equal(JSON.stringify(quote).includes("secret-test-key"), false);
  const candles = await external.getHistoricalCandles(i, "1W");
  assert.ok(candles[0].timestamp < candles[1].timestamp);
  assert.deepEqual(callsMade, ["/symbol_search", "/quote", "/time_series"]);
  assert.throws(() => normalizeQuote(i, { symbol: "INFY", exchange: "NYSE", currency: "INR" }));
  assert.throws(() => normalizeCandles([{ datetime: "bad", open: 1 }]));
  const limited = new TwelveDataProvider({ apiKey: "secret", fetchImpl: async () => ({ status: 429, ok: false }) });
  await assert.rejects(limited.getQuote(i), /rate limit/);
  await assert.rejects(limited.getQuote(i), /rate limit/);
});

test("external mode requires explicit permissions and key", () => {
  const env = { MONGO_URL: "test", JWT_SECRET: config.jwtSecret, MARKET_DATA_PROVIDER: "twelve" };
  assert.throws(() => loadConfig(env), /approvals/);
  assert.throws(() => loadConfig({ ...env, TWELVE_DATA_API_KEY: "test", TWELVE_DATA_EXTERNAL_DISPLAY_APPROVED: "true" }), /approvals/);
  assert.equal(loadConfig({ ...env, TWELVE_DATA_API_KEY: "test", TWELVE_DATA_EXTERNAL_DISPLAY_APPROVED: "true", TWELVE_DATA_NSE_APPROVED: "true" }).marketData.provider, "twelve");
});

test("end-of-day quotes retain their declared frequency and source", async () => {
  const external = new TwelveDataProvider({
    apiKey: "test-only", quoteFrequency: "end-of-day", creditsPerMinute: 2,
    fetchImpl: async (url) => ({ ok: true, status: 200, json: async () =>
      url.pathname === "/symbol_search"
        ? { data: [{ symbol: "INFY", exchange: "NSE", currency: "INR", instrument_type: "Common Stock" }] }
        : { symbol: "INFY", exchange: "NSE", currency: "INR", close: "100", timestamp: Math.floor(Date.now() / 1000) },
    }),
  });
  const quote = await external.getQuote(instrument("INFY"));
  assert.equal(quote.frequency, "end-of-day");
  assert.match(quote.source, /end-of-day/);
});

test("risk endpoints and separate CSV datasets return calculated data", async () => {
  const empty = await req("get", "/api/portfolio/risk");
  assert.equal(empty.status, 200);
  assert.equal(empty.body.history.observationCount, 0);
  assert.equal(empty.body.history.sharpe, null);
  assert.deepEqual(empty.body.concentration.topFive, []);
  const csv = "date,open,high,low,close,volume\n2025-01-01,10,12,9,11,100";
  const imported = await req("post", "/api/datasets?name=Example").type("text/csv").send(csv);
  assert.equal(imported.status, 201);
  assert.equal(imported.body.rowCount, 1);
  const dataset = await req("get", "/api/datasets/" + imported.body.id);
  assert.equal(dataset.body.candles[0].closePaise, 1100);
  const invalid = await req("post", "/api/datasets?name=Invalid").type("text/csv").send(csv.replace("10,12,9,11", "10,9,8,11"));
  assert.equal(invalid.status, 400);
});

test("backtest runs use stored datasets without changing portfolio accounting", async () => {
  const { generateHistory } = require("../market/syntheticHistory");
  const counts = () => Promise.all([Wallet, WalletTransaction, HoldingsModel, OrdersModel, PortfolioSnapshot]
    .map((model) => model.countDocuments({ userId: a._id })));
  const before = await counts();
  const csv = "date,open,high,low,close,volume\n" + generateHistory("INFY").slice(-60).map((c) =>
    [c.timestamp.slice(0, 10), ...[c.openPaise, c.highPaise, c.lowPaise, c.closePaise].map((v) => (v / 100).toFixed(2)), c.volume].join(",")).join("\n");
  const upload = await req("post", "/api/datasets?name=Sixty").type("text/csv").send(csv);
  assert.equal(upload.status, 201);
  const choices = await req("get", "/api/backtests/datasets");
  assert.ok(choices.body.datasets.some((d) => d.type === "synthetic"));
  assert.equal(choices.body.datasets.find((d) => d.id === upload.body.id).rowCount, 60);
  const saved = await req("post", "/api/backtests").send({ dataset: { type: "csv", id: upload.body.id }, initialCapitalPaise: 100000 });
  assert.equal(saved.status, 201);
  assert.equal(saved.body.run.priceSeries.length, 60);
  assert.equal(saved.body.run.dataset.source, "user CSV");
  const detail = await req("get", "/api/backtests/" + saved.body.run._id);
  assert.deepEqual(detail.body.run.summary, saved.body.run.summary);
  const list = await req("get", "/api/backtests");
  assert.ok(list.body.runs.some((r) => r._id === saved.body.run._id));
  const synthetic = await req("post", "/api/backtests").send({
    dataset: { type: "synthetic", symbol: "INFY", version: "synthetic-v1" }, initialCapitalPaise: 100000,
  });
  assert.equal(synthetic.status, 201);
  assert.equal(synthetic.body.run.priceSeries.length, 500);
  const missing = await req("post", "/api/backtests").send({
    dataset: { type: "csv", id: "000000000000000000000000" }, initialCapitalPaise: 100000,
  });
  assert.equal(missing.status, 404);
  assert.deepEqual(await counts(), before);
});
