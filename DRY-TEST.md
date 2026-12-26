# SYGNA Dry Test Guide

## Safety boundary
This build adds a browser-local paper trading simulator only. It does not call MT5 order functions, submit broker orders, or require a trading password. The demo feed is synthetic and must never be interpreted as a JustMarkets quote or a backtest result.

## 1. UI-only dry test (no Cloudflare setup required)
1. Open the deployed SYGNA dashboard.
2. If the MT5 feed is offline, use **START DEMO FEED · SIMULATED DATA** in the empty chart.
3. Confirm the yellow DEMO DATA warning is visible.
4. Wait for a BUY/SELL setup. The synthetic series is designed to create an illustrative trend setup.
5. In Paper Trading Desk, select 0.25%, 0.50% or 1.00% risk.
6. Press OPEN PAPER BUY/SELL. The current simulated price must be inside the signal entry zone.
7. Observe virtual balance, realized/unrealized P/L and the open position. Demo prices tick every three seconds.
8. Switch between BTC and Gold to test both symbol views. Paper positions and history persist in this browser.
9. Close a position manually or let the simulated price reach SL/TP1. Reset requires a separate confirmation.

## 2. JustMarkets MT5 feed dry test
Prerequisites: Cloudflare Worker deployed, D1 database created and migrated, MT5_INGEST_TOKEN set as a Worker secret, VITE_MARKET_API_BASE set for the Pages build.

1. In MT5 desktop, open BTCUSD.s and XAUUSD.s charts.
2. Compile mt5/SygnaGoldBridge.mq5 in MetaEditor.
3. Attach one EA instance to each chart; set timeframe M15 and the same Worker endpoint/token.
4. Add the Worker hostname to MT5 Tools > Options > Expert Advisors > Allow WebRequest.
5. Keep the JustMarkets terminal connected. Check Experts/Journal for HTTP 202 and SYGNA accepted messages from both charts.
6. Verify /health returns status: ok and the BTCUSD.s and XAUUSD.s candle endpoints return candles with stale:false.
7. Open SYGNA and confirm the header says LIVE MT5 (not DEMO DATA), candle chart populates, and signals are calculated only after enough candles exist.
8. Open paper positions only. Never enable live trading as part of this dry test.

## 3. Important simulator limitations
- Virtual balance starts at USD 10,000 and is stored in browser localStorage on this device/browser.
- Position quantity is a simplified simulated unit calculation based on USD risk divided by entry-to-stop price distance. It is not a broker lot-size or contract-value calculation.
- Estimated P/L excludes spread, commission, swap, slippage and execution latency.
- TP1 is the simulated take-profit; partial exits and multi-target management are not implemented.
- No historical backtest or statistically validated strategy is included.
- Clearing browser storage can erase local paper trade history. Export/backup is not implemented yet.

## 4. Not included / not authorized by this dry test
- No live order execution, account login, MT5 password, broker API credential or real-money risk.
- No Auto Trade switch. Any future live execution requires a separate design review, explicit confirmation and additional safeguards.