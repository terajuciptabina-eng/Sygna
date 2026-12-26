import { useCallback, useEffect, useMemo, useState } from "react";
import { Activity, ArrowDownRight, ArrowUpRight, BrainCircuit, CircleHelp, Clock3, Crosshair, Gauge, RefreshCw, ShieldCheck, Signal, Wifi, WifiOff } from "lucide-react";
import MarketChart from "./components/MarketChart";
import { buildSignal } from "./lib/indicators";
import { fetchMarketCandles, marketLabel } from "./lib/market";
import type { Candle, FeedState, Market } from "./types";

export default function App() {
  const [market, setMarket] = useState<Market>("BTCUSD");
  const [candles, setCandles] = useState<Candle[]>([]);
  const [feed, setFeed] = useState<FeedState>("connecting");
  const [error, setError] = useState("");
  const [updated, setUpdated] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [interval, setInterval] = useState("15m");
  const signal = useMemo(() => buildSignal(market, candles), [market, candles]);
  const price = candles[candles.length - 1]?.close;
  const previous = candles[candles.length - 2]?.close;
  const change = price && previous ? (price - previous) / previous * 100 : 0;
  const load = useCallback(async () => {
    setBusy(true); setError(""); setFeed("connecting");
    try {
      const data = await fetchMarketCandles(market, interval);
      setCandles(data); setUpdated(Date.now()); setFeed("live");
    } catch (e) {
      setFeed("offline"); setError(e instanceof Error ? e.message : "Market feed unavailable");
    } finally { setBusy(false); }
  }, [market, interval]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (market !== "BTCUSD") return;
    const streamInterval = interval === "1d" ? "1d" : interval;
    const ws = new WebSocket(`wss://stream.binance.com:9443/ws/btcusdt@kline_${streamInterval}`);
    ws.onmessage = event => {
      const msg = JSON.parse(event.data) as { k: { t: number; o: string; h: string; l: string; c: string; v: string; x: boolean } };
      const k = msg.k;
      setCandles(prev => {
        const next = [...prev]; const candle = { time: Math.floor(k.t / 1000), open: +k.o, high: +k.h, low: +k.l, close: +k.c, volume: +k.v };
        const index = next.findIndex(c => c.time === candle.time);
        if (index >= 0) next[index] = candle; else next.push(candle);
        return next.slice(-500);
      });
      setUpdated(Date.now()); setFeed("live");
    };
    ws.onerror = () => setFeed("delayed");
    return () => ws.close();
  }, [market]);
  const format = (n?: number) => n == null ? "—" : market === "BTCUSD" ? n.toLocaleString("en-US", { maximumFractionDigits: 2 }) : n.toFixed(3);
  const feedText = feed === "live" ? "LIVE FEED" : feed === "connecting" ? "CONNECTING" : feed === "delayed" ? "DELAYED" : "OFFLINE";
  const directionClass = signal?.direction === "BUY" ? "positive" : signal?.direction === "SELL" ? "negative" : "neutral";
  return <main className="app-shell">
    <header className="topbar">
      <a className="brand" href="#"><span className="brand-mark">S</span><span>SYGNA<small>MARKET INTELLIGENCE</small></span></a>
      <div className="topbar-right"><span className={`feed-pill ${feed}`}>{feed === "live" ? <Wifi size={13}/> : <WifiOff size={13}/>} {feedText}</span><span className="private-tag"><ShieldCheck size={13}/> PRIVATE WORKSPACE</span></div>
    </header>
    <section className="intro"><div><div className="eyebrow"><span className="eyebrow-dot"/> JUSTMARKETS MT5 MARKET INTELLIGENCE</div><h1>Read the market.<br/><em>Anticipate the move.</em></h1><p>Technical market analysis and scenario projections for Bitcoin and Gold.</p></div><div className="intro-meta"><span>PERSONAL EDITION</span><strong>v0.1.0 · FOUNDATION</strong></div></section>
    <nav className="market-tabs" aria-label="Market selection">
      <button className={market === "BTCUSD" ? "market-tab active" : "market-tab"} onClick={() => setMarket("BTCUSD")}><span className="coin-icon btc">₿</span><span><b>BITCOIN</b><small>BTC / USD</small></span></button>
      <button className={market === "XAUUSD" ? "market-tab active" : "market-tab"} onClick={() => setMarket("XAUUSD")}><span className="coin-icon gold">Au</span><span><b>GOLD</b><small>XAU / USD</small></span></button>
      <div className="tab-spacer"/><label className="interval-select">TIMEFRAME <select value={interval} onChange={e => setInterval(e.target.value)}><option value="15m">15 MIN</option><option value="1h">1 HOUR</option><option value="4h">4 HOURS</option><option value="1d">1 DAY</option></select></label>
      <button className="icon-button" onClick={() => void load()} disabled={busy} aria-label="Refresh market data"><RefreshCw size={16} className={busy ? "spin" : ""}/></button>
    </nav>
    {error && <div className="notice"><CircleHelp size={16}/><span>{market === "XAUUSD" ? "Gold feed is not connected. " : ""}{error}</span><button onClick={() => void load()}>Retry</button></div>}
    <section className="metrics-grid">
      <article className="metric-card"><span className="metric-label">LAST PRICE</span><strong className="price-value">{price ? ("$") + format(price) : "—"}</strong><span className={change >= 0 ? "change positive" : "change negative"}>{change >= 0 ? <ArrowUpRight size={14}/> : <ArrowDownRight size={14}/>} {price ? change.toFixed(2) + "% · last candle" : "Awaiting feed"}</span></article>
      <article className="metric-card"><span className="metric-label">AI DIRECTIONAL BIAS</span><strong className={`bias-value ${directionClass}`}>{signal?.direction ?? "ANALYSING"}</strong><span className="metric-foot">Rule-based technical assessment</span></article>
      <article className="metric-card"><span className="metric-label">SETUP QUALITY SCORE</span><strong className="score-value">{signal ? signal.score + "/100" : "—"}</strong><span className="metric-foot">Not a probability of profit</span></article>
      <article className="metric-card"><span className="metric-label">MARKET DATA</span><strong className={`data-value ${feed}`}>{feedText}</strong><span className="metric-foot">{updated ? "Updated " + new Date(updated).toLocaleTimeString() : "No timestamp yet"}</span></article>
    </section>
    <section className="content-grid">
      <article className="panel chart-panel"><div className="panel-heading"><div><div className="panel-kicker">PRICE ACTION / PROJECTION</div><h2>{marketLabel(market)}</h2></div><span className="chart-legend"><i className="legend-candle"/> Actual <i className="legend-projection"/> Scenario</span></div>
        {candles.length ? <MarketChart candles={candles} signal={signal} market={market} interval={interval}/> : <div className="chart-empty"><Activity size={28}/><b>{feed === "offline" ? "Market data unavailable" : "Waiting for market data"}</b><span>Chart will appear when a valid market feed is received.</span></div>}
        <div className="chart-foot"><span><i className="legend-candle"/> Historical OHLC candles</span><span><i className="legend-projection"/> Illustrative scenario path, not a guaranteed forecast</span></div>
      </article>
      <aside className="panel signal-panel"><div className="panel-heading"><div><div className="panel-kicker">SIGNAL ENGINE</div><h2>Trade setup</h2></div><Crosshair size={19}/></div>
        {signal ? <><div className={`signal-banner ${directionClass}`}><div><span>DETECTED DIRECTION</span><strong>{signal.direction}</strong></div><span className="signal-score"><Gauge size={15}/> {signal.score} SCORE</span></div>
          {signal.direction !== "WAIT" && <div className="levels"><div><span>ENTRY ZONE</span><b>{format(signal.entryLow)} — {format(signal.entryHigh)}</b></div><div><span>STOP LOSS</span><b className="negative">{format(signal.stopLoss)}</b></div>{signal.targets.map((target, i) => <div key={i}><span>TAKE PROFIT {i + 1}</span><b className="positive">{format(target)}</b></div>)}</div>}
          <div className="rationale"><b>WHY THIS SETUP?</b>{signal.rationale.map((r, i) => <p key={i}>• {r}</p>)}</div>
        </> : <div className="chart-empty compact"><BrainCircuit size={25}/><b>Insufficient candles</b><span>At least 55 candles are required before analysis.</span></div>}
        <div className="disclaimer"><ShieldCheck size={15}/><span>Decision support only. Validate every setup independently. No order is placed.</span></div>
      </aside>
    </section>
    <section className="lower-grid"><article className="panel"><div className="panel-heading"><div><div className="panel-kicker">MARKET CONTEXT</div><h2>Technical indicators</h2></div><Activity size={18}/></div><div className="indicator-list"><div><span>EMA 20 / EMA 50</span><b>{signal ? "Calculated" : "—"}</b></div><div><span>RSI (14)</span><b>{candles.length >= 15 ? "Calculated" : "—"}</b></div><div><span>ATR (14)</span><b>{candles.length >= 15 ? "Calculated" : "—"}</b></div><div><span>Timeframe</span><b>{interval.toUpperCase()}</b></div></div></article>
      <article className="panel"><div className="panel-heading"><div><div className="panel-kicker">DATA CONNECTIVITY</div><h2>Feed health</h2></div><Signal size={18}/></div><div className="feed-list"><div><span><i className={market === "BTCUSD" && feed === "live" ? "status-dot live" : "status-dot"}/> JustMarkets MT5 · BTCUSD.s</span><b>{market === "BTCUSD" && feed === "live" ? "CONNECTED" : "NOT ACTIVE"}</b></div><div><span><i className={market === "XAUUSD" && feed === "live" ? "status-dot live" : "status-dot"}/> JustMarkets MT5 · XAUUSD.s</span><b>{market === "XAUUSD" && feed === "live" ? "CONNECTED" : "WAITING"}</b></div><div><span><i className="status-dot"/> Signal history / backtest</span><b>NOT IMPLEMENTED</b></div></div></article></section>
    <footer><span>SYGNA © {new Date().getFullYear()} · PERSONAL MARKET INTELLIGENCE</span><span><Clock3 size={12}/> {updated ? "Last update " + new Date(updated).toLocaleTimeString() : "Waiting for feed"}</span></footer>
  </main>;
}