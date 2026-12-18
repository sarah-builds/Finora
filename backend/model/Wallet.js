const { Schema, model } = require("mongoose");
const schema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true, unique: true },
  initialBalancePaise: { type: Number, required: true, min: 0, immutable: true },
  availableBalancePaise: { type: Number, required: true, min: 0 },
}, { timestamps: true });
module.exports = { Wallet: model("Wallet", schema) };
