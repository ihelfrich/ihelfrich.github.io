#!/usr/bin/env Rscript
# District-aggregate local-linear RD sensitivity; models are not the paper's rdrobust estimates.
suppressPackageStartupMessages(library(sandwich))
args <- commandArgs(trailingOnly=TRUE)
if(length(args)!=2) stop('Usage: analyze-dpep-district.R INPUT_CSV OUTPUT_JSON')
d <- read.csv(args[1],check.names=FALSE)
fit <- function(data,y,h,cutoff,omit4,weighting) {
  x <- data$running-cutoff
  ok <- is.finite(data[[y]]) & is.finite(x) & abs(x)<=h
  if(omit4) ok <- ok & !data$missing4
  z <- data[ok,]
  z$x <- z$running-cutoff
  z$eligible <- as.integer(z$running<cutoff)
  z$interaction <- z$eligible*z$x
  if(weighting=='district-equal') w <- rep(1,nrow(z))
  else if(weighting=='individual-unweighted') {
    v <- if(grepl('school_',y)) 'school_young_n' else if(grepl('logwage_',y)) 'logwage_young_n' else 'school_young_n'
    w <- z[[v]]
  } else {
    if(y=='dpep') v <- 'school_young_weight'
    else if(grepl('school_',y)) v <- 'school_young_weight'
    else v <- 'logwage_young_weight'
    w <- z[[v]]
  }
  w <- w*pmax(0,1-abs(z$x)/h)
  keep <- is.finite(z[[y]]) & is.finite(w) & w>0
  z<-z[keep,];w<-w[keep]
  if(nrow(z)<8 || length(unique(z$eligible))<2) return(NULL)
  m <- lm(z[[y]]~eligible+x+interaction, data=z, weights=w)
  V <- vcovCL(m,cluster=z$district_id,type='HC1',cadjust=TRUE)
  list(estimate=unname(coef(m)['eligible']),se=sqrt(V['eligible','eligible']),districts=nrow(z),below=sum(z$eligible==1),above=sum(z$eligible==0),weighting=weighting)
}
results<-list();i<-1
outcomes<-c('school_young_unweighted_mean','school_young_mean','logwage_young_unweighted_mean','logwage_young_mean','dpep')
for(y in outcomes) for(cut in c(129752482/330286606,.41)) for(h in c(.05,.089,.12,.20)) for(exclude in c(FALSE,TRUE)) for(weighting in if(y=='dpep') c('district-equal','individual-unweighted','survey-weighted') else if(grepl('unweighted_mean$',y)) c('district-equal','individual-unweighted') else 'survey-weighted') {
  a<-fit(d,y,h,cut,exclude,weighting)
  if(!is.null(a)){results[[i]]<-c(list(outcome=y,cutoff=cut,bandwidth=h,excludeFour=exclude),a);i<-i+1}
}
cat(jsonlite::toJSON(list(dataRows=nrow(d),fourDistricts=sum(d$missing4),analysis='Exploratory district-aggregate local-linear sensitivity with triangular kernel and district-clustered HC1 inference',results=results),auto_unbox=TRUE,pretty=TRUE),file=args[2])
