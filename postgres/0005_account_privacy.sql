CREATE TABLE privacy_requests (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, kind TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', created_at BIGINT NOT NULL, updated_at BIGINT NOT NULL);
--> statement-breakpoint
CREATE UNIQUE INDEX privacy_open_request ON privacy_requests(user_id,kind) WHERE status IN ('pending','reviewing');
--> statement-breakpoint
CREATE INDEX privacy_request_queue ON privacy_requests(status,created_at);
