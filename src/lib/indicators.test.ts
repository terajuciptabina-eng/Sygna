import { describe, expect, it } from "vitest";
import { atr, ema, rsi } from "./indicators";
import type { Candle } from "../types";
const closes = Array.from({ length: 70 }, (_, i) => 100 + i);
const candles: Candle[] = closes.map((close, i) => ({ time: i * 900, open: close - .5, high: close + 1, low: close - 1, close }));
describe("technical indicators", () => {
  it("calculates an EMA series with the same length as input", () => { expect(ema(closes, 20)).toHaveLength(closes.length); });
  it("returns 100 for a strictly rising RSI series", () => { expect(rsi(closes)).toBe(100); });
  it("calculates a positive ATR", () => { expect(atr(candles)).toBeGreaterThan(0); });
});