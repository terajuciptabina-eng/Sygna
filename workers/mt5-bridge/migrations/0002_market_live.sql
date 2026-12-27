CREATE TABLE IF NOT EXISTS market_live (
  symbol TEXT NOT NULL,
  timeframe TEXT NOT NULL,
  bar_time INTEGER NOT NULL,
  open REAL NOT NULL,
  high REAL NOT NULL,
  low REAL NOT NULL,
  close REAL NOT NULL,
  volume REAL NOT NULL DEFAULT 0,
  bid REAL NOT NULL,
  ask REAL NOT NULL,
  tick_time INTEGER NOT NULL,
  received_at INTEGER NOT NULL,
  PRIMARY KEY (symbol, timeframe)
);
