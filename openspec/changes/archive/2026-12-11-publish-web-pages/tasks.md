# Tasks

## 1. CI

- [x] 1.1 In the job `web`, upload `web/dist` with `actions/upload-pages-artifact` on a push to
  `main` only. Verify: `npx openspec validate --all --strict --no-interactive` passes, and the YAML
  parses (`node -e` with the `yaml` package of the root dependencies).
- [x] 1.2 Add the job `pages` (D1, D2, D3). Verify: as 1.1, and `node tools/pr-summary.mjs origin/main`
  lists `.github/workflows/ci.yml`.

## 2. Documents

- [x] 2.1 `docs/web-guide.md`: where the website is published, the setting, the sub-folder and
  `robots.txt` (D5). `docs/trust-critical-files.md`: the job `pages`. `docs/roadmap.md`: this
  change. Verify: `./scripts/verify-local.sh --quick` passes.

## 3. After the merge (the product owner)

- [x] 3.1 Settings, Pages, Source: "GitHub Actions". Verify: the CI run of the merge commit on
  `main` ends with the job `pages` green, and `https://lukaspestalozzi.github.io/sunshine/` shows
  the map screen.
  Done 2026-12-11: CI run 48799102158 of 7b302ee, every job green, deployment `success` at
  `https://lukaspestalozzi.github.io/sunshine/`.
