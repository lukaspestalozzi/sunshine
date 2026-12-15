#!/usr/bin/env node
// The command of the case runner (QA-4, DX-2): `pnpm --dir web test:cases`. Trust-critical (QA-8).
// The runner, its options and its exit codes are in tests/cases/run.ts.

import { main } from '../tests/cases/run.ts';

process.exitCode = await main(process.argv.slice(2));
