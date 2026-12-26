CREATE TABLE profiles (user_id TEXT PRIMARY KEY, handle TEXT NOT NULL UNIQUE, display_name TEXT NOT NULL, bio TEXT NOT NULL DEFAULT '', interests TEXT NOT NULL DEFAULT '[]', personalized BIGINT NOT NULL DEFAULT 0, created_at BIGINT NOT NULL);
--> statement-breakpoint
CREATE TABLE watch_history (user_id TEXT NOT NULL, video_id TEXT NOT NULL, watched_seconds DOUBLE PRECISION NOT NULL DEFAULT 0, completion DOUBLE PRECISION NOT NULL DEFAULT 0, dismissed BIGINT NOT NULL DEFAULT 0, updated_at BIGINT NOT NULL, PRIMARY KEY(user_id,video_id));
--> statement-breakpoint
CREATE INDEX watch_history_recent ON watch_history(user_id,updated_at);
--> statement-breakpoint
CREATE INDEX videos_owner_created ON videos(owner,created_at);

CREATE UNIQUE INDEX profiles_handle_lower ON profiles(lower(handle));
