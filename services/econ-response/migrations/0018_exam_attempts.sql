CREATE TABLE paper_attempts (
 id TEXT PRIMARY KEY, participant_id TEXT NOT NULL REFERENCES participants(id),
 template TEXT NOT NULL, version TEXT NOT NULL, snapshot TEXT NOT NULL,
 timed INTEGER NOT NULL CHECK (timed IN (0,1)),
 stage TEXT NOT NULL CHECK(stage IN ('mc','break','frq','complete')),
 created_at TEXT NOT NULL, deadline TEXT, completed_at TEXT
);
CREATE INDEX paper_attempts_owner ON paper_attempts(participant_id,created_at DESC);
CREATE TABLE paper_answers (
 attempt_id TEXT NOT NULL REFERENCES paper_attempts(id) ON DELETE CASCADE,
 item_id TEXT NOT NULL, event_id TEXT NOT NULL, answer TEXT NOT NULL,
 revision INTEGER NOT NULL, received_at TEXT NOT NULL,
 PRIMARY KEY(attempt_id,item_id)
);
CREATE TABLE paper_receipts (
 attempt_id TEXT NOT NULL REFERENCES paper_attempts(id) ON DELETE CASCADE,
 event_id TEXT NOT NULL, item_id TEXT NOT NULL, payload_hash TEXT NOT NULL,
 revision INTEGER NOT NULL, received_at TEXT NOT NULL,
 PRIMARY KEY(attempt_id,event_id)
);
CREATE TABLE paper_self_scores (
 attempt_id TEXT NOT NULL REFERENCES paper_attempts(id) ON DELETE CASCADE,
 item_id TEXT NOT NULL, marks TEXT NOT NULL, updated_at TEXT NOT NULL,
 PRIMARY KEY(attempt_id,item_id)
);
