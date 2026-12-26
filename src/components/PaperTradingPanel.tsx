import { useEffect, useMemo, useState } from "react";
import { Play, Square, RotateCcw, ShieldCheck, Wallet } from "lucide-react";
import type { Market, Signal } from "../types";

type PaperTrade = {
  id: string; market: Market; side: "BUY" | "SELL"; entry: number;
  stopLoss: number; takeProfit: number; quantity: number; riskUsd: number;
  openedAt: number; closedAt?: number; exit?: number; pnl?: number;
  status: "OPEN" | "CLOSED"; closeReason?: "MANUAL" | "STOP_LOSS" | "TAKE_PROFIT";
};
type PaperState = { balance: number; trades: PaperTrade[] };
const STORAGE_KEY = "sygna.paper.v1";
const START_BALANCE = 10000;

function loadState(): PaperState {
  if (typeof window === "undefined") return { balance: START_BALANCE, trades: [] };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { balance: START_BALANCE, trades: [] };
    const parsed = JSON.parse(raw) as PaperState;
    if (!Number.isFinite(parsed.balance) || !Array.isArray(parsed.trades)) return { balance: START_BALANCE, trades: [] };
    return parsed;
  } catch { return { balance: START_BALANCE, trades: [] }; }
}

type Props = { market: Market; price?: number; signal: Signal | null; feedLive: boolean };
export default function PaperTradingPanel({ market, price, signal, feedLive }: Props) {
  const [state, setState] = useState<PaperState>(loadState);
  const [riskPct, setRiskPct] = useState(1);
  const [notice, setNotice] = useState("Paper account only. No broker orders are sent.");
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }, [state]);

  useEffect(() => {
    if (!price || !Number.isFinite(price)) return;
    setState(current => {
      let changed = false;
      const trades = current.trades.map(t => {
        if (t.status !== "OPEN") return t;
        const hitStop = t.side === "BUY" ? price <= t.stopLoss : price >= t.stopLoss;
        const hitTarget = t.side === "BUY" ? price >= t.takeProfit : price <= t.takeProfit;
        if (!hitStop && !hitTarget) return t;
        const pnl = (price - t.entry) * t.quantity * (t.side === "BUY" ? 1 : -1);
        changed = true;
        return { ...t, status: "CLOSED" as const, exit: price, pnl, closedAt: Date.now(), closeReason: hitStop ? "STOP_LOSS" as const : "TAKE_PROFIT" as const };
      });
      if (!changed) return current;
      const realised = trades.filter(t => t.status === "CLOSED").reduce((sum, t) => sum + (t.pnl || 0), 0);
      const oldRealised = current.trades.filter(t => t.status === "CLOSED").reduce((sum, t) => sum + (t.pnl || 0), 0);
      return { ...current, balance: current.balance + realised - oldRealised, trades };
    });
  }, [price]);

  const openTrades = state.trades.filter(t => t.status === "OPEN");
  const closedTrades = state.trades.filter(t => t.status === "CLOSED");
  const realisedPnl = closedTrades.reduce((sum, t) => sum + (t.pnl || 0), 0);
  const unrealisedPnl = openTrades.reduce((sum, t) => sum + (price && t.market === market ? (price - t.entry) * t.quantity * (t.side === "BUY" ? 1 : -1) : 0), 0);
  const winRate = closedTrades.length ? closedTrades.filter(t => (t.pnl || 0) > 0).length / closedTrades.length * 100 : 0;
  const canOpen = Boolean(feedLive && price && signal && signal.direction !== "WAIT" && signal.stopLoss > 0 && signal.targets[0] > 0);
  const activeMarketTrades = useMemo(() => openTrades.filter(t => t.market === market).length, [openTrades, market]);

  function openPaperTrade() {
    if (!canOpen || !price || !signal || signal.direction === "WAIT") {
      setNotice("Trade blocked: require a live MT5 feed and a valid BUY/SELL setup.");
      return;
    }
    if (activeMarketTrades >= 1) { setNotice("One open paper position per market is allowed."); return; }
    if (price < signal.entryLow || price > signal.entryHigh) { setNotice("Entry blocked: current price is outside the signal entry zone."); return; }
    const riskUsd = state.balance * riskPct / 100;
    const stopDistance = Math.abs(price - signal.stopLoss);
    if (!Number.isFinite(stopDistance) || stopDistance <= 0 || riskUsd <= 0) { setNotice("Trade blocked: invalid risk or stop distance."); return; }
    const quantity = riskUsd / stopDistance;
    const trade: PaperTrade = {
      id: `P-${Date.now()}`, market, side: signal.direction, entry: price,
      stopLoss: signal.stopLoss, takeProfit: signal.targets[0], quantity, riskUsd,
      openedAt: Date.now(), status: "OPEN"
    };
    setState(current => ({ ...current, trades: [trade, ...current.trades] }));
    setNotice(`Paper ${signal.direction} opened for ${market}. Simulated only.`);
  }

  function closeTrade(trade: PaperTrade) {
    if (!price || trade.market !== market) { setNotice("Select the trade's market and wait for its price feed before closing."); return; }
    const pnl = (price - trade.entry) * trade.quantity * (trade.side === "BUY" ? 1 : -1);
    setState(current => ({
      ...current, balance: current.balance + pnl,
      trades: current.trades.map(t => t.id === trade.id && t.status === "OPEN" ? { ...t, status: "CLOSED", exit: price, pnl, closedAt: Date.now(), closeReason: "MANUAL" } : t)
    }));
    setNotice("Paper position closed at the current displayed MT5 price.");
  }

  function resetAccount() {
    setState({ balance: START_BALANCE, trades: [] });
    setConfirmReset(false);
    setNotice("Paper account reset to $10,000. No real account was affected.");
  }

  return <section className="panel paper-panel">
    <div className="panel-heading"><div><div className="panel-kicker">SIMULATION / NO REAL ORDERS</div><h2>Paper trading desk</h2></div><span className="paper-mode"><ShieldCheck size={14}/> DRY TEST</span></div>
    <div className="paper-metrics">
      <div><span>VIRTUAL BALANCE</span><b>${state.balance.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</b></div>
      <div><span>REALIZED P/L</span><b className={realisedPnl >= 0 ? "positive" : "negative"}>{realisedPnl >= 0 ? "+" : ""}${realisedPnl.toFixed(2)}</b></div>
      <div><span>UNREALIZED P/L · {market}</span><b className={unrealisedPnl >= 0 ? "positive" : "negative"}>{unrealisedPnl >= 0 ? "+" : ""}${unrealisedPnl.toFixed(2)}</b></div>
      <div><span>WIN RATE</span><b>{winRate.toFixed(1)}%</b></div>
    </div>
    <div className="paper-controls">
      <label>RISK PER TRADE <select value={riskPct} onChange={e => setRiskPct(Number(e.target.value))}><option value={0.25}>0.25%</option><option value={0.5}>0.50%</option><option value={1}>1.00%</option></select></label>
      <button className="paper-open" onClick={openPaperTrade} disabled={!canOpen || activeMarketTrades >= 1}><Play size={14}/> OPEN PAPER {signal?.direction === "SELL" ? "SELL" : "BUY"}</button>
      <button className="paper-reset" onClick={() => setConfirmReset(true)}><RotateCcw size={14}/> RESET</button>
    </div>
    <p className="paper-notice"><ShieldCheck size={14}/>{notice}</p>
    {confirmReset && <div className="paper-confirm"><span>Reset virtual balance and erase all paper trade history?</span><button onClick={resetAccount}>Confirm reset</button><button onClick={() => setConfirmReset(false)}>Cancel</button></div>}
    <div className="paper-table-wrap"><table className="paper-table"><thead><tr><th>MARKET / SIDE</th><th>ENTRY</th><th>STOP / TP1</th><th>QTY (SIM)</th><th>STATUS / P&L</th><th/></tr></thead><tbody>
      {state.trades.slice(0, 12).map(t => <tr key={t.id}><td><b>{t.market}</b><small className={t.side === "BUY" ? "positive" : "negative"}>{t.side}</small></td><td>{t.entry.toFixed(t.market === "BTCUSD" ? 2 : 3)}</td><td>{t.stopLoss.toFixed(t.market === "BTCUSD" ? 2 : 3)} / {t.takeProfit.toFixed(t.market === "BTCUSD" ? 2 : 3)}</td><td>{t.quantity.toFixed(5)}</td><td><b className={t.status === "OPEN" ? "neutral" : (t.pnl || 0) >= 0 ? "positive" : "negative"}>{t.status === "OPEN" ? "OPEN" : `${(t.pnl || 0) >= 0 ? "+" : ""}$${(t.pnl || 0).toFixed(2)}`}</b><small>{t.status === "OPEN" ? "Waiting for price" : t.closeReason?.replace("_", " ")}</small></td><td>{t.status === "OPEN" && t.market === market ? <button className="paper-close" onClick={() => closeTrade(t)}><Square size={12}/> CLOSE</button> : "—"}</td></tr>)}
      {!state.trades.length && <tr><td colSpan={6} className="paper-empty">No paper trades yet. Wait for a valid MT5 signal to enable the open button.</td></tr>}
    </tbody></table></div>
    <div className="paper-foot"><Wallet size={13}/> Virtual starting balance: $10,000 · Position sizing based on 1R stop distance · One open position per market · Local browser storage</div>
  </section>;
}
