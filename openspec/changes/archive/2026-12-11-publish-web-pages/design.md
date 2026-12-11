# Design

## D1 Deploy from the existing CI workflow

The deploy is a job `pages` in `.github/workflows/ci.yml`, run only on a push to `main`, after
`specs`, `checks`, `web` and `report`. A failed or skipped check leaves the published site as it
was. The job `web` uploads the Pages artifact from the same build that it checks and uploads as
`sunshine-web-static`, so the published files are the checked files.

Alternatives considered:
- A separate workflow `pages.yml` that builds again on push to `main`: a second build of the same
  commit, and it would publish without waiting for the tests.
- Deploy after the job `web` alone: publishes within minutes, but also a commit whose cases or
  scenarios fail.

## D2 Permissions

The workflow keeps `contents: read`. Only the job `pages` gets `pages: write` and `id-token: write`,
which `actions/deploy-pages` needs, and runs in the environment `github-pages`.

## D3 Pinned actions

Added, pinned by commit SHA like every action of CI (PROJ-3):
- `actions/upload-pages-artifact` v5.0.0, `fc324d3547104276b827a68afc52ff2a11cc49c9`.
- `actions/deploy-pages` v5.0.1, `368f82528645a54fb793d4d04e342629a3f51346`.

## D4 No local step

`scripts/verify-local.sh` runs the checks of CI (PROJ-11). The job `pages` checks nothing and
publishes, so the script gets no step for it.

## D5 Sub-folder and robots.txt (reported, not solved here)

A project page is served at `https://<owner>.github.io/sunshine/`. The build uses relative paths
(`base: './'`) and runs from a sub-folder (docs/web-guide.md). WEB-2 also asks that the site's root
serve `robots.txt`; the root of `<owner>.github.io` is not this repository's, so the `robots.txt`
in `/sunshine/` has no effect there. Every page still carries `noindex, nofollow`. A custom domain
for the Page, or a `robots.txt` in the owner's user site, would meet WEB-2 fully; the product owner
decides. GitHub Pages cannot send `Content-Security-Policy: frame-ancestors 'none'`
(docs/web-guide.md); the `<meta>` policy still applies.
