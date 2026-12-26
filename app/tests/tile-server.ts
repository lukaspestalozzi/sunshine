import { createServer, type ServerResponse } from 'node:http';
import { elevationTile } from './height-tile.ts';
import { tilePicture } from './tile-picture.ts';

/*
 * The tests' own tile server for both phone apps, in place of OpenTopoMap and Mapterhorn.
 *
 *   node tests/tile-server.ts [port]
 *
 * GET /{z}/{x}/{y}.png   a map tile in its own colour, or what the rule in force says
 * GET /{z}/{x}/{y}.webp  an elevation tile, pinned or with one height, or what the rule in force says
 * PUT /rule              the rule for the tiles whose path matches: see `Rule`
 * GET /log, DELETE /log  every request for a tile since the last DELETE, which also drops the rule
 *
 * No map shows zoom 4, so its tiles serve the contract page: 4/4/y is not published, 4/5/y fails and
 * 4/0/y never answers.
 */

interface Rule {
  /** A regular expression for the path; every tile without it. */
  readonly path?: string;
  /** Default: 200 with the tile. */
  readonly status?: number;
  readonly retryAfter?: string;
  /** Milliseconds before the answer; -1 for never. */
  readonly delay?: number;
  /** In place of `Cache-Control: max-age=604800`, which both real servers send. The answers to conditional requests follow them. */
  readonly headers?: Record<string, string>;
  /** The content is the tile of this address, such as `/11/5/5.png`, or `no picture` or `half a picture`. */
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
];

const TYPES = {
  png: { name: 'image/png', tile: tilePicture },
  webp: { name: 'image/webp', tile: elevationTile },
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
  const type = TYPES[path.split('.')[1] as keyof typeof TYPES];
  response.writeHead(status, {
    'Content-Type': type.name,
    ...headers,
    ...(retryAfter === undefined ? {} : { 'Retry-After': retryAfter }),
  });
  if (status !== 200) response.end();
  else if (body === 'no picture') response.end(body);
  else if (body === 'half a picture') {
    const picture = type.tile(...numbersOf(path));
    response.end(picture.subarray(0, picture.length / 2));
  } else response.end(type.tile(...numbersOf(body ?? path)));
}).listen(port, () => console.log(`Tiles at http://localhost:${port}`));

function numbersOf(path: string): [z: number, x: number, y: number] {
  const numbers = /^\/(\d+)\/(\d+)\/(\d+)\.(png|webp)$/.exec(path);
  if (!numbers) throw new Error(`Not a tile: ${path}`);
  return numbers.slice(1, 4).map(Number) as [number, number, number];
}

function json(response: ServerResponse, value: unknown): void {
  response.setHeader('Content-Type', 'application/json');
  response.end(JSON.stringify(value));
}
