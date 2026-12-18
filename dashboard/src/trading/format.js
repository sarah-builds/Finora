const rupees = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2 });
export const money = (paise) => paise == null || !Number.isFinite(paise) ? "—" : rupees.format(paise / 100);
export const dateTime = (value) => value ? new Date(value).toLocaleString("en-IN") : "Not recorded";
export function tradeKey() {
  const bytes = new Uint8Array(16);
  window.crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}
