## 1. Step vocabulary

- [x] 1.1 STEPS 3.3: `{accuracy}` has the one value `with an accuracy of {distance}`; header
  version 1.5; changelog row. Check: `node tools/spec/vocabulary.mjs` reads it.
- [x] 1.2 `tools/spec/test/types.test.mjs` and `vocabulary.test.mjs`: the value is no longer
  valid. Check: `node --test tools/spec/test/` passes.

## 2. Android harness

- [x] 2.1 `Params.accuracy`, `Accuracy`, step 27, `Device.Positions.give`, `JvmPositions`,
  `EmuPositions`: the accuracy is always given. `ParamsTest` expects the value to be refused.
- [x] 2.2 Self-test `location.feature`: step 27's scenario reports no position without an
  accuracy. `android/known-limits.json`: its entry goes.
- [x] 2.3 Check: `node android/scripts/run.mjs style`, `unit --modules harness,app`, the
  self-test on the JVM, and `node --test android/scripts/` pass.

## 3. Website harness

- [x] 3.1 `params.ts`, `params.test.ts`, step 27 in `steps/location.ts`, the self-test scenario
  of `selftest/location.feature`.
- [x] 3.2 Check: `pnpm --dir web lint`, `typecheck`, `test:unit` pass; the self-test still runs.

## 4. Release

- [x] 4.1 `BASE_REF=origin/main ./scripts/verify-local.sh` passes but for the lock (QA-5,
  expected on a STEPS change); draft PR for the product owner. Pull request 50, whose CI passed but
  for the lock.
