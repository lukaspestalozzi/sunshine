// Workers (D5.1). They compute only: no worker fetches, reads a clock or sets a timer (D5).

import type { PlatformWorker, Workers } from './types.ts';

export function createWorkers(cores: number, spawn: (() => Worker) | undefined): Workers {
  return {
    cores: Number.isFinite(cores) && cores >= 1 ? Math.floor(cores) : 1,
    spawn(): PlatformWorker {
      if (!spawn) throw new Error('this platform was created without a worker entry');
      return wrapWorker(spawn());
    },
  };
}

export function wrapWorker(worker: Worker): PlatformWorker {
  return {
    post(message: unknown, transfer?: Transferable[]): void {
      if (transfer && transfer.length > 0) worker.postMessage(message, transfer);
      else worker.postMessage(message);
    },
    onMessage(fn: (message: unknown) => void): void {
      worker.addEventListener('message', (event) => fn((event as MessageEvent).data));
    },
    onError(fn: (message: string) => void): void {
      worker.addEventListener('error', (event) => {
        event.preventDefault();
        fn((event as ErrorEvent).message || 'the worker failed');
      });
      worker.addEventListener('messageerror', () => fn('a message of the worker could not be read'));
    },
    terminate(): void {
      worker.terminate();
    },
  };
}
