const { Schema, model } = require("mongoose");
const schema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true, immutable: true },
  walletId: { type: Schema.Types.ObjectId, ref: "Wallet", required: true, immutable: true },
  orderId: { type: Schema.Types.ObjectId, ref: "order", immutable: true },
  type: { type: String, enum: ["INITIAL_CREDIT", "BUY_DEBIT", "SELL_CREDIT"], required: true, immutable: true },
  amountPaise: { type: Number, required: true, min: 0, immutable: true },
  balanceAfterPaise: { type: Number, required: true, min: 0, immutable: true },
  description: { type: String, required: true, immutable: true },
}, { timestamps: { createdAt: true, updatedAt: false } });
schema.index({ userId: 1, createdAt: -1 });
schema.index({ userId: 1, type: 1 }, { unique: true, partialFilterExpression: { type: "INITIAL_CREDIT" } });
schema.index({ orderId: 1 }, { unique: true, partialFilterExpression: { orderId: { $type: "objectId" } } });
// Ledger writes are inserts only.
schema.pre(["updateOne", "updateMany", "findOneAndUpdate", "replaceOne", "deleteOne", "deleteMany", "findOneAndDelete"], function () {
  throw new Error("Wallet transactions are immutable");
});
module.exports = { WalletTransaction: model("WalletTransaction", schema) };
