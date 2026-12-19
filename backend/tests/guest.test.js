const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("crypto");
const { MongoMemoryReplSet } = require("mongodb-memory-server");
const mongoose = require("mongoose");
const request = require("supertest");
const { createApp } = require("../app");
const { GuestSession } = require("../model/GuestSession");
const { User } = require("../model/User");
const { Wallet } = require("../model/Wallet");
const { WalletTransaction } = require("../model/WalletTransaction");
const { HoldingsModel } = require("../model/HoldingsModel");
const { PositionsModel } = require("../model/PositionsModel");
const { OrdersModel } = require("../model/OrdersModel");
const { Watchlist } = require("../model/Watchlist");
const { PortfolioSnapshot } = require("../model/PortfolioSnapshot");
const { cleanupExpiredGuests, GUEST_SECONDS } = require("../services/guestService");

const origin = "http://localhost:3000";
const config = { jwtSecret: "isolated-guest-test-secret-at-least-32-bytes", allowedOrigins: [origin] };
let mongo, app, first, second, registered, firstCookie, secondCookie, registeredCookie;
const get = (path, cookie) => {
  const r = request(app).get(path).set("Origin", origin);
  return cookie ? r.set("Cookie", cookie) : r;
};
const post = (path, body = {}, cookie, target = app) => {
  const r = request(target).post(path).set("Origin", origin);
  return (cookie ? r.set("Cookie", cookie) : r).send(body);
};
const cookieOf = (r) => r.headers["set-cookie"][0].split(";")[0];
const trade = (cookie, mode, qty) => request(app).post("/newOrder").set("Origin", origin)
  .set("Cookie", cookie).set("Idempotency-Key", randomUUID()).send({ symbol: "INFY", mode, qty });
before(async () => {
  mongo = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: "wiredTiger" } });
  await mongoose.connect(mongo.getUri("guest_test"));
  await Promise.all([GuestSession.init(), User.init(), Wallet.init(), WalletTransaction.init(), HoldingsModel.init(),
    PositionsModel.init(), OrdersModel.init(), Watchlist.init(), PortfolioSnapshot.init()]);
  app = createApp(config);
});
after(async () => { await mongoose.disconnect(); if (mongo) await mongo.stop(); });

test("guests receive isolated, resumable 24-hour sessions and one virtual credit", async () => {
  const a = await post("/api/auth/guest", { userId: "ignored" });
  const b = await post("/api/auth/guest");
  assert.equal(a.status, 201); assert.equal(b.status, 201);
  first = a.body.user; second = b.body.user;
  firstCookie = cookieOf(a); secondCookie = cookieOf(b);
  assert.equal(first.isGuest, true); assert.equal(first.email, undefined);
  assert.notEqual(first.id, second.id);
  assert.match(a.headers["set-cookie"][0], /HttpOnly/);
  assert.match(a.headers["set-cookie"][0], /SameSite=Lax/);
  assert.ok(Math.abs(new Date(first.expiresAt).getTime() - Date.now() - GUEST_SECONDS * 1000) < 5000);
  assert.equal((await get("/api/auth/me", firstCookie)).body.user.id, first.id);
  assert.equal((await post("/api/auth/guest", {}, firstCookie)).body.user.id, first.id);
  for (const guest of [first, second]) {
    const wallet = await Wallet.findOne({ userId: guest.id });
    assert.equal(wallet.availableBalancePaise, 10000000);
    assert.equal(await WalletTransaction.countDocuments({ userId: guest.id, type: "INITIAL_CREDIT" }), 1);
  }
  const r = await post("/api/auth/register", { name: "Registered", email: "guest-test@example.com", password: "correct-password" });
  assert.equal(r.status, 201); registered = r.body.user; registeredCookie = cookieOf(r);
  assert.equal(registered.isGuest, false);
  assert.equal((await post("/api/auth/guest", {}, registeredCookie)).body.user.id, registered.id);
});

test("guest trading uses isolated watchlists, holdings, orders, ledger and analytics", async () => {
  assert.ok(firstCookie, "session setup required");
  assert.equal((await get("/api/stocks?q=Infosys", firstCookie)).body.instruments[0].symbol, "INFY");
  assert.equal((await post("/api/watchlist", { symbol: "INFY", userId: second.id }, firstCookie)).status, 200);
  assert.equal((await get("/api/watchlist", secondCookie)).body.items.length, 0);
  assert.equal((await trade(firstCookie, "BUY", 2)).status, 200);
  assert.equal((await trade(firstCookie, "SELL", 1)).status, 200);
  assert.equal((await get("/allholdings", firstCookie)).body[0].qty, 1);
  assert.deepEqual((await get("/allholdings?userId=" + first.id, secondCookie)).body, []);
  assert.equal((await get("/api/orders", firstCookie)).body.length, 2);
  assert.equal((await get("/api/wallet/transactions", firstCookie)).body.transactions.length, 3);
  assert.equal((await get("/api/wallet", firstCookie)).body.availableBalancePaise, 9844455);
  assert.equal((await get("/api/portfolio/overview", firstCookie)).body.realizedPnlPaise, 0);
  for (const cookie of [secondCookie, registeredCookie]) {
    assert.deepEqual((await get("/api/orders?userId=" + first.id, cookie)).body, []);
    assert.deepEqual((await get("/api/portfolio/snapshots?userId=" + first.id, cookie)).body.snapshots, []);
    assert.equal((await get("/api/wallet", cookie)).body.availableBalancePaise, 10000000);
  }
  assert.equal((await post("/api/watchlist", { symbol: "TCS" }, registeredCookie)).status, 200);
  assert.equal((await trade(registeredCookie, "BUY", 1)).status, 200);
  assert.equal((await trade(registeredCookie, "SELL", 1)).status, 200);
  assert.deepEqual((await get("/api/watchlist", firstCookie)).body.items.map((w) => w.symbol), ["INFY"]);
  assert.equal((await get("/api/orders", firstCookie)).body.length, 2);
  assert.equal((await request(app).get("/api/wallet")).status, 401);
});

test("expiry blocks access immediately and cleanup removes only expired guest records", async () => {
  await PositionsModel.create({ userId: first.id, name: "legacy" });
  await GuestSession.collection.updateOne({ _id: new mongoose.Types.ObjectId(first.id) }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
  assert.equal((await get("/api/auth/me", firstCookie)).status, 401);
  assert.equal((await trade(firstCookie, "BUY", 1)).status, 401);
  assert.equal(await cleanupExpiredGuests(), 1);
  for (const model of [Wallet, WalletTransaction, HoldingsModel, PositionsModel, OrdersModel, Watchlist, PortfolioSnapshot]) {
    assert.equal(await model.countDocuments({ userId: first.id }), 0, model.modelName);
  }
  assert.equal(await GuestSession.exists({ _id: first.id }), null);
  assert.equal((await get("/api/auth/me", secondCookie)).status, 200);
  assert.equal((await get("/api/auth/me", registeredCookie)).status, 200);
  assert.equal((await get("/api/wallet", registeredCookie)).body.availableBalancePaise, 10000000);
  assert.equal((await get("/api/orders", registeredCookie)).body.length, 2);
  assert.deepEqual((await get("/api/watchlist", registeredCookie)).body.items.map((w) => w.symbol), ["TCS"]);
  assert.equal((await post("/api/auth/logout", {}, secondCookie)).status, 200);
  assert.equal((await get("/api/auth/me", secondCookie)).status, 401);
  assert.equal((await get("/api/auth/me", registeredCookie)).status, 200);
});

test("guest creation is rate limited", async () => {
  const limited = createApp({ ...config, guestRateLimit: 2 });
  assert.equal((await post("/api/auth/guest", {}, null, limited)).status, 201);
  assert.equal((await post("/api/auth/guest", {}, null, limited)).status, 201);
  assert.equal((await post("/api/auth/guest", {}, null, limited)).status, 429);
});

test("registration from a guest creates a fresh permanent wallet without transferring history", async () => {
  const demo = await post("/api/auth/guest");
  const guestCookie = cookieOf(demo);
  assert.equal((await trade(guestCookie, "BUY", 1)).status, 200);
  const signup = await post("/api/auth/register", {
    name: "New Account", email: "new-account@example.com", password: "correct-password"
  }, guestCookie);
  assert.equal(signup.status, 201);
  assert.equal(signup.body.user.isGuest, false);
  assert.notEqual(signup.body.user.id, demo.body.user.id);
  const permanentCookie = cookieOf(signup);
  assert.equal((await get("/api/wallet", permanentCookie)).body.availableBalancePaise, 10000000);
  assert.deepEqual((await get("/api/orders", permanentCookie)).body, []);
  assert.equal((await get("/api/orders", guestCookie)).body.length, 1);
});
