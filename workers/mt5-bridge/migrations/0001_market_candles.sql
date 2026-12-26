CREATE TABLE IF NOT EXISTS market_candles (
  symbol TEXT NOT NULL,
  timeframe TEXT NOT NULL,
  candle_time INTEGER NOT NULL,
  open REAL NOT NULL,
  high REAL NOT NULL,
  low REAL NOT NULL,
  close REAL NOT NULL,
  volume REAL NOT NULL DEFAULT 0,
  source TEXT NOT NULL DEFAULT 'mt5',
  received_at INTEGER NOT NULL,
  PRIMARY KEY (symbol, timeframe, candle_time)
);
CREATE INDEX IF NOT EXISTS idx_market_candles_symbol_time
  ON market_candles(symbol, timeframe, candle_time DESC);
