# SYGNA — BTCUSD.s Auto Trading

SYGNA's MT5 scope is restricted to **BTCUSD.s on M15** at **JustMarkets-Live6**. The intended account reference is USD 180, fixed volume is **0.01 lot**, per-trade stop-risk ceiling is **USD 0.45**, daily equity-loss ceiling is **1.0%**, and maximum spread is **500 points**.

## Current implementation boundary

- `mt5/SygnaBTCTrader.mq5` is the MT5 EA entrypoint and account/scope/daily-risk controller.
- `mt5/SygnaBTCSignal.mqh` calculates EMA20/EMA50, RSI14, ATR14, demand/supply zones, entry/SL/TP levels and contains the BUY/SELL market-order execution path.
- The execution path uses CTrade and submits SL/TP with the market request. It rechecks risk, margin, spread, quote age, broker trade mode, stops/freeze and account-wide BTC exposure; it also checks the broker retcode and resulting position protection.
- Execution is still blocked by two independent source/runtime gates: `SYGNA_LIVE_EXECUTION_RELEASED=false` and `InpEnableLiveTrading=false`.
- `mt5/SygnaBTCBridge.mq5` is data-only and never places orders.
- GitHub CI validates the web application and static MQL source invariants. It is **not** an MQL5 compiler, broker execution test, or proof of profitability.

## Fixed execution constraints

1. Symbol must equal `BTCUSD.s`; timeframe must equal `PERIOD_M15`.
2. Broker server must equal `JustMarkets-Live6`; account currency must be USD.
3. Fixed volume remains `0.01`.
4. Per-trade stop-loss cash risk must not exceed USD 0.45 using broker-side `OrderCalcProfit()`.
5. Daily equity-loss lock is 1.0% of reconstructed broker-day start equity.
6. Spread must not exceed 500 points.
7. At most one BTCUSD.s position is permitted account-wide.
8. No new entry after an attempt has been recorded for that closed signal candle.
9. Any unavailable calculation or unknown execution result fails closed; ambiguous outcomes are never auto-retried.
10. No claim of profitable performance is made. Historical and demo forward tests have not been run at the owner's direction.

## Live readiness

The order path is implemented but not yet released. Remaining blockers include exact-symbol broker verification of market fill plus attached SL/TP, terminal validation of daily-lock persistence and duplicate protection, handling of abnormal/ambiguous execution outcomes, and an explicit free-margin reserve policy. See [the operational safety checklist](mt5/SAFETY-CHECKLIST.md) and [the execution test plan](mt5/BTC-EXECUTION-TEST-PLAN.md).

**Do not enable either live gate until the execution-safety blockers are closed.** Owner authorization is already recorded for BTCUSD.s M15; the remaining hold is technical, not a request for repeated authorization.
