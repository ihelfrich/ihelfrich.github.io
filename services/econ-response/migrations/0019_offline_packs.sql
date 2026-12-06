ALTER TABLE sessions ADD COLUMN offline_pack INTEGER NOT NULL DEFAULT 0 CHECK(offline_pack IN (0,1));
ALTER TABLE sessions ADD COLUMN drill_deadline TEXT;
