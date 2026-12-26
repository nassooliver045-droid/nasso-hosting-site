CREATE TABLE beta_landing_daily(day TEXT NOT NULL,source TEXT NOT NULL,loads BIGINT NOT NULL DEFAULT 0,PRIMARY KEY(day,source));
CREATE TABLE beta_active_daily(user_id TEXT NOT NULL,day TEXT NOT NULL,PRIMARY KEY(user_id,day));
CREATE INDEX beta_active_day ON beta_active_daily(day);
CREATE TABLE beta_first_feed(user_id TEXT PRIMARY KEY,first_seen BIGINT NOT NULL);
CREATE TABLE beta_feedback(id TEXT PRIMARY KEY,user_id TEXT NOT NULL,category TEXT NOT NULL CHECK(category IN ('bug','idea','experience')),body TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'new' CHECK(status IN ('new','reviewed','planned')),created_at BIGINT NOT NULL,updated_at BIGINT NOT NULL);
CREATE INDEX beta_feedback_user_date ON beta_feedback(user_id,created_at);
CREATE INDEX beta_feedback_status_date ON beta_feedback(status,created_at);
