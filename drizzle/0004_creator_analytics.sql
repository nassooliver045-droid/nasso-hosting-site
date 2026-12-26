CREATE TABLE video_daily_views (video_id TEXT NOT NULL, day TEXT NOT NULL, views INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(video_id,day));
--> statement-breakpoint
CREATE INDEX video_daily_views_by_day ON video_daily_views(day,video_id);
--> statement-breakpoint
CREATE TRIGGER video_daily_view_record AFTER INSERT ON video_view_windows
BEGIN
 INSERT INTO video_daily_views(video_id,day,views) VALUES(NEW.video_id,date(NEW.window_start/1000,'unixepoch'),1)
 ON CONFLICT(video_id,day) DO UPDATE SET views=views+1;
END;
--> statement-breakpoint
CREATE TRIGGER video_daily_view_remove AFTER DELETE ON videos
BEGIN
 DELETE FROM video_daily_views WHERE video_id=OLD.id;
END;
