# SYGNA deployment and MT5 setup

1. Create Cloudflare Pages project `sygna` connected to `terajuciptabina-eng/Sygna`, build `npm ci && npm run build`, output `dist`.
2. Create D1 database `sygna-market-data`. Configure GitHub secrets `D1_DATABASE_ID`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `MT5_INGEST_TOKEN`.
3. Run Deploy SYGNA MT5 Bridge workflow; verify Worker `/health`.
4. Set GitHub secret `VITE_MARKET_API_BASE` to Worker origin and run Pages deployment.
5. Compile `mt5/SygnaBTCBridge.mq5` in MetaEditor. Attach one instance to `BTCUSD.s` on M15 only. Set same Worker URL and ingest token. Allow Worker host in MT5 Tools → Options → Expert Advisors → WebRequest.
6. Keep MT5 desktop connected. Confirm endpoints:
   - `/api/market/candles?symbol=BTCUSD.s&interval=15m&limit=300`


Dashboard and bridge are locked to BTCUSD.s M15. The bridge transmits closed candles only; it does not execute orders. The Worker rejects all other symbols and timeframes. Signal logic is an unvalidated rule-based baseline. Live Auto Trade is not enabled.
