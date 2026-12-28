CREATE TABLE IF NOT EXISTS saved_videos(user_id TEXT NOT NULL,video_id TEXT NOT NULL REFERENCES videos(id) ON DELETE CASCADE,saved_at BIGINT NOT NULL,PRIMARY KEY(user_id,video_id));
CREATE INDEX IF NOT EXISTS saved_videos_recent ON saved_videos(user_id,saved_at);
CREATE TABLE IF NOT EXISTS playback_sessions(viewer_id TEXT NOT NULL,video_id TEXT NOT NULL REFERENCES videos(id) ON DELETE CASCADE,token TEXT NOT NULL,issued_at BIGINT NOT NULL,PRIMARY KEY(viewer_id,video_id));
CREATE INDEX IF NOT EXISTS playback_sessions_expiry ON playback_sessions(issued_at);
