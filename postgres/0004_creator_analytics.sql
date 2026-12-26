CREATE TABLE video_daily_views (video_id TEXT NOT NULL, day TEXT NOT NULL, views BIGINT NOT NULL DEFAULT 0, PRIMARY KEY(video_id,day));
--> statement-breakpoint
CREATE INDEX video_daily_views_by_day ON video_daily_views(day,video_id);
--> statement-breakpoint
CREATE FUNCTION record_daily_view() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO video_daily_views(video_id,day,views) VALUES(NEW.video_id,to_char(to_timestamp(NEW.window_start/1000.0) AT TIME ZONE 'UTC','YYYY-MM-DD'),1)
 ON CONFLICT(video_id,day) DO UPDATE SET views=video_daily_views.views+1;
 RETURN NEW;
END; $$;
CREATE TRIGGER video_daily_view_record AFTER INSERT ON video_view_windows FOR EACH ROW EXECUTE FUNCTION record_daily_view();
CREATE FUNCTION remove_daily_view() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 DELETE FROM video_daily_views WHERE video_id=OLD.id;
 RETURN OLD;
END; $$;
CREATE TRIGGER video_daily_view_remove AFTER DELETE ON videos FOR EACH ROW EXECUTE FUNCTION remove_daily_view();
