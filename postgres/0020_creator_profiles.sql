ALTER TABLE profiles ADD COLUMN avatar_version BIGINT;
CREATE TABLE profile_avatars(user_id TEXT PRIMARY KEY REFERENCES profiles(user_id) ON DELETE CASCADE,jpeg_base64 TEXT NOT NULL,updated_at BIGINT NOT NULL);
ALTER TABLE videos ADD COLUMN pin_slot INTEGER CHECK(pin_slot BETWEEN 1 AND 3);
CREATE UNIQUE INDEX video_creator_pin_slot ON videos(owner,pin_slot) WHERE pin_slot IS NOT NULL;
ALTER TABLE videos ADD COLUMN comments_open BIGINT NOT NULL DEFAULT 1 CHECK(comments_open IN (0,1));
ALTER TABLE videos ADD COLUMN pinned_comment_id TEXT REFERENCES comments(id) ON DELETE SET NULL;
