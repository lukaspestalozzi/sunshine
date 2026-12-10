/**
 * The network guard of the case runner (README 2.8, TEST-6): while it is installed, every
 * attempt to reach the network is reported and refused. A refused attempt fails its case even
 * when the code that made it catches the error.
 *
 * It covers fetch, WebSocket, EventSource and XMLHttpRequest where the runtime has them, the
 * node modules http, https, http2, net, tls, dgram and DNS lookups. Local IPC (a socket with a
 * file `path`, which Vitest's workers may use) is not network and stays allowed.
 */
import dgram from 'node:dgram';
import dns from 'node:dns';
import http from 'node:http';
import http2 from 'node:http2';
import https from 'node:https';
import { syncBuiltinESMExports } from 'node:module';
import net from 'node:net';
import tls from 'node:tls';

type Restore = () => void;

/** Installs the guard; `onAttempt` hears each attempt. Returns the function that removes it. */
export function installNetworkGuard(onAttempt: (what: string) => void): Restore {
  const restores: Restore[] = [];
  const blocked = (what: string): Error => {
    onAttempt(what);
    return new Error(`network access refused by the case runner: ${what}`);
  };

  /** Replaces `target[name]` while the guard is installed. */
  function replace(target: object, name: string, make: (original: unknown) => unknown): void {
    const record = target as Record<string, unknown>;
    if (!(name in record)) return;
    const original = record[name];
    record[name] = make(original);
    restores.push(() => {
      record[name] = original;
    });
  }

  const g = globalThis as Record<string, unknown>;
  replace(g, 'fetch', () => (input: unknown) => Promise.reject(blocked(`fetch ${describe(input)}`)));
  for (const name of ['WebSocket', 'EventSource', 'XMLHttpRequest']) {
    replace(
      g,
      name,
      () =>
        // A constructor that refuses: `new WebSocket(url)` throws.
        function Refused(url?: unknown): never {
          throw blocked(`${name} ${describe(url)}`);
        },
    );
  }

  const refuse =
    (what: string) =>
    () =>
    (...args: unknown[]) => {
      throw blocked(`${what} ${describe(args[0])}`);
    };
  for (const [mod, name] of [
    [http, 'http'],
    [https, 'https'],
  ] as const) {
    replace(mod, 'request', refuse(`${name}.request`));
    replace(mod, 'get', refuse(`${name}.get`));
  }
  replace(http2, 'connect', refuse('http2.connect'));
  replace(tls, 'connect', refuse('tls.connect'));
  replace(dgram, 'createSocket', refuse('dgram.createSocket'));
  replace(dns, 'lookup', refuse('dns.lookup'));
  replace(dns, 'resolve', refuse('dns.resolve'));
  replace(dns.promises, 'lookup', () => (host: unknown) => Promise.reject(blocked(`dns.lookup ${describe(host)}`)));
  replace(dns.promises, 'resolve', () => (host: unknown) => Promise.reject(blocked(`dns.resolve ${describe(host)}`)));

  // Every TCP connection, whatever opens it (net.connect, http agents, fetch), goes through
  // net.Socket#connect. Its first argument is a port, a pipe path, options, or (from
  // net.connect) the array [options, callback].
  replace(
    net.Socket.prototype,
    'connect',
    (original) =>
      function (this: net.Socket, ...args: unknown[]) {
        const first = Array.isArray(args[0]) ? (args[0] as unknown[])[0] : args[0];
        const ipc =
          (typeof first === 'string' && !/^\d+$/.test(first)) ||
          (first !== null && typeof first === 'object' && (first as { path?: unknown }).path !== undefined);
        if (ipc) return (original as (...a: unknown[]) => unknown).apply(this, args);
        throw blocked(`net connect ${describe(first)}`);
      },
  );

  // Named ESM imports of node built-ins (import { request } from 'node:http') see the change.
  syncBuiltinESMExports();
  return () => {
    for (const restore of restores.reverse()) restore();
    syncBuiltinESMExports();
  };
}

function describe(target: unknown): string {
  if (typeof target === 'string') return target;
  if (target instanceof URL) return target.href;
  if (target !== null && typeof target === 'object') {
    const o = target as Record<string, unknown>;
    if (typeof o['url'] === 'string') return o['url'];
    const host = o['host'] ?? o['hostname'];
    if (host !== undefined || o['port'] !== undefined) return `${String(host ?? '')}:${String(o['port'] ?? '')}`;
  }
  return typeof target === 'number' ? `port ${target}` : '';
}
