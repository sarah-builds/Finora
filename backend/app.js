const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const cookieParser = require("cookie-parser");
const { authRouter } = require("./routes/auth");
const { requireAuth } = require("./middleware/auth");
const { HoldingsModel } = require("./model/HoldingsModel");
const { PositionsModel } = require("./model/PositionsModel");
const { OrdersModel } = require("./model/OrdersModel");

function createApp(config) {
  const app = express();
  app.disable("x-powered-by");
  if (config.proxyHops) app.set("trust proxy", config.proxyHops);
  app.use(helmet());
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
    res.json(await HoldingsModel.find({ userId: req.user.id }));
  });
  app.get("/allposition", authenticated, async (req, res) => {
    res.json(await PositionsModel.find({ userId: req.user.id }));
  });
  app.get("/api/orders", authenticated, async (req, res) => {
    res.json(await OrdersModel.find({ userId: req.user.id }).sort({ _id: -1 }));
  });
  app.post("/newOrder", authenticated, async (req, res) => {
    const { name, qty, price, mode } = req.body || {};
    const quantity = Number(qty);
    const orderPrice = Number(price);
    if (typeof name !== "string" || !name.trim() || name.length > 100 ||
        !Number.isSafeInteger(quantity) || quantity <= 0 || !Number.isFinite(orderPrice) || orderPrice <= 0 ||
        !["BUY", "SELL"].includes(mode)) {
      return res.status(400).json({ error: "Enter a valid instrument, quantity, price and mode." });
    }
    await OrdersModel.create({ userId: req.user.id, name: name.trim(), qty: quantity, price: orderPrice, mode });
    return res.status(201).send("Order save");
  });
  app.use((req, res) => res.status(404).json({ error: "Not found." }));
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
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
