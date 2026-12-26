# BTCUSD.s execution development and validation plan

**Status: NOT LIVE-READY.** The locked market-order path is implemented in the feature branch, but this is not evidence of compilation, broker execution, or test success.

## Locked test contract

| Item | Required value |
|---|---|
| Broker server | JustMarkets-Live6 |
| Symbol | BTCUSD.s only |
| Timeframe | M15 only |
| Account reference | USD 180 (runtime equity/balance must be read from MT5) |
| Volume | Fixed 0.01 lot |
| Directions | BUY and SELL |
| Leverage reported | 1:3000 (must not be assumed to equal the symbol's effective margin requirement) |
| Live-order permission | Compile-time and runtime locks disabled; explicit separate approval required |

## Gate 0 — contract and build verification

- EA initialization now rejects any account server other than JustMarkets-Live6 and any account currency other than USD. Risk sizing reference is fixed at USD 180.
- Compile both the EA and included signal header in MetaEditor on the target MT5 build.
- Record compiler build, compile date, warnings and errors.
- Verify server, account currency, symbol trade mode, digits, point, tick size/value, contract size, volume min/max/step, stops level, freeze level and filling mode from the terminal.
- Verify 0.01 conforms exactly to volume constraints.
- Run `OrderCalcMargin` for BUY and SELL and require success.
- Never infer margin solely from the displayed account leverage.

## Gate 1 — risk and daily equity lock

- Daily baseline must be a persisted start-of-day equity snapshot, keyed by account login, broker-server hash and broker-server date. Current implementation uses account login + server hash + server date; MT5 terminal Global Variables are local to that terminal.
- Daily loss is measured from the baseline equity, not from current balance alone:
  `adjusted_equity = current_equity - today's_external_cash_flow_net`\n  `loss = max(0, day_start_equity - adjusted_equity)`. External balance, credit, bonus and correction movements must not be treated as trading losses.
- Lock new entries when loss reaches the configured daily limit. Also lock if baseline state is missing, stale, corrupt or cannot be persisted. Current feature-branch implementation reconstructs the broker-server day's opening equity from current equity, trading/account P&L, external cash movements and current floating P/L. It persists both the baseline and external cash-flow adjustment under versioned MT5 terminal Global Variables. The daily guard refreshes and persists the day's external cash-flow total before each gate check, then compares cash-flow-adjusted equity, so a deposit/withdrawal during the day alone does not trip the loss threshold. It fails closed if only one of the persisted baseline/cash-flow variables exists. If a position was carried into the broker day and the EA has no exact midnight equity snapshot, reconstruction fails closed rather than guessing.
- A restart, chart reattach or terminal reconnect must not reset the day's loss baseline or clear a triggered daily lock. A new server date must create a fresh baseline.
- Closing/open-position P/L, commission and swap impact on equity must be reflected in the daily loss check.
- A daily lock may block new entries; it must not automatically close an existing position unless a separately reviewed emergency-close policy is implemented.

## Gate 2 — exposure and duplicate-entry control

- Count all open positions for `BTCUSD.s` on the account, not just positions with the EA magic number, unless an explicitly approved netting/hedging policy says otherwise.
- Reject when one or more BTCUSD.s positions already exist.
- Persist the last processed closed signal-bar timestamp before signal evaluation. A later execution candidate must persist its entry-attempt state and broker result before any retry decision; do not retry an ambiguous order request on the same bar.
- Use the closed signal candle timestamp, not the current forming candle.
- Verify restart, terminal reconnect and EA reattach cannot permit a second entry on the same candle.

## Gate 3 — pre-trade validation

Reject unless every check passes:

1. Symbol and timeframe are exactly BTCUSD.s/M15.
2. Current quote is valid, fresh and trade mode is enabled.
3. Spread is within a broker-observed, explicitly configured maximum.
4. SL and TP are on the correct side of entry and normalized to tick size.
5. SL distance respects stops/freeze constraints; do not silently widen the SL.
6. Fixed 0.01 lot conforms to symbol volume min/max/step.
7. `OrderCalcProfit()` succeeds for the exact 0.01 lot and entry-to-SL prices.
8. Absolute estimated loss is within the per-trade USD risk cap.
9. `OrderCalcMargin()` succeeds and required margin does not exceed current free margin. A separate free-margin reserve is still to be defined.
10. Daily equity-loss lock is inactive.
11. No open BTCUSD.s position exists (account-wide).
12. No entry has already been attempted for this closed signal candle.

Any missing value, API failure, invalid price or unknown state is a rejection (fail closed).

## Gate 4 — order lifecycle (implemented behind a compile-time lock; validation pending)

The feature branch now contains a CTrade market-order path, but `SYGNA_LIVE_EXECUTION_RELEASED` is hard-coded false and `InpEnableLiveTrading` defaults false. Both must be deliberately released in a separate reviewed change only after all preceding gates pass. The current path: A successful local CTrade method return is not sufficient proof of broker execution. Reconcile request, retcode, deal/order identifiers, resulting position volume/price, actual SL/TP and actual risk.  - rechecks quote freshness (5 seconds), spread, fixed lot, SL/TP side and stop/freeze distance, exact `OrderCalcProfit` loss cap, `OrderCalcMargin`, trade mode and account-wide BTC exposure immediately before sending.\n - persists a per-account/symbol/closed-bar attempt marker before sending; ambiguous outcomes are never auto-retried.\n - logs CTrade retcode, order/deal, fill volume and price; accepts only a full `TRADE_RETCODE_DONE` fill and verifies the resulting position has the expected broker-side SL and TP.\n - treats partial fills, any other retcode, or failed position/SL/TP verification as a manual-reconciliation alert; it does not automatically close or retry.\n\nCompilation and broker-side tests are still required. Confirm the broker handles market execution with attached SL/TP atomically for this symbol; otherwise this implementation must be revised before release.

## Gate 5 — historical backtest

- Use broker-specific BTCUSD.s M15 history from JustMarkets, not synthetic or exchange-substitute prices.
- Use every available tick or the highest-fidelity tick mode available; record modelling mode and history range.
- Include historical variable spread, commission, swap, execution delay and slippage assumptions.
- Signal evaluation must use only fully closed candles; verify no look-ahead in EMA/RSI/ATR/zones and entry price.
- Test BUY and SELL separately and together.
- Report number of trades, net profit, average R, expectancy, profit factor, win/loss distribution, maximum equity drawdown, daily drawdown, consecutive losses and exposure time.
- Keep chronological in-sample, validation and untouched out-of-sample segments; add walk-forward and regime analysis.
- Preserve raw report and exact EA/input/history version.

## Gate 6 — forward test

- Demo account preferred; if no demo symbol contract matches, do not claim equivalent results.
- Run at least 30 calendar days and 100 valid signal opportunities, whichever takes longer.
- Record all signals, rejected trades, order requests, retcodes, fills, spread, slippage, commissions, swap and equity.
- Reconcile terminal logs with broker history daily.
- Any duplicate entry, unprotected position, daily-limit breach or unexplained discrepancy is an automatic test failure.

## Gate 7 — live authorization

The live switch remains false in source. No live activation is part of this branch. Before any future live deployment, require a separate explicit owner approval after reviewing the compiled binary, source diff, contract report, backtest, forward-test log, and all remaining risks. Do not include credentials or account secrets in repository files.

## Evidence ledger

| Test | Status | Evidence |
|---|---|---|
| Repository/source audit | Completed | Main branch and feature branch reviewed on 2026-12-27 |
| MQL5 compilation | Earlier diagnostic version compiled by owner; latest source pending | Latest EA/bridge source changed after that compile; requires MetaEditor / MT5 environment |
| Broker contract check | Partially observed | JustMarkets-Live6 BTCUSD.s M15; 0.01 lot, margin/profit calculations pass; provisional spread ceiling 500 points needs forward calibration |
| Daily loss lock | Implemented in feature branch; not yet compiled/terminal-tested | Persistent MT5 Global Variable baseline + lock flag, account/server/date-scoped keys, daily rollover; history-based opening-equity reconstruction; fail-closed if reconstruction/persistence fails |
| Single-position guard | Signal preflight implemented; execution-time recheck pending | Counts all account BTCUSD.s positions; blocks eligibility when any exists |
| Duplicate-bar persistence | Implemented in diagnostic signal evaluation | Closed-bar timestamp is persisted to an MT5 terminal Global Variable before signal evaluation; restart test pending |
| SL/TP/margin/spread preflight | Signal preflight and locked execution-time recheck implemented; MetaEditor/broker runtime validation pending | 500-point provisional spread ceiling, OrderCalcMargin, OrderCalcProfit risk cap, tick-normalized SL/TP and stops/freeze distance checks; locked CTrade path repeats critical checks before sending, but remains compile-time/runtime disabled |
| Historical backtest | Not run | Requires broker BTCUSD.s history and MT5 Strategy Tester |
| Forward test | Not run | Requires MT5 terminal session |
| Live activation | Prohibited; compile-time release macro is false and runtime input defaults false | Explicit approval and all gates required |
