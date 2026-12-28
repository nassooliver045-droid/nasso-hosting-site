ALTER TABLE comments ADD COLUMN parent_id TEXT;
CREATE INDEX IF NOT EXISTS comments_parent_recent ON comments(video_id,parent_id,created_at);
CREATE TABLE IF NOT EXISTS push_installations(endpoint TEXT PRIMARY KEY,user_id TEXT NOT NULL,p256dh TEXT NOT NULL,auth TEXT NOT NULL,updated_at BIGINT NOT NULL);
CREATE INDEX IF NOT EXISTS push_installations_user ON push_installations(user_id);
CREATE TABLE IF NOT EXISTS push_server_keys(id INTEGER PRIMARY KEY CHECK(id=1),public_key TEXT NOT NULL,private_key TEXT NOT NULL);
