CREATE TABLE item_flags (
 id TEXT PRIMARY KEY,presentation_id TEXT NOT NULL UNIQUE REFERENCES presentations(id),
 participant_id TEXT NOT NULL REFERENCES participants(id), item_id TEXT NOT NULL,item_version TEXT NOT NULL,
 reason TEXT NOT NULL, note TEXT NOT NULL,created_at TEXT NOT NULL
);
CREATE INDEX item_flags_version ON item_flags(item_version,item_id);
CREATE TABLE item_editorial_decisions (
 id TEXT PRIMARY KEY,item_id TEXT NOT NULL,item_version TEXT NOT NULL,retired INTEGER NOT NULL CHECK(retired IN(0,1)),
 rationale TEXT NOT NULL,reviewer TEXT NOT NULL,reviewed_at TEXT NOT NULL
);
CREATE INDEX item_decisions_version ON item_editorial_decisions(item_version,item_id,reviewed_at);
ALTER TABLE sessions ADD COLUMN item_exclusions TEXT CHECK(item_exclusions IS NULL OR json_valid(item_exclusions));
ALTER TABLE assignments ADD COLUMN item_exclusions TEXT CHECK(item_exclusions IS NULL OR json_valid(item_exclusions));
