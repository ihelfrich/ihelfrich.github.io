# Economics Practice release report

The public AP Macro generator is available at [Economics Practice](https://ihelfrich.github.io/economics-practice/?course=ap-macro). On December 6, 2026, its response service reported edition `2026.10.13.35` with Google sign-in configured. The illustrated redesign is a local release candidate on branch `codex/econ-practice-comics`, bank `2026.12.06.economics.4`. The candidate passed the local engineering checks. Publication, owner review and manual device testing are open. [Release blockers](BLOCKERS.md).

## What a student can do

A student can select a course and unit, work an adaptive or interleaved set, rate their confidence, ask for graduated hints, read feedback about their answer, and try the same skill in another problem. A timed diagnostic saves answers as they arrive and releases explanations on completion. Students can return to a weakness through the error notebook, spaced review, or the skill map. An existing learner following a topic link can start that topic or resume the earlier session.

For example, the illustrated Unit 3 bakery case follows a fuel-price increase from the delivery invoice to the shuttered oven. Students can shift short-run aggregate supply, place a labeled equilibrium and explain the adjustment. A separate exercise uses Adam Shapiro’s price-and-quantity method to classify inflationary surprises. A labor-market question uses two vintages of the same BLS release so a student must distinguish the jobs estimate available in May 2020 from the revision published in June. Source links unlock after written submission. [Federal Reserve Bank of San Francisco](https://www.frbsf.org/research-and-insights/publications/economic-letter/2022/06/how-much-do-supply-and-demand-drive-inflation/) · [May BLS release](https://www.bls.gov/news.release/archives/empsit_05082020.htm) · [June BLS release](https://www.bls.gov/news.release/archives/empsit_06052020.htm).

Three further illustrated cases bring the evidence onto the unit pages. Students read the Fed’s September 2024 policy note alongside the observed federal funds rate, reconcile Treasury receipts and outlays across two fiscal years, and compare Denmark’s central parity with a dated ECB reference rate for a fictional invoice. Each page supplies the source table, a calculation students can check, and an explanation of what the data establish. [Primary observations and calculations](econ-practice/research/illustrated-source-cases.md).

The Micro course opens with an original print-shop strip. Students can plot a monopolist’s price and quantity, explore cost curves, calculate tax incidence and welfare, and identify the efficient output under an externality. In the minimum-wage exercise, subtracting the two changes in the *rounded* employment means gives 2.75 jobs per store. Card and Krueger report 2.76 from their underlying observations, with a standard error of 1.36. Students can see where the last hundredth comes from and decide what the uncertainty permits them to conclude. [Card and Krueger, Table 3](https://eml.berkeley.edu/~card/papers/njmin-aer.pdf#page=9).

## Content and coverage

The new catalog contains 5,989 items in 36 courses. The AP Macro bank has 1,387 online items in 133 families. Of these, 463 inherited items received teaching metadata and feedback, and 924 new, distinct question presentations come from 84 original families. The family count matters because several numerical variants can test the same decision. The 790 additional offline Macro training variants use different stems and sit outside the online count. [Bank structure](econ-practice/audits/bank-structure.json) · [Source audit and baseline](AUDIT-practice.md).

| AP Macro unit | Items | Bank share | CED midpoint |
|---|---:|---:|---:|
| 1. Basic economic concepts | 100 | 7.21% | 7.5% |
| 2. Economic indicators and the business cycle | 208 | 15.00% | 14.5% |
| 3. National income and price determination | 310 | 22.35% | 22.0% |
| 4. Financial sector | 303 | 21.85% | 20.5% |
| 5. Long-run consequences of stabilization policies | 316 | 22.78% | 25.0% |
| 6. Open economy | 150 | 10.81% | 11.5% |

All 42 CED topics have at least six items. All 50 skills have a mini-lesson, a worked example and at least two distinct task contexts in which a learner can demonstrate transfer. The bank contains 352 distinct skill–context pairs. Across the 1,387 items, the validator enforces three levels of hints, an explanation, misconception tags, topic, expected time, difficulty prior and a rationale for each enumerable distractor. Numeric-entry questions explain the calculation. There are 1,511 alternative-specific rationales, counting alternatives within structured questions. [Reviewed inventory](../content/practice/ap-macro/reviewed-release.json) · [AP Macro course framework](https://apcentral.collegeboard.org/media/pdf/ap-macroeconomics-course-and-exam-description.pdf).

Ten response formats include ordinary choice, comparison, direction grids, error spotting, interactive graph shifts, multiple selection, numeric entry, linked scenarios, sequencing and table completion. The bank includes 80 graph-interaction items. The separate writing workshop has 40 original rubric-scored tasks, eight long and 32 short. Five fixed exams each contain 60 MC questions, one long FRQ and two short FRQs. The forms use 300 distinct MC presentations and 15 distinct written tasks. Their counts overlap the bank and workshop respectively. [Graph models and grading](econ-practice/GRAPH-LAB.md).

AP Micro has 1,344 items in 148 families, including 1,316 inherited items and 28 new graph exercises. The feedback includes 276 manually written wrong-choice explanations. Topic-level mastery and spaced review span 36 topics while preserving historical family-level skill identifiers. Micro also has 600 downloadable numerical exercises outside the online totals. The other 34 courses remain in the catalog. The directory identifies 29 thinner courses as starter tracks and retains incoming course and unit links. [Micro audit](econ-practice/AP-MICRO-AUDIT.md).

## How to interpret learning evidence

An unaided correct answer on each of three distinct items, success in two different contexts, a current review date, and an estimated success probability of at least 0.75 are required for mastery. Hints reduce the evidentiary weight of a correct response. Skips contribute no response or credit. A student can compare their own accuracy across confidence ratings.

Across 250 simulated learners with 60 observations each, the final correlation between modeled and generating probabilities was 0.9787. Mean absolute error declined from 0.111 after six observations to 0.041 after sixty. Those learners had stationary success probabilities. The simulator supplies no evidence about student learning gains or AP scores. The interface displays “Not enough data” for AP score readiness, pending independent outcome-linked calibration. [Estimator, review schedule and readiness rules](econ-practice/SKILL-MASTERY.md).

Teachers can invite students, assign a skill set or exam, and see aggregate evidence and individual results for work the student shares with that class. Active exam keys stay withheld. Completed MC scores and self-reviewed writing points are displayed separately. Students can download their personal records or request deletion. [Class tools](econ-practice/TEACHING-CLASSES.md) · [Item analysis](econ-practice/ITEM-ANALYSIS.md) · [Privacy](privacy-practice.md).

## Verification on the candidate

| Check | Observed result |
|---|---|
| Build and regression | Static build produced 240 pages. Practice lint and TypeScript checks passed. All 259 economics unit tests and all 13 browser journeys passed. |
| Answer verification | Each of the 84 new Macro families passed 1,000 generator cases. Independent checks covered all 432 inherited numerical Macro items, 18,000 inherited-family cases and 50,000 Micro numeric-family cases. Structural grading tests also exercise graph coordinates, taxes, units and partial credit. All 4,161 online and offline AP items and separate Macro written tasks passed the editorial screen after four flagged prompts were revised. No owner-supplied comparison corpus was available. [Editorial checks](econ-practice/audits/ap-editorial-checks.json). |
| Version preservation | All 5,989 item snapshots round-tripped losslessly through the edition compiler in 216 versioned shards. A changed stem receives a distinct edition. Exams retain their original snapshot and grading key. |
| Mobile performance | Lighthouse mobile scored 98 performance, 100 accessibility, 100 best practices and 100 SEO. Under fourfold CPU slowdown, 100 ms latency and 1.6 Mbps download, the first question became interactive in 1.868 s from navigation and 0.409 s from consented start. The navigation measurement has 132 ms of headroom on this host. |
| Automated accessibility | Axe reported zero violations across all 78 compiled Economics Practice pages and eight further interactive states, including an active diagnostic, signed-in class builder and editorial report. The keyboard-only test completed a written session and rubric, changed a graph, and inspected its equilibrium through Chromium’s accessibility tree. Physical-phone screen-reader review remains open. |
| Offline and reconnect | A consented browser downloaded a pack, disconnected, reloaded, submitted an answer, reloaded offline, then reconnected and received one matching server receipt. The disconnected browser journey passed separately for AP Macro and AP Micro. |
| Classroom load | An isolated local Worker and D1 emulator served 24 concurrent learners making 313 requests in 2.206 s. All 72 answers were scored once and all 72 retries returned the original receipts. The p95 was 96 ms for an answer, 43 ms for a retry and 587 ms for the next question. Production capacity has not been measured. |
| Backup and migration | A synthetic October database was backed up, restored into an isolated location and migrated from schema 0014 through 0023. The old receipt, payload hash, question and calibration relationship survived. Foreign-key checks returned zero violations and SQLite integrity passed. |

The measurements and instructions for reproducing them are in the [mobile and axe results](econ-practice/audits/mobile-accessibility.json), [offline and keyboard guide](econ-practice/OFFLINE-AND-ACCESSIBILITY.md), [classroom run](econ-practice/audits/classroom-rehearsal.json) and [restore rehearsal](econ-practice/audits/recovery-rehearsal.json). The [architecture](econ-practice/ARCHITECTURE.md), [authoring guide](econ-practice/AUTHORING.md), [change log](econ-practice/CHANGELOG.md) and [deployment procedure](econ-practice/DEPLOYMENT.md) document the release.

## Release decisions and the next 90 days

1. **Before publication.** Dr. Helfrich can mark up the [100-item spot check](REVIEW-SAMPLE.md), which samples 55 families and includes three separately labeled examples of omitted response formats, and record his [economics-convention decisions](ap-conventions.md). A physical-phone reviewer should complete the graph and practice walkthrough with VoiceOver or TalkBack. The deployment operator needs a green hosted run against the candidate, a production recovery point, a real Google sign-in and a pre-upgrade history check. The prior main workflow result belongs to an older revision. [Open gates](BLOCKERS.md).
2. **First 30 days after approval.** Run a small opt-in teaching pilot with one unit at a time. Use the existing issue flag and item report to investigate ambiguous wording, repeatedly selected distractors, slow graphs, unexpected difficulty and disagreements over rubric points. Release corrected versions under new identifiers.
3. **Days 31–60.** Compare immediate and delayed performance on different contexts for the same skill, reporting uncertainty and the role of hints and self-selection. Review completion and item latency by device and accessibility mode wherever data and consent permit.
4. **Days 61–90.** Decide which Micro and starter families merit expansion using the pilot evidence. If linked AP outcomes can be collected with appropriate consent, define a held-out validation design before estimating any score mapping. Until it succeeds, keep reporting skill evidence and review dates.

The illustrated scenes are teaching fiction. Gemini NotebookLM produced the Unit 3 bakery strip. Unit 1 uses Spider-Man, the Flash and Nite Owl II in a written comparative-advantage example. The requested crossover artwork did not generate successfully. [Art provenance](BLOCKERS.md).
