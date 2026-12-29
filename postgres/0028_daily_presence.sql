CREATE TABLE IF NOT EXISTS beta_presence_daily (
 user_id TEXT NOT NULL REFERENCES beta_account_access(user_id) ON DELETE CASCADE,
 day BIGINT NOT NULL CHECK(day>=0),
 PRIMARY KEY(user_id,day)
);
CREATE INDEX IF NOT EXISTS beta_presence_daily_day ON beta_presence_daily(day);
CREATE TABLE IF NOT EXISTS beta_presence_tracking (
 singleton INTEGER PRIMARY KEY CHECK(singleton=1), started_at BIGINT NOT NULL
);
INSERT INTO beta_presence_tracking(singleton,started_at)
VALUES(1,(EXTRACT(EPOCH FROM CURRENT_TIMESTAMP)*1000)::bigint)
ON CONFLICT(singleton) DO NOTHING;
