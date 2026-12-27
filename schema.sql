-- AdMob Giants database schema (Cloudflare D1 / SQLite)
CREATE TABLE IF NOT EXISTS users (
  phone TEXT PRIMARY KEY,
  name TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  salt TEXT NOT NULL,
  pass TEXT NOT NULL,
  approved INTEGER NOT NULL DEFAULT 1,
  master INTEGER NOT NULL DEFAULT 0,
  launch INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  phone TEXT NOT NULL,
  expires INTEGER NOT NULL,
  FOREIGN KEY(phone) REFERENCES users(phone) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS sessions_phone_idx ON sessions(phone);
CREATE TABLE IF NOT EXISTS orders (
  tx_ref TEXT PRIMARY KEY,
  phone TEXT NOT NULL,
  package TEXT NOT NULL CHECK(package IN ('master','launch')),
  amount INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'UGX',
  status TEXT NOT NULL DEFAULT 'pending',
  provider_id TEXT,
  created_at INTEGER NOT NULL,
  paid_at INTEGER,
  FOREIGN KEY(phone) REFERENCES users(phone)
);
CREATE INDEX IF NOT EXISTS orders_phone_idx ON orders(phone);

CREATE TABLE IF NOT EXISTS payment_events (
  transaction_id TEXT NOT NULL,
  event TEXT NOT NULL,
  order_id TEXT NOT NULL,
  received_at INTEGER NOT NULL,
  PRIMARY KEY(transaction_id, event)
);
CREATE INDEX IF NOT EXISTS payment_events_order_idx ON payment_events(order_id);
