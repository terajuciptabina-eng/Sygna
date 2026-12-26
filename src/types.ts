export type Market = "BTCUSDT" | "XAUUSD";
export type Candle = { time: number; open: number; high: number; low: number; close: number; volume?: number };
export type Signal = {
  market: Market; direction: "BUY" | "SELL" | "WAIT"; entryLow: number; entryHigh: number;
  stopLoss: number; targets: number[]; score: number; rationale: string[]; updatedAt: number;
};
export type FeedState = "connecting" | "live" | "delayed" | "offline" | "demo";