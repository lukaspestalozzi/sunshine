/**
 * Starts an engine worker (architecture section 6). The build bundles `engine.worker.ts` as a file of
 * the site from this exact expression.
 */
import type { WorkerEndpoint } from '../../engine/protocol';

export function startEngineWorker(name: string): WorkerEndpoint {
  return new Worker(new URL('./engine.worker.ts', import.meta.url), {
    type: 'module',
    name,
  });
}
