# Design

## Context

`docs/generation/web-progress.md` "Next" lists the steps; this change follows them. The documents
are written for the product owner, who does not read the code (PROJ-3, PROJ-12).

## Goals / Non-Goals

**Goals:** the delegated details a user could notice are described (PROJ-14,
`docs/implementation-overview.md`); the contradictions and gaps with the reading taken are in the
report (PROJ-6); the product owner finds each document from one index.
**Non-Goals:** changing a test to make a run green (TEST-7).

## Decisions

- **Documents first, review after the last feature.** The documents of the merged parts were written
  while the overlay was still open (merge 2d4122b); the overlay's description and the figures of
  the report wait for it.
- **Independent review.** A fresh agent that wrote none of the code reads the website against the
  spec; a second fresh agent classifies the findings C, G, D (progress record, "Next" 3 and 6).
- **Mutation testing in the background on `web/src/core`**, reporting survivors; it changes no code
  (branch `web-mutation`, Stryker 10.1.1).
- **Humanised text** for the human-facing documents.

## Risks / Trade-offs

- The run may end before the stability runs finish; the report then says which verdicts are
  missing instead of claiming them.
