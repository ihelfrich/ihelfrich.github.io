ALTER TABLE sessions ADD COLUMN practice_skill TEXT;
CREATE TABLE learning_notes (
 event_id TEXT PRIMARY KEY REFERENCES responses(event_id),
 note TEXT NOT NULL CHECK(length(note)<=500),
 updated_at TEXT NOT NULL
);
ALTER TABLE sessions ADD COLUMN practice_order TEXT NOT NULL DEFAULT 'adaptive'
 CHECK(practice_order IN ('adaptive','interleaved'));
