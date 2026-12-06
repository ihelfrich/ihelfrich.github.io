-- A skip is a navigation decision. It never creates a scored response.
ALTER TABLE presentations ADD COLUMN skipped_at TEXT;
CREATE INDEX skipped_by_session ON presentations(session_id,item_id) WHERE skipped_at IS NOT NULL;
