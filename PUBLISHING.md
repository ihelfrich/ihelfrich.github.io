# Publishing on this site

The public site is a file-backed archive. A new Markdown file becomes a permanent public record after the production build passes and the change reaches `main`.

## Where each object goes

- `src/content/research/` holds papers, preprints, and active research records.
- `src/content/datasets/` holds released and in-progress datasets.
- `src/content/writing/` holds essays, research notes, and blog posts.
- `src/content/projects/` holds software, viewers, and research infrastructure.
- `src/content/talks/` holds talks, seminars, workshops, and conference appearances.
- `src/content/teaching/` holds courses and open teaching environments.
- `public/data/` holds small files that can be downloaded directly from the site.

The schemas in `src/content.config.ts` define the required metadata. The site builds the individual record page, unified `/library` index, site-wide command index, sitemap, RSS feed, and `/archive.json` machine-readable catalogue from those files.

## Release rule

Label the actual state. A draft can describe a question or design. A working paper can describe supported results. A released dataset needs a license, provenance, and citation path. Do not publish restricted data, client material, personally identifying information, or a collaborator's work without permission.

Run `npm run check` before a draft release and `npm run build` for the complete Pagefind production build. The deployment workflow runs the factual and voice gate again before publishing.

## Booking and visual-map release checks (December 3, 2026)

Meeting-specific links use `/book/?for=job-market`, `/book/?for=consulting` or `/book/?for=intro`. The board also recognizes the earlier fragment URLs used in shared links. Explicit query parameters take precedence. Before this repair the three paths all initialized the default 60-minute tutoring session. The rendered entry tests follow real links, check their selected duration, exercise keyboard selection and the Motion handoff with a controlled quarter-hour feed, and check the direct-link fallback. Run `node --test tests/browser/booking-entry.browser.mjs` after building with the pinned Econometrics Kit package. Chrome must be available.

Pages publishes the output of `npm run build:fast` followed by `npm run field-data`. The latter reads the freshly built HTML, including Econometrics Kit, and writes `dist/field.json` and the matching static page list in the homepage. The discovery check compares every node ID against the release sitemap, excluding the map's own page. The previous deployment served an older graph missing the Project and Regression labs. The Actions summary now records KiB on disk for the built site, St. Louis assets and Astro bundles.

Booking availability has its own Apps Script deployment. For its current production state, read the anonymous v2 response through the URL exported by `src/data/public-record.mjs`. Check `ok`, `step`, `motionChecked` and the generation time. Site tests use controlled data. They cannot verify the deployed feed's grid or provider availability. The private calendar-sync project's AVAILABILITY.md records that deployment history.

For 20-minute tutoring introductions, Motion can offer starts between quarter hours. A length may therefore include an `extraStarts` array of exact UTC timestamps alongside its usual runs. Older clients can still read the runs. New clients combine both, remove past or taken starts, and recheck the selected start with Motion. To compare a deployment with Motion, expand each run at the advertised step and include the exact starts before comparing the two sets. The regression case includes a 10:20 introduction.
