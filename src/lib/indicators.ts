import type { Candle, Signal, Market } from "../types";

export function ema(values: number[], period: number): number[] {
  if (!values.length) return [];
  const k = 2 / (period + 1); const out = [values[0]];
  for (let i = 1; i < values.length; i++) out.push(values[i] * k + out[i - 1] * (1 - k));
  return out;
}
export function rsi(values: number[], period = 14): number {
  if (values.length <= period) return 50;
  let gains = 0, losses = 0;
  for (let i = values.length - period; i < values.length; i++) {
    const d = values[i] - values[i - 1]; if (d > 0) gains += d; else losses -= d;
  }
  if (losses === 0) return 100;
  const rs = gains / losses; return 100 - 100 / (1 + rs);
}
export function atr(candles: Candle[], period = 14): number {
  if (candles.length < 2) return 0;
  const trs = candles.slice(1).map((c, i) => Math.max(c.high - c.low, Math.abs(c.high - candles[i].close), Math.abs(c.low - candles[i].close)));
  return trs.slice(-period).reduce((a, b) => a + b, 0) / Math.min(period, trs.length);
}
export function buildSignal(market: Market, candles: Candle[]): Signal | null {
  if (candles.length < 55) return null;
  const closes = candles.map(c => c.close), fast = ema(closes, 20), slow = ema(closes, 50);
  const last = candles[candles.length - 1], volatility = atr(candles) || last.close * 0.005;
  const momentum = rsi(closes), bullish = fast[fast.length - 1] > slow[slow.length - 1] && last.close > fast[fast.length - 1];
  const bearish = fast[fast.length - 1] < slow[slow.length - 1] && last.close < fast[fast.length - 1];
  const direction = bullish && momentum < 72 ? "BUY" : bearish && momentum > 28 ? "SELL" : "WAIT";
  const entryLow = last.close - volatility * 0.18, entryHigh = last.close + volatility * 0.18;
  const stopLoss = direction === "BUY" ? last.close - volatility * 1.35 : last.close + volatility * 1.35;
  const sign = direction === "BUY" ? 1 : direction === "SELL" ? -1 : 0;
  const score = Math.max(0, Math.min(95, Math.round(50 + Math.abs(fast[fast.length - 1] - slow[slow.length - 1]) / Math.max(volatility, 1e-9) * 12 + (direction === "BUY" ? momentum - 50 : 50 - momentum) * 0.35)));
  const rationale = [
    bullish ? "EMA 20 is above EMA 50" : bearish ? "EMA 20 is below EMA 50" : "EMA trend is mixed",
    `RSI(14) is ${momentum.toFixed(1)}`,
    `ATR(14) volatility: ${volatility.toFixed(market === "BTCUSDT" ? 2 : 3)}`,
    "Setup uses closed-candle technical rules; it is not a trained AI probability."
  ];
  return { market, direction, entryLow, entryHigh, stopLoss, targets: [1, 2, 3].map(r => last.close + sign * volatility * 1.35 * r),
    score, rationale, updatedAt: Date.now() };
}