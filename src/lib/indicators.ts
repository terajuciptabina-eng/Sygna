import type { Candle, Signal, Market, PriceZone } from "../types";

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
  if (gains === 0 && losses === 0) return 50;
  if (losses === 0) return 100;
  const rs = gains / losses; return 100 - 100 / (1 + rs);
}
export function atr(candles: Candle[], period = 14): number {
  if (candles.length < 2) return 0;
  const trs = candles.slice(1).map((c, i) => Math.max(c.high - c.low, Math.abs(c.high - candles[i].close), Math.abs(c.low - candles[i].close)));
  return trs.slice(-period).reduce((a, b) => a + b, 0) / Math.min(period, trs.length);
}
// JustMarkets BTCUSD.s reports a 0.01 tick size. Match SygnaBTCSignal.mqh:
 // BUY protective levels round down; SELL protective levels round up.
export function normalizePriceToTick(price: number, roundUp: boolean, tickSize = 0.01): number {
  if (!Number.isFinite(price) || !Number.isFinite(tickSize) || tickSize <= 0) return 0;
  const units = price / tickSize;
  const roundedUnits = roundUp ? Math.ceil(units - 1e-8) : Math.floor(units + 1e-8);
  return Number((roundedUnits * tickSize).toFixed(8));
}
function deriveZones(candles: Candle[], volatility: number) {
  const recent = candles.slice(-60);
  const pivotHighs: number[] = [], pivotLows: number[] = [];
  for (let i = 2; i < recent.length - 2; i++) {
    const c = recent[i];
    if (c.high > recent[i-1].high && c.high > recent[i-2].high && c.high >= recent[i+1].high && c.high >= recent[i+2].high) pivotHighs.push(c.high);
    if (c.low < recent[i-1].low && c.low < recent[i-2].low && c.low <= recent[i+1].low && c.low <= recent[i+2].low) pivotLows.push(c.low);
  }
  const last = candles[candles.length - 1];
  const width = Math.max(volatility * 0.3, last.close * 0.0001);
  const nearestBelow = pivotLows.filter(x => x <= last.close).sort((a,b) => b-a)[0];
  const nearestAbove = pivotHighs.filter(x => x >= last.close).sort((a,b) => a-b)[0];
  const demandBase = nearestBelow ?? Math.min(...recent.map(c => c.low));
  const supplyBase = nearestAbove ?? Math.max(...recent.map(c => c.high));
  const demand: PriceZone = { low: demandBase - width * 0.35, high: demandBase + width * 0.65, midpoint: demandBase + width * 0.15 };
  const supply: PriceZone = { low: supplyBase - width * 0.65, high: supplyBase + width * 0.35, midpoint: supplyBase - width * 0.15 };
  return { demandZone: demand, supplyZone: supply, support: demandBase, resistance: supplyBase };
}
export function buildSignal(market: Market, candles: Candle[]): Signal | null {
  // Match SygnaBTCSignal.mqh: exactly the latest 120 fully closed M15 candles.
  // Callers must not append the currently-forming bridge candle.
  candles = candles.slice(-120);
  if (candles.length < 55) return null;
  if (candles.some(c => ![c.time, c.open, c.high, c.low, c.close].every(Number.isFinite) || c.open <= 0 || c.close <= 0 || c.high < Math.max(c.open, c.close, c.low) || c.low > Math.min(c.open, c.close, c.high))) return null;
  const closes = candles.map(c => c.close), fast = ema(closes, 20), slow = ema(closes, 50);
  const last = candles[candles.length - 1], volatility = atr(candles);
  if (!Number.isFinite(volatility) || volatility <= 0) return null;
  const momentum = rsi(closes), bullish = fast[fast.length - 1] > slow[slow.length - 1] && last.close > fast[fast.length - 1];
  const bearish = fast[fast.length - 1] < slow[slow.length - 1] && last.close < fast[fast.length - 1];
  const direction = bullish && momentum < 72 ? "BUY" : bearish && momentum > 28 ? "SELL" : "WAIT";
  const zones = deriveZones(candles, volatility);
  const entryLow = direction === "BUY" ? Math.max(zones.demandZone.low, last.close - volatility * 0.35) : direction === "SELL" ? last.close - volatility * 0.18 : last.close - volatility * 0.18;
  const entryHigh = direction === "BUY" ? last.close + volatility * 0.18 : direction === "SELL" ? Math.min(zones.supplyZone.high, last.close + volatility * 0.35) : last.close + volatility * 0.18;
  const rawStopLoss = direction === "BUY" ? Math.min(zones.demandZone.low, last.close - volatility * 1.35) : direction === "SELL" ? Math.max(zones.supplyZone.high, last.close + volatility * 1.35) : last.close;\n  const stopLoss = direction === "BUY" ? normalizePriceToTick(rawStopLoss, false) : direction === "SELL" ? normalizePriceToTick(rawStopLoss, true) : rawStopLoss;
  const sign = direction === "BUY" ? 1 : direction === "SELL" ? -1 : 0;
  const risk = direction === "BUY" ? Math.max(0, entryHigh - stopLoss) : direction === "SELL" ? Math.max(0, stopLoss - entryLow) : 0;
  const targets = [1, 2, 3].map(r => {\n    const target = last.close + sign * Math.max(volatility * 1.35, risk / 3) * r;\n    return direction === "BUY" ? normalizePriceToTick(target, false) : direction === "SELL" ? normalizePriceToTick(target, true) : target;\n  });
  const riskReward = targets.map(target => risk > 0 ? Math.abs(target - (direction === "BUY" ? entryHigh : entryLow)) / risk : 0);
  const score = Math.max(0, Math.min(95, Math.round(50 + Math.abs(fast[fast.length - 1] - slow[slow.length - 1]) / Math.max(volatility, 1e-9) * 12 + (direction === "BUY" ? momentum - 50 : 50 - momentum) * 0.35)));
  const rationale = [
    bullish ? "EMA 20 is above EMA 50" : bearish ? "EMA 20 is below EMA 50" : "EMA trend is mixed",
    `RSI(14) is ${momentum.toFixed(1)}`,
    `ATR(14) volatility: ${volatility.toFixed(market === "BTCUSD" ? 2 : 3)}`,
    `Demand and supply zones use recent 5-bar swing pivots across ${recentLength(candles)} candles.`,
    "Zones are technical estimates, not guaranteed reversal levels.",
    "Setup uses closed-candle technical rules; it is not a trained AI probability."
  ];
  return { market, direction, entryLow, entryHigh, stopLoss, targets, ...zones, riskReward, score, rationale, updatedAt: Date.now() };
}
function recentLength(candles: Candle[]) { return Math.min(60, candles.length); }