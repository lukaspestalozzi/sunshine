// STEPS.md "Steps: cases" (TEST-4). Trust-critical (PROJ-3).

import { Step } from '../support/fixtures';
import { readCase, runCase } from '../support/cases';
import { fail } from '../support/helpers';

Step('the case `{word}`', async ({ world }, name: string) => {
  readCase(name);
  world.caseName = name;
});

Step('the case runs', async ({ world }) => {
  if (!world.caseName) fail('no case selected (`the case …` before `the case runs`)');
  const data = readCase(world.caseName);
  world.caseFailures = await runCase(world.browser, world.baseURL, world.caseName, data);
});

Step('the result of the case is as expected', async ({ world }) => {
  if (!world.caseName || world.caseFailures === null) fail('the case has not run (`the case runs` first)');
  const data = readCase(world.caseName);
  if (world.caseFailures.length) {
    fail(`case ${world.caseName} (${data.ref}): ${data.description}\n${world.caseFailures.join('\n')}`);
  }
});
