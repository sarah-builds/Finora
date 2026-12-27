const { Types } = require("mongoose");
const { OrdersModel } = require("../model/OrdersModel");
const { PortfolioSnapshot } = require("../model/PortfolioSnapshot");
const { portfolioOverview } = require("./portfolioService");
const { snapshotRisk, concentration, riskContributions } = require("./riskAnalyticsService");
const { generateHistory, VERSION } = require("../market/syntheticHistory");
const { instrument, catalogue } = require("../market/catalogue");

const UNSUPPORTED = "I can currently answer questions about your portfolio value, holdings, trading performance and available risk metrics.";
const metric = (label, value, unit) => ({ label, value, unit });
const rupees = (n) => Number.isFinite(n) ? new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(n / 100) : "unavailable";
const pct = (n) => Number.isFinite(n) ? (n * 100).toFixed(2) + "%" : "unavailable";
const normalizeQuestion = (q) => q.toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
function mentionedSymbol(question) {
  const q = " " + normalizeQuestion(question) + " ";
  const matches = catalogue.filter((i) => [i.symbol, i.companyName].some((name) => q.includes(" " + normalizeQuestion(name) + " ")));
  return matches.length === 1 ? matches[0].symbol : null;
}

// Restrict comparisons to the latest uninterrupted series with a known source.
function comparableHistory(snapshots) {
  const ordered = (snapshots || []).filter((s) => s && typeof s.snapshotDate === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(s.snapshotDate) && Number.isFinite(Date.parse(s.snapshotDate)) &&
    Number.isSafeInteger(s.totalAssetValuePaise) && s.totalAssetValuePaise > 0)
    .sort((a, b) => a.snapshotDate.localeCompare(b.snapshotDate));
  const sourceOf = (s) => typeof s?.source === "string" ? s.source.trim() : "";
  const source = sourceOf(ordered.at(-1));
  if (!source || source.toLowerCase() === "unknown") return { risk: snapshotRisk([]), excluded: ordered.length > 0 };
  let first = ordered.length - 1;
  while (first > 0 && sourceOf(ordered[first - 1]) === source) first--;
  return { risk: snapshotRisk(ordered.slice(first)), excluded: first > 0 };
}

// A small vocabulary deliberately limits the assistant to supported account questions.
function interpretQuestion(question) {
  if (typeof question !== "string" || question.length > 300) return "unsupported";
  const q = normalizeQuestion(question);
  if (!q || /[$€£¥]/.test(question) || /\b(news|predict|prediction|forecast|projection|projected|recommend|should|tomorrow|future|next|will|expected|buy now|sell now|weather|market cause|usd|eur|gbp|jpy|cad|aud|sgd|dollars?|euros?|pounds?|yen|yuan|convert|conversion|exchange rate|foreign currency)\b/.test(q) ||
      /\b(in|after|within) \d+ (days?|months?|years?)\b|\b(by|in) 20\d\d\b/.test(q)) return "unsupported";
  if (/\bwhy\b/.test(q)) {
    if (/\b(portfolio|account)\b/.test(q) && /\b(down|decline|declined|fall|fell|fallen|loss|losses)\b/.test(q)) return "decline";
    return /\bportfolio\b/.test(q) && /\b(up|gains|profit)\b/.test(q) ? "periodChange" : "unsupported";
  }
  const has = (re) => re.test(q);
  if (has(/\b(portfolio|account)\b/) && has(/\b(decline|declined|fall|fell|fallen|down)\b/)) return "decline";
  if (mentionedSymbol(question) && has(/\b(realized|realised)\b/)) return "unsupported";
  if (mentionedSymbol(question) && has(/\b(holding|holdings|shares|quantity|quantities|price|pnl|p l|profit|loss|worth)\b/)) return "holdingDetail";
  if (has(/\b(risk contribution|risk contributions|contributing to risk|risk contributor|risk contributors|contribute to risk|contributes to risk)\b/)) return "riskContribution";
  if (has(/\b(volatility|volatile|drawdown|sharpe)\b/)) return "riskHistory";
  if (has(/\b(concentrated|concentration|diversified|diversification|hhi)\b/)) return "concentration";
  if (has(/\b(weekly|week|recently|changed|changes|history|historical)\b/) && has(/\b(portfolio|account|value|performance)\b/)) return has(/\b(weekly|week)\b/) ? "weeklyChange" : "periodChange";
  if (has(/\b(unrealized|unrealised|unrealized pnl|unrealised pnl)\b/)) return "unrealized";
  if (has(/\b(realized|realised)\b/)) return "realized";
  if ((has(/\b(combined|total trading)\b/) && has(/\b(pnl|p l|profit|profits|loss|losses)\b/)) ||
      (has(/\bportfolio\b/) && has(/\b(gains|profits)\b/) && has(/\b(losses|loss)\b/))) return "combined";
  if (has(/\b(highest|largest|biggest|most)\b/) && has(/\b(allocation|holding|holdings|stock|stocks|position|positions)\b/)) return "largest";
  if (has(/\b(lowest|smallest|least)\b/) && has(/\b(allocation|holding|holdings|stock|stocks|position|positions)\b/)) return "smallest";
  if (has(/\b(recent trades|recent orders|trading activity|trade history|order history)\b/)) return "activity";
  if (has(/\b(buy orders|sell orders|executed orders|trading performance|trades|orders)\b/)) return "trading";
  if (has(/\b(total account value|total assets|account value|total portfolio value|including cash|including wallet|including the wallet|including balance|with cash)\b/)) return "value";
  if (has(/\b(portfolio|investment)\b/) && has(/\b(value|worth)\b/) && has(/\b(cash|wallet|balance)\b/)) return "value";
  if (has(/\b(wallet|cash|available balance)\b/)) return "wallet";
  if (has(/\b(invested cost|cost basis|total invested)\b/)) return "cost";
  if (has(/\b(holdings|holding|positions|quantities|simulated prices)\b/)) return "holdings";
  if (has(/\b(portfolio value|portfolio worth|investment value)\b/) ||
      (has(/\b(portfolio|investments)\b/) && has(/\b(worth|value|worth is)\b/))) return "value";
  return "unsupported";
}

function buildInsight(intent, data = {}) {
  const o = data.overview || {};
  const result = { intent, answer: "", metrics: [], dataSource: { portfolio: o.source || null, history: null },
    observationPeriod: null, limitations: [] };
  if (o.observedAt) {
    const at = new Date(o.observedAt);
    if (Number.isFinite(at.getTime())) result.observationPeriod = { start: at.toISOString(), end: at.toISOString(), observations: 1 };
  }
  const add = (label, value, unit) => { if (value != null && (typeof value !== "number" || Number.isFinite(value))) result.metrics.push(metric(label, value, unit)); };
  const simulated = () => { if (o.source === "demo") result.limitations.push("Market prices are simulated."); };
  const amounts = {
    wallet: ["Available virtual wallet balance", "walletBalancePaise"],
    cost: ["Invested cost", "investedCostPaise"], realized: ["Net realized trading P&L", "realizedPnlPaise"],
    unrealized: ["Unrealized P&L", "unrealizedPnlPaise"], combined: ["Combined trading P&L", "combinedPnlPaise"],
  };
  if (intent === "unsupported") { result.answer = UNSUPPORTED; return result; }
  if (intent === "value") {
    const invested = o.portfolioValuePaise, cash = o.walletBalancePaise;
    const total = Number.isSafeInteger(invested) && Number.isSafeInteger(cash) && Number.isSafeInteger(invested + cash) ? invested + cash : null;
    add("Invested portfolio value", invested, "paise"); add("Available wallet balance", cash, "paise");
    add("Total account value", total, "paise");
    result.answer = total == null ? "Total account value is unavailable because the valuation is incomplete." :
      "Your invested portfolio is " + rupees(invested) + ", and your total account value including " + rupees(cash) + " in available cash is " + rupees(total) + ".";
    simulated(); return result;
  }
  if (intent === "holdingDetail") {
    const positions = (o.positions || []).filter((p) => p.symbol === data.symbol);
    if (!positions.length) { result.answer = "You have no recorded holding for that instrument."; return result; }
    if (positions.some((p) => !p.valid)) { result.answer = "This holding cannot currently be valued."; return result; }
    const qty = positions.reduce((n, p) => n + p.qty, 0);
    const pnl = positions.reduce((n, p) => n + p.pnlPaise, 0);
    const value = positions.reduce((n, p) => n + p.marketValuePaise, 0);
    result.answer = data.symbol + " has " + qty + " shares with unrealized P&L of " + rupees(pnl) + ".";
    add("Quantity", qty, "shares"); add("Current value", value, "paise");
    add("Current price", positions[0].quote?.pricePaise, "paise"); add("Unrealized P&L", pnl, "paise");
    simulated(); return result;
  }
  if (amounts[intent]) {
    const [label, key] = amounts[intent];
    add(label, o[key], "paise");
    result.answer = o[key] == null ? `${label} is unavailable because the valuation is incomplete.` : `${label} is ${rupees(o[key])}.`;
    if (intent === "realized") result.limitations.push("Net realized P&L combines recorded gains and losses on executed sales; it is not gross winning-trade profit.");
    if (intent === "combined") {
      add("Realized P&L", o.realizedPnlPaise, "paise"); add("Unrealized P&L", o.unrealizedPnlPaise, "paise");
      if (o.combinedPnlPaise != null) result.answer += " This includes " + rupees(o.realizedPnlPaise) + " realized from sales and " + rupees(o.unrealizedPnlPaise) + " unrealized on current holdings.";
      result.limitations.push("Trading P&L does not establish the cause of a market move or measure a specific period's return.");
    }
    if (intent === "value" || intent === "unrealized" || intent === "combined") simulated();
    return result;
  }
  if (["holdings", "largest", "smallest", "concentration", "riskContribution"].includes(intent)) {
    const allocation = concentration(o);
    if (!allocation.available) { result.answer = "Holding allocation is unavailable because the valuation is incomplete."; return result; }
    if (!allocation.weights.length) { result.answer = "You have no invested holdings to analyze."; return result; }
    const rows = allocation.weights;
    if (intent === "largest" || intent === "smallest") {
      const row = intent === "largest" ? rows[0] : rows.at(-1);
      result.answer = `${row.symbol} has the ${intent} allocation at ${pct(row.weight)} of invested holdings (${rupees(row.valuePaise)}).`;
      add(`${row.symbol} allocation`, row.weight, "fraction"); add(`${row.symbol} value`, row.valuePaise, "paise");
    } else if (intent === "concentration") {
      result.answer = `Your largest holding, ${rows[0].symbol}, represents ${pct(rows[0].weight)} of invested value. The concentration index is ${allocation.concentrationIndex.toFixed(4)} on a 0–1 scale.`;
      add("Largest holding weight", rows[0].weight, "fraction"); add("Concentration index", allocation.concentrationIndex, "index");
    } else if (intent === "riskContribution") {
      const histories = new Map();
      if (o.source === "demo") for (const row of rows) {
        const listing = instrument(row.symbol);
        if (listing && (row.instrumentId === listing.instrumentId || row.instrumentId === row.symbol)) {
          histories.set(row.instrumentId || row.symbol, generateHistory(row.symbol, VERSION).slice(-252));
        }
      }
      const modeled = riskContributions(rows, histories);
      if (!modeled.available) { result.answer = "Modeled holding risk is unavailable."; result.limitations.push(modeled.reason); return result; }
      const ranked = [...modeled.contributions].sort((a, b) => b.fractionOfRisk - a.fractionOfRisk);
      result.answer = `${ranked[0].symbol} has the largest modeled risk contribution at ${pct(ranked[0].fractionOfRisk)}.`;
      ranked.forEach((r) => add(r.symbol + " risk contribution", r.fractionOfRisk, "fraction"));
      result.dataSource.history = "synthetic"; result.observationPeriod = { start: modeled.startDate, end: modeled.endDate, observations: modeled.observationCount };
      result.limitations.push("Modeled using current invested weights and synthetic history; cash is excluded. Historical holdings are not reconstructed.");
    } else {
      result.answer = "Here are your current invested holdings and their unrealized P&L.";
      for (const p of o.positions) if (p.valid) {
        add(p.symbol + " quantity", p.qty, "shares"); add(p.symbol + " price", p.quote?.pricePaise, "paise"); add(p.symbol + " unrealized P&L", p.pnlPaise, "paise");
      }
    }
    simulated(); return result;
  }
  if (intent === "trading" || intent === "activity") {
    const t = data.trading;
    if (!t) { result.answer = "Trading history is unavailable."; return result; }
    if (intent === "activity") {
      result.answer = t.recent.length ? `Your ${t.recent.length} most recent executed orders are listed in the supporting metrics.` : "You have no executed orders yet.";
      t.recent.forEach((r) => add(`${r.mode} ${r.symbol} · ${new Date(r.executedAt || r.createdAt).toISOString().slice(0, 10)}`, r.qty, "shares"));
    } else {
      result.answer = `You have ${t.buy} executed buy orders and ${t.sell} executed sell orders.`;
      add("Executed buys", t.buy, "count"); add("Executed sells", t.sell, "count");
      if (t.pnlComplete) { add("Realized profits", t.profit, "paise"); add("Realized losses", t.loss, "paise"); }
      else result.limitations.push("Some sell orders lack recorded realized P&L.");
    }
    result.dataSource.portfolio = "executed orders"; return result;
  }
  if (["periodChange", "weeklyChange", "riskHistory", "decline"].includes(intent)) {
    const snapshots = data.snapshots || [];
    const { risk, excluded } = comparableHistory(snapshots);
    result.dataSource.history = risk.sources;
    result.observationPeriod = { start: risk.startDate, end: risk.endDate, observations: risk.observationCount };
    if (excluded) result.limitations.push("Earlier or unknown-source snapshots were excluded because valuation sources are not comparable.");
    if (intent === "riskHistory") {
      add("Annualized volatility", risk.volatilityAnnual, "fraction"); add("Maximum observed drawdown", risk.maxDrawdown, "fraction"); add("Sharpe ratio", risk.sharpe, "ratio");
      result.answer = risk.maxDrawdown == null ? "There are insufficient recorded snapshots for risk metrics." : `Maximum observed drawdown is ${pct(risk.maxDrawdown)}.`;
      if (risk.volatilityAnnual != null) result.answer += ` Annualized volatility is ${pct(risk.volatilityAnnual)}.`;
      if (risk.unavailableReason) result.limitations.push(risk.unavailableReason);
      result.limitations.push("Drawdown uses recorded snapshots and can miss declines between observations."); return result;
    }
    const points = risk.points;
    const end = points.at(-1);
    const start = intent === "decline" ? points.at(-2) :
      intent === "weeklyChange" && end ? points.find((p) => Date.parse(end.date) - Date.parse(p.date) === 7 * 86400000) : points[0];
    if (!start || !end || start === end || (intent === "decline" && (!Number.isFinite(end.observedAt - start.observedAt) || end.observedAt <= start.observedAt)) ||
      (intent === "weeklyChange" && (!Number.isFinite(end.observedAt - start.observedAt) ||
        Math.abs(end.observedAt - start.observedAt - 7 * 86400000) > 3600000))) {
      result.answer = intent === "weeklyChange" ? "There are insufficient comparable snapshots seven days apart for a weekly change." : "At least two comparable recorded snapshots are needed to establish a portfolio change.";
      result.limitations.push("No missing observations are estimated."); return result;
    }
    const change = end.valuePaise - start.valuePaise;
    result.observationPeriod = { start: start.date, end: end.date, observations: intent === "weeklyChange" || intent === "decline" ? 2 : points.length };
    add("Starting account value", start.valuePaise, "paise"); add("Ending account value", end.valuePaise, "paise");
    add("Account value change", change, "paise"); add("Percentage change", change / start.valuePaise, "fraction");
    result.answer = intent === "decline" ?
      (change < 0 ? "Recorded account value declined by " + rupees(-change) + " (" + pct(-change / start.valuePaise) + ") from " + start.date + " to " + end.date + "." :
        "No decline is established between the latest comparable snapshots (" + start.date + " to " + end.date + "). Account value changed by " + rupees(change) + ".") :
      `Recorded account value changed by ${rupees(change)} (${pct(change / start.valuePaise)}) from ${start.date} to ${end.date}.`;
    result.limitations.push("Account value includes cash and holdings; changes are not adjusted for cash flows."); return result;
  }
  result.answer = UNSUPPORTED; return result;
}

async function portfolioInsights(userId, question, config, quotes) {
  const intent = interpretQuestion(question);
  if (intent === "unsupported") return buildInsight(intent);
  const overview = await portfolioOverview(userId, config, quotes);
  const data = { overview, symbol: intent === "holdingDetail" ? mentionedSymbol(question) : null };
  if (["periodChange", "weeklyChange", "riskHistory", "decline"].includes(intent)) {
    data.snapshots = await PortfolioSnapshot.find({ userId }).sort({ snapshotDate: -1 }).limit(365).lean();
  }
  if (["trading", "activity"].includes(intent)) {
    const rows = await OrdersModel.aggregate([
      { $match: { userId: new Types.ObjectId(userId), status: "EXECUTED" } },
      { $group: { _id: "$mode", count: { $sum: 1 }, known: { $sum: { $cond: [{ $isNumber: "$realizedPnlPaise" }, 1, 0] } },
        profit: { $sum: { $cond: [{ $gt: ["$realizedPnlPaise", 0] }, "$realizedPnlPaise", 0] } },
        loss: { $sum: { $cond: [{ $lt: ["$realizedPnlPaise", 0] }, "$realizedPnlPaise", 0] } } } },
    ]);
    const buy = rows.find((r) => r._id === "BUY"), sell = rows.find((r) => r._id === "SELL");
    const recent = await OrdersModel.find({ userId, status: "EXECUTED" }).sort({ createdAt: -1, _id: -1 }).limit(5).lean();
    data.trading = { buy: buy?.count || 0, sell: sell?.count || 0, profit: sell?.profit || 0, loss: sell?.loss || 0,
      pnlComplete: !sell || sell.known === sell.count, recent };
  }
  return buildInsight(intent, data);
}
module.exports = { interpretQuestion, buildInsight, portfolioInsights, UNSUPPORTED };
