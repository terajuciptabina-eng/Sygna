# SYGNA BTCUSD.s operational safety checklist

Status date: 2026-12-27

## Scope lock
- [x] Runtime rejects any server other than JustMarkets-Live6.
- [x] Runtime rejects non-USD account currency.
- [x] Risk reference is fixed at USD 180 (risk calculations remain broker-currency based).
- [x] Symbol fixed to BTCUSD.s in the BTC execution EA.
- [x] Timeframe fixed to M15.
- [x] Volume fixed to 0.01; different input is rejected at initialization.
- [x] Both BUY and SELL signals remain supported by the existing signal module.
- [x] Live trading input default is false.
- [x] The EA entrypoint contains no direct order-submission call; the included signal module contains a CTrade path protected by compile-time and runtime locks.
- [ ] Remove/retire older multi-symbol bridge only after dashboard feed migration is separately verified; it is not used as the execution EA.

## Safety implementation status
- [x] Broker-side OrderCalcProfit diagnostics for BUY and SELL.
- [x] Broker-side OrderCalcMargin diagnostics for BUY and SELL.
- [x] Volume min/max/step validation diagnostics.
- [x] Broker spread measured in points.
- [x] Configured provisional 500-point maximum spread threshold from observed M15 BTCUSD.s quote; [ ] forward-test calibration remains pending.
- [x] Signal preflight calculates exact 0.01-lot stop-loss estimate with OrderCalcProfit and blocks above the provisional 0.25% / USD 0.45 cap; execution-time recheck remains future work.
- [x] Persistent daily start-of-day equity baseline, broker-server-day rollover and persisted equity-loss lock (feature branch; terminal testing pending).\n- [x] Fail closed if persisted baseline/cash-flow state is incomplete or a position carried into the broker day prevents exact opening-equity reconstruction.
- [x] Daily baseline and triggered lock persisted in MT5 terminal Global Variables, keyed by account + broker-server hash + server date; restart/reconnect/day-rollover test still pending.
- [x] Signal preflight counts all account BTCUSD.s positions and blocks eligibility when any position is open; execution-time recheck remains mandatory.
- [x] Closed signal-bar timestamp persisted before signal evaluation; order-attempt idempotency remains a separate future execution gate.
- [x] Signal preflight normalizes SL/TP1-TP3 to tick size and checks SL and TP1 against broker stops/freeze levels.\n- [x] Locked CTrade market-order path rechecks quote age, spread, volume, SL/TP, stops/freeze, exact stop-loss cash risk, margin, trade mode and account-wide BTC exposure before a request.\n- [x] Per-candle execution-attempt marker is persisted before any order request; ambiguous results are never auto-retried.\n- [x] Execution path requires both a compile-time release macro and runtime input; compile-time macro remains false and runtime input remains false.
- [ ] Define and enforce a separate free-margin reserve threshold.
- [ ] MetaEditor compile and broker validation of the new CTrade order path.\n- [x] Source implements full-fill retcode checks and broker-side position/SL/TP verification; [ ] MetaEditor and broker runtime validation remain pending.\n- [ ] Exercise partial fill, requote, market closed, price changed, no money, invalid stops, timeout and disconnect paths. Current implementation fails closed and requires manual reconciliation for ambiguous/partial outcomes.

## Test evidence
- [x] GitHub source reviewed.
- [x] Changes isolated on feature branch.
- [x] Changed EA source read back from GitHub and inspected for order API calls.
- [ ] MetaEditor compile evidence for the latest diagnostic EA and BTC bridge (latest code changed after prior user compile).
- [ ] JustMarkets-Live6 broker contract output.
- [ ] Historical BTCUSD.s M15 Strategy Tester report.
- [ ] Demo forward-test journal and broker history reconciliation.
- [ ] Independent security review.
- [ ] Explicit owner live authorization after review of all evidence.

## Mandatory rejection conditions
Reject all new entries on any of the following:
- wrong server/symbol/timeframe/account currency;
- volume not exactly 0.01 or not aligned to broker volume step;
- invalid/stale quote or unavailable calculation;
- spread above approved ceiling;
- invalid SL/TP, tick size or stops/freeze constraints;
- risk or margin over approved bound;
- daily loss lock active or daily baseline unavailable;
- any BTCUSD.s position already open;
- signal candle already attempted;
- unknown state after an order request.

Never infer trade acceptance from a successful function return alone. Verify the server retcode and resulting position/deal details.
