export type Market = "BTCUSD" | "XAUUSD";
export type Candle = { time: number; open: number; high: number; low: number; close: number; volume?: number };
export type PriceZone = { low: number; high: number; midpoint: number };
export type Signal = {
  market: Market; direction: "BUY" | "SELL" | "WAIT"; entryLow: number; entryHigh: number;
  stopLoss: number; targets: number[]; demandZone: PriceZone | null; supplyZone: PriceZone | null;
  support: number | null; resistance: number | null; riskReward: number[];
  score: number; rationale: string[]; updatedAt: number;
};
export type FeedState = "connecting" | "live" | "delayed" | "offline" | "demo";