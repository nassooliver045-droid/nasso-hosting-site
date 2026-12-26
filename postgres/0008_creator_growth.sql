CREATE TABLE creator_follow_daily(creator_id TEXT NOT NULL,day TEXT NOT NULL,gained BIGINT NOT NULL DEFAULT 0,lost BIGINT NOT NULL DEFAULT 0,PRIMARY KEY(creator_id,day));
CREATE FUNCTION record_creator_follow_change() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE cid TEXT; day_key TEXT;
BEGIN
 day_key=to_char(CURRENT_TIMESTAMP AT TIME ZONE 'UTC','YYYY-MM-DD');
 IF TG_OP='INSERT' THEN
  cid=NEW.creator_id;
  INSERT INTO creator_follow_daily(creator_id,day,gained,lost) VALUES(cid,day_key,1,0)
  ON CONFLICT(creator_id,day) DO UPDATE SET gained=creator_follow_daily.gained+1;
  RETURN NEW;
 ELSE
  cid=OLD.creator_id;
  INSERT INTO creator_follow_daily(creator_id,day,gained,lost) VALUES(cid,day_key,0,1)
  ON CONFLICT(creator_id,day) DO UPDATE SET lost=creator_follow_daily.lost+1;
  RETURN OLD;
 END IF;
END; $$;
CREATE TRIGGER creator_follow_added AFTER INSERT ON follows FOR EACH ROW EXECUTE FUNCTION record_creator_follow_change();
CREATE TRIGGER creator_follow_removed AFTER DELETE ON follows FOR EACH ROW EXECUTE FUNCTION record_creator_follow_change();
CREATE TABLE creator_goals(user_id TEXT NOT NULL,days BIGINT NOT NULL CHECK(days IN (7,28)),views_target BIGINT NOT NULL CHECK(views_target BETWEEN 0 AND 1000000000),followers_target BIGINT NOT NULL CHECK(followers_target BETWEEN 0 AND 1000000000),PRIMARY KEY(user_id,days));
