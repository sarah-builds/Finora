const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { MongoMemoryReplSet } = require("mongodb-memory-server");
const mongoose = require("mongoose");
const { BacktestRun } = require("../model/BacktestRun");
const { saveBacktest, listBacktests, encodeCursor, decodeCursor } = require("../services/backtestPersistenceService");

let mongo, account;
const fields = { dataset: { type: "synthetic", symbol: "INFY", version: "synthetic-v1" },
  strategy: { name: "sma-crossover" }, initialCapitalPaise: 10000, summary: { totalReturnPercent: 0 } };
before(async () => {
  mongo = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: "wiredTiger" } });
  await mongoose.connect(mongo.getUri("backtest_persistence_test"));
  await BacktestRun.createIndexes();
  account = new mongoose.Types.ObjectId();
});
after(async () => { await mongoose.disconnect(); if (mongo) await mongo.stop(); });

test("concurrent submissions persist one run and replay the same result", async () => {
  const key = "a".repeat(32);
  const results = await Promise.all([saveBacktest(account, fields, key), saveBacktest(account, fields, key)]);
  assert.equal(String(results[0].run._id), String(results[1].run._id));
  assert.equal(results.filter((r) => r.replayed).length, 1);
  assert.equal(results[0].run.submissionKey, undefined);
  assert.equal(await BacktestRun.countDocuments({ userId: account }), 1);
  await assert.rejects(saveBacktest(account, { ...fields, initialCapitalPaise: 20000 }, key), (e) => e.status === 409);
  await assert.rejects(saveBacktest(account, fields, "invalid"), (e) => e.status === 400);
});

test("cursor pages retain ordering when creation timestamps tie", async () => {
  const otherAccount = new mongoose.Types.ObjectId();
  const createdAt = new Date("2025-01-01T00:00:00.000Z");
  await BacktestRun.insertMany(Array.from({ length: 35 }, () => ({ ...fields, userId: otherAccount, createdAt })));
  const first = await listBacktests(otherAccount);
  assert.equal(first.runs.length, 30);
  const second = await listBacktests(otherAccount, first.nextCursor);
  assert.equal(second.runs.length, 5);
  assert.equal(second.nextCursor, null);
  assert.equal(new Set([...first.runs, ...second.runs].map((r) => String(r._id))).size, 35);
  assert.equal(decodeCursor(encodeCursor(first.runs[0])).date.toISOString(), createdAt.toISOString());
  await assert.rejects(listBacktests(otherAccount, "bad cursor"), (e) => e.status === 400);
});
