ALTER TABLE videos ADD COLUMN cover_seconds DOUBLE PRECISION NOT NULL DEFAULT 0.1 CHECK(cover_seconds>=0 AND cover_seconds<=180);
