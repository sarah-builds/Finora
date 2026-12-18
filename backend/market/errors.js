class MarketError extends Error {
  constructor(message = "Market data is unavailable.", status = 503) { super(message); this.status = status; }
}
module.exports = { MarketError };
