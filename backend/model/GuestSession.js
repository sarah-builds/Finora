const { Schema, model } = require("mongoose");

const schema = new Schema({
  isGuest: { type: Boolean, default: true, required: true, immutable: true },
  expiresAt: { type: Date, required: true, immutable: true, index: true },
  sessionVersion: { type: Number, default: 0, required: true },
  writeFence: { type: Number, default: 0, required: true },
}, { timestamps: true });

module.exports = { GuestSession: model("GuestSession", schema) };
