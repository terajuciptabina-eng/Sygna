# SYGNA BTCUSD.s MT5 contract verification

This step is required before any live-order implementation. The EA is intentionally diagnostic-only: it sends no orders and does not require a trading password.

## Fixed scope
- Broker server: JustMarkets-Live6
- Account type: Pro (as shown in the account screenshot)
- Instrument: BTCUSD.s only
- Timeframe: M15
- Intended volume: 0.01 lot
- Latest terminal balance observed: USD 180 (EA diagnostics now use current account balance unless an override is entered)
- Proposed risk defaults in the diagnostic EA: 0.25% per trade and 1% daily loss. These are provisional, not user-approved settings.

## Install and collect exact broker properties
1. Open MetaTrader 5 desktop and sign in to the JustMarkets-Live6 account.
2. Open MetaEditor, open `mt5/SygnaBTCTrader.mq5`, confirm `mt5/SygnaBTCSignal.mqh` is present in the same folder, and compile it.
3. In MT5, open a BTCUSD.s M15 chart and attach **SYGNA BTC Trader (diagnostics only)**.
4. Keep `InpEnableLiveTrading=false`. The current source calculates closed-candle signals only and contains no order-submission code regardless of this setting.
5. Open the Experts tab. Find the lines beginning `SYGNA SPEC`, `SYGNA SYMBOL`, `SYGNA VOLUME`, `SYGNA MARGIN`, and `SYGNA LOSS TEST`.
6. Copy those lines as text. They report the exact server, account leverage, BTCUSD.s contract size, tick size/value, min/max/step volume, stop/freeze levels, and MT5-calculated margin and adverse-move P/L for 0.01 lot.

## Pass conditions before execution code
- The connected server must be JustMarkets-Live6 and account currency USD.
- The selected instrument must be exactly BTCUSD.s and trade mode must allow trading.
- 0.01 must be accepted by the symbol's min/max/step constraints.
- Both OrderCalcMargin and OrderCalcProfit must return success.
- Stop distance, spread, tick value, and margin must support a defined maximum-loss rule on the planned USD150 balance.
- A separate forward test on demo or minimum-risk environment must complete before any real-money enablement.

A 1:3000 account setting is not proof that BTCUSD.s is margined at 1:3000. Public JustMarkets BTCUSD information lists a 0.2% margin requirement and a 1:500 maximum leverage for BTCUSD, but the exact `.s` symbol on this Live6 account must be verified in MT5. Public symbol pages are not a substitute for terminal-side calculations.

## Current limitation
The current repository build adds a closed-candle BTC M15 signal engine (EMA20/50, RSI14, ATR14, swing zones, entry, SL and TP1-TP3). The data bridge and dashboard are also restricted to BTCUSD.s M15. A provisional 500-point spread ceiling is based on the observed 500-point quote and must be validated against forward data. It is still signal-only: no live orders can be placed by this build. The signal score is a heuristic, not a measured win probability. Do not switch to a live execution EA until the exact MT5 output has been reviewed and the signal/exit logic has been tested.
