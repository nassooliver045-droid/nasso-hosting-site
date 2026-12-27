CREATE TABLE ads_campaigns(
 id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, title TEXT NOT NULL, summary TEXT NOT NULL, details TEXT NOT NULL,
 category TEXT NOT NULL, budget_cents BIGINT NOT NULL CHECK(budget_cents BETWEEN 100 AND 1000000),
 status TEXT NOT NULL CHECK(status IN ('pending','approved_test','paused','rejected')),
 review_note TEXT NOT NULL DEFAULT '', reviewed_by TEXT, created_at BIGINT NOT NULL, updated_at BIGINT NOT NULL
);
CREATE INDEX ads_owner_status ON ads_campaigns(owner_id,status);
CREATE INDEX ads_delivery ON ads_campaigns(status,category,created_at);
CREATE TABLE ads_events(
 campaign_id TEXT NOT NULL REFERENCES ads_campaigns(id), user_id TEXT NOT NULL, day TEXT NOT NULL,
 event TEXT NOT NULL CHECK(event IN ('impression','click')), PRIMARY KEY(campaign_id,user_id,day,event)
);
CREATE INDEX ads_events_user ON ads_events(user_id,day);
