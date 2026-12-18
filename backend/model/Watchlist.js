const { Schema, model } = require("mongoose");
const schema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  symbol: { type: String, required: true },
  exchange: { type: String, required: true },
}, { timestamps: true });
schema.index({ userId: 1, symbol: 1 }, { unique: true });
module.exports = { Watchlist: model("Watchlist", schema) };
