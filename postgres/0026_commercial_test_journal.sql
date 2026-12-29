-- Finance rehearsal only. No real payment/payment-provider/account identifiers.
CREATE TABLE IF NOT EXISTS commercial_test_journal (
 id TEXT PRIMARY KEY,
 kind TEXT NOT NULL CHECK(kind IN ('settlement_test','reversal_test')),
 reference_id TEXT UNIQUE REFERENCES commercial_test_journal(id),
 gross_cents BIGINT NOT NULL CHECK(gross_cents BETWEEN 100 AND 1000000),
 fee_cents BIGINT NOT NULL CHECK(fee_cents>=0 AND fee_cents<=gross_cents),
 creator_cents BIGINT NOT NULL CHECK(creator_cents>=0),
 platform_cents BIGINT NOT NULL CHECK(platform_cents>=0),
 actor_id TEXT NOT NULL,
 created_at BIGINT NOT NULL,
 CHECK((kind='settlement_test' AND reference_id IS NULL) OR (kind='reversal_test' AND reference_id IS NOT NULL AND reference_id<>id)),
 CHECK(creator_cents+platform_cents=gross_cents-fee_cents),
 CHECK(creator_cents=((gross_cents-fee_cents)*70+50)/100)
);
CREATE INDEX IF NOT EXISTS commercial_test_journal_created ON commercial_test_journal(created_at DESC,id);
