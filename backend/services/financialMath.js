function assertSafe(value) {
  if (!Number.isSafeInteger(value) || value < 0) throw new Error("Financial value out of range");
  return value;
}
// Round proportional cost to the nearest paisa, with halves rounded up.
function allocateCost(costPaise, sold, quantity) {
  assertSafe(costPaise);
  const numerator = BigInt(costPaise) * BigInt(sold);
  const denominator = BigInt(quantity);
  return Number((numerator * 2n + denominator) / (denominator * 2n));
}
module.exports = { assertSafe, allocateCost };
