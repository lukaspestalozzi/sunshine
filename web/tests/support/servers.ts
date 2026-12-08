// The simulated servers of the scenarios (STEPS.md "What every step assumes", TEST-6): one local
// HTTPS server (HTTP/2, with HTTP/1.1 fallback) that the browser reaches for every host name except
// the website's own origin, through Chromium's host resolver rules. The servers answer behind the
// browser's own HTTP stack, so the browser's HTTP cache behaves as with real servers (STORE-6,
// WEB-20); Playwright's request interception, which disables that cache, is not used. The
// certificate is made per run with openssl and trusted by its public key only
// (--ignore-certificate-errors-spki-list), so the browser sees no certificate error and caches.
// What the server answers is decided by the scenario's world (world.ts). Trust-critical (PROJ-3).

import { execFileSync } from 'node:child_process';
import { createHash, createPublicKey } from 'node:crypto';
import { mkdtempSync, readFileSync } from 'node:fs';
import http2, { type Http2ServerRequest, type Http2ServerResponse } from 'node:http2';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export type Handler = (req: Http2ServerRequest, res: Http2ServerResponse) => void;

export interface ServerInfo {
  port: number;
  /** Chromium launch arguments that route every host but localhost to the server and trust it. */
  args: string[];
  setHandler(h: Handler | null): void;
  close(): Promise<void>;
}

let shared: Promise<ServerInfo> | null = null;

function makeCertificate(): { key: Buffer; cert: Buffer; spki: string } {
  const dir = mkdtempSync(join(tmpdir(), 'sunshine-steps-'));
  const keyFile = join(dir, 'key.pem');
  const certFile = join(dir, 'cert.pem');
  execFileSync(
    'openssl',
    [
      'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', keyFile, '-out', certFile, '-days', '30',
      '-subj', '/CN=sunshine simulated servers',
      '-addext', 'subjectAltName=DNS:tile.opentopomap.org,DNS:tiles.mapterhorn.com,DNS:photon.komoot.io,DNS:*.test',
    ],
    { stdio: 'ignore' },
  );
  const key = readFileSync(keyFile);
  const cert = readFileSync(certFile);
  const der = createPublicKey(cert).export({ type: 'spki', format: 'der' });
  return { key, cert, spki: createHash('sha256').update(der).digest('base64') };
}

/** The worker's one simulated server, started on first use. */
export function simulatedServers(): Promise<ServerInfo> {
  if (shared) return shared;
  shared = (async () => {
    const { key, cert, spki } = makeCertificate();
    let handler: Handler | null = null;
    const server = http2.createSecureServer({ key, cert, allowHTTP1: true }, (req, res) => {
      if (!handler) {
        res.writeHead(503);
        res.end();
        return;
      }
      handler(req, res);
    });
    server.on('sessionError', () => {});
    server.on('tlsClientError', () => {});
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = (server.address() as { port: number }).port;
    return {
      port,
      args: [
        '--no-proxy-server',
        `--host-resolver-rules=MAP * 127.0.0.1:${port}, EXCLUDE localhost, EXCLUDE 127.0.0.1`,
        `--ignore-certificate-errors-spki-list=${spki}`,
      ],
      setHandler(h) {
        handler = h;
      },
      close: () => new Promise<void>((resolve) => server.close(() => resolve())),
    };
  })();
  return shared;
}

/** The environment for the browser, without proxy settings, so that no request leaves the machine. */
export function browserEnv(): Record<string, string> {
  const env: Record<string, string> = {};
  for (const [k, v] of Object.entries(process.env)) {
    if (v !== undefined && !/proxy/i.test(k)) env[k] = v;
  }
  return env;
}
