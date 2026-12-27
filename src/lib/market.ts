import type { Candle, Market } from "../types";

export type LiveQuote = { bid: number; ask: number; time: number };
export type MarketSnapshot = {
  candles: Candle[];
  chartCandles: Candle[];
  livePrice: LiveQuote | null;
  liveStale: boolean;
  liveAgeSeconds: number | null;
  liveReceivedAt: number | null;
  liveStatusReason: string;
  candleAgeSeconds: number | null;
};

const REST = "https://data-api.binance.vision/api/v3/klines";
const WS = "wss://stream.binance.com:9443/stream?streams=btcusdt@kline_15m/btcusdt@bookTicker";
const BAR_SECONDS = 900;
const MAX_CANDLES = 120;

function parseKline(row: unknown[]): Candle {
  return { time: Math.floor(Number(row[0]) / 1000), open: Number(row[1]), high: Number(row[2]), low: Number(row[3]), close: Number(row[4]), volume: Number(row[5]) };
}

export async function fetchMarketCandles(_market: Market, _interval = "15m", limit = MAX_CANDLES): Promise<MarketSnapshot> {
  const url = new URL(REST);
  url.search = new URLSearchParams({ symbol: "BTCUSDT", interval: "15m", limit: String(Math.min(500, Math.max(60, limit))) }).toString();
  const response = await fetch(url.toString(), { cache: "no-store", headers: { Accept: "application/json" } });
  if (!response.ok) throw new Error(`Binance public market feed returned HTTP ${response.status}`);
  const rows = await response.json() as unknown[][];
  if (!Array.isArray(rows) || rows.length < 55) throw new Error("Binance returned insufficient BTCUSDT M15 history.");
  const parsed = rows.map(parseKline);
  const now = Math.floor(Date.now() / 1000);
  const currentBarOpen = Math.floor(now / BAR_SECONDS) * BAR_SECONDS;
  const hasForming = parsed[parsed.length - 1].time === currentBarOpen;
  const closed = (hasForming ? parsed.slice(0, -1) : parsed).slice(-MAX_CANDLES);
  const chart = parsed.slice(-MAX_CANDLES);
  return {
    candles: closed, chartCandles: chart, livePrice: null, liveStale: true,
    liveAgeSeconds: null, liveReceivedAt: null, liveStatusReason: "WAITING_FOR_EXCHANGE_TICK",
    candleAgeSeconds: closed.length ? now - (closed[closed.length - 1].time + BAR_SECONDS) : null
  };
}

export function marketLabel(_market: Market) {
  return "Bitcoin / Tether · Binance spot reference";
}

export function subscribeMarket(
  market: Market,
  onSnapshot: (snapshot: MarketSnapshot) => void,
  onStatus: (status: "connecting" | "offline") => void
): () => void {
  let socket: WebSocket | null = null;
  let reconnectTimer: number | null = null;
  let staleTimer: number | null = null;
  let stopped = false;
  let reconnectDelay = 1000;
  let candles: Candle[] = [];
  let chartCandles: Candle[] = [];
  let quote: LiveQuote | null = null;
  let lastTickAt = 0;

  const emit = (reason = "LIVE") => {
    const now = Math.floor(Date.now() / 1000);
    onSnapshot({
      candles, chartCandles, livePrice: quote,
      liveStale: !quote || now - lastTickAt > 10,
      liveAgeSeconds: quote ? now - lastTickAt : null,
      liveReceivedAt: quote ? lastTickAt : null,
      liveStatusReason: quote && now - lastTickAt <= 10 ? reason : "QUOTE_STALE",
      candleAgeSeconds: chartCandles.length ? now - (chartCandles[chartCandles.length - 1].time + BAR_SECONDS) : null
    });
  };

  const scheduleReconnect = () => {
    if (stopped || reconnectTimer !== null) return;
    reconnectTimer = window.setTimeout(() => { reconnectTimer = null; connect(); }, reconnectDelay);
    reconnectDelay = Math.min(30000, reconnectDelay * 2);
  };

  const connect = () => {
    if (stopped) return;
    onStatus("connecting");
    try { socket = new WebSocket(WS); }
    catch { onStatus("offline"); scheduleReconnect(); return; }
    socket.onopen = () => { reconnectDelay = 1000; };
    socket.onmessage = (event) => {
      try {
        const message = JSON.parse(String(event.data)) as { stream?: string; data?: Record<string, unknown> };
        const data = message.data ?? {};
        if (message.stream?.includes("@bookTicker")) {
          const bid = Number(data.b), ask = Number(data.a);
          if (bid > 0 && ask >= bid) {
            quote = { bid, ask, time: Math.floor(Date.now() / 1000) };
            lastTickAt = quote.time;
            emit();
          }
        } else if (message.stream?.includes("@kline_15m")) {
          const k = data.k as Record<string, unknown> | undefined;
          if (!k) return;
          const candle: Candle = { time: Math.floor(Number(k.t) / 1000), open: Number(k.o), high: Number(k.h), low: Number(k.l), close: Number(k.c), volume: Number(k.v) };
          const existingIndex = chartCandles.findIndex(item => item.time === candle.time);
          if (existingIndex >= 0) chartCandles = chartCandles.map((item, index) => index === existingIndex ? candle : item);
          else chartCandles = [...chartCandles, candle].slice(-MAX_CANDLES);
          if (Boolean(k.x)) {
            const closedIndex = candles.findIndex(item => item.time === candle.time);
            if (closedIndex >= 0) candles = candles.map((item, index) => index === closedIndex ? candle : item);
            else candles = [...candles, candle].slice(-MAX_CANDLES);
          }
          emit();
        }
      } catch { /* Ignore malformed exchange frames; keep monitoring the socket. */ }
    };
    socket.onerror = () => onStatus("offline");
    socket.onclose = () => { if (!stopped) { onStatus("offline"); scheduleReconnect(); } };
  };

  staleTimer = window.setInterval(() => {
    if (quote && Math.floor(Date.now() / 1000) - lastTickAt > 10) emit("QUOTE_STALE");
  }, 3000);

  void fetchMarketCandles(market).then((initial) => {
    if (stopped) return;
    candles = initial.candles;
    chartCandles = initial.chartCandles;
    emit("REST_HISTORY_LOADED");
  }).catch(() => { if (!stopped) onStatus("offline"); });

  connect();
  return () => {
    stopped = true;
    if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
    if (staleTimer !== null) window.clearInterval(staleTimer);
    socket?.close();
  };
}
