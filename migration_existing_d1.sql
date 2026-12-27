-- Run this ONLY if you already created the original AdMob Giants D1 schema.
-- If this is a brand-new D1 database, run schema.sql instead.
ALTER TABLE users ADD COLUMN name TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN email TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN created_at INTEGER NOT NULL DEFAULT 0;
UPDATE users SET approved=1;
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
