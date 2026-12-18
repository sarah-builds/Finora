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
  const initial = String(env.INITIAL_VIRTUAL_BALANCE_INR || "100000");
  if (!/^\d+(\.\d{1,2})?$/.test(initial)) throw new Error("Invalid INITIAL_VIRTUAL_BALANCE_INR");
  const [whole, fraction = ""] = initial.split(".");
  const initialBalancePaise = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(initialBalancePaise) || initialBalancePaise <= 0 || initialBalancePaise > 100000000000) {
    throw new Error("INITIAL_VIRTUAL_BALANCE_INR must be positive and at most 1000000000");
  }
  return { mongoUrl: env.MONGO_URL, jwtSecret: env.JWT_SECRET, allowedOrigins, production, port, proxyHops, initialBalancePaise };
}

module.exports = { loadConfig };
