-- AdMob Giants: allow guest checkout without creating a users row.
-- Run this once in the existing Cloudflare D1 database before deploying this version.
-- Existing orders are copied and preserved. Do NOT drop or recreate the D1 database.

DROP TABLE IF EXISTS orders_guest_new;
CREATE TABLE orders_guest_new (
  tx_ref TEXT PRIMARY KEY,
  phone TEXT NOT NULL,
  package TEXT NOT NULL CHECK(package IN ('master','launch')),
  amount INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'UGX',
  status TEXT NOT NULL DEFAULT 'pending',
  provider_id TEXT,
  created_at INTEGER NOT NULL,
  paid_at INTEGER
);

INSERT INTO orders_guest_new (tx_ref, phone, package, amount, currency, status, provider_id, created_at, paid_at)
SELECT tx_ref, phone, package, amount, currency, status, provider_id, created_at, paid_at
FROM orders;

DROP TABLE orders;
ALTER TABLE orders_guest_new RENAME TO orders;
CREATE INDEX IF NOT EXISTS orders_phone_idx ON orders(phone);
