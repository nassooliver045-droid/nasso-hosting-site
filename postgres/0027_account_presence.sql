CREATE TABLE IF NOT EXISTS beta_account_access (
 user_id TEXT PRIMARY KEY, first_seen BIGINT NOT NULL CHECK(first_seen>=0),
 last_seen BIGINT CHECK(last_seen IS NULL OR last_seen>=first_seen)
);
CREATE INDEX IF NOT EXISTS beta_account_access_last_seen ON beta_account_access(last_seen);
-- Profile creation and previous feed access are authenticated historical evidence.
-- Do not infer a historical last-seen timestamp from a calendar date.
INSERT INTO beta_account_access(user_id,first_seen)
SELECT user_id,MIN(first_seen) FROM (
 SELECT user_id,first_seen FROM beta_first_feed
 UNION ALL SELECT user_id,created_at AS first_seen FROM profiles
) known GROUP BY user_id
ON CONFLICT(user_id) DO NOTHING;
