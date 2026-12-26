# SYGNA strategy baseline

## What the current engine does

The first release uses deterministic, inspectable technical rules rather than a machine-learning model.

- Trend: EMA 20 versus EMA 50.
- Momentum filter: RSI(14); avoid BUY when RSI is extremely high and avoid SELL when RSI is extremely low.
- Volatility: ATR(14).
- Entry zone: current closed candle close ± 0.18 ATR.
- Stop: 1.35 ATR beyond the last close in the opposite direction.
- Targets: 1R, 2R and 3R from the defined stop distance.
- Score: heuristic setup score from trend separation and RSI alignment. It is not a statistical probability.

## Known limitations

- Signal evaluation is locked to the closed BTCUSD.s M15 candle. Multi-timeframe confirmation is intentionally excluded from this scope.
- No order-book, funding-rate, session or macro-event filters yet. A provisional 500-point spread ceiling is configured from the observed broker spread; it requires forward-test calibration.
- Only BTCUSD.s M15 is in scope; Gold is excluded.
- Forecast chart line is an illustrative path to the first target, not a fitted forecast distribution.
- No historical signal ledger or verified backtest performance is claimed.

## Required validation before real-money use

1. Obtain a sufficiently long JustMarkets BTCUSD.s M15 history.
2. Simulate signals only after candle close; never use future candles.
3. Include spread, commission, slippage, swap where relevant and realistic fills.
4. Separate training, validation and untouched out-of-sample periods.
5. Run walk-forward tests and a forward paper-trading period.
6. Report trade count, expectancy, profit factor, max drawdown, average R, win/loss distribution and results by market regime.
7. Preserve every signal, including invalidated, expired and losing setups.

## Intended product boundary

SYGNA is a personal decision-support dashboard. It does not connect to trading accounts, hold funds, or place orders.
