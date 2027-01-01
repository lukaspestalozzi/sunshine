import { createServer, type ServerResponse } from 'node:http';
import { elevationTile } from './height-tile.ts';
import { answerTo } from './photon-answers.ts';
import { routeTile } from './route-tile.ts';
import { tilePicture } from './tile-picture.ts';
import { winterTile } from './winter-tile.ts';

/*
 * The tests' own server for both phone apps, in place of OpenTopoMap, swisstopo, Mapterhorn and Photon.
 *
 *   node tests/tile-server.ts [port]
 *
 * GET /{z}/{x}/{y}.png   a map tile in its own colour, or what the rule in force says
 * GET /{z}/{x}/{y}.jpeg  a tile of the Swiss winter map, in another colour, or what the rule in force says
 * GET /routes/{z}/{x}/{y}.png  a tile of the ski routes, or what the rule in force says
 * GET /{z}/{x}/{y}.webp  an elevation tile, pinned or with one height, or what the rule in force says
 * GET /api/?q={text}…    the places that begin with a text, as Photon gives them, or what the rule in force says
 * PUT /rule              the rule for the requests whose path matches: see `Rule`
 * GET /log, DELETE /log  every request since the last DELETE, which also drops the rule
 *
 * No map shows zoom 4, so its tiles serve the contract page: 4/4/y is not published, 4/5/y fails and
 * 4/0/y never answers. For the same reason a search for `fails` fails, one for `never` never gets an answer, and the
 * one for `slow` gets one that never ends.
 */

interface Rule {
  /** A regular expression for the path; every request without it. */
  readonly path?: string;
  /** Default: 200 with the tile. */
  readonly status?: number;
  readonly retryAfter?: string;
  /** Milliseconds before the answer; -1 for never. */
  readonly delay?: number;
  /** In place of `Cache-Control: max-age=604800`, which OpenTopoMap and Mapterhorn send. The answers to conditional requests follow them. */
  readonly headers?: Record<string, string>;
  /** The content is the tile of this address, such as `/11/5/5.png`, or `no picture` or `half a picture`. For a search, it is this text. */
  readonly body?: string;
}

interface Entry {
  readonly path: string;
  readonly userAgent: string | undefined;
  readonly ifNoneMatch: string | undefined;
  readonly ifModifiedSince: string | undefined;
  readonly start: number;
  /** When the answer was sent or the app hung up. */
  end?: number;
  status?: number;
}

let rule: Rule = {};
let log: Entry[] = [];

const contractRules: Rule[] = [
  { path: '^/4/4/', status: 404 },
  { path: '^/4/5/', status: 500 },
  { path: '^/4/0/', delay: -1 },
  { path: '^/api/\\?q=fails&', status: 500 },
  { path: '^/api/\\?q=never&', delay: -1 },
];

const KINDS = {
  png: { type: 'image/png', tile: tilePicture },
  jpeg: { type: 'image/jpeg', tile: winterTile },
  webp: { type: 'image/webp', tile: elevationTile },
  routes: { type: 'image/png', tile: routeTile },
};

const port = Number(process.argv[2] ?? 8123);

createServer(async (request, response) => {
  const path = request.url ?? '';
  if (path === '/log') {
    if (request.method === 'DELETE') {
      log = [];
      rule = {};
    }
    json(response, log);
    return;
  }
  if (path === '/rule') {
    let body = '';
    for await (const part of request) body += part;
    rule = JSON.parse(body);
    json(response, rule);
    return;
  }

  const {
    'user-agent': userAgent,
    'if-none-match': ifNoneMatch,
    'if-modified-since': ifModifiedSince,
  } = request.headers;
  const entry: Entry = { path, userAgent, ifNoneMatch, ifModifiedSince, start: Date.now() };
  log.push(entry);
  response.on('close', () => {
    entry.end = Date.now();
  });
  const found = [...contractRules, rule].find((one) => one.path === undefined || new RegExp(one.path).test(path)) ?? {};
  const { retryAfter, delay = 0, headers = { 'Cache-Control': 'max-age=604800' }, body } = found;
  const isUnchanged =
    ifNoneMatch === undefined
      ? ifModifiedSince !== undefined && ifModifiedSince === headers['Last-Modified']
      : ifNoneMatch === headers.ETag;
  const status = found.status ?? (isUnchanged ? 304 : 200);
  if (delay < 0) return;
  await new Promise((resolve) => setTimeout(resolve, delay));
  if (response.destroyed) return;
  entry.status = status;
  if (path.startsWith('/api/?')) {
    response.writeHead(status, { 'Content-Type': 'application/json', ...(retryAfter === undefined ? {} : { 'Retry-After': retryAfter }) });
    if (path.startsWith('/api/?q=slow&')) {
      const timer = setInterval(() => response.write(' '), 1000);
      response.on('close', () => clearInterval(timer));
      return;
    }
    response.end(status === 200 ? (body ?? answerTo(new URLSearchParams(path.slice('/api/?'.length)).get('q') ?? '')) : '');
    return;
  }
  const { type, tile } = askedFor(path);
  response.writeHead(status, {
    'Content-Type': type,
    ...headers,
    ...(retryAfter === undefined ? {} : { 'Retry-After': retryAfter }),
  });
  if (status !== 200) response.end();
  else if (body === 'no picture') response.end(body);
  else if (body === 'half a picture') {
    const picture = tile();
    response.end(picture.subarray(0, picture.length / 2));
  } else response.end(body === undefined ? tile() : askedFor(body).tile());
}).listen(port, () => console.log(`Tiles at http://localhost:${port}`));

/** The type of a tile, and the tile itself. */
function askedFor(path: string): { readonly type: string; readonly tile: () => Buffer } {
  const [, routes, z, x, y, format] = /^(?:\/(routes))?\/(\d+)\/(\d+)\/(\d+)\.(png|jpeg|webp)$/.exec(path) ?? [];
  if (format === undefined) throw new Error(`Not a tile: ${path}`);
  const { type, tile } = KINDS[(routes ?? format) as keyof typeof KINDS];
  return { type, tile: () => tile(Number(z), Number(x), Number(y)) };
}

function json(response: ServerResponse, value: unknown): void {
  response.setHeader('Content-Type', 'application/json');
  response.end(JSON.stringify(value));
}
