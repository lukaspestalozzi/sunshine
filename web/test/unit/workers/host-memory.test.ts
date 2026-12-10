/**
 * A worker tells its host the bytes of the decoded tiles it keeps (DEBUG-5's `Memory`), outside any
 * job's messages.
 */
import { describe, expect, it } from 'vitest';
import type { FromWorker, ToWorker, WorkerEndpoint } from '../../../src/engine/protocol';
import { createWorkerHost } from '../../../src/services/workers/host';
import { simTime } from '../helpers';

describe('the worker host (DEBUG-5)', () => {
  it('passes the worker’s memory reports on, whether or not a job runs', () => {
    const { work } = simTime();
    const sent: ToWorker[] = [];
    const worker: WorkerEndpoint = {
      onmessage: null,
      onerror: null,
      postMessage: (message: ToWorker) => sent.push(message),
      terminate: () => undefined,
    };
    const reports: number[] = [];
    createWorkerHost('F', worker, work, () => Promise.resolve({ status: 404 }), {
      onMemory: (bytes) => reports.push(bytes),
    });
    const tell = (message: FromWorker) => worker.onmessage?.({ data: message } as MessageEvent<FromWorker>);
    tell({ type: 'memory', bytes: 524_288 });
    tell({ type: 'memory', bytes: 0 });
    expect(reports).toEqual([524_288, 0]);
    expect(sent).toEqual([]);
  });
});
