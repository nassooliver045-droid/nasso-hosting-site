ALTER TABLE videos ADD COLUMN duration_seconds DOUBLE PRECISION;
CREATE TABLE video_covers(video_id TEXT PRIMARY KEY REFERENCES videos(id) ON DELETE CASCADE,jpeg_base64 TEXT NOT NULL CHECK(length(jpeg_base64)<=48000),updated_at BIGINT NOT NULL,cover_slot SMALLINT NOT NULL UNIQUE CHECK(cover_slot BETWEEN 1 AND 800));
CREATE TABLE saved_collections(id TEXT PRIMARY KEY,owner TEXT NOT NULL REFERENCES profiles(user_id) ON DELETE CASCADE,title TEXT NOT NULL,created_at BIGINT NOT NULL,UNIQUE(id,owner));
CREATE INDEX saved_collections_owner ON saved_collections(owner,created_at DESC);
CREATE TABLE saved_collection_items(collection_id TEXT NOT NULL,owner TEXT NOT NULL,video_id TEXT NOT NULL,created_at BIGINT NOT NULL,PRIMARY KEY(collection_id,video_id),FOREIGN KEY(collection_id,owner) REFERENCES saved_collections(id,owner) ON DELETE CASCADE,FOREIGN KEY(owner,video_id) REFERENCES saved_videos(user_id,video_id) ON DELETE CASCADE);
CREATE TABLE upload_drafts(owner TEXT PRIMARY KEY REFERENCES profiles(user_id) ON DELETE CASCADE,title TEXT NOT NULL,description TEXT NOT NULL,category TEXT NOT NULL,updated_at BIGINT NOT NULL);
