ALTER TABLE profiles ADD COLUMN status TEXT NOT NULL DEFAULT 'active';
--> statement-breakpoint
ALTER TABLE profiles ADD COLUMN moderation_reason TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE videos ADD COLUMN moderation_status TEXT NOT NULL DEFAULT 'published';
--> statement-breakpoint
ALTER TABLE videos ADD COLUMN moderation_reason TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE comments ADD COLUMN moderation_status TEXT NOT NULL DEFAULT 'visible';
--> statement-breakpoint
ALTER TABLE comments ADD COLUMN moderation_reason TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
CREATE TABLE reports (id TEXT PRIMARY KEY, reporter_id TEXT NOT NULL, target_type TEXT NOT NULL, target_id TEXT NOT NULL, category TEXT NOT NULL, detail TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'open', created_at INTEGER NOT NULL, reviewed_at INTEGER, reviewed_by TEXT, review_note TEXT NOT NULL DEFAULT '');
--> statement-breakpoint
CREATE UNIQUE INDEX reports_open_unique ON reports(reporter_id,target_type,target_id) WHERE status='open';
--> statement-breakpoint
CREATE INDEX reports_status_created ON reports(status,created_at);
--> statement-breakpoint
CREATE TABLE moderation_audit (id TEXT PRIMARY KEY, admin_id TEXT NOT NULL, target_type TEXT NOT NULL, target_id TEXT NOT NULL, action TEXT NOT NULL, reason TEXT NOT NULL, created_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX moderation_audit_date ON moderation_audit(created_at DESC);
