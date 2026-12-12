import delimited using "network-interference-v1.csv", clear
label variable treated "Own randomized treatment"
label variable high_peer "At least two of three peers treated"
regress outcome i.treated##i.high_peer, vce(cluster cluster_id)
margins treated#high_peer
* The four fitted cell means are observed-exposure summaries, not the design-unbiased HT estimates.
* The interactive estimates HT exposure means using the known lottery probabilities.
* Twelve communities are few for cluster-robust asymptotics; no confidence claim is made here.
