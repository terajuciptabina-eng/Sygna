# SYGNA deployment checklist

This repo is code-complete for the initial dashboard and MT5 bridge scaffold. Production activation still requires your Cloudflare account and your broker's MT5 terminal.

## 1. Cloudflare Pages

1. In Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git.
2. Select `terajuciptabina-eng/Sygna`, production branch `main`.
3. Framework preset: Vite. Build command: `npm install && npm run build`. Build output: `dist`.
4. Add a GitHub repository secret `CLOUDFLARE_API_TOKEN` with Pages deployment permission and `CLOUDFLARE_ACCOUNT_ID`.
5. The repo also has a manual deployment workflow: Actions → Deploy SYGNA to Cloudflare Pages → Run workflow. It expects an existing Pages project named `sygna`.

The first Pages project creation is done in the Cloudflare dashboard. Do not add any Vercel configuration.

## 2. Cloudflare D1 + MT5 Worker

1. Create a D1 database named `sygna-market-data` in the same Cloudflare account.
2. Copy its database ID.
3. Add GitHub repository secrets:
   - `CLOUDFLARE_API_TOKEN`
   - `CLOUDFLARE_ACCOUNT_ID`
   - `D1_DATABASE_ID`
   - `MT5_INGEST_TOKEN` (generate a long random value; never commit it)
4. Actions → Deploy SYGNA MT5 Bridge → Run workflow. It injects the D1 ID into the deployment workspace, applies migrations, deploys the Worker and sets the ingest secret.
5. Confirm `https://YOUR-WORKER.workers.dev/health` returns `{"service":"sygna-mt5-bridge","status":"ok"}`.
6. Add GitHub secret `VITE_MARKET_API_BASE` with the Worker origin, e.g. `https://sygna-mt5-bridge.YOUR-SUBDOMAIN.workers.dev`.
7. Re-run Deploy SYGNA to Cloudflare Pages so the public Worker origin is embedded in the frontend build.

## 3. MT5 broker feed

1. Open `mt5/SygnaGoldBridge.mq5` in MetaEditor and compile.
2. Attach the EA to the broker's XAUUSD chart. Set the Worker endpoint and the same `MT5_INGEST_TOKEN`.
3. MT5 → Tools → Options → Expert Advisors: enable WebRequest and allow the Worker host.
4. Keep the terminal running and connected. The EA transmits only closed candles and never sends orders.
5. Confirm the bridge endpoint returns candles: `/api/market/xauusd?interval=15m&limit=300`.

Some Mac MT5 distributions have limitations around Expert Advisors/WebRequest. Confirm that MetaEditor and EA execution are supported by the exact broker installation. If not, run the MT5 terminal on a compatible Windows environment; do not substitute fabricated Gold prices.

## 4. Go-live checks

- BTC chart receives Binance candles and the WebSocket updates.
- Gold only changes from offline to available after actual broker candles arrive.
- Feed staleness is surfaced; stale Gold candles are rejected by the frontend.
- Check Actions CI is green before deploying.
- The current signal engine is a deterministic technical baseline, not a trained AI model. Do not treat the score as win probability or use it for live-money decisions before robust backtesting and forward testing.
