-- Isolated training scenarios. Never a financial ledger, real transaction or payable.
CREATE TABLE finance_lab_scenarios (
 id TEXT PRIMARY KEY, user_id TEXT NOT NULL, request_key TEXT NOT NULL,
 method TEXT NOT NULL CHECK(method IN ('pix_test','card_test')),
 input_cents BIGINT NOT NULL CHECK(input_cents BETWEEN 100 AND 1000000),
 payment_result TEXT NOT NULL CHECK(payment_result IN ('simulated_success','simulated_decline')),
 creator_cents BIGINT NOT NULL CHECK(creator_cents>=0),
 platform_cents BIGINT NOT NULL CHECK(platform_cents>=0),
 withdrawal_status TEXT NOT NULL DEFAULT 'not_requested' CHECK(withdrawal_status IN ('not_requested','requested_test','completed_test','refused_test')),
 created_at BIGINT NOT NULL, requested_at BIGINT, reviewed_at BIGINT, review_note TEXT NOT NULL DEFAULT '', reviewed_by TEXT,
 UNIQUE(user_id,request_key),
 CHECK((payment_result='simulated_success' AND creator_cents+platform_cents=input_cents) OR (payment_result='simulated_decline' AND creator_cents=0 AND platform_cents=0 AND withdrawal_status='not_requested'))
);
CREATE INDEX finance_lab_owner ON finance_lab_scenarios(user_id,created_at);
CREATE INDEX finance_lab_review ON finance_lab_scenarios(withdrawal_status,created_at);
