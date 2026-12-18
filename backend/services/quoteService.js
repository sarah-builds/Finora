const demoQuotes = require("../config/demoStockQuotes");
// The trading service depends only on this provider interface.
const bySymbol = new Map(demoQuotes.map((quote) => [quote.symbol, quote]));
const quoteService = {
  async getQuote(symbol) { return bySymbol.get(symbol) || null; },
  async getQuotes() { return [...bySymbol.values()]; },
};
module.exports = { quoteService };
