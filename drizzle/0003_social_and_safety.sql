ALTER TABLE profiles ADD COLUMN dm_policy TEXT NOT NULL DEFAULT 'following';
--> statement-breakpoint
CREATE TABLE direct_messages (id TEXT PRIMARY KEY, sender_id TEXT NOT NULL, recipient_id TEXT NOT NULL, body TEXT NOT NULL, created_at INTEGER NOT NULL, read_at INTEGER);
--> statement-breakpoint
CREATE INDEX dm_sender_date ON direct_messages(sender_id,created_at DESC);
--> statement-breakpoint
CREATE INDEX dm_recipient_date ON direct_messages(recipient_id,created_at DESC);
--> statement-breakpoint
CREATE TABLE user_blocks (blocker_id TEXT NOT NULL, blocked_id TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY(blocker_id,blocked_id));
--> statement-breakpoint
CREATE TABLE notifications (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, actor_id TEXT, kind TEXT NOT NULL, target_id TEXT NOT NULL, dedupe_key TEXT, created_at INTEGER NOT NULL, read_at INTEGER);
--> statement-breakpoint
CREATE UNIQUE INDEX notification_dedupe ON notifications(user_id,dedupe_key);
--> statement-breakpoint
CREATE INDEX notification_recipient_date ON notifications(user_id,created_at DESC);
--> statement-breakpoint
CREATE TABLE social_rate_limits (user_id TEXT NOT NULL, action TEXT NOT NULL, window_start INTEGER NOT NULL, count INTEGER NOT NULL, PRIMARY KEY(user_id,action,window_start));
--> statement-breakpoint
CREATE TABLE video_view_windows (viewer_id TEXT NOT NULL, video_id TEXT NOT NULL, window_start INTEGER NOT NULL, PRIMARY KEY(viewer_id,video_id,window_start));
--> statement-breakpoint
CREATE INDEX video_view_window_by_viewer ON video_view_windows(viewer_id,window_start);
