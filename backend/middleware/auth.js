const jwt = require("jsonwebtoken");
const { User, safeUser } = require("../model/User");

const COOKIE_NAME = "finora_session";
const SESSION_SECONDS = 60 * 60 * 8;
const cookieOptions = (config) => ({ httpOnly: true, secure: config.production, sameSite: "lax", path: "/" });

function setSession(res, user, config) {
  const token = jwt.sign({}, config.jwtSecret, {
    algorithm: "HS256", subject: String(user._id), issuer: "finora", audience: "finora-app", expiresIn: SESSION_SECONDS,
  });
  res.cookie(COOKIE_NAME, token, { ...cookieOptions(config), maxAge: SESSION_SECONDS * 1000 });
}

function requireAuth(config) {
  return async (req, res, next) => {
    const token = req.cookies[COOKIE_NAME];
    if (!token) return res.status(401).json({ error: "Authentication required." });
    let payload;
    try {
      payload = jwt.verify(token, config.jwtSecret, { algorithms: ["HS256"], issuer: "finora", audience: "finora-app" });
      if (!/^[a-f\d]{24}$/i.test(payload.sub || "")) throw new Error("Invalid subject");
    } catch {
      return res.status(401).json({ error: "Authentication required." });
    }
    const user = await User.findById(payload.sub).select("name email");
    if (!user) return res.status(401).json({ error: "Authentication required." });
    req.user = safeUser(user);
    next();
  };
}

module.exports = { COOKIE_NAME, cookieOptions, setSession, requireAuth };
