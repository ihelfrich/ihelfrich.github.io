CREATE TABLE bank_chunk_pages (
 version TEXT NOT NULL REFERENCES bank_versions(version),
 course TEXT NOT NULL,
 unit INTEGER NOT NULL,
 page INTEGER NOT NULL CHECK(page >= 1),
 items_json TEXT NOT NULL,
 PRIMARY KEY(version,course,unit,page)
);
CREATE TRIGGER bank_chunk_page_immutable BEFORE UPDATE ON bank_chunk_pages
 BEGIN SELECT RAISE(ABORT,'Bank archive pages are immutable'); END;
