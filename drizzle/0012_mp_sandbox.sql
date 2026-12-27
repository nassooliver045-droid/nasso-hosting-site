CREATE TABLE mp_sandbox_orders (
 id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, amount_cents BIGINT NOT NULL CHECK(amount_cents BETWEEN 100 AND 1000),
 provider_id TEXT UNIQUE, checkout_url TEXT, provider_status TEXT NOT NULL DEFAULT 'local_pending',
 paid_test_cents BIGINT NOT NULL DEFAULT 0 CHECK(paid_test_cents BETWEEN 0 AND 1000),
 created_at BIGINT NOT NULL, checked_at BIGINT NOT NULL DEFAULT 0
);
CREATE INDEX mp_sandbox_owner ON mp_sandbox_orders(owner_id,created_at);
