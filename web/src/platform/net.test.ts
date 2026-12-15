import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { NetLogEntry } from '../testhook/contract.ts';
import { createNet } from './net.ts';
import { NetError } from './types.ts';

interface Call {
  url: string;
  init: RequestInit;
  resolve(r: Response): void;
  reject(e: unknown): void;
}

function make(withLog = true) {
  const calls: Call[] = [];
  const log: NetLogEntry[] | null = withLog ? [] : null;
  let order = 10;
  let changes = 0;
  const state = { now: 5000 };
  const net = createNet({
    host: {
      fetch: (url, init) =>
        new Promise<Response>((resolve, reject) => {
          calls.push({ url, init, resolve, reject });
          init.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
        }),
    },
    now: () => state.now,
    nextOrder: () => order++,
    log,
    onChange: () => changes++,
  });
  return { net, calls, log, state, changes: () => changes };
}

/** A body that arrives in the given parts. */
function body(parts: Uint8Array[]): ReadableStream<Uint8Array> {
  return new ReadableStream({
    start(controller): void {
      for (const part of parts) controller.enqueue(part);
      controller.close();
    },
  });
}

test('a request is a GET in mode cors without credentials and without a header of its own', async () => {
  const { net, calls } = make();
  const pending = net.get('https://tiles.example/1/2/3.webp');
  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.url, 'https://tiles.example/1/2/3.webp');
  assert.deepEqual(calls[0]?.init, { method: 'GET', mode: 'cors', credentials: 'omit', cache: 'default' });
  assert.equal('headers' in (calls[0]?.init ?? {}), false);
  calls[0]?.resolve(
    new Response(new Uint8Array([1, 2, 3]), { status: 200, headers: { 'Content-Type': 'image/webp' } }),
  );
  const answer = await pending;
  assert.equal(answer.status, 200);
  assert.deepEqual([...answer.bytes], [1, 2, 3]);
  assert.equal(answer.header('content-type'), 'image/webp');
  assert.equal(answer.header('Content-Type'), 'image/webp');
  assert.equal(answer.header('etag'), null);
});

test('the cache mode and the signal are passed on', () => {
  const { net, calls } = make();
  const controller = new AbortController();
  void net.get('https://a.example/', { cache: 'reload', signal: controller.signal }).catch(() => {});
  assert.equal(calls[0]?.init.cache, 'reload');
  assert.equal(calls[0]?.init.signal, controller.signal);
  controller.abort();
});

test('it resolves whatever the status, when the whole body has arrived', async () => {
  const { net, calls } = make();
  const pending = net.get('https://a.example/missing');
  calls[0]?.resolve(new Response('gone', { status: 404 }));
  const answer = await pending;
  assert.equal(answer.status, 404);
  assert.equal(new TextDecoder().decode(answer.bytes), 'gone');
});

test('the body is read in parts and onProgress is called for the headers and for each part', async () => {
  const { net, calls } = make();
  let progress = 0;
  const pending = net.get('https://a.example/big', { onProgress: () => progress++ });
  assert.equal(progress, 0);
  calls[0]?.resolve(new Response(body([new Uint8Array([1, 2]), new Uint8Array([3]), new Uint8Array([4, 5, 6])])));
  const answer = await pending;
  assert.deepEqual([...answer.bytes], [1, 2, 3, 4, 5, 6]);
  assert.equal(progress, 4);
});

test('an answer without a body has no bytes', async () => {
  const { net, calls } = make();
  const pending = net.get('https://a.example/empty');
  calls[0]?.resolve(new Response(null, { status: 204 }));
  const answer = await pending;
  assert.equal(answer.status, 204);
  assert.equal(answer.bytes.byteLength, 0);
});

test('a network error rejects with NetError of the kind network', async () => {
  const { net, calls, log } = make();
  const pending = net.get('https://a.example/x');
  calls[0]?.reject(new TypeError('Failed to fetch'));
  await assert.rejects(
    pending,
    (error: unknown) => error instanceof NetError && error.kind === 'network' && /Failed to fetch/.test(error.message),
  );
  assert.equal(log?.[0]?.end?.kind, 'failure');
});

test('an abort rejects with NetError of the kind aborted', async () => {
  const { net, log } = make();
  const controller = new AbortController();
  const pending = net.get('https://a.example/x', { signal: controller.signal });
  controller.abort();
  await assert.rejects(pending, (error: unknown) => error instanceof NetError && error.kind === 'aborted');
  assert.equal(log?.[0]?.end?.kind, 'cancellation');
});

test('an abort while the body arrives is a cancellation', async () => {
  const { net, calls, log } = make();
  const controller = new AbortController();
  const pending = net.get('https://a.example/x', { signal: controller.signal });
  const stream = new ReadableStream<Uint8Array>({
    start(c): void {
      c.enqueue(new Uint8Array([1]));
      controller.signal.addEventListener('abort', () => c.error(new DOMException('aborted', 'AbortError')));
    },
  });
  calls[0]?.resolve(new Response(stream));
  await new Promise((resolve) => setImmediate(resolve));
  controller.abort();
  await assert.rejects(pending, (error: unknown) => error instanceof NetError && error.kind === 'aborted');
  assert.equal(log?.[0]?.end?.kind, 'cancellation');
});

test('a request that is cancelled before it starts is not sent, takes no order and is not logged', async () => {
  const { net, calls, log } = make();
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(
    net.get('https://a.example/x', { signal: controller.signal }),
    (error: unknown) => error instanceof NetError && error.kind === 'aborted',
  );
  assert.equal(calls.length, 0);
  assert.equal(log?.length, 0);
  void net.get('https://a.example/y').catch(() => {});
  assert.equal(log?.[0]?.order, 10);
});

test('the log holds each request with its order, address, cache mode, instant and end', async () => {
  const { net, calls, log, state } = make();
  const first = net.get('https://a.example/1?q=%C3%A9', { cache: 'no-cache' });
  state.now = 5100;
  const second = net.get('https://a.example/2');
  assert.deepEqual(log, [
    {
      order: 10,
      url: 'https://a.example/1?q=%C3%A9',
      method: 'GET',
      cache: 'no-cache',
      headers: {},
      sentAt: 5000,
      end: null,
    },
    { order: 11, url: 'https://a.example/2', method: 'GET', cache: 'default', headers: {}, sentAt: 5100, end: null },
  ]);
  state.now = 5200;
  calls[1]?.resolve(new Response('b', { status: 503 }));
  await second;
  assert.deepEqual(log?.[1]?.end, { kind: 'answer', at: 5200, status: 503 });
  assert.equal(log?.[0]?.end, null);
  state.now = 5300;
  calls[0]?.resolve(new Response('a'));
  await first;
  assert.deepEqual(log?.[0]?.end, { kind: 'answer', at: 5300, status: 200 });
});

test('without a log nothing is recorded and requests work', async () => {
  const { net, calls, changes } = make(false);
  const pending = net.get('https://a.example/1');
  calls[0]?.resolve(new Response('ok'));
  assert.equal((await pending).status, 200);
  assert.equal(changes(), 2, 'the start and the end are told');
});
