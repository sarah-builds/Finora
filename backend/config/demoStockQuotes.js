// Static demo prices in paise. Replace this provider when market data is introduced.
const quotes = [
  ["INFY", "INFY", 155545, "-1.60%"], ["ONGC", "ONGC", 11680, "-0.09%"],
  ["TCS", "TCS", 319480, "-0.25%"], ["KPITTECH", "KPITTECH", 26645, "3.54%"],
  ["QUICKHEAL", "QUICKHEAL", 30855, "-0.15%"], ["WIPRO", "WIPRO", 57775, "0.32%"],
  ["M&M", "M&M", 77980, "-0.01%"], ["RELIANCE", "RELIANCE", 211240, "1.44%"],
  ["HUL", "HUL", 51240, "1.04%"], ["BHARTIARTL", "BHARTIARTL", 54115, "0.58%"],
  ["HDFCBANK", "HDFCBANK", 152235, "10.04%"], ["HINDUNILVR", "HINDUNILVR", 241735, "3.49%"],
  ["ITC", "ITC", 20790, "2.92%"], ["SBIN", "SBIN", 43020, "32.63%"],
  ["SGBMAY29", "SGBMAY29", 471900, "-0.17%"], ["TATAPOWER", "TATAPOWER", 12415, "18.08%"],
  ["EVEREADY", "EVEREADY", 31235, "0%"], ["JUBLFOOD", "JUBLFOOD", 308265, "0%"],
];
module.exports = quotes.map(([symbol, name, pricePaise, change]) => Object.freeze({ symbol, name, pricePaise, change }));
