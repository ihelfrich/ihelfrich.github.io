CREATE TABLE teaching_classes (
 id TEXT PRIMARY KEY, owner_id TEXT, title TEXT NOT NULL, course TEXT NOT NULL,
 code_hash TEXT UNIQUE, created_at TEXT NOT NULL, archived_at TEXT
);
CREATE INDEX teaching_owner ON teaching_classes(owner_id,id);
CREATE TABLE teaching_members (
 class_id TEXT NOT NULL REFERENCES teaching_classes(id),participant_id TEXT NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
 joined_at TEXT NOT NULL, consent_version TEXT NOT NULL,PRIMARY KEY(class_id,participant_id)
);
ALTER TABLE assignments ADD COLUMN class_id TEXT REFERENCES teaching_classes(id);
ALTER TABLE assignments ADD COLUMN feedback_mode TEXT NOT NULL DEFAULT 'assessment' CHECK(feedback_mode IN ('assessment','practice'));
ALTER TABLE assignments ADD COLUMN skill_set TEXT CHECK(skill_set IS NULL OR json_valid(skill_set));
ALTER TABLE assignments ADD COLUMN duration_minutes INTEGER CHECK(duration_minutes BETWEEN 1 AND 180);
ALTER TABLE sessions ADD COLUMN skill_set TEXT CHECK(skill_set IS NULL OR json_valid(skill_set));
CREATE INDEX teaching_assignments ON assignments(class_id,id);
CREATE TABLE class_exams (
 id TEXT PRIMARY KEY,class_id TEXT NOT NULL REFERENCES teaching_classes(id),title TEXT NOT NULL,
 template TEXT NOT NULL,version TEXT NOT NULL,snapshot TEXT NOT NULL,opens_at TEXT NOT NULL,closes_at TEXT NOT NULL,
 max_attempts INTEGER NOT NULL CHECK(max_attempts BETWEEN 1 AND 10),created_at TEXT NOT NULL
);
ALTER TABLE paper_attempts ADD COLUMN class_exam_id TEXT REFERENCES class_exams(id);
ALTER TABLE paper_attempts ADD COLUMN assigned_attempt INTEGER;
ALTER TABLE paper_attempts ADD COLUMN due_at TEXT;
CREATE UNIQUE INDEX class_exam_attempt ON paper_attempts(class_exam_id,participant_id,assigned_attempt);
