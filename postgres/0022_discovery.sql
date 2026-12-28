-- Partial indexes match the public short-video selection lanes.
CREATE INDEX IF NOT EXISTS videos_short_recent_v9 ON videos(created_at DESC,id) WHERE moderation_status='published' AND format='short';
CREATE INDEX IF NOT EXISTS videos_short_low_reach_v9 ON videos(created_at DESC,owner) WHERE moderation_status='published' AND format='short' AND views<=100;
