CREATE TABLE IF NOT EXISTS video_polls (
 video_id TEXT PRIMARY KEY REFERENCES videos(id) ON DELETE CASCADE,
 question TEXT NOT NULL CHECK(length(question) BETWEEN 3 AND 140),
 option_a TEXT NOT NULL CHECK(length(option_a) BETWEEN 1 AND 60),
 option_b TEXT NOT NULL CHECK(length(option_b) BETWEEN 1 AND 60),
 created_at BIGINT NOT NULL,
 closed_at BIGINT
);
CREATE TABLE IF NOT EXISTS video_poll_votes (
 video_id TEXT NOT NULL REFERENCES video_polls(video_id) ON DELETE CASCADE,
 user_id TEXT NOT NULL REFERENCES profiles(user_id) ON DELETE CASCADE,
 choice INTEGER NOT NULL CHECK(choice IN (0,1)),
 updated_at BIGINT NOT NULL,
 PRIMARY KEY(video_id,user_id)
);
CREATE INDEX IF NOT EXISTS video_poll_votes_user ON video_poll_votes(user_id);
ALTER TABLE comments ADD COLUMN IF NOT EXISTS spam_fingerprint TEXT;
ALTER TABLE comments ADD COLUMN IF NOT EXISTS spam_window BIGINT;
CREATE UNIQUE INDEX IF NOT EXISTS comments_spam_window_unique ON comments(user_id,video_id,spam_fingerprint,spam_window);
