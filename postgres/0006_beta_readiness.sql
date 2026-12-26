CREATE TABLE auth_rate_limits(email TEXT NOT NULL,action TEXT NOT NULL,window_start BIGINT NOT NULL,count BIGINT NOT NULL,PRIMARY KEY(email,action,window_start));
CREATE INDEX auth_rate_limits_window ON auth_rate_limits(window_start);
CREATE TABLE upload_reservations(object_key TEXT PRIMARY KEY,owner TEXT NOT NULL,bytes BIGINT NOT NULL CHECK(bytes>0),created_at BIGINT NOT NULL);
CREATE INDEX upload_reservations_owner ON upload_reservations(owner);
CREATE INDEX videos_feed_recent ON videos(format,moderation_status,created_at DESC);
CREATE INDEX likes_user_video ON likes(user_id,video_id);
CREATE INDEX follows_creator_user ON follows(creator_id,user_id);
CREATE INDEX comments_video_status_date ON comments(video_id,moderation_status,created_at DESC);
