# Economics Practice owner decisions

The December 5 plan supplies working defaults for the following decisions. Work can proceed under those defaults. None authorizes sending student work to a model or opening access to learner records.

| Decision | Working choice |
|---|---|
| Automated FRQ feedback | Use a self-scoring rubric. A provider and student-data terms require owner approval. |
| Account providers | Retain Google and anonymous practice. |
| Teacher access | Preserve the existing instructor allowlist. Any invited tutor needs explicitly scoped access to their own learners. |
| Pricing | Keep practice free. |
| Brand | Retain the portfolio identity for the illustrated learning environment. |
| Released exam comparison corpus | No corpus supplied. Original material uses only curricular topic and skill descriptions for alignment. |
| Small courses | Group thin offerings under More courses and identify their scope. |
| Exam calendar | Use dated official sources before showing the next exam date. |

## Illustration sources

The opening port scene was generated with the built-in image tool. The art direction combines brush-ink adventure comics and midcentury screen printing. The prompt called for a young researcher on a tram platform overlooking dockworkers, a ferry, housing and industry, in cobalt, coral and ochre without lettering. The optimized site asset is public/economics-practice/art/port-city.webp. The illustration depicts a fictional city. Gemini Notebook Studio generated the three-panel bakery case from an original source and a custom infographic prompt. The original download was inspected, optimized, and integrated into Unit 3 as public/economics-practice/art/night-shift.webp. [Illustration notebook](https://notebook.google.com/notebook/159883cb-d5bb-4c17-9e66-0340e4055a58).

NotebookLM completed the bakery illustration. Two attempts at an illustrated Spider-Man, Flash and Nite Owl II relief depot returned generation errors. ImageGen also rejected the crossover request during output moderation. The hypothetical Unit 1 case uses the characters in its written scenario and a productivity table. No crossover illustration was produced.

## Release verification on assistive technology

The December 5 local checks exercise keyboard-only completion, an accessibility-tree reading of a manipulated graph, reduced motion, phone-width rendering and axe. A human VoiceOver or TalkBack pass on a physical phone remains open. The local mobile audit does not certify every WCAG 2.2 AA criterion. Keep the public release gate open for that review while other phases proceed.


## Decisions and checks before production

| Owner or environment | Open work | Evidence already available |
|---|---|---|
| Dr. Helfrich | Review the [100-item spot check](REVIEW-SAMPLE.md) and record any changes to the [economic conventions](ap-conventions.md). | Reproducible sample covers 55 families. The local validator checks every item. |
| Physical-device reviewer | Use VoiceOver or TalkBack to complete a session on a phone, change a curve and label an equilibrium, inspect its data table, and navigate the results. Record device, OS, reader, failures and retest in the [walkthrough](a11y.md). | Keyboard-only completion, browser accessibility-tree checks and the [axe audit](econ-practice/audits/mobile-accessibility.json) passed locally. |
| Repository owner | Authorize the branch push and draft pull request so GitHub can run the checks on this revision. Authorize production deployment separately. | The branch includes both review and main workflows. |
| Deployment operator and test-account holder | Back up production D1, verify a restore, then check authorized Google sign-in, optional anonymous history linking, and an existing receipt on the version-matched deployment. | The current public health endpoint reports the older edition. The local database rehearsal and synthetic account tests passed. |

The candidate uses an original illustrated print-shop case for Micro. Its monopoly question asks the student to locate output where marginal revenue equals marginal cost and read the posted price from the demand curve.
