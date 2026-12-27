const MAX_ROWS = 2000;
const MAX_BYTES = 256 * 1024;
const CSV_VERSION = "csv-v1";

function parseDatasetCsv(csv) {
  if (typeof csv !== "string" || Buffer.byteLength(csv, "utf8") > MAX_BYTES) throw new Error("CSV exceeds the size limit.");
  const lines = csv.replace(/^\uFEFF/, "").trim().split(/\r?\n/);
  if (lines.length < 2 || lines.length > MAX_ROWS + 1) throw new Error("CSV must contain 1 to 2000 rows.");
  const header = lines.shift().toLowerCase().split(",").map((v) => v.trim());
  if (header.join(",") !== "date,open,high,low,close,volume") throw new Error("Expected date,open,high,low,close,volume headers.");
  const seen = new Set();
  const rows = lines.map((line, index) => {
    const [date, ...values] = line.split(",").map((v) => v.trim());
    const invalid = () => { throw new Error(`Invalid CSV row ${index + 2}.`); };
    if (values.length !== 5 || !/^\d{4}-\d{2}-\d{2}$/.test(date) || seen.has(date)) invalid();
    const parsed = new Date(date + "T00:00:00Z");
    if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) invalid();
    if (values.some((v) => !/^\d+(?:\.\d{1,2})?$/.test(v))) invalid();
    const [open, high, low, close] = values.slice(0, 4).map((v) => Math.round(Number(v) * 100));
    const volume = Number(values[4]);
    if (![open, high, low, close, volume].every(Number.isSafeInteger) || low <= 0 ||
        high < Math.max(open, close) || low > Math.min(open, close) || high < low || volume < 0) invalid();
    seen.add(date);
    return { timestamp: date + "T03:45:00.000Z", openPaise: open, highPaise: high, lowPaise: low, closePaise: close, volume };
  });
  return rows.sort((a, b) => a.timestamp.localeCompare(b.timestamp));
}
module.exports = { parseDatasetCsv, MAX_ROWS, MAX_BYTES, CSV_VERSION };
