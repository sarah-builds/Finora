import { api } from "../api";

// Share candle requests between the watchlist trends and stock detail chart.
const cache = new Map();
const queue = [];
let active = 0;
const maxConcurrent = 4;

function runTask(task) {
  active++;
  task().finally(() => { active--; drain(); });
}
function drain() {
  while (active < maxConcurrent && queue.length) runTask(queue.shift());
}

export function stockHistory(symbol, period) {
  const key = symbol + ":" + period;
  const entry = cache.get(key);
  if (entry && Date.now() - entry.at < 60000) return entry.promise;
  const promise = new Promise((resolve, reject) => {
    queue.push(async () => {
      try {
        const { data } = await api.get("/api/stocks/" + encodeURIComponent(symbol) + "/candles", { params: { period } });
        resolve(data);
      } catch (error) { reject(error); }
    });
  }).catch((error) => { if (cache.get(key)?.promise === promise) cache.delete(key); throw error; });
  cache.set(key, { at: Date.now(), promise });
  if (cache.size > 150) cache.delete(cache.keys().next().value);
  drain();
  return promise;
}
