import { useCallback, useEffect, useMemo, useState } from "react";
import { Activity, ArrowDownRight, ArrowUpRight, BrainCircuit, CircleHelp, Clock3, Crosshair, Gauge, RefreshCw, ShieldCheck, Signal, Wifi, WifiOff } from "lucide-react";
import MarketChart from "./components/MarketChart";
import PaperTradingPanel from "./components/PaperTradingPanel";
import { buildSignal } from "./lib/indicators";
import { fetchMarketCandles, marketLabel, subscribeMarket } from "./lib/market";
import type { Candle, FeedState, Market } from "./types";

function makeDemoCandles(): Candle[] {
  const base = 49377;
  const step = 5.2;
  return Array.from({ length: 120 }, (_, i) => {
    const close = base - step * 80 + step * i + Math.sin(i * 0.7) * step * 2;
    const open = close - step * 0.35;
    return { time: Math.floor(Date.now() / 1000) - (119 - i) * 900, open, high: Math.max(open, close) + step * 1.8, low: Math.min(open, close) - step * 1.8, close, volume: 100 + i };
  });
}

export default function App() {
  const market: Market = "BTCUSD";
  const [candles, setCandles] = useState<Candle[]>([]); // Closed candles only: signal input.
  const [chartCandles, setChartCandles] = useState<Candle[]>([]); // Includes current forming candle for display.
  const [livePrice, setLivePrice] = useState<{bid:number;ask:number;time:number}|null>(null);
  const [liveAgeSeconds, setLiveAgeSeconds] = useState<number|null>(null);
  const [liveReceivedAt, setLiveReceivedAt] = useState<number|null>(null);
  const [liveStatusReason, setLiveStatusReason] = useState("NO_LIVE_QUOTE");
  const [candleAgeSeconds, setCandleAgeSeconds] = useState<number|null>(null);
  const [feed, setFeed] = useState<FeedState>("connecting");
  const [error, setError] = useState("");
  const [updated, setUpdated] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [demoMode, setDemoMode] = useState(false);
  const interval = "15m";
  const signal = useMemo(() => buildSignal(market, candles), [market, candles]);
  const price = livePrice?.bid ?? candles[candles.length - 1]?.close;
  const previous = candles[candles.length - 2]?.close;
  const change = price && previous ? (price - previous) / previous * 100 : 0;
  const load = useCallback(async (silent = false) => {
    if (!silent) { setDemoMode(false); setBusy(true); setError(""); if (!candles.length) setFeed("connecting"); }
    try {
      const data = await fetchMarketCandles(market, interval);
      setCandles(data.candles); setChartCandles(data.chartCandles); setLivePrice(data.livePrice); setLiveAgeSeconds(data.liveAgeSeconds); setLiveReceivedAt(data.liveReceivedAt); setLiveStatusReason(data.liveStatusReason); setCandleAgeSeconds(data.candleAgeSeconds); setUpdated(Date.now()); setFeed(data.livePrice && !data.liveStale ? "live" : "delayed");
    } catch (e) {
      if (silent) { setFeed(e instanceof Error && e.message.toLowerCase().includes("stale") ? "delayed" : "offline"); }
      else { setFeed("offline"); setError(e instanceof Error ? e.message : "Market feed unavailable"); }
    } finally { if (!silent) setBusy(false); }
  }, [market, interval, candles.length]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (demoMode) return;
    const unsubscribe = subscribeMarket(market, (data) => {
      setCandles(data.candles);
      setChartCandles(data.chartCandles);
      setLivePrice(data.livePrice);
      setLiveAgeSeconds(data.liveAgeSeconds);
      setLiveReceivedAt(data.liveReceivedAt);
      setLiveStatusReason(data.liveStatusReason);
      setCandleAgeSeconds(data.candleAgeSeconds);
      setUpdated(Date.now());
      setFeed(data.livePrice && !data.liveStale ? "live" : "delayed");
    }, (status) => {
      if (status === "connecting") setFeed("connecting");
      if (status === "offline") setFeed("offline");
    });
    return unsubscribe;
  }, [market, demoMode]);
  useEffect(() => {
    if (!demoMode) return;
    const timer = window.setInterval(() => {
      setCandles(current => {
        if (!current.length) return current;
        const next = [...current];
        const last = next[next.length - 1];
        const tick = 2.4 * (Math.random() - 0.48);
        const close = Math.max(0.01, last.close + tick);
        next[next.length - 1] = { ...last, high: Math.max(last.high, close), low: Math.min(last.low, close), close };
        return next;
      });
      setChartCandles(current => {
        if (!current.length) return current;
        const next = [...current];
        const last = next[next.length - 1];
        const tick = 2.4 * (Math.random() - 0.48);
        const close = Math.max(0.01, last.close + tick);
        next[next.length - 1] = { ...last, high: Math.max(last.high, close), low: Math.min(last.low, close), close };
        return next;
      });
      setUpdated(Date.now());
    }, 3000);
    return () => window.clearInterval(timer);
  }, [demoMode]);
  function startDemo() {
    const demoCandles = makeDemoCandles();
    setCandles(demoCandles);
    setChartCandles(demoCandles);
    setLivePrice(null);
    setLiveAgeSeconds(null); setLiveReceivedAt(null); setLiveStatusReason("DEMO_MODE"); setCandleAgeSeconds(null);
    setUpdated(Date.now());
    setFeed("demo");
    setDemoMode(true);
    setError("");
  }
  const format = (n?: number) => n == null ? "—" : n.toLocaleString("en-US", { maximumFractionDigits: 2 });
  const feedText = feed === "live" ? "LIVE BINANCE" : feed === "demo" ? "DEMO DATA" : feed === "connecting" ? "CONNECTING" : feed === "delayed" ? "DELAYED" : "OFFLINE";
  const directionClass = signal?.direction === "BUY" ? "positive" : signal?.direction === "SELL" ? "negative" : "neutral";
  return <main className="app-shell">
    <header className="topbar">
      <a className="brand" href="#"><span className="brand-mark">S</span><span>SYGNA<small>MARKET INTELLIGENCE</small></span></a>
      <div className="topbar-right"><span className={`feed-pill ${feed}`}>{feed === "live" ? <Wifi size={13}/> : <WifiOff size={13}/>} {feedText}</span><span className="private-tag"><ShieldCheck size={13}/> PRIVATE WORKSPACE</span></div>
    </header>
    <section className="intro"><div><div className="eyebrow"><span className="eyebrow-dot"/> BINANCE LIVE MARKET DATA · JUSTMARKETS EXECUTION</div><h1>Read the market.<br/><em>Anticipate the move.</em></h1><p>Live BTCUSDT market reference · MT5 executes BTCUSD.s M15 independently.</p></div><div className="intro-meta"><span>PERSONAL EDITION</span><strong>v0.2.0 · PAPER TEST</strong></div></section>
    <nav className="market-tabs" aria-label="Market selection">
      <div className="market-tab active" aria-label="Locked market BTCUSD.s"><span className="coin-icon btc">₿</span><span><b>BITCOIN</b><small>BTCUSDT · LIVE REFERENCE</small></span></div>
      <div className="tab-spacer"/><span className="interval-select">FIXED TIMEFRAME <strong>M15</strong></span>
      <button className="icon-button" onClick={() => void load()} disabled={busy} aria-label="Refresh market data"><RefreshCw size={16} className={busy ? "spin" : ""}/></button>
    </nav>
    {error && <div className="notice"><CircleHelp size={16}/><span>{error}</span><button onClick={() => void load()}>Retry</button></div>}
    <section className="metrics-grid">
      <article className="metric-card"><span className="metric-label">LIVE BTCUSDT PRICE</span><strong className="price-value">{price ? "$" + format(price) : "—"}</strong><span className={change >= 0 ? "change positive" : "change negative"}>{change >= 0 ? <ArrowUpRight size={14}/> : <ArrowDownRight size={14}/>} {price ? change.toFixed(2) + (livePrice ? "% · live bid" : "% · last candle") : "Awaiting live market feed"}</span></article>
      <article className="metric-card"><span className="metric-label">DIRECTIONAL BIAS</span><strong className={`bias-value ${directionClass}`}>{signal?.direction ?? "ANALYSING"}</strong><span className="metric-foot">Rule-based · last 120 closed M15 candles</span></article>
      <article className="metric-card"><span className="metric-label">SETUP QUALITY SCORE</span><strong className="score-value">{signal ? signal.score + "/100" : "—"}</strong><span className="metric-foot">Not a probability of profit</span></article>
      <article className="metric-card"><span className="metric-label">MARKET DATA</span><strong className={`data-value ${feed}`}>{feedText}</strong><span className="metric-foot">{livePrice ? "Exchange quote " + new Date(livePrice.time * 1000).toLocaleTimeString() + " · quote age " + (liveAgeSeconds ?? 0).toFixed(1) + "s" : feed === "delayed" ? liveStatusReason.replace(/_/g," ") + " · age " + (liveAgeSeconds === null ? "unknown" : liveAgeSeconds.toFixed(1) + "s") + (liveReceivedAt ? " · received " + new Date(liveReceivedAt).toLocaleTimeString() : "") : feed === "demo" ? "Simulated feed only" : updated ? "Last API check " + new Date(updated).toLocaleTimeString() + (candleAgeSeconds === null ? "" : " · candle age " + Math.max(0, candleAgeSeconds).toFixed(0) + "s") : "No timestamp yet"}</span></article>
    </section>
    <section className="content-grid">
      <article className="panel chart-panel"><div className="panel-heading"><div><div className="panel-kicker">PRICE ACTION / PROJECTION</div><h2>{marketLabel(market)}</h2></div><span className="chart-legend"><i className="legend-candle"/> Actual <i className="legend-projection"/> Scenario</span></div>
        {chartCandles.length ? <MarketChart candles={chartCandles} signal={signal} market={market} interval={interval}/> : <div className="chart-empty"><Activity size={28}/><b>{feed === "offline" ? "Live market data unavailable" : "Waiting for live BTC market data"}</b><span>Connecting to Binance public BTCUSDT market feed.</span><button className="demo-button" onClick={startDemo}>START DEMO FEED · SIMULATED DATA</button></div>}
        <div className="chart-foot"><span><i className="legend-candle"/> Closed Binance M15 candles</span><span><i className="legend-projection"/> Illustrative scenario path, not a guaranteed forecast</span></div>
      </article>
      <aside className="panel signal-panel"><div className="panel-heading"><div><div className="panel-kicker">SIGNAL ENGINE</div><h2>Trade setup</h2></div><Crosshair size={19}/></div>
        {signal ? <><div className={`signal-banner ${directionClass}`}><div><span>DETECTED DIRECTION</span><strong>{signal.direction}</strong></div><span className="signal-score"><Gauge size={15}/> {signal.score} SCORE</span></div>
          <div className="levels">
            <div><span>DEMAND ZONE</span><b className="positive">{format(signal.demandZone?.low)} — {format(signal.demandZone?.high)}</b></div>
            <div><span>SUPPLY ZONE</span><b className="negative">{format(signal.supplyZone?.low)} — {format(signal.supplyZone?.high)}</b></div>
            <div><span>SUPPORT / RESISTANCE</span><b>{format(signal.support ?? undefined)} / {format(signal.resistance ?? undefined)}</b></div>
            {signal.direction !== "WAIT" ? <>
              <div><span>ENTRY ZONE</span><b>{format(signal.entryLow)} — {format(signal.entryHigh)}</b></div>
              <div><span>STOP LOSS</span><b className="negative">{format(signal.stopLoss)}</b></div>
              {signal.targets.map((target, i) => <div key={i}><span>TAKE PROFIT {i + 1} · R:R {signal.riskReward[i]?.toFixed(2)}R</span><b className="positive">{format(target)}</b></div>)}
            </> : <div><span>TRADE PLAN</span><b>WAIT — no active entry</b></div>}
          </div>
          <div className="rationale"><b>WHY THIS SETUP?</b>{signal.rationale.map((r, i) => <p key={i}>• {r}</p>)}</div>
        </> : <div className="chart-empty compact"><BrainCircuit size={25}/><b>Insufficient candles</b><span>At least 55 candles are required before analysis.</span></div>}
        <div className="disclaimer"><ShieldCheck size={15}/><span>Binance BTCUSDT is chart reference only. MT5 independently executes BTCUSD.s.</span></div>
      </aside>
    </section>
    {demoMode && <div className="demo-warning"><ShieldCheck size={14}/> DEMO DATA ONLY — simulated prices, not JustMarkets quotes. Paper trades remain virtual.</div>}
    <PaperTradingPanel market={market} price={price} signal={signal} feedLive={feed === "live" || feed === "demo"}/>
    <section className="lower-grid">
      <article className="panel">
        <div className="panel-heading">
          <div><div className="panel-kicker">MARKET CONTEXT</div><h2>Technical indicators</h2></div>
          <Activity size={18}/>
        </div>
        <div className="indicator-list">
          <div><span>EMA 20 / EMA 50</span><b>{signal ? "Calculated" : "—"}</b></div>
          <div><span>RSI (14)</span><b>{candles.length >= 15 ? "Calculated" : "—"}</b></div>
          <div><span>ATR (14)</span><b>{candles.length >= 15 ? "Calculated" : "—"}</b></div>
          <div><span>Timeframe</span><b>M15</b></div>
        </div>
      </article>
      <article className="panel">
        <div className="panel-heading">
          <div><div className="panel-kicker">DATA CONNECTIVITY</div><h2>Feed health</h2></div>
          <Signal size={18}/>
        </div>
        <div className="feed-list">
          <div><span><i className={feed === "live" ? "status-dot live" : "status-dot"}/> Binance public feed · BTCUSDT · M15</span><b>{feed === "live" ? "CONNECTED" : feed === "demo" ? "DEMO" : "WAITING"}</b></div>
          <div><span><i className="status-dot"/> Paper trading / backtest</span><b>LOCAL PAPER MODE</b></div>
        </div>
      </article>
    </section>
    <footer><span>SYGNA © {new Date().getFullYear()} · PERSONAL MARKET INTELLIGENCE</span><span><Clock3 size={12}/> {updated ? "Last update " + new Date(updated).toLocaleTimeString() : "Waiting for feed"}</span></footer>
  </main>;
}
