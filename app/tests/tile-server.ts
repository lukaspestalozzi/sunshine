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
}

interface Entry {
  readonly path: string;
  readonly userAgent: string | undefined;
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

  const entry: Entry = { path, userAgent: request.headers['user-agent'], start: Date.now() };
  log.push(entry);
  response.on('close', () => {
    entry.end = Date.now();
  });
  const { status = 200, retryAfter, delay = 0 } = [...contractRules, rule].find(
    (one) => one.path === undefined || new RegExp(one.path).test(path),
  ) ?? {};
  if (delay < 0) return;
  await new Promise((resolve) => setTimeout(resolve, delay));
  if (response.destroyed) return;
  entry.status = status;
  const tile = /^\/(\d+)\/(\d+)\/(\d+)\.(png|webp)$/.exec(path);
  if (!tile) throw new Error(`Not a tile: ${path}`);
  const [z, x, y] = tile.slice(1, 4).map(Number) as [number, number, number];
  const type = TYPES[tile[4] as keyof typeof TYPES];
  response.writeHead(status, {
    'Content-Type': type.name,
    'Cache-Control': 'no-store',
    ...(retryAfter === undefined ? {} : { 'Retry-After': retryAfter }),
  });
  response.end(status === 200 ? type.tile(z, x, y) : undefined);
}).listen(port, () => console.log(`Tiles at http://localhost:${port}`));

function json(response: ServerResponse, value: unknown): void {
  response.setHeader('Content-Type', 'application/json');
  response.end(JSON.stringify(value));
}
