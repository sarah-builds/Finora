const demo = require("../config/demoStockQuotes");
const names = {
  INFY: "Infosys", ONGC: "Oil and Natural Gas Corporation", TCS: "Tata Consultancy Services",
  KPITTECH: "KPIT Technologies", QUICKHEAL: "Quick Heal Technologies", WIPRO: "Wipro",
  "M&M": "Mahindra & Mahindra", RELIANCE: "Reliance Industries", HUL: "Hindustan Unilever (legacy demo symbol)",
  BHARTIARTL: "Bharti Airtel", HDFCBANK: "HDFC Bank", HINDUNILVR: "Hindustan Unilever",
  ITC: "ITC", SBIN: "State Bank of India", SGBMAY29: "Sovereign Gold Bond May 2029",
  TATAPOWER: "Tata Power", EVEREADY: "Eveready Industries India", JUBLFOOD: "Jubilant FoodWorks",
};
// Legacy demo symbols retain their Phase 2 identities. External mappings require verification.
const catalogue = demo.map((q) => Object.freeze({
  symbol: q.symbol, name: q.name, companyName: names[q.symbol] || q.name,
  exchange: "NSE", instrumentId: "NSE:" + q.symbol, currency: "INR",
  assetType: q.symbol === "SGBMAY29" ? "BOND" : "EQUITY", active: true,
  providerSymbol: ["HUL", "SGBMAY29"].includes(q.symbol) ? null : q.symbol,
}));
const bySymbol = new Map(catalogue.map((i) => [i.symbol, i]));
function instrument(symbol) { return typeof symbol === "string" ? bySymbol.get(symbol.toUpperCase()) || null : null; }
function searchInstruments({ query = "", offset = 0, limit = 20 } = {}) {
  const term = query.toLowerCase();
  const matches = catalogue.filter((i) => i.active && (i.symbol.toLowerCase().includes(term) || i.companyName.toLowerCase().includes(term)));
  return { instruments: matches.slice(offset, offset + limit), total: matches.length, offset, limit };
}
module.exports = { catalogue, instrument, searchInstruments };
