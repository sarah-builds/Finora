const { createHash } = require("node:crypto");
const { BacktestRun } = require("../model/BacktestRun");
const { BacktestError } = require("./backtestService");

const PAGE_SIZE = 30;
function requestError(message, status = 400) {
  const error = new BacktestError(message);
  error.status = status;
  return error;
}
function submissionFingerprint(dataset, initialCapitalPaise) {
  return createHash("sha256").update(JSON.stringify({ dataset, initialCapitalPaise })).digest("hex");
}
function publicRun(run) {
  const value = typeof run.toObject === "function" ? run.toObject() : { ...run };
  delete value.submissionKey;
  delete value.submissionFingerprint;
  return value;
}
async function saveBacktest(userId, fields, key) {
  if (key === undefined) return { run: publicRun(await BacktestRun.create({ userId, ...fields })), replayed: false };
  if (typeof key !== "string" || !/^[a-f0-9]{32}$/i.test(key)) throw requestError("Invalid submission key.");
  const fingerprint = submissionFingerprint(fields.dataset, fields.initialCapitalPaise);
  try {
    const run = await BacktestRun.create({ userId, ...fields, submissionKey: key, submissionFingerprint: fingerprint });
    return { run: publicRun(run), replayed: false };
  } catch (error) {
    if (error.code !== 11000) throw error;
    const existing = await BacktestRun.findOne({ userId, submissionKey: key }).select("+submissionFingerprint").lean();
    if (!existing) throw error;
    if (existing.submissionFingerprint !== fingerprint) throw requestError("Submission key was already used for a different backtest.", 409);
    return { run: publicRun(existing), replayed: true };
  }
}
function encodeCursor(run) {
  return Buffer.from(JSON.stringify([new Date(run.createdAt).toISOString(), String(run._id)])).toString("base64url");
}
function decodeCursor(cursor) {
  if (cursor === undefined) return null;
  if (typeof cursor !== "string" || cursor.length > 150 || !/^[A-Za-z0-9_-]+$/.test(cursor)) throw requestError("Invalid run cursor.");
  try {
    const [date, id, ...extra] = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
    if (extra.length || typeof date !== "string" || !Number.isFinite(Date.parse(date)) ||
        new Date(date).toISOString() !== date || typeof id !== "string" || !/^[a-f\d]{24}$/i.test(id)) throw new Error();
    return { date: new Date(date), id };
  } catch { throw requestError("Invalid run cursor."); }
}
async function listBacktests(userId, cursor) {
  const before = decodeCursor(cursor);
  const filter = { userId, ...(before ? { $or: [
    { createdAt: { $lt: before.date } }, { createdAt: before.date, _id: { $lt: before.id } },
  ] } : {}) };
  const rows = await BacktestRun.find(filter).select("-trades -equityCurve -priceSeries")
    .sort({ createdAt: -1, _id: -1 }).limit(PAGE_SIZE + 1).lean();
  const runs = rows.slice(0, PAGE_SIZE).map(publicRun);
  return { runs, nextCursor: rows.length > PAGE_SIZE ? encodeCursor(runs.at(-1)) : null };
}
module.exports = { saveBacktest, listBacktests, encodeCursor, decodeCursor, submissionFingerprint };
