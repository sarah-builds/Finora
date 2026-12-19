const { Wallet } = require("../model/Wallet");
const { WalletTransaction } = require("../model/WalletTransaction");
const { runOwnedTransaction } = require("./transactions");
const DEFAULT_INITIAL = 10000000;
async function ensureWallet(userId, config, session) {
  const existing = await Wallet.findOne({ userId }).session(session);
  if (existing) return existing;
  const initial = config.initialBalancePaise ?? DEFAULT_INITIAL;
  const [wallet] = await Wallet.create([{ userId, initialBalancePaise: initial, availableBalancePaise: initial }], { session });
  await WalletTransaction.create([{ userId, walletId: wallet._id, type: "INITIAL_CREDIT",
    amountPaise: initial, balanceAfterPaise: initial, description: "Initial virtual balance" }], { session });
  return wallet;
}
async function getWallet(userId, config) {
  return runOwnedTransaction(userId, (session) => ensureWallet(userId, config, session));
}
async function walletSummary(userId, config) {
  return runOwnedTransaction(userId, async (session) => {
    const wallet = await ensureWallet(userId, config, session);
    const totals = await WalletTransaction.aggregate([
      { $match: { walletId: wallet._id } },
      { $group: { _id: "$type", amount: { $sum: "$amountPaise" } } },
    ]).session(session);
    const amounts = Object.fromEntries(totals.map((row) => [row._id, row.amount]));
    return { availableBalancePaise: wallet.availableBalancePaise, initialBalancePaise: wallet.initialBalancePaise,
      totalBuyPaise: amounts.BUY_DEBIT || 0, totalSellPaise: amounts.SELL_CREDIT || 0 };
  });
}
module.exports = { ensureWallet, getWallet, walletSummary };
