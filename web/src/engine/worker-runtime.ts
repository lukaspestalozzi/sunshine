/**
 * The worker's side of the job protocol (./protocol.ts): runs the jobs the host sends, one at a
 * time, answers cancels, and passes tile batches to and from the main thread.
 */
import type { DemTileResult } from '../core/ports/dem-tile-source';
import type { JobContext, JobHandler, ToWorker, WorkerScope } from './protocol';

class Cancelled extends Error {
  override readonly name = 'Cancelled';
}

/** Yields to the event loop through a message, which, unlike a timer, never waits (no S). */
function nextTask(): Promise<void> {
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    channel.port1.onmessage = () => {
      channel.port1.close();
      resolve();
    };
    channel.port2.postMessage(null);
  });
}

export function serveJobs(scope: WorkerScope, handlers: Readonly<Record<string, JobHandler>>): void {
  const running = new Map<number, AbortController>();
  const batches = new Map<number, { resolve: (r: DemTileResult[]) => void; reject: (e: unknown) => void }>();
  let nextRid = 1;

  scope.onmessage = (event: MessageEvent<ToWorker>) => {
    const message = event.data;
    switch (message.type) {
      case 'job':
        void run(message.id, message.kind, message.args);
        break;
      case 'cancel':
        running.get(message.id)?.abort(new Cancelled());
        break;
      case 'tiles': {
        const batch = batches.get(message.rid);
        batches.delete(message.rid);
        batch?.resolve([...message.results]);
        break;
      }
    }
  };

  async function run(id: number, kind: string, args: unknown): Promise<void> {
    const controller = new AbortController();
    running.set(id, controller);
    const { signal } = controller;
    const ctx: JobContext = {
      signal,
      tiles(keys) {
        if (signal.aborted) return Promise.reject(signal.reason as Error);
        const rid = nextRid++;
        return new Promise<DemTileResult[]>((resolve, reject) => {
          batches.set(rid, { resolve, reject });
          signal.addEventListener(
            'abort',
            () => {
              batches.delete(rid);
              reject(signal.reason as Error);
            },
            { once: true },
          );
          scope.postMessage({ type: 'tiles', id, rid, keys: [...keys] });
        });
      },
      async yield() {
        await nextTask();
        if (signal.aborted) throw signal.reason as Error;
      },
      undecodable(key) {
        scope.postMessage({ type: 'undecodable', id, key });
      },
    };
    try {
      const handler = handlers[kind];
      if (handler === undefined) throw new Error(`no job of kind ${kind}`);
      const { value, transfer } = await handler(args, ctx);
      if (signal.aborted) scope.postMessage({ type: 'cancelled', id });
      else scope.postMessage({ type: 'done', id, value }, transfer);
    } catch (error) {
      if (signal.aborted) scope.postMessage({ type: 'cancelled', id });
      else scope.postMessage({ type: 'failed', id, message: error instanceof Error ? error.message : String(error) });
    } finally {
      running.delete(id);
    }
  }
}
