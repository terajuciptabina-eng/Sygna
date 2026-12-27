import type { Candle, Market } from "../types";
export type LiveQuote = { bid: number; ask: number; time: number };
export type MarketSnapshot = { candles: Candle[]; livePrice: LiveQuote | null; liveStale: boolean; liveAgeSeconds: number | null; liveReceivedAt: number | null; liveStatusReason: string; candleAgeSeconds: number | null };
const API = (import.meta.env.VITE_MARKET_API_BASE || "").replace(/\/$/, "");
const SYMBOLS: Record<Market,string> = { BTCUSD:"BTCUSD.s" };
export async function fetchMarketCandles(market:Market, interval="15m", limit=120):Promise<MarketSnapshot> {
 if(!API) throw new Error("MT5 market bridge is not configured");
 const symbol=SYMBOLS[market];
 const r=await fetch(`${API}/api/market/candles?symbol=${encodeURIComponent(symbol)}&interval=${encodeURIComponent(interval)}&limit=${limit}`,{cache:"no-store"});
 if(!r.ok) throw new Error(`MT5 ${symbol} feed returned HTTP ${r.status}`);
 const p=await r.json() as {candles?:Candle[];liveCandle?:Candle|null;livePrice?:LiveQuote|null;stale?:boolean;liveStale?:boolean;liveAgeSeconds?:number|null;liveReceivedAt?:number|null;liveStatusReason?:string;candleAgeSeconds?:number|null};
 if(!Array.isArray(p.candles)||p.candles.length<2) throw new Error(`No MT5 candles for ${symbol}. Attach SYGNA EA to this chart.`);
 if(p.stale) throw new Error(`MT5 ${symbol} feed is stale. Check desktop terminal and EA.`);
 // Signal calculations use closed candles only. The bridge live candle is forming
 // and is intentionally excluded so the dashboard matches the EA shift=1 sample.
 return { candles: p.candles.slice(-120), livePrice: p.liveStale ? null : p.livePrice ?? null, liveStale: Boolean(p.liveStale), liveAgeSeconds: p.liveAgeSeconds ?? null, liveReceivedAt: p.liveReceivedAt ?? null, liveStatusReason: p.liveStatusReason ?? (p.liveStale ? "QUOTE_NOT_CHANGING" : "LIVE"), candleAgeSeconds: p.candleAgeSeconds ?? null };
}
export function marketLabel(_market:Market){return "Bitcoin / USD · JustMarkets";}
