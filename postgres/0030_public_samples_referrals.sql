-- Every public sample is explicitly created by the video owner. No backfill.
CREATE TABLE IF NOT EXISTS public_video_samples (
 video_id TEXT PRIMARY KEY REFERENCES videos(id) ON DELETE CASCADE,
 clip BYTEA NOT NULL CHECK(octet_length(clip) BETWEEN 1 AND 524288),
 created_at BIGINT NOT NULL
);
CREATE OR REPLACE FUNCTION v31_remove_sample_on_video_status() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.moderation_status <> 'published' OR NEW.format <> 'short' OR NEW.owner <> OLD.owner THEN
  DELETE FROM public_video_samples WHERE video_id=OLD.id;
 END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER v31_video_status AFTER UPDATE OF moderation_status,format,owner ON videos FOR EACH ROW EXECUTE FUNCTION v31_remove_sample_on_video_status();
CREATE OR REPLACE FUNCTION v31_remove_samples_on_profile_status() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.status <> 'active' THEN
  DELETE FROM public_video_samples s USING videos v WHERE s.video_id=v.id AND v.owner=NEW.user_id;
 END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER v31_profile_status AFTER UPDATE OF status ON profiles FOR EACH ROW EXECUTE FUNCTION v31_remove_samples_on_profile_status();
CREATE TABLE IF NOT EXISTS creator_invite_codes (
 user_id TEXT PRIMARY KEY REFERENCES profiles(user_id) ON DELETE CASCADE,
 code TEXT NOT NULL UNIQUE,
 created_at BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS creator_invite_attributions (
 user_id TEXT PRIMARY KEY,
 code TEXT NOT NULL REFERENCES creator_invite_codes(code) ON DELETE CASCADE,
 registered_at BIGINT NOT NULL,
 verified_at BIGINT
);
CREATE INDEX IF NOT EXISTS creator_invite_attribution_code ON creator_invite_attributions(code,verified_at);
CREATE INDEX IF NOT EXISTS beta_account_access_first_seen ON beta_account_access(first_seen);
