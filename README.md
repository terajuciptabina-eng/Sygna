# SYGNA — BTCUSD.s Auto Trading Research

SYGNA's current MT5 execution-development scope is restricted to **BTCUSD.s on M15** at JustMarkets-Live6. The intended account reference is USD 180, with fixed volume **0.01 lot** and BUY/SELL signal evaluation.

## Current verified implementation boundary

- `mt5/SygnaBTCTrader.mq5` is a **signal/diagnostics-only EA**.
- `mt5/SygnaBTCBridge.mq5` transmits closed BTCUSD.s M15 candles to the Cloudflare bridge; it is data-only and never places orders.
- `mt5/SygnaBTCSignal.mqh` calculates EMA20/EMA50, RSI14, ATR14, demand/supply zones, entry/SL/TP levels and uses `OrderCalcProfit()` for an estimated stop-loss amount.
- The EA currently contains **no order-submission call**. `InpEnableLiveTrading=false` remains the safety default.
- The browser paper desk uses the same USD 180 reference, fixed 0.01 lot and provisional USD 0.45 stop-risk cap; it is virtual only.
- No historical MT5 backtest or forward-test result is claimed by this repository state.

The dashboard, MT5 data bridge and diagnostic EA are all locked to BTCUSD.s M15. Gold and other symbols/timeframes are excluded from this project scope.

## Non-negotiable execution constraints

1. Symbol must equal `BTCUSD.s`; timeframe must equal `PERIOD_M15`.
2. Fixed volume remains `0.01` unless the owner explicitly changes it.
3. At most one open BTCUSD.s position is permitted for the EA/account policy.
4. One entry attempt at most per closed signal candle; an EA restart must not bypass the guard.
5. No entry when the daily equity-loss lock is active.
6. No entry unless spread, stop distance, tick/volume constraints, margin and calculated stop-loss risk all pass.
7. Risk calculations must use broker-side `OrderCalcProfit()` in account currency. A failed calculation means reject.
8. No automatic re-entry after a stop-out or daily lock.
9. Live execution must remain disabled until explicit owner approval after independent compile, backtest, forward test and safety review.

## Current development sequence

See [MT5 BTC execution test plan](mt5/BTC-EXECUTION-TEST-PLAN.md). Keep the diagnostic EA and the execution candidate distinct until all tests pass. Never treat synthetic browser feed or paper-trading UI output as MT5 backtest evidence.
