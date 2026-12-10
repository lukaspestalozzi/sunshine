/**
 * STEPS.md 6.17 Cases: steps 199–201. The web's case runner (test/cases: the engine and the kind
 * adapters that call the app's own code, TEST-4) runs the case in this process, with the runner's
 * network guard installed while it computes.
 */
import { join } from 'node:path';
import type { CaseResult } from '../../cases/engine/run-case';
import { given, then, when } from '../support/define';
import { REPO_ROOT } from '../support/places';

const SPEC_DIR = join(REPO_ROOT, 'spec');
/** The longest a case may compute (as the case runner's own, test/cases/cases.run.ts). */
const CASE_TIMEOUT_MS = 300_000;

given(199, 'the case {text}', async (w, { p: [name] }) => {
  const { findCaseFolders } = await import('../../cases/engine/case-file');
  const folders = findCaseFolders(SPEC_DIR).filter((f) => f.name === name);
  if (folders.length !== 1)
    throw new Error(`${folders.length} cases are named ${name} in spec/cases/ and spec/extra-cases/`);
  w.caseRun = { folder: folders[0] };
});

when(200, 'the case runs', async (w) => {
  if (!w.caseRun) throw new Error('no case is given (step 199)');
  const { runCase, noteNetworkAttempt, describeFailure } = await import('../../cases/engine/run-case');
  const { installNetworkGuard } = await import('../../cases/engine/network-guard');
  const { readManifest } = await import('../../cases/engine/tiles');
  const { adapters } = await import('../../cases/kinds');
  const remove = installNetworkGuard(noteNetworkAttempt);
  try {
    const result = await runCase(w.caseRun.folder as never, {
      adapters,
      manifest: readManifest(join(SPEC_DIR, 'testdata')),
      timeoutMs: CASE_TIMEOUT_MS,
    });
    w.caseRun.result = result;
    // The runner computed it, or it could not: a malformed case, a failed computation, the network.
    if (result.errors.length > 0) throw new Error(describeFailure(result));
  } finally {
    remove();
  }
});

then(201, 'the result of the case is as expected', async (w) => {
  const result = w.caseRun?.result as CaseResult | undefined;
  if (!result) throw new Error('the case has not run (step 200)');
  if (result.status !== 'passed') {
    const { describeFailure } = await import('../../cases/engine/run-case');
    throw new Error(describeFailure(result));
  }
});
