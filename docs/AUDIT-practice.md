# Economics Practice source audit

On December 5, 2026, the public Astro site and GitHub main both contained Economics Practice. This audit uses source revision 07d698e4 and the objects returned by buildBank(), before changes to content, scoring, or presentation. The site checkout had unrelated local edits, so this work uses a separate worktree.

## What a learner actually receives

The teaching page links to /economics-practice/. The Astro page builds the whole bank at build time for its inventory table. The browser imports the curriculum, form, graph, identity, outbox, and session modules. It obtains the actual question from the response service. A course and integer unit in the URL set the setup controls. With no API connection the disabled Start button prevents a new session. The deployed page's text alone cannot demonstrate a saved response.

The consent checkbox enables Start once the service is available. Google sign-in has separate readiness and consent checks. Anonymous registration posts the accepted notice version to /profiles. The server issues a participant identity and bearer credential, which the browser keeps under econ-profile-v1. Google Identity Services uses a challenge nonce. Linking previous anonymous work is a separate choice. The app also supports account recovery and assigned assessments. This audit did not sign in to a real student account or access student submissions.

The Worker at services/econ-response/worker.mjs backs sessions, presentations, hint events, responses, retention of conflicting submissions, assignments, reports and model approvals with D1 migrations. A learner's answer enters a persistent browser outbox before POST. A matching event ID and positive persistence receipt remove it from the queue. Replaying an event can recover its receipt. Practice can return feedback immediately. In assessment mode the Worker withholds answers and explanations before completion. The client also hides the hint control. A disconnected outbox can retain an answer to an outstanding question. It cannot supply a sequence of new offline questions.

The versioned bank archive groups questions by course and unit. It checks chunk hashes and refuses changed content under an existing manifest version. Archived presentations also store the item snapshot. The archive presently requires item.version to equal the bank version and enforces a 512 KiB per-unit chunk limit. Adding content hashes or large illustrated units requires a compatibility layer and a chunking migration. Merely replacing item.version would break existing session-model checks.

The adaptive engine records topic evidence and review dates, balances diagnostic coverage, avoids repeat families within an assessment, can route repeated errors to prerequisites, and maintains session- and unit-specific posteriors. Calibration uses separately approved and released models. Authored parameters and simulated results cannot establish AP score validity. The instructor route already has assignments, a question library, calibration and release controls. An error notebook, learner-facing longitudinal mastery map, offline bank, and structural graph-editing interaction were absent from the audited practice flow.

## Bank inventory

Bank 2026.10.13.35 renders 5,037 items across 36 courses. AP Macro contains 432 numeric entries and 31 choices in 49 families, totaling 463 items. Eighteen arithmetic templates at 24 variants each account for every numeric item. AP Macro has zero graph-bearing items and zero multipart items. Every Macro item carries the internal review label draft-awaiting-content-audit despite being available to serve. No missing explanation text was observed in the sample below. Many existing explanations give a formula or the correct result with no diagnosis of the learner's error. A family hint is distinct from three independently authored levels of help.

| Unit | Items | Share | CED midpoint |
|---|---:|---:|---:|
| 1 | 27 | 5.8% | 7.5% |
| 2 | 152 | 32.8% | 14.5% |
| 3 | 76 | 16.4% | 22% |
| 4 | 79 | 17.1% | 20.5% |
| 5 | 76 | 16.4% | 25% |
| 6 | 53 | 11.4% | 11.5% |

Topic numbers in the bank encode an internal curriculum. Reusing them as College Board topic identifiers would misdirect learners. For example, balanced-budget is filed under 3.2 and opportunity under 1.1. The latter is an opportunity-cost calculation on production possibilities, while official topic 1.1 concerns scarcity. Use a versioned crosswalk and preserve historical internal IDs. [Fall 2026 AP Macroeconomics Course and Exam Description, Course at a Glance](https://apcentral.collegeboard.org/media/pdf/ap-macroeconomics-course-and-exam-description.pdf#page=27).

## Forty item reviews

The four tiers summarize editorial action, with ten deliberately selected families in each. This is a stratified editorial sample, unsuitable for estimating defect prevalence. Each row identifies the rendered item ap-macro:FAMILY:01. The full Section 5.5 metadata and feedback requirements apply across all four tiers. The judgments below concern the economics, stem and keyed response of this particular variant.

| Family | Tier | Finding and editorial action |
|---|---|---|
| macro-used-goods | Retain core | Brokerage on a used car isolates new service production. Explain separately why including both values double-counts the car. |
| macro-discouraged | Retain core | Positive employment makes the direction of the rate determinate. Demonstrate both numerator and denominator changing in a two-row table. |
| macro-trade-price | Retain core | An endpoint price makes one partner indifferent. Have the learner compute each partner's gain at an interior price next. |
| macro-import-cpi | Retain core | Imported basket goods distinguish CPI coverage from domestic production. Retain the qualification about other prices. |
| macro-unexpected-inflation | Retain core | An existing fixed nominal loan isolates redistribution. Specify the real repayment before and after the surprise in a follow-up. |
| macro-bank-capital | Retain core | Correctly identifies settlement assets and residual equity. Use an actual balance sheet in the worked explanation. |
| macro-capital-risk | Retain core | The rise in default risk makes the net response ambiguous. Ask which extra fact would resolve the direction. |
| bank-reserves | Retain core | Hypothetical reserve regime is explicit. Required reserves equal 100 and excess reserves equal 50. Show both lines. |
| debt | Retain core | Including interest in the deficit avoids counting it twice. The 1,050 ending stock follows directly. Label period and units in the worked line. |
| macro-inventory | Retain core | Correctly dates production to inventory accumulation. Add a sale in a later period with offsetting disinvestment. |
| gdp | Expand feedback | The 730 total is correct. Compute each subtotal and identify how a learner might have counted imports twice. |
| deflator | Expand feedback | The key is 1,000 billion. Explain why 120 corresponds to a price ratio of 1.2 and identify constant-price units. |
| unemployment | Expand feedback | 100 divided by 1,000 yields 10 percent. Add a classification case that forces the choice of denominator. |
| participation | Expand feedback | 1,200 divided by 2,000 yields 60 percent. Contrast participation and employment-population rates using these observations. |
| real-interest | Expand feedback | The approximation gives 5 percent. Retain expected inflation and distinguish ex ante from realized returns. |
| tax-multiplier | Expand feedback | The key is −30 billion. Trace the initial consumption loss of 7.5 billion through successive spending rounds. |
| balanced-budget | Expand feedback | The net increase is 10 billion. Show the spending and tax effects separately with units. |
| bond-price | Expand feedback | The zero-coupon specification fixes the holding-period return at 2 percent. Separate dollar gain from percent yield. |
| current-account | Expand feedback | Net income and transfers give 15 billion. Label the components and explain the negative sign on net transfers. |
| quantity-theory | Expand feedback | The stated growth-rate approximation yields 2 percent. Explicitly distinguish it from the exact gross-growth-factor ratio. |
| macro-ppf-idle | Redesign interaction | Idle capacity supports movement toward the frontier. Replace implausible scarcity distractors with two feasible points on a labeled PPC. |
| supply-shock | Redesign interaction | A rise in energy costs shifts SRAS left. The 5 percent is unused. Ask for the shift and resulting equilibrium on a graph. |
| loanable-funds | Redesign interaction | The stem fixes private schedules and adds public borrowing to demand. Show that convention visibly and distinguish movement along private investment demand. |
| phillips | Redesign interaction | Higher expected inflation shifts the short-run curve up. Ask learners to hold unemployment fixed and compare two points. |
| macro-longrun-phillips | Redesign interaction | Expectations adjustment explains the vertical long-run curve. Add labeled natural unemployment and a separate short-run adjustment task. |
| macro-longrun-adjustment | Redesign interaction | Use the output gap and wage adjustment in a two-panel diagram. Distinguish a shifting SRAS from a moving equilibrium. |
| macro-money-demand | Redesign interaction | Fix the nominal supply and shift demand following higher nominal income. Make the supply regime and nominal axis explicit. |
| appreciation | Redesign interaction | The two purported wrong answers about dollar depreciation and yen appreciation express the same error. Use a quotation table with distinct mistakes. |
| macro-capital-deepening | Redesign interaction | Diminishing positive marginal product is articulated. Let students identify rising output and declining increments in the same table. |
| macro-real-exchange | Redesign interaction | The quotation convention is explicit. Compare domestic and foreign-currency basket prices to build intuition for real appreciation. |
| opportunity | Rewrite | Equal 10-unit changes yield 1 in either division order. This variant cannot detect inversion. Use unequal quantities and require units. |
| inflation | Rewrite | Starting at index 100 makes the index-point difference numerically equal the percent change. Vary the base to detect the denominator error. |
| growth | Rewrite | Fixed hours reduce the question to output growth. Include changes in both output and hours to test productivity itself. |
| money-functions | Rewrite | Two distractors name policy or regulatory instruments. Replace them with plausible misinterpretations of pricing, payment and saving. |
| ample-reserves | Rewrite | The key is sound but eliminating all lending and mechanically increasing public spending are poor competitors. Diagnose confusion about administered rates and reserve supply. |
| capital-flows | Rewrite | The plural in “1 percentage points” needs repair. A mechanical doubling of net exports has no basis in the stem. Separate the initial portfolio choice from the exchange-rate response. |
| cycle | Rewrite | One observation below potential supports a negative output gap. It cannot locate the turning point of a cycle. Add a time series if phase identification is the intended skill. |
| demand-policy | Rewrite | The 10 billion value has no role in identifying the direct AD shift. Use it for a spending decomposition or remove it. |
| macro-transfers | Rewrite | Correct current-production treatment. Deducting a domestic transfer from exports is a weak distractor. Use the later consumption purchase as the competing event. |
| exchange | Rewrite | The arithmetic gives 40. Add a pair of reciprocal quotes and a unit-cancellation step to diagnose quotation errors. |

## Release and verification gaps

The Astro deploy workflow runs dependency installation, the bank audit, unit tests, local Wrangler/D1 checks, and a static build for GitHub Pages. The service deploy and database migrations have a separate lifecycle. The current structural auditor checks duplicate IDs, option structure, finite keys, figure ranges, AP Micro topic presence and content-release hashes. It cannot establish that every computed key follows from the stem, that AP Macro uses official CED identifiers, or that draft items passed substantive review.

The graph renderer clips straight lines and supplies an SVG description and axis labels. It has no tabular equivalent and cannot represent vertical curves via a finite slope. The checked-in practice UI did not expose an offline bank, graphical editing, three hint levels, a confidence control or a comic narrative. The existing warning about AP score prediction and College Board affiliation is substantive and must survive the redesign. This inspection established neither WCAG conformance nor phone performance. Those require measurements against the actual student flow.

A second implementation read the numbers from each rendered numeric stem. All 432 published numeric keys matched the recalculation within 0.000501, allowing the bank's three-decimal rounding. The report also exercises 1,000 index values per numerical family beyond the 24 shipped variants. See the machine-readable baseline for those separate counts. Neither check judges the distractors, the instructional sequence, or the originality of a stem.

At the audit revision, 226 economics unit tests passed. The added mobile-viewport Chromium regression runs the compiled page against the real Worker request handler and an ephemeral migrated SQLite database. It checks the absence of a participant before consent, both legacy query parameters, persistence of the anonymous profile after reload, one stored answer, immediate practice feedback and delayed diagnostic feedback. It does not establish a production sign-in, D1 deployment or WCAG conformance.

## Follow-up on compatibility

Phase 1 adds a content hash to new presentation snapshots while retaining the original item ID, item-version column, bank-version pins and historical snapshots. The migration compiler validates all 5,037 source objects and reconstructs them across 216 course/unit files. These private build artifacts include scoring keys. The live Worker continues to select questions from its pinned D1 bank. No production migrations or Google sign-ins were performed during the baseline checks.
