# BTCUSD.s execution readiness plan

**Status: EXECUTION PATH IMPLEMENTED; LIVE RELEASE BLOCKED BY TARGET-TERMINAL/BROKER SAFETY VALIDATION.**

## Locked contract

| Item | Required value |
|---|---|
| Broker server | JustMarkets-Live6 |
| Symbol | BTCUSD.s only |
| Timeframe | M15 only |
| Account currency | USD |
| Reference balance | USD 180 |
| Volume | Fixed 0.01 lot |
| Per-trade stop-risk ceiling | USD 0.45 |
| Daily equity-loss ceiling | 1.0% of reconstructed server-day start equity |
| Maximum spread | 500 points |
| Directions | BUY and SELL |
| Live gates | Compile-time false; runtime input false |

## Implemented in source

- Closed-candle M15 signal evaluation.
- BUY/SELL market order path using CTrade with SL and TP included in the same request.
- Quote freshness, spread, fixed volume, SL/TP side, stops/freeze, OrderCalcProfit stop-risk, OrderCalcMargin, trade mode and account-wide BTC position checks repeated at the execution boundary.
- Per-candle attempt marker persisted before sending; no automatic retry after ambiguous results.
- Full-fill retcode/volume requirement and post-fill position SL/TP verification.
- Broker filling-policy selection is checked; order request is rejected if the symbol filling policy cannot be selected.
- If a full fill is confirmed but the matching position lacks the expected SL/TP, the EA attempts an immediate emergency close and verifies whether the position remains open; failed/ambiguous close requires immediate broker-terminal intervention.
- Persistent daily equity-loss baseline, cash-flow adjustment and daily lock; unavailable/incomplete state fails closed.

## Remaining technical release gates

1. Verify the exact BTCUSD.s filling mode and broker acceptance of market requests carrying SL/TP atomically; source now rejects if filling-policy selection fails.
2. Verify target-terminal compile/build corresponds to the exact source SHA intended for release. Owner reports MetaEditor compile has been completed; raw report is not retained in the repository.
3. Verify daily baseline persistence, restart/reconnect, rollover and lock persistence in the target terminal.
4. Verify duplicate-attempt behavior across restart and concurrent EA instances/manual BTC trades.
5. Exercise partial fill, requote, market closed, price changed, no money, invalid stops, timeout and disconnect. Ambiguous results must remain blocked from retry and reconciled against broker history.
6. Exercise the emergency close path if a filled position lacks expected protective SL/TP; confirm close retcode and absence of the position. A failed close requires immediate broker-terminal intervention.
7. Define and enforce a separate free-margin reserve; current code only checks that required margin does not exceed free margin.

## Performance uncertainty

The owner has directed that historical backtesting and demo forward testing be skipped. No performance claim is made. EMA20/50, RSI14, ATR14 and swing-zone logic is heuristic and has no measured win probability, expectancy or drawdown record. This uncertainty must remain visible; it is not evidence of execution safety.

## Live release rule

The compile-time and runtime locks remain OFF until the technical release gates above are resolved. Owner authorization for BTCUSD.s M15 has already been given and does not need to be requested again. No live order is sent by this repository workflow.
