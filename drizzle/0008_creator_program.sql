CREATE TABLE creator_program_enrollments(
 user_id TEXT PRIMARY KEY,status TEXT NOT NULL CHECK(status IN ('pending','approved_pilot','declined','withdrawn')),
 acknowledged BIGINT NOT NULL CHECK(acknowledged=1),created_at BIGINT NOT NULL,updated_at BIGINT NOT NULL,
 review_note TEXT NOT NULL DEFAULT '',reviewed_at BIGINT
);
CREATE INDEX creator_program_status ON creator_program_enrollments(status,updated_at);
CREATE TABLE creator_program_reviews(id TEXT PRIMARY KEY,user_id TEXT NOT NULL,admin_id TEXT NOT NULL,status TEXT NOT NULL,reason TEXT NOT NULL,created_at BIGINT NOT NULL);
CREATE INDEX creator_program_reviews_user ON creator_program_reviews(user_id,created_at);
