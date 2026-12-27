const express = require("express");
const { PortfolioSnapshot } = require("../model/PortfolioSnapshot");
const { MarketDataset } = require("../model/MarketDataset");
const { snapshotRisk, concentration, riskContributions, currentRiskValuation } = require("../services/riskAnalyticsService");
const { generateHistory, VERSION } = require("../market/syntheticHistory");
const { instrument } = require("../market/catalogue");
const { parseDatasetCsv, MAX_BYTES, CSV_VERSION } = require("../market/datasetCsv");

function riskRouter(config, quotes) {
  const router = express.Router();
  async function currentConcentration(req) { return concentration(await currentRiskValuation(req.user.id, quotes)); }
  async function contributions(req, allocation) {
    if (!allocation.available || quotes.getProviderStatus().provider !== "demo") {
      return { available: false, reason: "Synthetic demo valuation is required.", contributions: [] };
    }
    const histories = new Map();
    for (const w of allocation.weights) {
      if (instrument(w.symbol)?.instrumentId === w.instrumentId) {
        histories.set(w.instrumentId, generateHistory(w.symbol, VERSION).slice(-252));
      }
    }
    return riskContributions(allocation.weights, histories);
  }
  router.get("/portfolio/risk", async (req, res) => {
    const snapshots = await PortfolioSnapshot.find({ userId: req.user.id }).sort({ snapshotDate: -1 }).limit(365).lean();
    const allocation = await currentConcentration(req);
    res.json({ history: snapshotRisk(snapshots), concentration: allocation, contributions: await contributions(req, allocation) });
  });
  router.get("/portfolio/risk/concentration", async (req, res) => res.json(await currentConcentration(req)));
  router.get("/portfolio/risk/contributions", async (req, res) => res.json(await contributions(req, await currentConcentration(req))));
  router.post("/datasets", express.text({ type: "text/csv", limit: MAX_BYTES }), async (req, res) => {
    const name = typeof req.query.name === "string" ? req.query.name.trim() : "";
    if (!name || name.length > 80) return res.status(400).json({ error: "Provide a dataset name of up to 80 characters." });
    let candles;
    try { candles = parseDatasetCsv(req.body); } catch (error) { return res.status(400).json({ error: error.message }); }
    const dataset = await MarketDataset.create({ userId: req.user.id, name, source: "user CSV", version: CSV_VERSION, candles });
    return res.status(201).json({ id: dataset._id, name: dataset.name, source: dataset.source, version: dataset.version,
      createdAt: dataset.createdAt, rowCount: candles.length });
  });
  router.get("/datasets", async (req, res) => {
    const rows = await MarketDataset.find({ userId: req.user.id }).select("-candles").sort({ createdAt: -1 }).limit(100).lean();
    res.json({ datasets: rows });
  });
  router.get("/datasets/:id", async (req, res) => {
    if (!/^[a-f\d]{24}$/i.test(req.params.id)) return res.status(404).json({ error: "Dataset not found." });
    const dataset = await MarketDataset.findOne({ _id: req.params.id, userId: req.user.id }).lean();
    return dataset ? res.json(dataset) : res.status(404).json({ error: "Dataset not found." });
  });
  return router;
}
module.exports = { riskRouter };
