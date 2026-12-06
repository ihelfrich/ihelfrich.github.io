ALTER TABLE paper_receipts ADD COLUMN response_json TEXT CHECK(response_json IS NULL OR json_valid(response_json));
UPDATE paper_receipts SET response_json=(SELECT a.answer FROM paper_answers a WHERE a.attempt_id=paper_receipts.attempt_id AND a.event_id=paper_receipts.event_id);
CREATE TABLE privacy_confirmations (
 participant_id TEXT PRIMARY KEY REFERENCES participants(id) ON DELETE CASCADE,
 token_hash TEXT NOT NULL UNIQUE, expires_at TEXT NOT NULL, claimed INTEGER NOT NULL CHECK(claimed IN (0,1))
);
CREATE TABLE privacy_deletion_receipts (token_hash TEXT PRIMARY KEY,deleted_at TEXT NOT NULL);
DROP TRIGGER session_model_pin_no_delete;
CREATE TRIGGER session_model_pin_no_delete BEFORE DELETE ON session_model_pins
WHEN NOT EXISTS(SELECT 1 FROM sessions s JOIN privacy_confirmations c ON c.participant_id=s.participant_id WHERE s.id=OLD.session_id AND c.claimed=1)
BEGIN SELECT RAISE(ABORT,'Session model pins are retained apart from confirmed profile deletion'); END;
