const jwt = require("jsonwebtoken");
const { User, safeUser } = require("../model/User");
const { GuestSession } = require("../model/GuestSession");
const { safeGuest } = require("../services/guestService");

const COOKIE_NAME = "finora_session";
const SESSION_SECONDS = 60 * 60 * 8;
const cookieOptions = (config) => ({ httpOnly: true, secure: config.production, sameSite: config.cookieSameSite || "lax", path: "/" });

function verifySession(token, config) {
  const payload = jwt.verify(token, config.jwtSecret, { algorithms: ["HS256"], issuer: "finora", audience: "finora-app" });
  if (!/^[a-f\d]{24}$/i.test(payload.sub || "") || !Number.isFinite(payload.exp) ||
      (payload.kind !== undefined && payload.kind !== "guest") ||
      (payload.ver !== undefined && (!Number.isSafeInteger(payload.ver) || payload.ver < 0))) throw new Error("Invalid session");
  return payload;
}

function setSession(res, user, config) {
  const token = jwt.sign({ ver: user.sessionVersion || 0 }, config.jwtSecret, {
    algorithm: "HS256", subject: String(user._id), issuer: "finora", audience: "finora-app", expiresIn: SESSION_SECONDS,
  });
  res.cookie(COOKIE_NAME, token, { ...cookieOptions(config), maxAge: SESSION_SECONDS * 1000 });
}

function setGuestSession(res, guest, config) {
  const seconds = Math.floor((new Date(guest.expiresAt).getTime() - Date.now()) / 1000);
  if (seconds <= 0) throw new Error("Guest session expired");
  const token = jwt.sign({ kind: "guest", ver: guest.sessionVersion || 0 }, config.jwtSecret, {
    algorithm: "HS256", subject: String(guest._id), issuer: "finora", audience: "finora-app", expiresIn: seconds,
  });
  res.cookie(COOKIE_NAME, token, { ...cookieOptions(config), maxAge: seconds * 1000 });
}

async function resolveSession(token, config) {
  let payload;
  try { payload = verifySession(token, config); } catch { return null; }
  if (payload.kind === "guest") {
    const guest = await GuestSession.findOne({ _id: payload.sub, isGuest: true, expiresAt: { $gt: new Date() } });
    return guest && guest.sessionVersion === (payload.ver || 0) ? safeGuest(guest) : null;
  }
  const user = await User.findById(payload.sub).select("name email +sessionVersion");
  return user && (user.sessionVersion || 0) === (payload.ver || 0) ? safeUser(user) : null;
}

function requireAuth(config) {
  return async (req, res, next) => {
    req.user = await resolveSession(req.cookies[COOKIE_NAME], config);
    if (!req.user) return res.status(401).json({ error: "Authentication required." });
    next();
  };
}

module.exports = { COOKIE_NAME, cookieOptions, setSession, setGuestSession, resolveSession, requireAuth, verifySession };
