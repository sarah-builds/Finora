const { Schema } = require("mongoose");

const OrdersSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  symbol: String,
  name: String,
  qty: Number,
  price: Number,
  mode: String,
  pricePaise: Number,
  quoteProvider: String,
  quoteTimestamp: Date,
  quoteFreshness: String,
  totalPaise: Number,
  status: { type: String, enum: ["EXECUTED", "REJECTED", "PENDING", "CANCELLED"] },
  executedAt: Date,
  realizedPnlPaise: Number,
  idempotencyKey: String,
  rejectionReason: String,
}, { timestamps: { createdAt: true, updatedAt: false } });
OrdersSchema.index({ userId: 1, idempotencyKey: 1 }, {
  unique: true, partialFilterExpression: { idempotencyKey: { $type: "string" } },
});
OrdersSchema.index({ userId: 1, createdAt: -1 });
OrdersSchema.index({ userId: 1, status: 1, mode: 1 });

module.exports = { OrdersSchema };
