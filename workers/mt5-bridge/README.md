# SYGNA MT5 Gold Bridge

Receives closed XAUUSD candles from a MetaTrader 5 Expert Advisor and stores them in Cloudflare D1. It does not execute trades.

## Setup

1. Create a Cloudflare D1 database named `sygna-market-data`.
2. Replace `database_id` in `wrangler.toml` with the real database ID.
3. From this folder run `npx wrangler d1 migrations apply sygna-market-data --remote`.
4. Set the secret: `npx wrangler secret put MT5_INGEST_TOKEN` (use a long random token).
5. Deploy: `npx wrangler deploy`.
6. In MT5, compile `mt5/SygnaGoldBridge.mq5` and attach it to the broker's XAUUSD chart.
7. In MT5 Options → Expert Advisors, allow WebRequest for the Worker host.
8. Set the exact Worker endpoint and the same token in EA inputs.

The EA transmits only the last completed candle. The token is a secret: do not commit a real value to GitHub or put it in the browser app.

## Endpoints

- `GET /health`
- `POST /api/mt5/candles` — requires `x-sygna-token`.
- `GET /api/market/xauusd?interval=15m&limit=300`

Supported timeframe identifiers: M15, H1, H4, D1. The frontend translates 15m/1h/4h/1d.
