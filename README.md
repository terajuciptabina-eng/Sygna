# SYGNA — JustMarkets MT5 Market Intelligence

Personal market analysis for BTC and Gold using **JustMarkets MT5 only**.

Symbols confirmed from the user's MT5 Quotes screen: `BTCUSD.s` and `XAUUSD.s`. Broker server: `JustMarkets-Live6`.

The MT5 Expert Advisor sends closed OHLCV candles to Cloudflare Worker and D1. No Binance feed, synthetic price, or external market data is used. The EA is data-only and does not place orders.

Technical baseline: EMA 20/50, RSI(14), ATR(14), entry zone, stop loss and illustrative 1R/2R/3R targets. The score is a setup heuristic, not win probability or trained AI. Backtest with realistic spread/slippage and forward test before real-money use.

Attach one EA instance to each chart (`BTCUSD.s` and `XAUUSD.s`), select M15/H1/H4/D1, configure Worker endpoint and secret, and allow the Worker hostname in MT5 WebRequest settings. Dashboard timeframe must match EA timeframe.

Deploy Cloudflare Pages and Worker as described in DEPLOYMENT.md. No Vercel.
