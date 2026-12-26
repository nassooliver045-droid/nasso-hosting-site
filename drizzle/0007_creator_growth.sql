CREATE TABLE creator_follow_daily(creator_id TEXT NOT NULL,day TEXT NOT NULL,gained INTEGER NOT NULL DEFAULT 0,lost INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(creator_id,day));
CREATE TRIGGER creator_follow_added AFTER INSERT ON follows BEGIN
 INSERT INTO creator_follow_daily(creator_id,day,gained,lost) VALUES(NEW.creator_id,date('now'),1,0)
 ON CONFLICT(creator_id,day) DO UPDATE SET gained=gained+1;
END;
CREATE TRIGGER creator_follow_removed AFTER DELETE ON follows BEGIN
 INSERT INTO creator_follow_daily(creator_id,day,gained,lost) VALUES(OLD.creator_id,date('now'),0,1)
 ON CONFLICT(creator_id,day) DO UPDATE SET lost=lost+1;
END;
CREATE TABLE creator_goals(user_id TEXT NOT NULL,days INTEGER NOT NULL CHECK(days IN (7,28)),views_target INTEGER NOT NULL CHECK(views_target BETWEEN 0 AND 1000000000),followers_target INTEGER NOT NULL CHECK(followers_target BETWEEN 0 AND 1000000000),PRIMARY KEY(user_id,days));
