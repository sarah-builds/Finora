const { catalogue, instrument, searchInstruments } = require("./catalogue");
const { DemoMarketDataProvider, counts } = require("./demoProvider");
const { TwelveDataProvider } = require("./twelveDataProvider");
const { MarketError } = require("./errors");
const { VERSION } = require("./syntheticHistory");

function createMarketDataService(config = {}, provider) {
  const selected = provider || (config.provider === "twelve" ? new TwelveDataProvider(config) : new DemoMarketDataProvider());
  const baseTtl = (config.ttlSeconds || 300) * 1000;
  const frequency = selected.getProviderStatus().frequency;
  const ttl = ["simulated", "end-of-day"].includes(frequency) ? Math.max(baseTtl, 3600000) : baseTtl;
  const maxAge = (config.maxAgeSeconds || 345600) * 1000;
  const cache = new Map(), pending = new Map(), failures = new Map(), history = new Map(), historyPending = new Map();
  function unavailable(i) {
    return { ...i, pricePaise: null, provider: selected.getProviderStatus().provider, source: "Unavailable",
      timestamp: null, freshness: "unavailable", tradeable: false };
  }
  function decorate(q, failed = false) {
    if (!q || !Number.isSafeInteger(q.pricePaise) || q.pricePaise <= 0 || !Number.isFinite(Date.parse(q.timestamp))) return null;
    if (q.provider === "demo") return { ...q, freshness: "simulated", tradeable: true };
    const age = Date.now() - Date.parse(q.timestamp);
    // Unknown market status uses the conservative open-market threshold.
    const allowedAge = q.marketOpen === false ? maxAge : (config.openMaxAgeSeconds || 900) * 1000;
    const stale = failed || q.tradeable === false || age > allowedAge || age < -60000;
    return { ...q, freshness: stale ? "stale" : "available", tradeable: !stale };
  }
  async function getQuotes(requested = catalogue) {
    const items = requested.map((v) => instrument(typeof v === "string" ? v : v?.symbol)).filter(Boolean);
    const unique = [...new Map(items.map((i) => [i.symbol, i])).values()];
    if (!unique.length) return [];
    const missing = unique.filter((i) => !pending.has(i.symbol) &&
      (!failures.has(i.symbol) || Date.now() - failures.get(i.symbol) >= 30000) &&
      (!cache.has(i.symbol) || Date.now() - cache.get(i.symbol).at >= ttl));
    if (missing.length) {
      const started = Date.now();
      const batch = Promise.resolve().then(() => selected.getQuotes(missing)).then((quotes) => {
        if (!Array.isArray(quotes)) throw new MarketError();
        for (const q of quotes) {
          const valid = decorate(q);
          if (!valid || !missing.some((i) => i.symbol === q.symbol)) continue;
          const previous = cache.get(q.symbol);
          if (!previous || Date.parse(q.timestamp) >= Date.parse(previous.quote.timestamp)) {
            cache.set(q.symbol, { quote: valid, at: started });
          }
        }
        return true;
      }).catch(() => false);
      for (const i of missing) {
        const p = batch.then((ok) => {
          const entry = cache.get(i.symbol);
          if (!ok || !entry || entry.at !== started) {
            failures.set(i.symbol, Date.now());
            return entry && Date.now() - entry.at <= maxAge ? decorate(entry.quote, true) : null;
          }
          failures.delete(i.symbol);
          return decorate(entry.quote);
        }).finally(() => pending.delete(i.symbol));
        pending.set(i.symbol, p);
      }
    }
    return Promise.all(items.map(async (i) => {
      const entry = cache.get(i.symbol);
      const failed = failures.has(i.symbol);
      const q = pending.has(i.symbol) ? await pending.get(i.symbol) :
        failed && (!entry || Date.now() - entry.at > maxAge) ? null : decorate(entry?.quote, failed);
      return q || unavailable(i);
    }));
  }
  async function getQuote(symbol) {
    const i = instrument(typeof symbol === "string" ? symbol : symbol?.symbol);
    return i ? (await getQuotes([i]))[0] : null;
  }
  async function getHistoricalCandles(symbol, period) {
    const i = instrument(typeof symbol === "string" ? symbol : symbol?.symbol);
    if (!i || !Object.hasOwn(counts, period)) throw new MarketError("Invalid instrument or period.", 400);
    const key = i.symbol + ":" + period;
    if (history.has(key) && Date.now() - history.get(key).at < Math.max(ttl, 3600000)) return history.get(key).data;
    if (!historyPending.has(key)) {
      const p = selected.getHistoricalCandles(i, period).then((candles) => {
        const status = selected.getProviderStatus();
        const data = { candles, provider: status.provider, frequency: status.provider === "demo" ? "simulated daily" : "daily",
          source: status.provider === "demo" ? "Synthetic simulation" : "Twelve Data",
          ...(status.provider === "demo" ? { datasetVersion: VERSION } : {}),
          latestTimestamp: candles.at(-1)?.timestamp || null, period };
        history.set(key, { at: Date.now(), data }); return data;
      }).catch(() => { throw new MarketError(); }).finally(() => historyPending.delete(key));
      historyPending.set(key, p);
    }
    return historyPending.get(key);
  }
  return { getQuote, getQuotes, getHistoricalCandles, searchInstruments, getProviderStatus: () => selected.getProviderStatus() };
}
const quoteService = createMarketDataService();
module.exports = { createMarketDataService, quoteService };
