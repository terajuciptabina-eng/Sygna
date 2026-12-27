import { describe, expect, it } from "vitest";
import { atr, ema, normalizePriceToTick, rsi } from "./indicators";
import type { Candle } from "../types";
const closes = Array.from({ length: 70 }, (_, i) => 100 + i);
const candles: Candle[] = closes.map((close, i) => ({ time: i * 900, open: close - .5, high: close + 1, low: close - 1, close }));
describe("technical indicators", () => {
  it("calculates an EMA series with the same length as input", () => { expect(ema(closes, 20)).toHaveLength(closes.length); });
  it("returns 100 for a strictly rising RSI series", () => { expect(rsi(closes)).toBe(100); });
  it("returns neutral RSI for a flat market", () => { expect(rsi(Array(20).fill(100))).toBe(50); });
  it("calculates a positive ATR", () => { expect(atr(candles)).toBeGreaterThan(0); });
  it("rounds BUY and SELL protective levels using the broker tick direction", () => {
    expect(normalizePriceToTick(100.011, false)).toBe(100.01);
    expect(normalizePriceToTick(100.011, true)).toBe(100.02);
    expect(normalizePriceToTick(100.01, false)).toBe(100.01);
    expect(normalizePriceToTick(100.01, true)).toBe(100.01);
  });
  it("uses only the latest 120 candles so dashboard calculations match the MT5 sample window", async () => {
    const { buildSignal } = await import("./indicators");
    const series: Candle[] = Array.from({ length: 150 }, (_, i) => {
      const close = 100 + i * 0.08 + Math.sin(i * 0.6) * 0.4;
      return { time: i * 900, open: close - 0.1, high: close + 0.3, low: close - 0.3, close };
    });
    const full = buildSignal("BTCUSD", series);
    const windowed = buildSignal("BTCUSD", series.slice(-120));
    expect(full).not.toBeNull();
    expect(full).toMatchObject({
      direction: windowed?.direction, score: windowed?.score,
      entryLow: windowed?.entryLow, entryHigh: windowed?.entryHigh,
      stopLoss: windowed?.stopLoss, targets: windowed?.targets,
    });
  });

  it("builds bounded supply and demand zones and ordered trade levels", async () => {
    const { buildSignal } = await import("./indicators");
    const series: Candle[] = Array.from({ length: 100 }, (_, i) => {
      const close = 100 + i * 0.12 + Math.sin(i * 0.8) * 0.55;
      const open = close - Math.sin(i * 0.8) * 0.18;
      return { time: i * 900, open, high: Math.max(open, close) + 0.35, low: Math.min(open, close) - 0.35, close, volume: 100 };
    });
    const result = buildSignal("BTCUSD", series);
    expect(result).not.toBeNull();
    expect(result?.demandZone?.low).toBeLessThan(result?.demandZone?.high ?? Infinity);
    expect(result?.supplyZone?.low).toBeLessThan(result?.supplyZone?.high ?? Infinity);
    expect(result?.targets).toHaveLength(3);
    expect(result?.riskReward).toHaveLength(3);
    if (result?.direction === "BUY") {
      expect(result.stopLoss).toBeLessThan(result.entryLow);
      expect(result.targets[0]).toBeGreaterThan(result.entryHigh);
    }
    if (result?.direction === "SELL") {
      expect(result.stopLoss).toBeGreaterThan(result.entryHigh);
      expect(result.targets[0]).toBeLessThan(result.entryLow);
    }
  });

});