CREATE TABLE videos (id TEXT PRIMARY KEY, owner TEXT NOT NULL, author TEXT NOT NULL, title TEXT NOT NULL, description TEXT NOT NULL, category TEXT NOT NULL, format TEXT NOT NULL, mime TEXT NOT NULL, bytes INTEGER NOT NULL, created_at INTEGER NOT NULL, views INTEGER NOT NULL DEFAULT 0);
--> statement-breakpoint
CREATE TABLE likes (video_id TEXT NOT NULL, user_id TEXT NOT NULL, PRIMARY KEY(video_id,user_id));
--> statement-breakpoint
CREATE TABLE comments (id TEXT PRIMARY KEY, video_id TEXT NOT NULL, user_id TEXT NOT NULL, author TEXT NOT NULL, body TEXT NOT NULL, created_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE follows (user_id TEXT NOT NULL, creator_id TEXT NOT NULL, PRIMARY KEY(user_id,creator_id));
