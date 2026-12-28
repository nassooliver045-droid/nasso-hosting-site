-- Owner-scoped idempotency receipts: deletion does not permit replay of a completed upload.
CREATE TABLE IF NOT EXISTS upload_receipts (
 owner TEXT NOT NULL REFERENCES profiles(user_id) ON DELETE CASCADE,
 request_id TEXT NOT NULL,
 video_id TEXT REFERENCES videos(id) ON DELETE SET NULL,
 created_at BIGINT NOT NULL,
 PRIMARY KEY(owner,request_id)
);
CREATE INDEX IF NOT EXISTS upload_receipts_video ON upload_receipts(video_id);
