const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const cookieParser = require("cookie-parser");
const { authRouter } = require("./routes/auth");
const { requireAuth } = require("./middleware/auth");
const { HoldingsModel } = require("./model/HoldingsModel");
const { PositionsModel } = require("./model/PositionsModel");
const { OrdersModel } = require("./model/OrdersModel");
const { WalletTransaction } = require("./model/WalletTransaction");
const { getWallet, walletSummary } = require("./services/walletService");
const { quoteService } = require("./services/quoteService");
const { TradeError, parseTrade, executeTrade, legacyCost } = require("./services/tradingService");
const { marketRouter } = require("./routes/market");
const { MarketError } = require("./market/errors");
const { instrument } = require("./market/catalogue");
const { recordSnapshot } = require("./services/portfolioService");
const { randomUUID } = require("crypto");
const mongoose = require("mongoose");
const { SessionExpiredError } = require("./services/transactions");

function createApp(config, { quoteProvider = quoteService } = {}) {
  const app = express();
  app.disable("x-powered-by");
  if (config.proxyHops) app.set("trust proxy", config.proxyHops);
  app.use(helmet());
  app.use((req, res, next) => {
    const requestId = randomUUID();
    const started = process.hrtime.bigint();
    res.set("X-Request-ID", requestId);
    res.on("finish", () => {
      if (config.requestLogging) console.log(JSON.stringify({ requestId, method: req.method,
        route: typeof req.route?.path === "string" ? req.route.path : "unmatched",
        status: res.statusCode, durationMs: Number(process.hrtime.bigint() - started) / 1e6 }));
    });
    next();
  });
  app.get("/health", (req, res) => res.json({ status: "ok" }));
  app.get("/ready", async (req, res) => {
    try {
      if (mongoose.connection.readyState !== 1) throw new Error("Not connected");
      await mongoose.connection.db.admin().command({ ping: 1, maxTimeMS: 1000 });
      res.json({ status: "ready" });
    } catch { res.status(503).json({ status: "not ready" }); }
  });
  // Cookie authenticated mutations must come from a trusted browser origin.
  app.use((req, res, next) => {
    const origin = req.get("Origin");
    const unsafe = !["GET", "HEAD", "OPTIONS"].includes(req.method);
    if ((origin && !config.allowedOrigins.includes(origin)) || (unsafe && !origin)) {
      return res.status(403).json({ error: "Origin not allowed." });
    }
    next();
  });
  app.use(cors({ origin: config.allowedOrigins, credentials: true }));
  app.use(express.json({ limit: "16kb" }));
  app.use(cookieParser());
  app.use((req, res, next) => { res.set("Cache-Control", "no-store"); next(); });
  app.use("/api/auth", authRouter(config));

  const authenticated = requireAuth(config);
  app.get("/allholdings", authenticated, async (req, res) => {
    const holdings = await HoldingsModel.find({ userId: req.user.id }).lean();
    const symbols = holdings.map((h) => h.symbol || instrument(h.name)?.symbol).filter(Boolean);
    const quotes = await quoteProvider.getQuotes([...new Set(symbols)]);
    res.json(holdings.map((holding) => {
      const quote = quotes.find((item) => item.symbol === holding.symbol || item.name === holding.name);
      if (!Number.isSafeInteger(holding.qty) || holding.qty <= 0 ||
          (!Number.isSafeInteger(holding.costBasisPaise) && (!Number.isFinite(holding.avg) || holding.avg < 0))) {
        return { ...holding, symbol: quote?.symbol || holding.symbol, costBasisPaise: null,
          pricePaise: quote?.pricePaise ?? null, currentValuePaise: null, unrealizedPnlPaise: null, returnPercent: null };
      }
      const cost = legacyCost(holding);
      if (!quote || quote.tradeable === false || !Number.isSafeInteger(quote.pricePaise) || quote.pricePaise <= 0) {
        return { ...holding, symbol: quote?.symbol || holding.symbol, costBasisPaise: cost,
          pricePaise: null, currentValuePaise: null, unrealizedPnlPaise: null, returnPercent: null,
          quote: quote || null };
      }
      const pricePaise = quote.pricePaise;
      const currentValuePaise = pricePaise * holding.qty;
      return { ...holding, symbol: quote?.symbol || holding.symbol, costBasisPaise: cost,
        avg: holding.qty ? cost / holding.qty / 100 : 0, price: pricePaise / 100, pricePaise,
        currentValuePaise, unrealizedPnlPaise: currentValuePaise - cost, quote,
        returnPercent: cost ? (currentValuePaise - cost) / cost * 100 : 0 };
    }));
  });
  app.get("/allposition", authenticated, async (req, res) => {
    res.json(await PositionsModel.find({ userId: req.user.id }).limit(100));
  });
  app.get("/api/orders", authenticated, async (req, res) => {
    const { cursor, limit = "100" } = req.query;
    if ((cursor !== undefined && (typeof cursor !== "string" || !/^[a-f\d]{24}$/i.test(cursor))) ||
        typeof limit !== "string" || !/^\d+$/.test(limit) || Number(limit) < 1 || Number(limit) > 100) {
      return res.status(400).json({ error: "Invalid order pagination." });
    }
    res.json(await OrdersModel.find({ userId: req.user.id, ...(cursor ? { _id: { $lt: cursor } } : {}) })
      .sort({ _id: -1 }).limit(Number(limit)));
  });
  app.get("/api/wallet", authenticated, async (req, res) => res.json(await walletSummary(req.user.id, config)));
  app.get("/api/wallet/transactions", authenticated, async (req, res) => {
    const { cursor } = req.query;
    if (cursor && (typeof cursor !== "string" || !/^[a-f\d]{24}$/i.test(cursor))) {
      return res.status(400).json({ error: "Invalid transaction cursor." });
    }
    await getWallet(req.user.id, config);
    const filter = { userId: req.user.id, ...(cursor ? { _id: { $lt: cursor } } : {}) };
    const rows = await WalletTransaction.find(filter).sort({ _id: -1 }).limit(101).lean();
    const more = rows.length > 100;
    const transactions = rows.slice(0, 100);
    return res.json({ transactions, nextCursor: more ? String(transactions[99]._id) : null });
  });
  const trade = (mode) => async (req, res) => {
    const input = parseTrade(req.body || {}, req.get("Idempotency-Key"), mode);
    const order = await executeTrade(req.user.id, input, config, quoteProvider);
    if (order.status === "REJECTED") return res.status(422).json({ error: order.rejectionReason, order });
    try { await recordSnapshot(req.user.id, config, quoteProvider); } catch { console.error("Portfolio snapshot could not be saved."); }
    return res.status(200).json({ order });
  };
  app.post("/newOrder", authenticated, trade());
  app.post("/api/trades", authenticated, trade());
  app.post("/api/trades/sell", authenticated, trade("SELL"));
  app.use("/api", authenticated, marketRouter(config, quoteProvider));
  app.use((req, res) => res.status(404).json({ error: "Not found." }));
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    if (err instanceof SessionExpiredError) return res.status(401).json({ error: "Your session has expired." });
    if (err instanceof TradeError) return res.status(err.status).json({ error: err.message });
    if (err instanceof MarketError) return res.status(err.status).json({ error: err.message });
    if (err.code === 11000) return res.status(409).json({ error: "An account with this email already exists." });
    if (err.name === "ValidationError" || err.type === "entity.parse.failed" || err.type === "entity.too.large") {
      return res.status(err.type === "entity.too.large" ? 413 : 400).json({ error: "Invalid request data." });
    }
    console.error("API request failed.");
    return res.status(500).json({ error: "An internal error occurred." });
  });
  return app;
}

module.exports = { createApp };
