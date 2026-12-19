const { Schema, model } = require("mongoose");

const userSchema = new Schema({
  sessionVersion: { type: Number, default: 0, select: false },
  watchlistVersion: { type: Number, default: 0, select: false },
  name: { type: String, required: true, trim: true, maxlength: 100 },
  email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254,
    match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, unique: true },
  passwordHash: { type: String, required: true, select: false },
}, { timestamps: true });

const User = model("User", userSchema);
const safeUser = (user) => ({ id: String(user._id), name: user.name, email: user.email, isGuest: false });
module.exports = { User, safeUser };
