const { Schema, model } = require("mongoose");
const candle = new Schema({ timestamp: String, openPaise: Number, highPaise: Number, lowPaise: Number,
  closePaise: Number, volume: Number }, { _id: false });
const schema = new Schema({
  userId: { type: Schema.Types.ObjectId, required: true, index: true },
  name: { type: String, required: true, maxlength: 80 },
  source: { type: String, required: true }, version: { type: String, required: true },
  candles: { type: [candle], required: true },
}, { timestamps: true });
module.exports = { MarketDataset: model("MarketDataset", schema) };
