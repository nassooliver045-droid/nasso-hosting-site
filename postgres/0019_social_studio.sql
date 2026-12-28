ALTER TABLE videos ADD COLUMN scheduled_at BIGINT;
ALTER TABLE videos ADD COLUMN reply_comment_id TEXT REFERENCES comments(id) ON DELETE SET NULL;
CREATE INDEX videos_scheduled_due ON videos(scheduled_at) WHERE moderation_status='scheduled';
CREATE TABLE creator_playlists(id TEXT PRIMARY KEY,owner TEXT NOT NULL,title TEXT NOT NULL,created_at BIGINT NOT NULL);
CREATE INDEX creator_playlists_owner ON creator_playlists(owner,created_at);
CREATE TABLE playlist_items(playlist_id TEXT REFERENCES creator_playlists(id) ON DELETE CASCADE,video_id TEXT REFERENCES videos(id) ON DELETE CASCADE,created_at BIGINT NOT NULL,PRIMARY KEY(playlist_id,video_id));
CREATE TABLE video_reposts(user_id TEXT NOT NULL,video_id TEXT REFERENCES videos(id) ON DELETE CASCADE,created_at BIGINT NOT NULL,PRIMARY KEY(user_id,video_id));
CREATE INDEX video_reposts_user_recent ON video_reposts(user_id,created_at DESC);
CREATE TABLE video_captions(video_id TEXT PRIMARY KEY REFERENCES videos(id) ON DELETE CASCADE,vtt TEXT NOT NULL,updated_at BIGINT NOT NULL);
