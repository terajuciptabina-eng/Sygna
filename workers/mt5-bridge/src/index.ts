interface Env {
  DB: D1Database;
  MT5_INGEST_TOKEN: string;
  ALLOWED_ORIGIN?: string;
}
type CandlePayload = { symbol: string; timeframe: string; time: number; open: number; high: number; low: number; close: number; volume?: number };
const json = (data: unknown, status = 200, origin = "*") => new Response(JSON.stringify(data), {
  status, headers: { "content-type": "application/json; charset=utf-8", "access-control-allow-origin": origin,
    "access-control-allow-methods": "GET,POST,OPTIONS", "access-control-allow-headers": "content-type,x-sygna-token",
    "cache-control": "no-store" }
});
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const origin = env.ALLOWED_ORIGIN || "*";
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: {
      "access-control-allow-origin": origin, "access-control-allow-methods": "GET,POST,OPTIONS",
      "access-control-allow-headers": "content-type,x-sygna-token", "access-control-max-age": "86400"
    }});
    const url = new URL(request.url);
    if (url.pathname === "/health" && request.method === "GET") return json({ service: "sygna-mt5-bridge", status: "ok" }, 200, origin);
    if (url.pathname === "/api/mt5/candles" && request.method === "POST") {
      if (!env.MT5_INGEST_TOKEN || request.headers.get("x-sygna-token") !== env.MT5_INGEST_TOKEN)
        return json({ error: "unauthorized" }, 401, origin);
      let body: CandlePayload;
      try { body = await request.json() as CandlePayload; } catch { return json({ error: "invalid_json" }, 400, origin); }
      const valid = body.symbol === "XAUUSD" && ["M15","H1","H4","D1"].includes(body.timeframe) &&
        Number.isInteger(body.time) && [body.open,body.high,body.low,body.close].every(Number.isFinite) &&
        body.high >= Math.max(body.open,body.close,body.low) && body.low <= Math.min(body.open,body.close,body.high);
      if (!valid) return json({ error: "invalid_candle" }, 422, origin);
      await env.DB.prepare(`INSERT INTO market_candles (symbol,timeframe,candle_time,open,high,low,close,volume,source,received_at)
        VALUES (?,?,?,?,?,?,?,?,?,?) ON CONFLICT(symbol,timeframe,candle_time) DO UPDATE SET
        open=excluded.open,high=excluded.high,low=excluded.low,close=excluded.close,volume=excluded.volume,received_at=excluded.received_at`)
        .bind(body.symbol,body.timeframe,body.time,body.open,body.high,body.low,body.close,body.volume ?? 0,"mt5",Date.now()).run();
      return json({ accepted: true, symbol: body.symbol, timeframe: body.timeframe, time: body.time }, 202, origin);
    }
    if (url.pathname === "/api/market/xauusd" && request.method === "GET") {
      const timeframe = url.searchParams.get("interval") || "M15";
      const limit = Math.min(500, Math.max(1, Number(url.searchParams.get("limit") || 300)));
      const map: Record<string,string> = { "15m":"M15", "1h":"H1", "4h":"H4", "1d":"D1", "M15":"M15", "H1":"H1", "H4":"H4", "D1":"D1" };
      const tf = map[timeframe];
      if (!tf) return json({ error: "unsupported_timeframe" }, 400, origin);
      const result = await env.DB.prepare("SELECT candle_time AS time,open,high,low,close,volume FROM market_candles WHERE symbol='XAUUSD' AND timeframe=? ORDER BY candle_time DESC LIMIT ?")
        .bind(tf,limit).all();
      const candles = (result.results || []).reverse();
      const newest = candles.length ? Number(candles[candles.length-1].time) : 0;
      return json({ symbol: "XAUUSD", timeframe: tf, candles, stale: !newest || Date.now()/1000-newest > 1800 }, 200, origin);
    }
    return json({ error: "not_found" }, 404, origin);
  }
};
