const { MarketError } = require("./errors");
const { searchInstruments } = require("./catalogue");

const periods = { "1D": 1, "1W": 5, "1M": 22, "3M": 66, "6M": 132, "1Y": 252, ALL: 500 };
function paise(value) {
  if (typeof value !== "string" && typeof value !== "number") return null;
  if (String(value).trim() === "") return null;
  const n = Number(value);
  const result = Math.round(n * 100);
  return Number.isFinite(n) && n > 0 && Number.isSafeInteger(result) && result > 0 ? result : null;
}
function timestamp(value) {
  const ms = Number(value) * 1000;
  return Number.isFinite(ms) && ms > 0 && ms < Date.now() + 60000 ? new Date(ms).toISOString() : null;
}
function normalizeQuote(i, data) {
  if (!data || data.symbol !== i.providerSymbol || data.exchange !== "NSE" || data.currency !== "INR") throw new MarketError();
  const pricePaise = paise(data.close);
  const previousClosePaise = paise(data.previous_close);
  const time = timestamp(data.last_quote_at || data.timestamp);
  if (!pricePaise || !time) throw new MarketError();
  const changePaise = previousClosePaise ? pricePaise - previousClosePaise : null;
  return { ...i, pricePaise, previousClosePaise, changePaise,
    changePercent: previousClosePaise ? changePaise / previousClosePaise * 100 : null,
    openPaise: paise(data.open), highPaise: paise(data.high), lowPaise: paise(data.low),
    volume: data.volume != null && Number.isFinite(Number(data.volume)) && Number(data.volume) >= 0 ? Number(data.volume) : null,
    provider: "twelve", source: "Twelve Data", frequency: "latest available", timestamp: time,
    retrievedAt: new Date().toISOString(), marketOpen: typeof data.is_market_open === "boolean" ? data.is_market_open : null };
}
function normalizeCandles(values) {
  if (!Array.isArray(values)) throw new MarketError();
  const seen = new Set();
  return values.map((v) => {
    const raw = typeof v.datetime === "string" ? v.datetime.replace(" ", "T") : "";
    const ms = Date.parse(/[Z+-]\d\d:?\d\d$|Z$/.test(raw) ? raw : raw + (raw.length === 10 ? "T00:00:00Z" : "Z"));
    const openPaise = paise(v.open), highPaise = paise(v.high), lowPaise = paise(v.low), closePaise = paise(v.close);
    if (!Number.isFinite(ms) || ms > Date.now() + 60000 || !openPaise || !highPaise || !lowPaise || !closePaise ||
        highPaise < Math.max(openPaise, closePaise) || lowPaise > Math.min(openPaise, closePaise)) throw new MarketError();
    return { timestamp: new Date(ms).toISOString(), openPaise, highPaise, lowPaise, closePaise,
      volume: v.volume != null && Number.isFinite(Number(v.volume)) && Number(v.volume) >= 0 ? Number(v.volume) : null };
  }).sort((a, b) => a.timestamp.localeCompare(b.timestamp)).filter((v) => {
    if (seen.has(v.timestamp)) return false;
    seen.add(v.timestamp); return true;
  });
}
class TwelveDataProvider {
  constructor({ apiKey, creditsPerMinute = 8, quoteFrequency = "latest-available", fetchImpl = fetch }) {
    this.apiKey = apiKey; this.limit = creditsPerMinute; this.fetch = fetchImpl;
    this.quoteFrequency = quoteFrequency;
    this.usage = []; this.cooldownUntil = 0; this.mappings = new Map(); this.mappingRequests = new Map();
  }
  searchInstruments(query) { return searchInstruments(query); }
  getProviderStatus() { return { provider: "twelve", frequency: this.quoteFrequency, available: Date.now() >= this.cooldownUntil }; }
  async request(path, params, cost = 1) {
    const now = Date.now();
    this.usage = this.usage.filter((v) => now - v.at < 60000);
    if (now < this.cooldownUntil || this.usage.reduce((n, v) => n + v.cost, 0) + cost > this.limit) {
      throw new MarketError("Market data rate limit reached.", 503);
    }
    this.usage.push({ at: now, cost });
    const url = new URL("https://api.twelvedata.com/" + path);
    for (const [key, value] of Object.entries({ ...params, apikey: this.apiKey })) url.searchParams.set(key, value);
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const response = await this.fetch(url, { signal: AbortSignal.timeout(8000) });
        if (response.status === 429) {
          this.cooldownUntil = Date.now() + 60000;
          throw new MarketError("Market data rate limit reached.");
        }
        if (!response.ok) {
          if (response.status >= 500 && attempt === 0) {
            await new Promise((resolve) => setTimeout(resolve, 300)); continue;
          }
          throw new MarketError();
        }
        const data = await response.json();
        if (!data || data.status === "error" || data.code) {
          if (Number(data?.code) === 429) this.cooldownUntil = Date.now() + 60000;
          throw new MarketError();
        }
        return data;
      } catch (error) {
        if (error instanceof MarketError) throw error;
        if (attempt === 0) { await new Promise((resolve) => setTimeout(resolve, 300)); continue; }
        this.cooldownUntil = Date.now() + 15000;
        throw new MarketError();
      }
    }
    throw new MarketError();
  }
  async verify(i) {
    if (!i.providerSymbol) throw new MarketError("This instrument has no verified provider mapping.");
    const cached = this.mappings.get(i.symbol);
    if (cached && Date.now() - cached < 86400000) return;
    if (!this.mappingRequests.has(i.symbol)) {
      const pending = (async () => {
        const data = await this.request("symbol_search", { symbol: i.providerSymbol });
        const exact = Array.isArray(data.data) && data.data.filter((m) =>
          m.symbol === i.providerSymbol && m.exchange === "NSE" && m.currency === "INR" && m.instrument_type === "Common Stock");
        if (!exact || exact.length !== 1) throw new MarketError("This instrument has no verified provider mapping.");
        this.mappings.set(i.symbol, Date.now());
      })().finally(() => this.mappingRequests.delete(i.symbol));
      this.mappingRequests.set(i.symbol, pending);
    }
    await this.mappingRequests.get(i.symbol);
  }
  async getQuote(i) {
    const quote = (await this.getQuotes([i]))[0];
    if (!quote) throw new MarketError();
    return quote;
  }
  async getQuotes(instruments) {
    const result = [];
    // Reserve credits for quotes while verifying new mappings.
    const remaining = () => Math.max(0, this.limit - this.usage
      .filter((v) => Date.now() - v.at < 60000).reduce((n, v) => n + v.cost, 0));
    const budget = remaining();
    const known = instruments.filter((i) => Date.now() - (this.mappings.get(i.symbol) || 0) < 86400000).slice(0, budget);
    const unknown = instruments.filter((i) => i.providerSymbol && !known.includes(i) &&
      Date.now() - (this.mappings.get(i.symbol) || 0) >= 86400000)
      .slice(0, Math.max(budget === 1 && !known.length ? 1 : 0, Math.floor((budget - known.length) / 2)));
    const verified = [...known];
    let next = 0;
    await Promise.all(Array.from({ length: Math.min(8, unknown.length) }, async () => {
      while (next < unknown.length) {
        const i = unknown[next++];
        try { await this.verify(i); verified.push(i); } catch { /* Unverified instruments remain unavailable. */ }
      }
    }));
    const used = this.usage.filter((v) => Date.now() - v.at < 60000).reduce((n, v) => n + v.cost, 0);
    const batch = verified.slice(0, Math.max(0, this.limit - used));
    if (!batch.length) {
      if (Date.now() < this.cooldownUntil || verified.length) throw new MarketError("Market data rate limit reached.");
      return result;
    }
    const data = await this.request("quote", { symbol: batch.map((i) => i.providerSymbol).join(","), exchange: "NSE" }, batch.length);
    for (const i of batch) {
      try {
        const quote = normalizeQuote(i, batch.length === 1 ? data : data[i.providerSymbol]);
        quote.frequency = this.quoteFrequency;
        quote.source = "Twelve Data (" + this.quoteFrequency + ")";
        result.push(quote);
      } catch { /* Invalid data is never used. */ }
    }
    return result;
  }
  async getHistoricalCandles(i, period) {
    await this.verify(i);
    if (!periods[period]) throw new MarketError("Unsupported period.", 400);
    const data = await this.request("time_series", { symbol: i.providerSymbol, exchange: "NSE",
      interval: "1day", outputsize: String(periods[period]), timezone: "UTC", order: "ASC" });
    if (data.meta?.symbol !== i.providerSymbol || data.meta?.exchange !== "NSE" || data.meta?.currency !== "INR") throw new MarketError();
    return normalizeCandles(data.values);
  }
}
module.exports = { TwelveDataProvider, normalizeQuote, normalizeCandles };
