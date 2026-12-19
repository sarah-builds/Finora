const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { MongoMemoryReplSet } = require("mongodb-memory-server");
const { Wallet } = require("../model/Wallet");
const { WalletTransaction } = require("../model/WalletTransaction");
const { OrdersModel } = require("../model/OrdersModel");
const mongoose = require("mongoose");
const request = require("supertest");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { createApp } = require("../app");
const { User } = require("../model/User");
const { HoldingsModel } = require("../model/HoldingsModel");
const { PositionsModel } = require("../model/PositionsModel");
const { loadConfig } = require("../config");

const origin = "http://localhost:3000";
const config = { jwtSecret: "isolated-test-secret-with-at-least-32-bytes", allowedOrigins: [origin], production: false, proxyHops: 0 };
let mongo, app, userA, userB, cookieA, cookieB;
const post = (path, body, cookie) => {
  const req = request(app).post(path).set("Origin", origin);
  if (cookie) req.set("Cookie", cookie);
  return req.send(body);
};
const get = (path, cookie) => {
  const req = request(app).get(path).set("Origin", origin);
  if (cookie) req.set("Cookie", cookie);
  return req;
};
const cookieFrom = (response) => response.headers["set-cookie"][0].split(";")[0];

before(async () => {
  // Never read MONGO_URL or dotenv: this database exists only for this test process.
  mongo = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: "wiredTiger" } });
  await mongoose.connect(mongo.getUri("finora_test"));
  await Promise.all([User.init(), Wallet.init(), WalletTransaction.init(), HoldingsModel.init(), OrdersModel.init()]);
  app = createApp(config);
});
after(async () => { await mongoose.disconnect(); if (mongo) await mongo.stop(); });

test("registration normalizes email, hashes passwords and sets a safe cookie", async () => {
  const result = await post("/api/auth/register", { name: " Alice Example ", email: " ALICE@EXAMPLE.COM ", password: "correct-password" });
  assert.equal(result.status, 201);
  userA = result.body.user;
  cookieA = cookieFrom(result);
  assert.equal(userA.email, "alice@example.com");
  assert.equal(userA.name, "Alice Example");
  assert.equal(userA.passwordHash, undefined);
  assert.match(result.headers["set-cookie"][0], /HttpOnly/);
  assert.match(result.headers["set-cookie"][0], /SameSite=Lax/);
  assert.doesNotMatch(result.headers["set-cookie"][0], /; Secure/);
  const stored = await User.findById(userA.id).select("+passwordHash");
  assert.notEqual(stored.passwordHash, "correct-password");
  assert.equal(await bcrypt.compare("correct-password", stored.passwordHash), true);
  const b = await post("/api/auth/register", { name: "Bob Example", email: "bob@example.com", password: "another-password" });
  assert.equal(b.status, 201);
  userB = b.body.user;
  cookieB = cookieFrom(b);
});

test("registration rejects duplicates and invalid input", async () => {
  assert.equal((await post("/api/auth/register", { name: "Other", email: "Alice@example.com", password: "correct-password" })).status, 409);
  for (const body of [{}, { name: "A", email: "bad", password: "12345678" }, { name: "A", email: "a@b.com", password: "short" }]) {
    assert.equal((await post("/api/auth/register", body)).status, 400);
  }
});

test("login, session, invalid credentials, logout and invalid tokens", async () => {
  const login = await post("/api/auth/login", { email: "alice@example.com", password: "correct-password" });
  assert.equal(login.status, 200);
  assert.deepEqual(login.body.user, userA);
  assert.equal((await post("/api/auth/login", { email: "alice@example.com", password: "wrong-password" })).status, 401);
  assert.equal((await post("/api/auth/login", {})).status, 401);
  assert.deepEqual((await get("/api/auth/me", cookieA)).body.user, userA);
  assert.equal((await get("/api/auth/me")).status, 401);
  assert.equal((await get("/api/auth/me", "finora_session=bad-token")).status, 401);
  const expired = jwt.sign({}, config.jwtSecret, { subject: userA.id, issuer: "finora", audience: "finora-app", expiresIn: -1 });
  assert.equal((await get("/api/auth/me", `finora_session=${expired}`)).status, 401);
  const noExpiry = jwt.sign({}, config.jwtSecret, { subject: userA.id, issuer: "finora", audience: "finora-app" });
  assert.equal((await get("/api/auth/me", `finora_session=${noExpiry}`)).status, 401);
  const logout = await post("/api/auth/logout", {}, cookieA);
  assert.equal(logout.status, 200);
  assert.match(logout.headers["set-cookie"][0], /Expires=Thu, 01 Jan 1970/);
  assert.match(logout.headers["set-cookie"][0], /Path=\//);
  assert.equal((await get("/api/auth/me", cookieA)).status, 401);
  assert.equal((await get("/api/auth/me", cookieFrom(login))).status, 401);
  assert.equal((await get("/api/auth/me", cookieB)).status, 200);
  const renewed = await post("/api/auth/login", { email: "alice@example.com", password: "correct-password" });
  cookieA = cookieFrom(renewed);
  assert.equal((await get("/api/auth/me", cookieA)).status, 200);
});

test("health and readiness reveal no connection details", async () => {
  assert.deepEqual((await request(app).get("/health")).body, { status: "ok" });
  assert.deepEqual((await request(app).get("/ready")).body, { status: "ready" });
});

test("request logs omit credentials and query values", async () => {
  const logs = [];
  const original = console.log;
  console.log = (...args) => logs.push(args.join(" "));
  try {
    const logged = createApp({ ...config, requestLogging: true });
    const result = await request(logged).post("/api/auth/login?secret=private-query")
      .set("Origin", origin).set("Cookie", "finora_session=private-cookie")
      .send({ email: "invalid", password: "private-password" });
    assert.equal(result.status, 401);
    assert.match(result.headers["x-request-id"], /^[a-f\d-]{36}$/);
    assert.ok(logs.length);
    assert.doesNotMatch(logs.join(" "), /private-query|private-cookie|private-password/);
  } finally { console.log = original; }
});

test("private data is scoped to the authenticated owner and ignores supplied IDs", async () => {
  await HoldingsModel.create([{ userId: userA.id, name: "A" }, { userId: userB.id, name: "B" }]);
  await PositionsModel.create([{ userId: userA.id, name: "A" }, { userId: userB.id, name: "B" }]);
  await HoldingsModel.collection.insertOne({ name: "legacy" });
  await PositionsModel.collection.insertOne({ name: "legacy" });
  for (const path of ["/allholdings", "/allposition", "/api/orders"]) {
    assert.equal((await get(path)).status, 401);
  }
  for (const path of ["/allholdings", "/allposition"]) {
    const result = await get(`${path}?userId=${userB.id}`, cookieA);
    assert.deepEqual(result.body.map((item) => item.name), ["A"]);
    assert.deepEqual((await get(path, cookieB)).body.map((item) => item.name), ["B"]);
  }
  const order = { name: "INFY", qty: 1, price: 10, mode: "BUY", userId: userB.id };
  assert.equal((await post("/newOrder", order)).status, 401);
  assert.equal((await request(app).post("/newOrder").set("Origin", origin).set("Cookie", cookieA)
    .set("Idempotency-Key", "auth-test-order-0001").send(order)).status, 200);
  const aOrders = await get("/api/orders", cookieA);
  assert.equal(aOrders.body.length, 1);
  assert.equal(aOrders.body[0].userId, userA.id);
  assert.deepEqual((await get(`/api/orders?userId=${userA.id}`, cookieB)).body, []);
  assert.equal((await request(app).patch(`/api/orders/${aOrders.body[0]._id}`).set("Origin", origin).set("Cookie", cookieB).send({ qty: 99 })).status, 404);
  assert.equal((await OrdersModel.findById(aOrders.body[0]._id)).qty, 1);
});

test("origin policy, credentials, production cookie and rate limit", async () => {
  const cors = await get("/api/auth/me", cookieA);
  assert.equal(cors.headers["access-control-allow-origin"], origin);
  assert.equal(cors.headers["access-control-allow-credentials"], "true");
  assert.equal((await request(app).get("/api/auth/me").set("Origin", "https://evil.example")).status, 403);
  assert.equal((await request(app).post("/api/auth/logout").send({})).status, 403);
  assert.equal((await request(app).post("/newOrder").set("Origin", "https://evil.example").set("Cookie", cookieA).send({})).status, 403);
  const prod = createApp({ ...config, production: true });
  const login = await request(prod).post("/api/auth/login").set("Origin", origin).send({ email: "alice@example.com", password: "correct-password" });
  assert.match(login.headers["set-cookie"][0], /; Secure/);
  const limited = createApp(config);
  let response;
  for (let i = 0; i < 21; i++) response = await request(limited).post("/api/auth/login").set("Origin", origin).send({});
  assert.equal(response.status, 429);
});

test("configuration rejects missing secrets and unsafe production origins", () => {
  assert.throws(() => loadConfig({ MONGO_URL: "example" }));
  assert.throws(() => loadConfig({ MONGO_URL: "example", JWT_SECRET: config.jwtSecret, NODE_ENV: "production", ALLOWED_ORIGINS: origin }));
});
