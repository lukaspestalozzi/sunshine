# Sunshine: the product owner's checklist

Not part of the spec, and no input of a generation: open points and the product owner's actions around the generations of `spec/SPEC.md`, whose section numbers it cites.

## Not verified

- OpenSpec's limit on the length of a requirement: the Weyerguet spec says that OpenSpec 2.2.0 refuses a requirement longer than 500 characters. Web generation 1 checked its specs with OpenSpec 2.3.0 but kept every requirement within 500 characters, so the limit is still unchecked; the strict validation of 2.3.0 fails a requirement without MUST or SHALL.
- That a cloud session can run an Android emulator for the UI scenarios; where it cannot, they run in CI (9.6).
- How many CI minutes a generation and its checks use, in particular on macOS for iOS.

## The product owner's actions

Before the first generation:

- [x] Decide the proposals of D.4 (`spec/DECISIONS.md`).
- [x] Accept or reject the open suggestions in the draft.
- [x] Export the draft to `spec/SPEC.md`, and the decision record to `spec/DECISIONS.md`.
- [x] Pin the 1057 tiles of B.11 under `spec/testdata/`, with `ATTRIBUTION.md`.
- [x] Recompute REF-60 to REF-62 on the reference data of PSUN-8 (B.7).
- [ ] Have an agent with a fresh context read the whole spec, list its gaps, and fix them.
- [ ] Have the cases and `spec/cases/README.md` written from Appendix B (TEST-4), review them, and merge them into `main`.
- [ ] Tag the first implementation `v1-final`, and reduce `main` to `spec/`, the licence, a short README and `.claude/settings.json` with the permissions of 9.10 (9.2).
- [ ] Protect `main` on GitHub, so that only the product owner merges.
- [ ] Prepare the session of 9.10.
- [ ] Run a spec probe on the current draft (9.1), with the first prompt (9.9). Put the gaps it reports into the spec, and repeat the probe until it reports no gap that changes what a user sees.
- [ ] Start the website's full first generation with the first prompt (9.9).

While a probe or a generation runs:

- [ ] In its phase 1, answer its questions, grant the permissions that it lists (9.10), and give the go (9.9).
- [ ] Leave its base branch unchanged (9.2).

After each generation:

- [ ] Review, run the manual checks and merge (9.7).
- [ ] Put the reported gaps into the spec.
- [ ] Move the added cases into `spec/cases/`.
- [ ] After the website's first good generation: choose its host (WEB-2). Then generate Android, then iOS on a Mac.

Once the website runs:

- [ ] Send OpenTopoMap the note below, with the placeholders in ‹ › filled in. Its about page asks for a short note about each use (checked on 2026-12-06) and gives no address; its imprint, https://opentopomap.org/credits, may.

> **Betreff:** Sunshine verwendet eure Kacheln
>
> Hallo
>
> Ich verwende die Kacheln von OpenTopoMap als Grundkarte in Sunshine. Sunshine zeigt Wanderern in den Alpen, wo und wann die Sonne scheint, mit dem Schatten der Berge. Es gibt eine Website (‹URL›) und Apps für Android und iOS. Die Website ist für meinen eigenen Gebrauch und weder beworben noch indexiert; die Apps ‹wie verbreitet, wie viele Nutzer›.
>
> So nutzen sie euren Server:
>
> - Geladene Kacheln werden behalten. Abgelaufene fragen die Apps mit If-None-Match oder If-Modified-Since nach.
> - Die Website startet pro Browser-Tab höchstens 150 Anfragen in 10 Sekunden und 3000 pro Stunde.
> - Die Apps laden auf Wunsch Gebiete für den Offline-Gebrauch, Zoomstufen 6 bis 17. Dabei starten sie höchstens 5 Anfragen pro Sekunde, nie mehr als 2 gleichzeitig, und warten, wenn der Server bremst.
> - Die Apps senden den User-Agent `Sunshine/<Version> (Android; com.sunshine.app)` oder `Sunshine/<Version> (iOS; <Bundle-ID>)`. Die Website erkennt ihr am Referer.
> - Gemessen: ‹Anfragen pro Tag› Anfragen pro Tag (Stand ‹Datum›).
> - Auf der Karte und unter «About» steht: «Map data: © OpenStreetMap contributors, SRTM | Map style: © OpenTopoMap (CC-BY-SA)».
>
> Wenn euch daran etwas stört, sagt es mir, dann passe ich es an. Danke für die schöne Karte.
>
> Freundliche Grüsse ‹Name›
