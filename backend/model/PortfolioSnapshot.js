const { Schema, model } = require("mongoose");
const amount = { type: Number, required: true };
const schema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  snapshotDate: { type: String, required: true },
  observedAt: { type: Date, required: true },
  portfolioValuePaise: amount, investedCostPaise: amount, walletBalancePaise: amount,
  realizedPnlPaise: amount, unrealizedPnlPaise: amount, totalAssetValuePaise: amount,
  source: { type: String, required: true }, sourceTimestamps: [String],
}, { timestamps: true });
schema.index({ userId: 1, snapshotDate: 1 }, { unique: true });
module.exports = { PortfolioSnapshot: model("PortfolioSnapshot", schema) };
