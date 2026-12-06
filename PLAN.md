## 9. PHASES (execute in order; commit at the end of each)

**Phase 0: Recon and safety net (do first, do not skip)**
- [x] Locate repo; document stack, build, deploy, data files, response-service API and schema.
- [x] Write `docs/AUDIT-practice.md`: item-by-item sample of 40 AP Macro items (10 per quality tier) assessed against the Section 5.5 bar; list real defects (wrong answers, ambiguous stems, weak distractors, missing explanations).
- [x] Add CI baseline (lint/typecheck/build) and snapshot of current behavior (Playwright smoke tests for consent → start → answer → feedback).
- [x] Add the validator (6.5) in report-only mode; produce a baseline quality report.

**Phase 1: Foundations**
- [x] New content schema + loader + migration script for existing items (non-destructive).
- [x] Design tokens, base components, styleguide page, dark/light/high-contrast themes.
- [x] Rebuilt hub, course home, setup page (3.1–3.2), keeping all URL params and consent gating.
- [x] Session shell v1 with confidence slider, hint ladder, structured feedback panel (using existing explanations where present, with an "explanation missing" flag).

**Phase 2: Learning engine**
- [x] Skill graph + misconception taxonomy for AP Macro (full CED coverage map).
- [x] Mastery model + scheduler + interleaving; tests with simulated students.
- [x] Spaced-review queue, Error Notebook, progress/mastery map, readiness band (honest).
- [x] Local-first response queue with receipts.

**Phase 3: Graph engine and new item types**
- [x] `@practice/graphs` with PPC, AD-AS, Phillips, money market, loanable funds, FX; accessibility + structural graders.
- [x] Direction-of-change grid, numeric entry, multi-select, ordering, table-completion, scenario clusters, error-spotting renderers.
- [x] Graph lab page.

**Phase 4: Content sprint (largest phase; split into sub-commits per unit)**
- [x] Rebalance AP Macro per 5.1/5.6; author or generate items per 5.5 with full feedback assets.
- [x] Order of work: Unit 3 → 5 → 4 → 2 (consolidate) → 6 → 1.
- [x] Micro-lessons for every skill (60–120 s each).
- [x] 40+ FRQs with rubrics; 5 full exams.
- [x] Run validator in enforcing mode; zero blocking errors.

**Phase 5: Modes and polish**
- [x] Exam simulator, 90-second fluency drills, diagnostic skill report and focused study plan.
- [ ] PWA/offline, performance tuning, a11y pass (axe + manual), mobile polish, print/PDF exports.
  - Offline PWA, receipt reconciliation, mobile measurements, axe, rendered mobile review, keyboard and accessibility-tree tests, and print/PDF exports are implemented. The physical-phone screen-reader check is tracked in docs/BLOCKERS.md.

**Phase 6: Teacher tools and analytics**
- [x] Class/assignment/dashboard; item analytics report; data export/delete controls. See the class, item analysis and privacy documentation; tests use isolated learner records.

**Phase 7: Propagate**
- [x] Apply the same engine, feedback standards, and graph module to AP Micro (already deep, 1,316 items): audit, add hints/rationales, add graph items (cost curves, welfare, externalities, market structures).
- [x] For the 30- and 60-question tracks: label as "Starter," and either deepen the highest-value ones (Intermediate Micro/Macro, Intro Econometrics) or collapse the rest behind a "More courses (starter)" section so the platform's quality reputation is not diluted by thin tracks.

**Phase 8: Hardening and report**
- [x] Local full regression, Lighthouse, a11y, load test the response service, backup/migration rehearsal.
- [x] `docs/FINAL-REPORT-practice.md` with the Section 10 metrics and a prioritized "next 90 days" list.

---

## 10. DEFINITION OF DONE (measurable)

The checked items below refer to the locally verified release candidate. The production edition and outstanding human and deployment checks are identified in [the release report](docs/FINAL-REPORT-practice.md).

Content (AP Macro)
- [x] Every CED topic maps to ≥ 1 skill and ≥ 6 published items; item counts per unit within ±3 percentage points of CED midpoints (Section 5.1 table).
- [x] 100% of published items have: 3-level hint ladder, explanation, a rationale per distractor, misconception tags, CED code, expected time, difficulty prior.
- [x] ≥ 60 graph-interaction items, ≥ 40 FRQs with rubrics, 5 full-length exam simulations, ≥ 8 item types live.
- [x] Zero validator errors; 1,000-seed generator tests pass; independent verification of all computed answers.
- [ ] A random sample of 100 published items reviewed by a script *and* summarized for the owner for spot-checking (`docs/REVIEW-SAMPLE.md`), with the owner's economics-convention decisions recorded.

Product
- [x] Redesigned hub, course home, setup, session shell, review queue, error notebook, progress, exam simulator, graph lab, teacher dashboard.
- [ ] Consent, anonymous ID, Google sign-in, diagnostic rules, and all legacy URLs still work; legacy response history remains queryable.
- [ ] WCAG 2.2 AA verified (axe CI green + manual checklist); keyboard-only completion of a full session; screen-reader-narrated graphs.
- [x] Lighthouse ≥ 95 (mobile) for Performance/Accessibility/Best Practices/SEO; offline practice works.

Learning science
- [x] Mastery requires multi-variant, multi-context evidence; hints reduce credit; confidence calibration displayed; spaced review live; interleaved mode live; "Try a twin" live.
- [x] Simulated-student tests show mastery estimates converge and correlate (r ≥ 0.8) with ground-truth skill in the simulator.
- [x] Readiness band shows "not enough data" until a documented threshold is met.

Engineering
- [ ] CI runs lint, types, build, content validation, unit/e2e tests, axe, Lighthouse; main is green.
- [x] Docs: architecture, content authoring guide (how to add a family/item/generator), graph engine API, scheduler math, privacy statement, a11y notes, CHANGELOG, FINAL-REPORT.

---
