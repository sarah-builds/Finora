const { VERSIONS } = require("./syntheticVersions");
const VERSION = "synthetic-v1";
const DAYS = VERSIONS[VERSION].days;

// A stable integer hash supplies repeatable shocks without global random state.
function noise(key) {
  let hash = 2166136261;
  for (const char of key) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0;
  hash ^= hash >>> 16;
  hash = Math.imul(hash, 0x7feb352d) >>> 0;
  hash ^= hash >>> 15;
  hash = Math.imul(hash, 0x846ca68b) >>> 0;
  hash ^= hash >>> 16;
  return ((hash >>> 0) / 4294967295) * 2 - 1;
}

function tradingDates(definition) {
  const dates = [];
  for (let day = definition.endUtc; dates.length < definition.days; day -= 86400000) {
    const date = new Date(day);
    if (date.getUTCDay() !== 0 && date.getUTCDay() !== 6) dates.push(date.toISOString().slice(0, 10));
  }
  return dates.reverse();
}
function generateV1(symbol, version, definition, basePricePaise) {
  let close = basePricePaise;
  const rows = [];
  for (const date of tradingDates(definition).reverse()) {
    const market = noise(version + ":market:" + date) * definition.marketScale;
    const individual = noise(version + ":" + symbol + ":" + date) * definition.individualScale;
    const open = Math.max(1, Math.round(close / (1 + definition.drift + market + individual)));
    const spread = Math.max(1, Math.round(open * (definition.spreadBase + Math.abs(noise(symbol + date)) * definition.spreadScale)));
    const candle = { timestamp: date + "T03:45:00.000Z", openPaise: open,
      highPaise: Math.max(open, close) + spread, lowPaise: Math.max(1, Math.min(open, close) - spread),
      closePaise: close, volume: 10000 + Math.floor((noise(version + ":volume:" + symbol + date) + 1) * 45000) };
    rows.push(candle);
    close = open;
  }
  return rows.reverse();
}

function generateHistory(symbol, version = VERSION) {
  const definition = Object.hasOwn(VERSIONS, version) ? VERSIONS[version] : null;
  const basePricePaise = definition && Object.hasOwn(definition.basePrices, symbol) ? definition.basePrices[symbol] : null;
  if (!definition || definition.algorithm !== "ohlc-v1" || !Number.isSafeInteger(basePricePaise) || basePricePaise <= 0) {
    throw new Error("Unsupported synthetic dataset parameters.");
  }
  return generateV1(symbol, version, definition, basePricePaise);
}

module.exports = { VERSION, DAYS, generateHistory };
