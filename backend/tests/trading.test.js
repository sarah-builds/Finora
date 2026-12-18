const { test, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("crypto");
const { MongoMemoryReplSet } = require("mongodb-memory-server");
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");
const request = require("supertest");
const { createApp } = require("../app");
const { User } = require("../model/User");
const { Wallet } = require("../model/Wallet");
const { WalletTransaction } = require("../model/WalletTransaction");
const { HoldingsModel } = require("../model/HoldingsModel");
const { OrdersModel } = require("../model/OrdersModel");
const { verifyTransactionSupport } = require("../services/transactions");
const { loadConfig } = require("../config");

const origin = "http://localhost:3000";
const config = { jwtSecret: "test-only-secret-with-more-than-32-bytes", allowedOrigins: [origin], production: false };
let mongo, app, a, b, price;
const quotes = {
  async getQuote(symbol) { return symbol === "INFY" ? { symbol, name: symbol, pricePaise: price } : null; },
  async getQuotes() { return [await this.getQuote("INFY")]; },
};
const cookie = (id) => "finora_session=" + jwt.sign({}, config.jwtSecret, {
  subject: String(id), issuer: "finora", audience: "finora-app", expiresIn: "1h",
});
const get = (path, user = a) => request(app).get(path).set("Origin", origin).set("Cookie", cookie(user._id));
const trade = (mode, qty, user = a, key = randomUUID(), extra = {}) =>
  request(app).post("/newOrder").set("Origin", origin).set("Cookie", cookie(user._id))
    .set("Idempotency-Key", key).send({ symbol: "INFY", mode, qty, ...extra });
const wallet = async (user = a) => (await get("/api/wallet", user)).body;
const holdings = async (user = a) => (await get("/allholdings", user)).body;
const ledger = async (user = a) => (await get("/api/wallet/transactions", user)).body.transactions;
const orders = async (user = a) => (await get("/api/orders", user)).body;

before(async () => {
  mongo = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: "wiredTiger" } });
  await mongoose.connect(mongo.getUri("trading_test"));
  await verifyTransactionSupport();
  await Promise.all([User.init(), Wallet.init(), WalletTransaction.init(), HoldingsModel.init(), OrdersModel.init()]);
  app = createApp(config, { quoteProvider: quotes });
});
beforeEach(async () => {
  price = 10000;
  const id = randomUUID();
  [a, b] = await User.create([
    { name: "A", email: "a" + id + "@example.com", passwordHash: "test-fixture" },
    { name: "B", email: "b" + id + "@example.com", passwordHash: "test-fixture" },
  ]);
});
after(async () => { await mongoose.disconnect(); if (mongo) await mongo.stop(); });

test("wallet initialization is unique, idempotent and private", async () => {
  const results = await Promise.all(Array.from({ length: 5 }, () => wallet()));
  for (const w of results) assert.equal(w.availableBalancePaise, 10000000);
  assert.equal((await ledger()).filter((t) => t.type === "INITIAL_CREDIT").length, 1);
  assert.equal((await wallet(b)).availableBalancePaise, 10000000);
  await trade("BUY", 3);
  assert.equal((await wallet()).availableBalancePaise, 9970000);
  const spoof = await get("/api/wallet?userId=" + b._id);
  assert.equal(spoof.body.availableBalancePaise, 9970000);
  assert.equal((await get("/api/wallet/transactions?userId=" + b._id)).body.transactions.length, 2);
  assert.deepEqual(await orders(b), []);
  assert.deepEqual(await holdings(b), []);
  assert.equal((await trade("SELL", 1, b)).status, 422);
});

test("buy, weighted cost, partial and full sells preserve cash and realized profit", async () => {
  assert.equal((await trade("BUY", 10, a, randomUUID(), { price: 0.01, userId: b._id })).status, 200);
  assert.equal((await holdings())[0].costBasisPaise, 100000);
  assert.equal((await wallet()).availableBalancePaise, 9900000);
  price = 12000;
  await trade("BUY", 10);
  assert.equal((await holdings())[0].avg, 110);
  price = 13000;
  const sale = await trade("SELL", 5);
  assert.equal(sale.body.order.realizedPnlPaise, 10000);
  assert.equal((await holdings())[0].qty, 15);
  assert.equal((await holdings())[0].avg, 110);
  await trade("SELL", 15);
  assert.deepEqual(await holdings(), []);
  assert.equal((await wallet()).availableBalancePaise, 10040000);
  const entries = await ledger();
  assert.equal(entries.length, 5);
  assert.equal(entries[0].balanceAfterPaise, 10040000);
  assert.equal((await orders()).filter((o) => o.status === "EXECUTED").length, 4);
  assert.equal((await wallet()).totalBuyPaise, 220000);
  assert.equal((await wallet()).totalSellPaise, 260000);
});

test("invalid and rejected trades never change financial records", async () => {
  await wallet();
  for (const qty of [0, -1, 1.5, "", null, 10001, true]) assert.equal((await trade("BUY", qty)).status, 400);
  assert.equal((await trade("BUY", 1, a, randomUUID(), { symbol: "UNKNOWN" })).status, 400);
  assert.equal((await trade("BUY", 10000)).status, 422);
  assert.equal((await trade("SELL", 1)).status, 422);
  await trade("BUY", 2);
  assert.equal((await trade("SELL", 3)).status, 422);
  assert.equal((await wallet()).availableBalancePaise, 9980000);
  assert.equal((await holdings())[0].qty, 2);
  assert.equal((await ledger()).length, 2);
  assert.equal((await orders()).filter((o) => o.status === "REJECTED").length, 3);
});

test("idempotency returns the same result and rejects mismatched reuse", async () => {
  const key = randomUUID();
  const responses = await Promise.all(Array.from({ length: 4 }, () => trade("BUY", 2, a, key)));
  assert.ok(responses.every((r) => r.status === 200));
  assert.equal(new Set(responses.map((r) => r.body.order._id)).size, 1);
  assert.equal((await holdings())[0].qty, 2);
  assert.equal((await ledger()).length, 2);
  assert.equal((await trade("BUY", 3, a, key)).status, 409);
  const rejectedKey = randomUUID();
  const first = await trade("SELL", 5, a, rejectedKey);
  const repeat = await trade("SELL", 5, a, rejectedKey);
  assert.equal(first.status, 422);
  assert.equal(first.body.order._id, repeat.body.order._id);
});

test("concurrent buys cannot overspend and sells cannot oversell", async () => {
  const buys = await Promise.all([trade("BUY", 600), trade("BUY", 600)]);
  assert.deepEqual(buys.map((r) => r.status).sort(), [200, 422]);
  assert.equal((await wallet()).availableBalancePaise, 4000000);
  const sells = await Promise.all([trade("SELL", 400), trade("SELL", 400)]);
  assert.deepEqual(sells.map((r) => r.status).sort(), [200, 422]);
  assert.equal((await holdings())[0].qty, 200);
  assert.equal((await wallet()).availableBalancePaise, 8000000);
  assert.equal((await ledger()).length, 3);
});

test("ledger failure rolls back wallet, holding and order together", async () => {
  await wallet();
  const create = WalletTransaction.create;
  WalletTransaction.create = async function (docs, options) {
    if (docs[0]?.type === "BUY_DEBIT") throw new Error("Injected ledger failure");
    return create.call(this, docs, options);
  };
  try { assert.equal((await trade("BUY", 2)).status, 500); }
  finally { WalletTransaction.create = create; }
  assert.equal((await wallet()).availableBalancePaise, 10000000);
  assert.deepEqual(await holdings(), []);
  assert.deepEqual(await orders(), []);
  assert.equal((await ledger()).length, 1);
});

test("a failed sale rolls back the holding reduction and credit", async () => {
  await trade("BUY", 5);
  const create = WalletTransaction.create;
  WalletTransaction.create = async function (docs, options) {
    if (docs[0]?.type === "SELL_CREDIT") throw new Error("Injected ledger failure");
    return create.call(this, docs, options);
  };
  try { assert.equal((await trade("SELL", 3)).status, 500); }
  finally { WalletTransaction.create = create; }
  assert.equal((await wallet()).availableBalancePaise, 9950000);
  assert.equal((await holdings())[0].qty, 5);
  assert.equal((await orders()).length, 1);
  assert.equal((await ledger()).length, 2);
});

test("cost allocation rounds to paise and preserves total cost", async () => {
  price = 10001;
  await trade("BUY", 3);
  price = 10002;
  await trade("BUY", 2);
  price = 11000;
  const first = await trade("SELL", 2);
  const second = await trade("SELL", 3);
  assert.equal(first.body.order.realizedPnlPaise + second.body.order.realizedPnlPaise, 5 * 11000 - 50007);
  assert.deepEqual(await holdings(), []);
});

test("private endpoints require authentication and ledger cannot be edited", async () => {
  for (const path of ["/api/wallet", "/api/wallet/transactions", "/api/quotes", "/api/orders", "/allholdings", "/allposition"]) {
    assert.equal((await request(app).get(path)).status, 401);
  }
  await wallet();
  await assert.rejects(WalletTransaction.updateOne({ userId: a._id }, { $set: { amountPaise: 1 } }).exec(), /immutable/);
  assert.equal(loadConfig({ MONGO_URL: "test", JWT_SECRET: config.jwtSecret }).initialBalancePaise, 10000000);
});
