ALTER TABLE beta_launch_settings ADD COLUMN public_registration BIGINT NOT NULL DEFAULT 1 CHECK(public_registration IN (0,1));
CREATE TABLE public_registrations(email TEXT PRIMARY KEY,accepted_at BIGINT NOT NULL,policy_version TEXT NOT NULL);
