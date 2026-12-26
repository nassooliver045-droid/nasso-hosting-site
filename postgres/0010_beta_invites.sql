CREATE TABLE beta_invites(
 email TEXT PRIMARY KEY,status TEXT NOT NULL CHECK(status IN ('pending','approved','declined')),
 source TEXT NOT NULL CHECK(source IN ('public','manual')),created_at BIGINT NOT NULL,updated_at BIGINT NOT NULL,
 consent_at BIGINT NOT NULL
);
CREATE INDEX beta_invites_status ON beta_invites(status,created_at);
CREATE TABLE beta_launch_settings(id BIGINT PRIMARY KEY CHECK(id=1),responsible_name TEXT NOT NULL DEFAULT '',waitlist_open BIGINT NOT NULL DEFAULT 0 CHECK(waitlist_open IN (0,1)));
INSERT INTO beta_launch_settings(id) VALUES (1);
