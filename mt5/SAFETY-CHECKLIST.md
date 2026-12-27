# SYGNA BTCUSD.s operational safety checklist

Status date: 2026-12-27

## Scope lock
- [x] Instrument restricted to BTCUSD.s.
- [x] Timeframe restricted to M15.
- [x] Broker server restricted to JustMarkets-Live6.
- [x] Account currency restricted to USD.
- [x] Fixed volume restricted to 0.01 lot.
- [x] Per-trade risk reference is the persisted broker-day opening account balance, reconstructed from balance, realized deal P/L, fees and external cash flows.
- [x] Reference balance is snapshotted once per broker day and does not move with intraday balance changes; it is migrated safely from the previous fixed-reference build.
- [x] Per-trade risk ceiling limited to 0.25% of the broker-day opening balance.
- [x] Daily equity-loss ceiling limited to 1.0% of reconstructed broker-day start equity.
- [x] Maximum spread limited to 500 points.
- [x] Owner has explicitly authorized live trading for this scope; this does not waive technical safety gates.

## Source implementation
- [x] BUY/SELL signal evaluation uses closed M15 candles.
- [x] Signal preflight checks quote, spread, fixed volume, broker trade mode, account-wide BTC exposure, stops/freeze, OrderCalcProfit risk and OrderCalcMargin.
- [x] Execution path rechecks quote age, spread, volume, SL/TP direction, stops/freeze, exact stop-loss cash risk, margin, trade mode and account-wide BTC exposure immediately before order request.
- [x] Execution path submits market order with SL and TP attached in the same CTrade request.
- [x] Execution path persists a per-candle attempt marker before request and does not auto-retry ambiguous results.
- [x] Execution path requires full-fill retcode/volume and verifies resulting position plus broker-side SL/TP.
- [x] Execution path rejects if broker symbol filling-policy selection fails.
- [x] If a confirmed fill lacks expected SL/TP, execution path attempts emergency close and verifies whether the position remains open; failed/ambiguous close is escalated for immediate terminal intervention.
- [x] Daily equity baseline, dynamic broker-day opening-balance reference, external cash-flow adjustment and daily lock are persisted in terminal Global Variables; incomplete state fails closed.
- [x] Existing BTCUSD.s position blocks another entry account-wide.
- [ ] Add and validate a separate free-margin reserve threshold; current code only requires calculated margin not to exceed free margin.
- [ ] Review and test concurrent EA-instance/manual-order race around exposure and attempt-marker checks.
- [ ] Validate selected order filling mode and attached SL/TP behavior on the exact JustMarkets-Live6 BTCUSD.s contract.
- [ ] Exercise the emergency close path for a filled position without protection, including close rejection/disconnect outcomes.
- [ ] Exercise partial fill, requote, market closed, price changed, no money, invalid stops, timeout and disconnect outcomes; ambiguous outcomes remain manual-reconciliation alerts.
- [ ] Define and verify emergency handling if a filled position is found without its protective SL/TP.

## Evidence and release boundary
- [x] GitHub Actions CI passed on commit c34ca2cfe13a21c9f2fcf0c773fd733103f86170. This is TypeScript/static validation, not an MQL5 compiler or broker execution test.
- [x] Owner reports MetaEditor compile has been completed; no raw compiler report is stored in this repository.
- [x] Owner supplied JustMarkets-Live6 BTCUSD.s contract and OrderCalcProfit/OrderCalcMargin diagnostics in the conversation.
- [x] Owner has given explicit live-trading authorization for BTCUSD.s M15 only.
- [ ] Latest execution-path compile/build evidence must be associated with the exact source SHA before release.
- [ ] Broker-side order lifecycle and attached protective SL/TP must be verified on this exact symbol before live switch.
- [ ] Daily-loss persistence/restart/rollover and duplicate-attempt behavior must be verified in the target MT5 terminal.
- [ ] Independent source/security review remains outstanding.

## Performance validation (separate from execution safety)
- Historical backtest and demo forward-test have not been run. The owner has asked to proceed without those stages. Therefore no profitability, expectancy, drawdown or win-rate claim is made; this is a known strategy-performance uncertainty, not a completed validation.

## Mandatory rejection conditions
Reject every new entry if any of the following applies:
- wrong server, symbol, timeframe or account currency;
- volume differs from exactly 0.01 or violates broker volume constraints;
- invalid or stale quote, unavailable calculation or unknown state;
- spread above 500 points;
- invalid SL/TP, tick size or stops/freeze constraints;
- calculated stop-loss risk exceeds 0.25% of the persisted broker-day opening balance;
- margin calculation fails or required margin exceeds free margin;
- daily loss lock is active or daily baseline unavailable;
- any BTCUSD.s position already exists;
- signal candle has already been attempted;
- broker result is partial, ambiguous or not fully confirmed.

**Release rule:** compile-time and runtime live locks stay closed until the remaining execution-safety checks above are resolved. Do not treat CI success, owner authorization, or an EA compile alone as proof of broker-safe execution.
