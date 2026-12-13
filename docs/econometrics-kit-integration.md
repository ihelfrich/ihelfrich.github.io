# Econometrics Kit integration

Econometrics Kit is mounted at `/learn/econometrics-kit/` as part of this website's static build. The teaching engine, curriculum and references remain owned by `ihelfrich/econometrics-kit`. This integration adds shared navigation, typography, canonical links and public discovery without an iframe or runtime backend.

`config/econometrics-kit.json` pins the exact source commit. GitHub Actions checks out that commit under `.sources/econometrics-kit`, installs its pinned dependencies, builds it, and packages the committed student-facing files. The build gate permits only known regeneration of `assets/js/legacy-vendor.js` and `assets/js/site.js`; it restores those generated outputs to the pinned commit before packaging, then rejects any dirty package. The public package therefore contains the reviewed commit’s bundles and keeps its source identity clean. The website's prebuild step verifies all package hashes and mounts only its student-facing files. The generated `public/learn/econometrics-kit/` directory is ignored by git. Pagefind indexes it as part of the website; it is retained in the Pages artifact, unlike separately published indexing-only spokes.

For local development, build a clean checkout of the pinned source, then run:

```sh
ECONOMETRICS_KIT_PACKAGE_DIR=/absolute/path/to/Econometrics Kit/dist npm run build:fast
npm run pagefind
```

A temporary local preview may set `ECONOMETRICS_KIT_ALLOW_DIRTY=1`. CI rejects dirty packages even with this flag. A normal release requires the clean pinned source and its committed generated bundles. To update Econometrics Kit, verify its source branch, commit it, rebuild its package, and update the one pinned commit in this website. A release pin must be available remotely before the website workflow can build it.

The shared navigation registry supplies the compact menu on every Econometrics Kit HTML page. Teaching and Lab link directly to the app; the teaching collection and project record feed the public catalogue and site index. Directory pages enter the sitemap, Pagefind and field map, and the Student route includes the app. No existing primary header labels are changed.

The field map the site serves is the committed `public/field.json`. When a pin adds, removes or retitles a directory page, regenerate that file as `docs/site-map.md` describes. On the map every Econometrics Kit page has the topic Teaching and is labeled with its own title; a page's description on the map is its `<meta name="description">`, and a page without one has none.

Practice and investigation storage keys are unchanged. Reading progress reuses its original project-path keys at the new mount. The app's service worker controls only `/learn/econometrics-kit/`; it leaves the rest of this website alone. Long simulations run in a local worker, and student imports remain on the device. No credentials, server-side statistical package or model API are needed.

Verification includes `npm run check:econometrics-kit`, the existing navigation/discovery/copy/token/style checks and the Econometrics Kit integration browser runner against this built site. The browser receipt and selected reusable procedure are registered by the owning Econometrics Kit overhaul project in its `.scholon-outputs.json`.

After Pages deploys, the `verify-live-kit` job checks the pinned release receipt, four public Kit pages, and exact bytes for the Console and Method Comparison styles and scripts. For JavaScript, it applies the package step's source-map-comment removal before comparing hashes. It observes the public site for at least five minutes and requires three consecutive complete probes, separated by 30 seconds, because a successful Pages action or a matching release JSON can precede stable CDN responses. An empty HTTP 200 response fails a probe and is retried. This is a deployment integrity check; browser workflow and accessibility checks remain separate.

The causal-practice handoffs have a separate browser gate. `npm run check:browser` follows selected exercises into the locally packaged Console, checks their imported data and runnable commands, and returns to the exercise. After deployment, `npm run practice:verify-source-handoffs` visits eight additional published exercises from their own pages and checks the same round trip in the public Console. `npm run practice:verify-live` checks numerical outputs for its listed cases. A completed handoff shows that the intended sample and script ran; it is not an independent numerical validation of every model.

The current pin includes three saved IV investigations with 16 tasks at `/learn/econometrics-kit/Labs/IV/`. Its first-stage/2SLS calculations and Anderson–Rubin confidence sets have eleven independent R/installed statistical package verification cases. Each task retains its own experiment and response, with shared investigation notes and Workspace backup support. The integration runner checks a weak-instrument task offline and restores its response, settings and note after reload, alongside shared navigation and phone layout. The route enters the sitemap and site-wide search with the other packaged pages.

Econometrics Kit retains its existing tracker-free runtime. The analytics build gate requires zero counter snippets on the configured app mount, while keeping the ordinary site-wide counting and click-event checks elsewhere. The browser integration runner independently rejects external runtime requests from the app. This makes the existing integration boundary explicit; it does not disable analytics on the rest of the website.

The release must publish this canonical route before merging the source release into the Econometrics Kit project’s main branch. That source includes the legacy-route bridge and worker migration, verified against the actual older v7 worker. It preserves query strings, fragments and local storage and retires only the old Econometrics Kit caches. Canonical pages omit the bridge script. Public destination and deployment receipts are checked separately after release; no domain or DNS changes are required.

The canonical site was deployed on 5 November 2026 UTC through PR #22. Public browser checks verified beginner execution, saved work, old reading-key compatibility, the IV lab, offline practice and simulation, Teaching links, Pagefind, mobile layout and targeted accessibility. A delayed-module check identified an early-click gap; the updated pin keeps the practice workspace inactive until initialization completes. The pinned source’s public-site receipt records the tested deployment rather than inferring publication from a local build.
