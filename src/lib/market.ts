import type { Candle, Market } from "../types";
const API = (import.meta.env.VITE_MARKET_API_BASE || "").replace(/\/$/, "");
const SYMBOLS: Record<Market,string> = { BTCUSD:"BTCUSD.s" };
export async function fetchMarketCandles(market:Market, interval="15m", limit=300):Promise<Candle[]> {
 if(!API) throw new Error("MT5 market bridge is not configured");
 const symbol=SYMBOLS[market];
 const r=await fetch(`${API}/api/market/candles?symbol=${encodeURIComponent(symbol)}&interval=${encodeURIComponent(interval)}&limit=${limit}`,{cache:"no-store"});
 if(!r.ok) throw new Error(`MT5 ${symbol} feed returned HTTP ${r.status}`);
 const p=await r.json() as {candles?:Candle[];liveCandle?:Candle|null;stale?:boolean;liveStale?:boolean};
 if(!Array.isArray(p.candles)||p.candles.length<2) throw new Error(`No MT5 candles for ${symbol}. Attach SYGNA EA to this chart.`);
 if(p.stale) throw new Error(`MT5 ${symbol} feed is stale. Check desktop terminal and EA.`);
 const merged=[...p.candles];
 if(p.liveCandle && !p.liveStale){
   const last=merged[merged.length-1];
   if(!last || p.liveCandle.time>last.time) merged.push(p.liveCandle);
   else if(p.liveCandle.time===last.time) merged[merged.length-1]=p.liveCandle;
 }
 return merged;
}
export function marketLabel(_market:Market){return "Bitcoin / USD · JustMarkets";}
