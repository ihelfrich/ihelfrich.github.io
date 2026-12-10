#!/usr/bin/env Rscript
# Build a district-level, privacy-minimizing extract from the CC BY 4.0
# replication package for Roodman (2026), DOI 10.15456/j1.2025106.2122882756.
# Source individual IDs and household IDs are never written to the output.
suppressPackageStartupMessages(library(haven))
args <- commandArgs(trailingOnly = TRUE)
if (length(args) != 2) stop("Usage: Rscript build-dpep-district.R SOURCE_DTA OUTPUT_CSV")
d <- read_dta(args[[1]])
stopifnot(all(c("DISTRICT_CODE","Wages","WEIGHT","General_Education","Age","Female_Literacy","DPEP","FL_SD","District_Name") %in% names(d)))
cutoff <- 129752482 / 330286606
edu <- as.numeric(d$General_Education)
school <- rep(0, length(edu))
school[is.na(edu)] <- NA_real_
school[edu == 5] <- 3; school[edu == 6] <- 5; school[edu == 7] <- 8
school[edu == 8] <- 10; school[edu == 10] <- 12; school[edu == 11] <- 14
school[edu == 12] <- 16; school[edu == 13] <- 18
# The source reanalysis recodes mixed-parent district Baksa (DPEP=.5) to missing.
dpep <- as.numeric(d$DPEP); dpep[dpep == .5] <- NA_real_
base <- data.frame(district_id=as.numeric(d$DISTRICT_CODE), running=as.numeric(d$Female_Literacy),
  dpep=dpep, eligible=as.integer(as.numeric(d$Female_Literacy) < cutoff),
  single_parent=as.numeric(d$FL_SD) < .01, age=as.numeric(d$Age),
  school=school, wages=as.numeric(d$Wages), weight=as.numeric(d$WEIGHT),
  district_name=as.character(d$District_Name), missing4=as.numeric(d$DISTRICT_CODE) %in% c(1402,2719,2728,3318))
base <- base[!is.na(base$running) & !is.na(base$dpep) & base$single_parent,]
# The output unit is the district. We report weighted district means and sample
# counts, never person or household identifiers or individual outcomes.
ids <- unique(base[c("district_id","running","dpep","eligible","missing4")])
ids <- ids[order(ids$district_id),]
agg <- function(age_lo, age_hi, variable, valid) {
  z <- base[base$age >= age_lo & base$age <= age_hi & valid(base),]
  z$value <- variable(z)
  z <- z[is.finite(z$value) & is.finite(z$weight) & z$weight > 0,]
  spl <- split(z, z$district_id)
  out <- lapply(spl, function(g) data.frame(district_id=g$district_id[1],
    mean=sum(g$value*g$weight)/sum(g$weight), unweighted_mean=mean(g$value), n=nrow(g), weight_sum=sum(g$weight)))
  do.call(rbind, out)
}
ys <- agg(17,34,function(x)x$school,function(x)!is.na(x$school)&x$school<=14)
yo <- agg(36,75,function(x)x$school,function(x)!is.na(x$school)&x$school<=14)
wy <- agg(17,34,function(x)log(x$wages),function(x)is.finite(x$wages)&x$wages>0)
wo <- agg(36,75,function(x)log(x$wages),function(x)is.finite(x$wages)&x$wages>0)
merge_out <- function(a,b,prefix) { names(a)[2:5] <- paste0(prefix,c("_mean","_unweighted_mean","_n","_weight")); merge(b,a,by="district_id",all=TRUE) }
out <- merge(ids,ys,by="district_id",all.x=TRUE);names(out)[6:9]<-c("school_young_mean","school_young_unweighted_mean","school_young_n","school_young_weight")
out <- merge(out,yo,by="district_id",all.x=TRUE);names(out)[10:13]<-c("school_older_mean","school_older_unweighted_mean","school_older_n","school_older_weight")
out <- merge(out,wy,by="district_id",all.x=TRUE);names(out)[14:17]<-c("logwage_young_mean","logwage_young_unweighted_mean","logwage_young_n","logwage_young_weight")
out <- merge(out,wo,by="district_id",all.x=TRUE);names(out)[18:21]<-c("logwage_older_mean","logwage_older_unweighted_mean","logwage_older_n","logwage_older_weight")
out$running_centered <- out$running-cutoff
out$eligible_running <- out$eligible*out$running_centered
out <- out[order(out$district_id),]
# Names are intentionally excluded; numerical district codes support clustering
# without disclosing personal or household identifiers.
out$district_name <- NULL
out$missing4 <- as.integer(out$missing4)
write.csv(out,args[[2]],row.names=FALSE,na="",quote=FALSE)
cat(sprintf("districts=%d; cutoff=%.10f; districts_with_young_school=%d; four_added=%d\n",nrow(out),cutoff,sum(!is.na(out$school_young_mean)),sum(out$missing4)))
