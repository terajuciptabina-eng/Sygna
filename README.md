# SYGNA — AI-assisted Market Intelligence

Personal-use market analysis for **BTC/USDT** and **XAU/USD**. Signals only; no order execution.

## Current foundation

- React + TypeScript + Vite dashboard.
- Public Binance REST candles and WebSocket updates for BTC/USDT.
- Technical baseline: EMA 20/50, RSI(14), ATR(14).
- Entry zone, structural volatility stop and 1R/2R/3R illustrative targets.
- Candlestick chart with a clearly labelled illustrative scenario path.
- Gold feed intentionally stays unavailable until a real MT5 broker bridge is configured.
- No paid market-data API, no Vercel.

## Important model limitation

The current signal engine is a transparent **rule-based technical baseline**, not a trained predictive AI model. The score is a setup-quality heuristic, not a probability of winning. The projected chart path is illustrative and must not be interpreted as a guaranteed forecast. Do not use signals with real funds until the strategy has been tested with realistic spread, slippage, fees, out-of-sample data and forward testing.

## Local development

Requirements: Node.js 20+ and npm.

```bash
npm install
npm run dev
npm run typecheck
npm run test
npm run build
```

## Data sources

### Bitcoin
Uses Binance public endpoints:
- REST: `https://api.binance.com/api/v3/klines`
- WebSocket: `wss://stream.binance.com:9443/ws/btcusdt@kline_15m`

Binance availability, geographic restrictions, rate limits and service terms apply.

### Gold
Gold requires the user's MT5 broker's XAUUSD feed. No synthetic or third-party substitute is presented as live data. The bridge is not yet configured in this foundation.

## Deployment

Recommended: Cloudflare Pages connected to this GitHub repository. Build command: `npm ci && npm run build`; output directory: `dist`. This does not require Vercel.

If using GitHub Actions, configure Cloudflare credentials as repository secrets only after choosing the Cloudflare account/project. Never commit API tokens.

## Security and privacy

- Do not put broker credentials, MT5 bridge tokens or private keys in frontend `VITE_*` variables.
- Do not expose a write-enabled MT5 bridge without authentication and rate limiting.
- The current dashboard does not place trades or request exchange credentials.
