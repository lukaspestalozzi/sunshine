# Proposal

## Why

The product owner puts the website's static files on a host (spec 9.4, WEB-2). Until now that was
done by hand from the CI artifact `sunshine-web-static`. The product owner asked that the website
on `main` be built in CI and published as a GitHub Page.

## What Changes

- CI, on a push to `main` only: the job `web` also uploads `web/dist` as the Pages artifact, and a
  new job `pages` deploys it to GitHub Pages once every check of the run passed (`specs`, `checks`,
  `web` and `report`, which needs `cases`, `scenarios` and `timing`).
- `docs/web-guide.md` says where the website is published and what the host does not do.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
None. No spec-level behaviour changes: `skip_specs: true`.

## Impact

- Implements `spec/SPEC.md` draft 0.11 at commit f46d443 (PROJ-9), WEB-2 and 9.4. Off-roadmap: a
  request of the product owner after web generation 2, between rows 9 and 10.
- Platform folder: none changed; it builds `web/` as CI already does and reads no code of another
  platform (PROJ-7).
- Trust-critical files: `.github/workflows/ci.yml` changed; `docs/trust-critical-files.md` updated.
- Repository setting, the product owner's: Settings, Pages, Source "GitHub Actions".
