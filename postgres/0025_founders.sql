CREATE TABLE IF NOT EXISTS founder_members (
 user_id TEXT PRIMARY KEY REFERENCES profiles(user_id) ON DELETE CASCADE,
 joined_at BIGINT NOT NULL
);
