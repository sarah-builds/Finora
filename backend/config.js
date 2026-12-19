function loadConfig(env = process.env) {
  const production = env.NODE_ENV === "production";
  if (!env.MONGO_URL) throw new Error("MONGO_URL is required");
  if (!env.JWT_SECRET || Buffer.byteLength(env.JWT_SECRET) < 32) {
    throw new Error("JWT_SECRET must contain at least 32 bytes");
  }
  const rawOrigins = env.ALLOWED_ORIGINS || (production ? "" : "http://localhost:3000,http://localhost:3001");
  const allowedOrigins = rawOrigins.split(",").map((value) => value.trim()).filter(Boolean);
  if (!allowedOrigins.length) throw new Error("ALLOWED_ORIGINS is required");
  for (const origin of allowedOrigins) {
    const url = new URL(origin);
    if (url.origin !== origin || !["http:", "https:"].includes(url.protocol) || (production && url.protocol !== "https:")) {
      throw new Error("ALLOWED_ORIGINS must contain exact web origins");
    }
  }
  const port = Number(env.PORT || 8080);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid PORT");
  const proxyHops = Number(env.TRUST_PROXY_HOPS || 0);
  if (!Number.isInteger(proxyHops) || proxyHops < 0) throw new Error("Invalid TRUST_PROXY_HOPS");
  const cookieSameSite = (env.COOKIE_SAME_SITE || "lax").toLowerCase();
  if (!["lax", "strict", "none"].includes(cookieSameSite) || (cookieSameSite === "none" && !production)) {
    throw new Error("Invalid COOKIE_SAME_SITE");
  }
  const initial = String(env.INITIAL_VIRTUAL_BALANCE_INR || "100000");
  if (!/^\d+(\.\d{1,2})?$/.test(initial)) throw new Error("Invalid INITIAL_VIRTUAL_BALANCE_INR");
  const [whole, fraction = ""] = initial.split(".");
  const initialBalancePaise = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(initialBalancePaise) || initialBalancePaise <= 0 || initialBalancePaise > 100000000000) {
    throw new Error("INITIAL_VIRTUAL_BALANCE_INR must be positive and at most 1000000000");
  }
  const provider = env.MARKET_DATA_PROVIDER || "demo";
  if (!["demo", "twelve"].includes(provider)) throw new Error("Invalid MARKET_DATA_PROVIDER");
  const integerSetting = (name, fallback, min, max) => {
    const value = Number(env[name] || fallback);
    if (!Number.isInteger(value) || value < min || value > max) throw new Error("Invalid " + name);
    return value;
  };
  if (provider === "twelve" && (!env.TWELVE_DATA_API_KEY ||
      env.TWELVE_DATA_EXTERNAL_DISPLAY_APPROVED !== "true" || env.TWELVE_DATA_NSE_APPROVED !== "true")) {
    throw new Error("Twelve Data requires a key and explicit external display and NSE approvals");
  }
  const quoteFrequency = env.TWELVE_DATA_QUOTE_FREQUENCY || "latest-available";
  if (!["latest-available", "delayed", "end-of-day"].includes(quoteFrequency)) throw new Error("Invalid TWELVE_DATA_QUOTE_FREQUENCY");
  const marketData = { provider, apiKey: env.TWELVE_DATA_API_KEY,
    quoteFrequency,
    ttlSeconds: integerSetting("MARKET_DATA_CACHE_TTL_SECONDS", 300, 30, 3600),
    maxAgeSeconds: integerSetting("MARKET_DATA_MAX_AGE_SECONDS", 345600, 60, 604800),
    openMaxAgeSeconds: integerSetting("MARKET_DATA_OPEN_MAX_AGE_SECONDS", 900, 60, 86400),
    creditsPerMinute: integerSetting("TWELVE_DATA_CREDITS_PER_MINUTE", 8, 1, 1000) };
  const watchlistLimit = integerSetting("WATCHLIST_LIMIT", 50, 1, 100);
  const guestRateLimit = integerSetting("GUEST_CREATION_RATE_LIMIT", 10, 1, 1000);
  const guestCleanupSeconds = integerSetting("GUEST_CLEANUP_INTERVAL_SECONDS", 60, 10, 3600);
  return { mongoUrl: env.MONGO_URL, jwtSecret: env.JWT_SECRET, allowedOrigins, production, port, proxyHops, cookieSameSite,
    initialBalancePaise, marketData, watchlistLimit, guestRateLimit, guestCleanupSeconds };
}

module.exports = { loadConfig };
