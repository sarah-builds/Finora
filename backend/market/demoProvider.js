const quotes = require("../config/demoStockQuotes");
const { catalogue, searchInstruments } = require("./catalogue");
const prices = new Map(quotes.map((q) => [q.symbol, q]));
// Explicit synthetic daily fixture offsets in basis points, relative to the demo price.
// Dates and values are fixed and have no connection to exchange observations.
const candles = [
  ["2025-01-06", -220, -120, -260, -150], ["2025-01-07", -150, -90, -200, -110],
  ["2025-01-08", -110, -40, -145, -75], ["2025-01-09", -75, -30, -120, -55],
  ["2025-01-10", -55, 10, -90, -20], ["2025-01-13", -20, 45, -55, 15],
  ["2025-01-14", 15, 70, -15, 40], ["2025-01-15", 40, 80, 0, 30],
  ["2025-01-16", 30, 65, -10, 20], ["2025-01-17", 20, 55, -30, 0],
];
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
    if (!q || !counts[period]) return [];
    const scale = (offset) => Math.round(q.pricePaise * (10000 + offset) / 10000);
    return candles.slice(-counts[period]).map(([date, o, h, l, c]) => ({
      timestamp: date + "T03:45:00.000Z", openPaise: scale(o), highPaise: scale(h),
      lowPaise: scale(l), closePaise: scale(c), volume: null,
    }));
  }
}
module.exports = { DemoMarketDataProvider, counts };
