import type { Candle, Market } from "../types";
const BINANCE = "https://api.binance.com/api/v3";
export async function fetchBtcCandles(interval = "15m", limit = 300): Promise<Candle[]> {
  const response = await fetch(`${BINANCE}/klines?symbol=BTCUSDT&interval=${interval}&limit=${limit}`);
  if (!response.ok) throw new Error(`Binance returned HTTP ${response.status}`);
  const rows = await response.json() as unknown[];
  return rows.map(row => { const r = row as (string | number)[]; return { time: Math.floor(Number(r[0]) / 1000), open: Number(r[1]), high: Number(r[2]), low: Number(r[3]), close: Number(r[4]), volume: Number(r[5]) }; });
}
export async function fetchGoldCandles(interval = "15m", base = import.meta.env.VITE_MARKET_API_BASE || ""): Promise<Candle[]> {
  if (!base) throw new Error("MT5 Gold bridge is not configured");
  const response = await fetch(`${base.replace(/\/$/, "")}/api/market/xauusd?interval=${encodeURIComponent(interval)}&limit=300`);
  if (!response.ok) throw new Error(`Gold feed returned HTTP ${response.status}`);
  const payload = await response.json() as { candles?: Candle[]; stale?: boolean };
  if (!Array.isArray(payload.candles) || !payload.candles.length) throw new Error("No broker Gold candles available");
  if (payload.stale) throw new Error("Gold broker feed is stale; waiting for a fresh MT5 candle");
  return payload.candles;
}
export function marketLabel(market: Market) { return market === "BTCUSDT" ? "Bitcoin / USDT" : "Gold / USD"; }