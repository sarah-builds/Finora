// Published versions are append-only. A new set of prices or parameters needs a new version.
const V1 = Object.freeze({
  basePrices: Object.freeze({ INFY: 155545, ONGC: 11680, TCS: 319480, KPITTECH: 26645,
    QUICKHEAL: 30855, WIPRO: 57775, "M&M": 77980, RELIANCE: 211240, HUL: 51240,
    BHARTIARTL: 54115, HDFCBANK: 152235, HINDUNILVR: 241735, ITC: 20790, SBIN: 43020,
    SGBMAY29: 471900, TATAPOWER: 12415, EVEREADY: 31235, JUBLFOOD: 308265 }),
  algorithm: "ohlc-v1", days: 500, endUtc: Date.UTC(2025, 0, 17), marketScale: 0.012, individualScale: 0.018,
  drift: 0.0002, spreadBase: 0.001, spreadScale: 0.006,
});
const VERSIONS = Object.freeze({ "synthetic-v1": V1 });
module.exports = { VERSIONS };
