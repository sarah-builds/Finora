const express = require("express");
const { catalogue, instrument } = require("../market/catalogue");
const { MarketError } = require("../market/errors");
const { counts } = require("../market/demoProvider");
const { changeWatchlist, getWatchlist } = require("../services/watchlistService");
const { portfolioOverview, allocation, performers, recordSnapshot } = require("../services/portfolioService");
const { PortfolioSnapshot } = require("../model/PortfolioSnapshot");
const { riskRouter } = require("./risk");
const { backtestRouter } = require("./backtests");
const { portfolioInsights } = require("../services/portfolioInsightsService");

function integer(value, fallback, min, max) {
  if (value === undefined) return fallback;
  if (typeof value !== "string" || !/^\d+$/.test(value)) throw new MarketError("Invalid pagination.", 400);
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < min || n > max) throw new MarketError("Invalid pagination.", 400);
  return n;
}
function resolve(symbol) {
  if (typeof symbol !== "string" || !/^[A-Za-z0-9&]{1,24}$/.test(symbol)) throw new MarketError("Invalid symbol.", 400);
  const i = instrument(symbol);
  if (!i || !i.active) throw new MarketError("Unsupported instrument.", 404);
  return i;
}
function marketRouter(config, quotes) {
  const router = express.Router();
  router.use(riskRouter(config, quotes));
  router.use("/backtests", backtestRouter());
  router.post("/portfolio/insights", async (req, res) => {
    const question = req.body?.question;
    if (typeof question !== "string" || !question.trim() || question.length > 300) {
      return res.status(400).json({ error: "Enter a question of up to 300 characters." });
    }
    res.json(await portfolioInsights(req.user.id, question, config, quotes));
  });
  router.get("/stocks", (req, res) => {
    const query = req.query.q ?? "";
    if (typeof query !== "string" || query.length > 80 || !/^[\p{L}\p{N} &.'-]*$/u.test(query)) {
      throw new MarketError("Invalid search query.", 400);
    }
    const offset = integer(req.query.offset, 0, 0, 10000);
    const limit = integer(req.query.limit, 20, 1, 50);
    res.json(quotes.searchInstruments({ query: query.trim(), offset, limit }));
  });
  router.get("/stocks/:symbol/candles", async (req, res) => {
    const i = resolve(req.params.symbol);
    const period = req.query.period || "1M";
    if (typeof period !== "string" || !Object.hasOwn(counts, period)) throw new MarketError("Invalid period.", 400);
    res.json(await quotes.getHistoricalCandles(i, period));
  });
  router.get("/stocks/:symbol", async (req, res) => {
    const i = resolve(req.params.symbol);
    res.json({ instrument: i, quote: await quotes.getQuote(i.symbol) });
  });
  router.get("/quotes", async (req, res) => {
    if (req.query.symbols === undefined) return res.json(await quotes.getQuotes(catalogue));
    if (typeof req.query.symbols !== "string") throw new MarketError("Invalid symbols.", 400);
    const symbols = req.query.symbols.split(",");
    if (!symbols.length || symbols.length > 50) throw new MarketError("Request up to 50 symbols.", 400);
    res.json(await quotes.getQuotes(symbols.map(resolve)));
  });
  router.get("/market/status", (req, res) => res.json(quotes.getProviderStatus()));
  router.get("/watchlist", async (req, res) => res.json({ items: await getWatchlist(req.user.id, quotes) }));
  router.post("/watchlist", async (req, res) => {
    const i = resolve(req.body?.symbol);
    res.json(await changeWatchlist(req.user.id, i.symbol, true, config.watchlistLimit || 50));
  });
  router.delete("/watchlist/:symbol", async (req, res) => {
    const i = resolve(req.params.symbol);
    res.json(await changeWatchlist(req.user.id, i.symbol, false, config.watchlistLimit || 50));
  });
  const overview = (req) => portfolioOverview(req.user.id, config, quotes);
  router.get("/portfolio/overview", async (req, res) => {
    const data = await overview(req);
    try { await recordSnapshot(req.user.id, config, quotes, data); } catch { console.error("Portfolio snapshot could not be saved."); }
    res.json({ ...data, allocation: allocation(data), performers: performers(data) });
  });
  router.get("/portfolio/allocation", async (req, res) => res.json({ allocation: allocation(await overview(req)) }));
  router.get("/portfolio/performers", async (req, res) => res.json(performers(await overview(req))));
  const snapshots = async (req, res) => {
    const limit = integer(req.query.limit, 90, 1, 365);
    const rows = await PortfolioSnapshot.find({ userId: req.user.id }).sort({ snapshotDate: -1 }).limit(limit).lean();
    res.json({ snapshots: rows.reverse() });
  };
  router.get("/portfolio/snapshots", snapshots);
  router.get("/portfolio/performance", snapshots);
  return router;
}
module.exports = { marketRouter };
