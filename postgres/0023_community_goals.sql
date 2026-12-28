ALTER TABLE creator_goals ADD COLUMN publications_target BIGINT NOT NULL DEFAULT 0 CHECK(publications_target BETWEEN 0 AND 10000);
