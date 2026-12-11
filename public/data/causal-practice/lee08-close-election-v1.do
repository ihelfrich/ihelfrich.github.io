* Lee (2008) reduced close-election data; this is a teaching reanalysis, not a full replication.
import delimited using "lee08-close-election-v1.csv", clear asdouble
generate byte dem_win = (margin >= 0)
generate double win_margin = dem_win * margin
regress voteshare dem_win margin win_margin if abs(margin) <= 2, vce(robust)
generate double x = margin / 100
generate double dem_x = dem_win * x
regress voteshare dem_win x dem_x, vce(robust)
* Row-level HC1 only: this reduced file has no district or election identifiers for clustered inference.
