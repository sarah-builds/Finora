const express = require("express");
const bcrypt = require("bcryptjs");
const { rateLimit } = require("express-rate-limit");
const { User, safeUser } = require("../model/User");
const { COOKIE_NAME, cookieOptions, setSession, setGuestSession, resolveSession, requireAuth, verifySession } = require("../middleware/auth");
const { randomBytes } = require("crypto");
const { runTransaction } = require("../services/transactions");
const { ensureWallet } = require("../services/walletService");
const { createGuest, safeGuest } = require("../services/guestService");
const { GuestSession } = require("../model/GuestSession");

// Compare against a real hash for unknown accounts as well.
const dummyHash = bcrypt.hashSync(randomBytes(32).toString("hex"), 12);
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const normalizeEmail = (value) => typeof value === "string" ? value.trim().toLowerCase() : "";
const validPassword = (value) => typeof value === "string" && value.length >= 8 && Buffer.byteLength(value) <= 72;

function authRouter(config) {
  const router = express.Router();
  const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: "draft-7", legacyHeaders: false,
    message: { error: "Too many attempts. Please try again later." } });
  const guestLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: config.guestRateLimit || 10,
    standardHeaders: "draft-7", legacyHeaders: false, message: { error: "Too many demo sessions. Please try again later." } });
  router.post("/guest", guestLimiter, async (req, res) => {
    const current = await resolveSession(req.cookies[COOKIE_NAME], config);
    if (current) return res.json({ user: current });
    const guest = await createGuest();
    setGuestSession(res, guest, config);
    return res.status(201).json({ user: safeGuest(guest) });
  });
  router.post("/register", limiter, async (req, res) => {
    const { name, password } = req.body || {};
    const email = normalizeEmail(req.body?.email);
    if (typeof name !== "string" || !name.trim() || name.trim().length > 100 || !emailPattern.test(email) || email.length > 254 || !validPassword(password)) {
      return res.status(400).json({ error: "Enter a valid name, email and password (at least 8 characters, at most 72 bytes)." });
    }
    const passwordHash = await bcrypt.hash(password, 12);
    const user = await runTransaction(async (session) => {
      const [created] = await User.create([{ name: name.trim(), email, passwordHash }], { session });
      await ensureWallet(created._id, config, session);
      return created;
    });
    setSession(res, user, config);
    return res.status(201).json({ user: safeUser(user) });
  });
  router.post("/login", limiter, async (req, res) => {
    const email = normalizeEmail(req.body?.email);
    const password = req.body?.password;
    if (!emailPattern.test(email) || email.length > 254 || !validPassword(password)) {
      return res.status(401).json({ error: "Invalid email or password." });
    }
    const user = await User.findOne({ email }).select("+passwordHash +sessionVersion");
    const matches = await bcrypt.compare(password, user?.passwordHash || dummyHash);
    if (!user || !matches) return res.status(401).json({ error: "Invalid email or password." });
    setSession(res, user, config);
    return res.json({ user: safeUser(user) });
  });
  router.get("/me", requireAuth(config), (req, res) => res.json({ user: req.user }));
  router.post("/logout", async (req, res) => {
    let payload;
    try { payload = verifySession(req.cookies[COOKIE_NAME], config); } catch { /* Clear invalid cookies too. */ }
    if (payload) {
      const version = payload.ver || 0;
      const match = version === 0 ? { $or: [{ sessionVersion: 0 }, { sessionVersion: { $exists: false } }] } : { sessionVersion: version };
      if (payload.kind === "guest") {
        await GuestSession.updateOne({ _id: payload.sub, isGuest: true, sessionVersion: version }, { $inc: { sessionVersion: 1 } });
      } else {
        await User.updateOne({ _id: payload.sub, ...match }, { $inc: { sessionVersion: 1 } });
      }
    }
    res.clearCookie(COOKIE_NAME, cookieOptions(config));
    return res.json({ message: "Signed out." });
  });
  return router;
}

module.exports = { authRouter };
