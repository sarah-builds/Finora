const DAY = 86400000;
const RISK_FREE_ANNUAL = 0.04;
const { HoldingsModel } = require("../model/HoldingsModel");
const { instrument, catalogue } = require("../market/catalogue");
const { assertSafe } = require("./financialMath");
// Require at least 30 daily returns. This is a display threshold, not a reliability guarantee.
const MIN_DAILY_RETURNS = 30;
const DAILY_TOLERANCE_MS = 60 * 60 * 1000;

function resolveHoldingInstrument(holding) {
  const normalize = (v) => typeof v === "string" ? v.trim().toUpperCase() : "";
  const id = normalize(holding.instrumentId), exchange = normalize(holding.exchange), symbol = normalize(holding.symbol);
  const name = normalize(holding.name);
  const match = id ? catalogue.find((i) => normalize(i.instrumentId) === id) : symbol ? instrument(symbol) :
    catalogue.find((i) => [i.symbol, i.name, i.companyName].some((value) => normalize(value) === name));
  // The quote catalogue currently covers one exchange. Do not merge or price a different identity as its listing.
  if (!match || (exchange && normalize(match.exchange) !== exchange) || (symbol && normalize(match.symbol) !== symbol)) return null;
  return match;
}

// Read current holdings without initializing a wallet or recording a snapshot.
async function currentRiskValuation(userId, quotes) {
  const holdings = await HoldingsModel.find({ userId }).lean();
  const resolved = holdings.map(resolveHoldingInstrument);
  const symbols = resolved.map((i) => i?.symbol).filter(Boolean);
  const prices = new Map((await quotes.getQuotes([...new Set(symbols)])).map((q) => [q.symbol, q]));
  let total = 0;
  const positions = holdings.map((h, index) => {
    const listing = resolved[index];
    const symbol = listing?.symbol;
    const quote = prices.get(symbol);
    if (!Number.isSafeInteger(h.qty) || h.qty <= 0 ||
        (!Number.isSafeInteger(h.costBasisPaise) && !Number.isFinite(h.avg)) ||
        !quote || quote.tradeable !== true || !Number.isSafeInteger(quote.pricePaise) || quote.pricePaise <= 0) {
      return { symbol, valid: false };
    }
    const value = assertSafe(quote.pricePaise * h.qty);
    total = assertSafe(total + value);
    return { symbol, instrumentId: listing.instrumentId, valid: true, marketValuePaise: value };
  });
  const complete = positions.every((p) => p.valid);
  return { valuationComplete: complete, portfolioValuePaise: complete ? total : null, positions };
}

function mean(values) { return values.reduce((sum, v) => sum + v, 0) / values.length; }
function covariance(a, b) {
  const ma = mean(a), mb = mean(b);
  return a.reduce((sum, v, i) => sum + (v - ma) * (b[i] - mb), 0) / (a.length - 1);
}
function dateNumber(date) {
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return NaN;
  const time = Date.parse(date + "T00:00:00Z");
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === date ? time : NaN;
}
function snapshotRisk(snapshots) {
  const points = snapshots.filter((s) => Number.isSafeInteger(s.totalAssetValuePaise) && s.totalAssetValuePaise > 0 &&
    Number.isFinite(dateNumber(s.snapshotDate))).map((s) => ({ date: s.snapshotDate, valuePaise: s.totalAssetValuePaise, source: s.source,
      observedAt: s.observedAt instanceof Date ? s.observedAt.getTime() :
        typeof s.observedAt === "string" && /(?:Z|[+-]\d\d:\d\d)$/.test(s.observedAt) ? Date.parse(s.observedAt) : NaN }))
    .sort((a, b) => a.date.localeCompare(b.date));
  const validTime = (p) => {
    const shifted = new Date(p.observedAt + 330 * 60000);
    return Number.isFinite(shifted.getTime()) && shifted.toISOString().slice(0, 10) === p.date;
  };
  const dailyPairs = points.slice(1).map((p, i) => {
    const previous = points[i], interval = p.observedAt - previous.observedAt;
    return validTime(previous) && validTime(p) && dateNumber(p.date) - dateNumber(previous.date) === DAY &&
      Math.abs(interval - DAY) <= DAILY_TOLERANCE_MS;
  });
  const validDailyReturnCount = dailyPairs.filter(Boolean).length;
  const regular = dailyPairs.length > 0 && dailyPairs.every(Boolean);
  const returns = points.slice(1).map((p, i) => p.valuePaise / points[i].valuePaise - 1);
  let peak = 0, peakDate = null, maxDrawdown = null, troughDate = null, drawdownPeakDate = null;
  for (const p of points) {
    if (p.valuePaise > peak) { peak = p.valuePaise; peakDate = p.date; }
    const decline = (peak - p.valuePaise) / peak;
    if (maxDrawdown === null || decline > maxDrawdown) {
      maxDrawdown = decline; troughDate = p.date; drawdownPeakDate = peakDate;
    }
  }
  const variance = regular && validDailyReturnCount >= MIN_DAILY_RETURNS ? covariance(returns, returns) : null;
  const deviation = variance !== null && variance > 1e-24 ? Math.sqrt(variance) : null;
  const dailyFree = Math.pow(1 + RISK_FREE_ANNUAL, 1 / 365) - 1;
  return { observationCount: points.length, returnCount: returns.length, validDailyReturnCount, minimumDailyReturns: MIN_DAILY_RETURNS,
    startDate: points[0]?.date || null,
    endDate: points.at(-1)?.date || null, regularCalendarDays: regular, riskFreeAnnual: RISK_FREE_ANNUAL,
    annualizationPeriods: 365, volatilityAnnual: deviation === null ? null : deviation * Math.sqrt(365),
    sharpe: deviation === null ? null : (mean(returns) - dailyFree) / deviation * Math.sqrt(365),
    maxDrawdown: points.length < 2 ? null : maxDrawdown, drawdownPeakDate, troughDate,
    unavailableReason: !regular && points.length > 1 ? "Missing dates or irregular observation times prevent annualization." :
      validDailyReturnCount < MIN_DAILY_RETURNS ? `At least ${MIN_DAILY_RETURNS} approximately daily returns are required.` :
        deviation === null ? "Return variance is zero." : null,
    sources: [...new Set(points.map((p) => p.source).filter(Boolean))], points };
}
function concentration(overview) {
  if (!overview.valuationComplete) return { available: false, weights: [], topFive: [], concentrationIndex: null };
  const total = overview.portfolioValuePaise;
  if (!total) return { available: true, weights: [], topFive: [], concentrationIndex: null };
  const grouped = new Map();
  for (const p of overview.positions.filter((row) => row.valid && row.marketValuePaise > 0)) {
    const identity = p.instrumentId || (p.exchange ? p.exchange + ":" + p.symbol : p.symbol);
    const row = grouped.get(identity) || { instrumentId: identity, symbol: p.symbol, valuePaise: 0 };
    row.valuePaise = assertSafe(row.valuePaise + p.marketValuePaise);
    grouped.set(identity, row);
  }
  const weights = [...grouped.values()].map((p) => ({ ...p, weight: p.valuePaise / total }))
    .sort((a, b) => b.weight - a.weight || a.instrumentId.localeCompare(b.instrumentId));
  return { available: true, weights, topFive: weights.slice(0, 5), concentrationIndex: weights.reduce((n, p) => n + p.weight ** 2, 0) };
}
function riskContributions(weights, histories) {
  if (!weights.length) return { available: false, reason: "No holdings to evaluate.", contributions: [] };
  const series = weights.map((w) => histories.get(w.instrumentId || w.symbol));
  if (series.some((s) => !s || s.length < 51)) return { available: false, reason: "Insufficient aligned history.", contributions: [] };
  const dates = series[0].map((p) => p.timestamp);
  if (series.some((s) => s.length !== dates.length || s.some((p, i) => p.timestamp !== dates[i] || !Number.isSafeInteger(p.closePaise) || p.closePaise <= 0))) {
    return { available: false, reason: "Historical dates or prices do not align.", contributions: [] };
  }
  const returns = series.map((s) => s.slice(1).map((p, i) => p.closePaise / s[i].closePaise - 1));
  const portfolio = returns[0].map((_, i) => returns.reduce((sum, r, j) => sum + weights[j].weight * r[i], 0));
  const variance = covariance(portfolio, portfolio);
  if (variance <= 1e-24) return { available: false, reason: "Portfolio return variance is zero.", contributions: [] };
  const sigma = Math.sqrt(variance);
  return { available: true, source: "synthetic", observationCount: dates.length,
    startDate: dates[0], endDate: dates.at(-1), annualizationPeriods: 252, annualVolatility: sigma * Math.sqrt(252),
    contributions: weights.map((w, i) => ({ symbol: w.symbol, instrumentId: w.instrumentId || w.symbol, weight: w.weight,
      annualVolatilityContribution: w.weight * covariance(returns[i], portfolio) / sigma * Math.sqrt(252),
      fractionOfRisk: w.weight * covariance(returns[i], portfolio) / variance })) };
}
module.exports = { snapshotRisk, concentration, riskContributions, currentRiskValuation, resolveHoldingInstrument,
  covariance, RISK_FREE_ANNUAL, MIN_DAILY_RETURNS, DAILY_TOLERANCE_MS };
