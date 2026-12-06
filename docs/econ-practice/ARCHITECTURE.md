# How Economics Practice saves and teaches

The Astro hub serves public lessons, the curriculum, the graph labs and the session shell. Its configured response-service URL points to a Cloudflare Worker. A learner chooses a course and consents before the browser requests an identity or opens a session. The anonymous credential belongs to this browser. Google account linking requires a separate choice. Static lessons, the Micro graph lab and its research exercise work without identifying a learner.

A new session pins its question-bank version, selected course and scope, selection policy and any approved measurement parameters. The Worker stores the exact private question snapshot before returning the public prompt. The public representation omits the scoring key, explanations and hint ladder. Each answer has an event ID. The browser writes the event to its outbox first, then removes it after a matching storage receipt. The Worker checks ownership and scores against the presented snapshot. Retried events return the original receipt. Separate records preserve conflicting submissions. A skipped presentation retains its history and earns no credit.

A practice submission can return the worked solution immediately. An active diagnostic withholds correctness, explanations and hints, including through profile exports. The progress page reconstructs learning evidence from counted first attempts whose results have been released. Independent successes, elapsed days, different variants and different contexts carry distinct information. The formative skill summary and the calibrated diagnostic model are separate calculations. [Skill evidence and review dates](SKILL-MASTERY.md) and [measurement model](PSYCHOMETRICS.md).

Written papers pin their own forms and rubrics. Section deadlines run on the server. Each accepted paper edit receives a revision and a receipt. A completed paper unlocks the rubric, computed diagram marks and the learner’s written self-score. Tutors access class-assigned activity through roster membership and class ownership. Editors use separate permissions for flags and version-specific item retirement. [Teaching classes](TEACHING-CLASSES.md), [item analysis](ITEM-ANALYSIS.md) and [data ownership](../privacy-practice.md).

The offline page downloads an explicit Macro training pack. Its service worker caches public assets for that route. IndexedDB scopes downloaded presentations and pending answers to their learner profile. A reconnect uses that profile’s credentials to reconcile pending answers with the same response ledger. Each diagram has equations or data in text and a keyboard input path. [Offline and accessibility checks](OFFLINE-AND-ACCESSIBILITY.md) and [graph API](GRAPH-LAB.md).

## Code entry points

| Area | Source |
| --- | --- |
| Site, public routes and session controls | `src/pages/economics-practice`, `src/scripts/econ-practice.mjs` |
| Private bank, archive and rubrics | `src/lib/econ-practice/index.mjs`, `content/practice`, `services/econ-response/bank-archive.mjs` |
| Scoring and structured responses | `src/lib/econ-practice/scoring.mjs`, `src/lib/practice/structured-core.ts` |
| Diagrams and keyboard controls | `packages/practice-graphs` |
| Response API and migrations | `services/econ-response/worker.mjs`, `services/econ-response/migrations` |
| Offline receipts, revisions and recovery | `src/scripts/practice`, `services/econ-response/offline.mjs`, `scripts/econ-practice/rehearse-recovery.mjs` |
| Local integration server and browser cases | `tests/helpers/serve-econ-practice.mjs`, `tests/browser/econ-*` |
