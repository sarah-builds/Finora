const quotes = require("../config/demoStockQuotes");
const { catalogue, searchInstruments } = require("./catalogue");
const { generateHistory, VERSION } = require("./syntheticHistory");
const prices = new Map(quotes.map((q) => [q.symbol, q]));
// Historical prices are synthetic and independent of exchange observations.
const counts = { "1D": 1, "1W": 5, "1M": 22, "3M": 66, "6M": 132, "1Y": 252, ALL: 500 };
class DemoMarketDataProvider {
  searchInstruments(query) { return searchInstruments(query); }
  getProviderStatus() { return { provider: "demo", frequency: "simulated", available: true }; }
  async getQuote(i) {
    const q = prices.get(i.symbol);
    if (!q) return null;
    const changePercent = Number(q.change.replace("%", ""));
    const previousClosePaise = Math.round(q.pricePaise / (1 + changePercent / 100));
    return { ...i, pricePaise: q.pricePaise, previousClosePaise, changePaise: q.pricePaise - previousClosePaise,
      changePercent, change: q.change, provider: "demo", source: "Simulated fixture",
      frequency: "simulated", timestamp: "2025-01-17T04:30:00.000Z", retrievedAt: new Date().toISOString(),
      freshness: "simulated", tradeable: true };
  }
  async getQuotes(instruments) { return Promise.all(instruments.map((i) => this.getQuote(i))); }
  async getHistoricalCandles(i, period) {
    const q = prices.get(i.symbol);
    if (!q || !Object.hasOwn(counts, period)) return [];
    return generateHistory(i.symbol, VERSION).slice(-counts[period]);
  }
}
module.exports = { DemoMarketDataProvider, counts };
