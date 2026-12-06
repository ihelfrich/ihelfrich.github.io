-- Earlier answers carry NULL: an unreported confidence is not a guess.
ALTER TABLE responses ADD COLUMN confidence TEXT CHECK(confidence IN ('guess','unsure','sure'));
