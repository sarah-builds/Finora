const express = require("express");
const { Types } = require("mongoose");
const { BacktestRun } = require("../model/BacktestRun");
const { MarketDataset } = require("../model/MarketDataset");
const { VERSIONS } = require("../market/syntheticVersions");
const { generateHistory } = require("../market/syntheticHistory");
const { runBacktest, BacktestError, MIN_CANDLES } = require("../services/backtestService");
const { saveBacktest, listBacktests } = require("../services/backtestPersistenceService");

function builtInDatasets() {
  return Object.entries(VERSIONS).flatMap(([version, definition]) => Object.keys(definition.basePrices).map((symbol) => ({
    type: "synthetic", symbol, version, name: symbol + " · synthetic", source: "synthetic", rowCount: definition.days,
  })));
}
async function loadDataset(userId, selection) {
  if (!selection || typeof selection !== "object") throw new BacktestError("Select a dataset.");
  if (selection.type === "synthetic") {
    const definition = typeof selection.version === "string" && Object.hasOwn(VERSIONS, selection.version) ? VERSIONS[selection.version] : null;
    if (!definition || typeof selection.symbol !== "string" || !Object.hasOwn(definition.basePrices, selection.symbol)) {
      throw new BacktestError("Unknown synthetic dataset or version.");
    }
    return { metadata: { type: "synthetic", symbol: selection.symbol, version: selection.version,
      name: selection.symbol, source: "synthetic" }, candles: generateHistory(selection.symbol, selection.version) };
  }
  if (selection.type === "csv") {
    if (typeof selection.id !== "string" || !/^[a-f\d]{24}$/i.test(selection.id)) throw new BacktestError("Invalid dataset identifier.");
    const dataset = await MarketDataset.findOne({ _id: selection.id, userId }).lean();
    if (!dataset) { const error = new BacktestError("Dataset not found."); error.status = 404; throw error; }
    return { metadata: { type: "csv", id: String(dataset._id), version: dataset.version,
      name: dataset.name, source: dataset.source }, candles: dataset.candles };
  }
  throw new BacktestError("Unsupported dataset type.");
}
function backtestRouter() {
  const router = express.Router();
  router.get("/datasets", async (req, res) => {
    const before = req.query.before;
    if (before !== undefined && (typeof before !== "string" || !/^[a-f\d]{24}$/i.test(before))) {
      return res.status(400).json({ error: "Invalid dataset cursor." });
    }
    const uploads = await MarketDataset.aggregate([
      { $match: { userId: new Types.ObjectId(req.user.id), ...(before ? { _id: { $lt: new Types.ObjectId(before) } } : {}) } },
      { $sort: { _id: -1 } }, { $limit: 101 },
      { $project: { name: 1, source: 1, version: 1, createdAt: 1, rowCount: { $size: "$candles" } } },
    ]);
    const page = uploads.slice(0, 100);
    res.json({ datasets: [...(before ? [] : builtInDatasets()), ...page.map((d) => ({ type: "csv", id: String(d._id),
      name: d.name, source: d.source, version: d.version, rowCount: d.rowCount, createdAt: d.createdAt }))],
      nextCursor: uploads.length > 100 ? String(page.at(-1)._id) : null, minimumCandles: MIN_CANDLES });
  });
  router.post("/", async (req, res) => {
    try {
      const { metadata, candles } = await loadDataset(req.user.id, req.body?.dataset);
      const result = runBacktest(candles, req.body?.initialCapitalPaise);
      const { run, replayed } = await saveBacktest(req.user.id, { dataset: metadata, ...result,
        ...(req.user.isGuest && req.user.expiresAt ? { expiresAt: req.user.expiresAt } : {}) }, req.body?.submissionKey);
      res.status(replayed ? 200 : 201).json({ run });
    } catch (error) {
      if (error instanceof BacktestError) return res.status(error.status).json({ error: error.message });
      throw error;
    }
  });
  router.get("/", async (req, res) => {
    try { res.json(await listBacktests(req.user.id, req.query.before)); }
    catch (error) {
      if (error instanceof BacktestError) return res.status(error.status).json({ error: error.message });
      throw error;
    }
  });
  router.get("/:id", async (req, res) => {
    if (!/^[a-f\d]{24}$/i.test(req.params.id)) return res.status(404).json({ error: "Run not found." });
    const run = await BacktestRun.findOne({ _id: req.params.id, userId: req.user.id }).lean();
    return run ? res.json({ run }) : res.status(404).json({ error: "Run not found." });
  });
  return router;
}
module.exports = { backtestRouter, builtInDatasets, loadDataset };
