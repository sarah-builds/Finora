const { Schema, model } = require("mongoose");
const schema = new Schema({
  userId: { type: Schema.Types.ObjectId, required: true, index: true },
  dataset: { type: Schema.Types.Mixed, required: true },
  strategy: { type: Schema.Types.Mixed, required: true },
  initialCapitalPaise: { type: Number, required: true },
  summary: { type: Schema.Types.Mixed, required: true },
  trades: [Schema.Types.Mixed], equityCurve: [Schema.Types.Mixed], priceSeries: [Schema.Types.Mixed],
  evaluationCandles: Number,
  expiresAt: { type: Date, default: undefined },
}, { timestamps: true });
schema.index({ userId: 1, createdAt: -1 });
// Guest runs expire with their session. Registered runs have no expiry field.
schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
module.exports = { BacktestRun: model("BacktestRun", schema) };
