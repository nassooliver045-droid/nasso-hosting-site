CREATE INDEX IF NOT EXISTS notification_recipient_cursor ON notifications(user_id,created_at DESC,id DESC);
CREATE INDEX IF NOT EXISTS notification_recipient_unread ON notifications(user_id,created_at DESC,id DESC) WHERE read_at IS NULL;
