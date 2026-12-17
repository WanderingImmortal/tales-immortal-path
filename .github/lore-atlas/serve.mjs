import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { realpathSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { cultivationArtAssets } from './cultivation-art.mjs';
import { checkSync } from './sync.mjs';
import { ATLAS_PORT, ATLAS_SERVICE, LAUNCHER_PATH } from './launcher-address.mjs';

const files = new Map([
    ['/', ['workspace.html', 'text/html']],
    ['/style.css', ['style.css', 'text/css']],
    ['/favicon.svg', ['favicon.svg', 'image/svg+xml']],
    ['/app.mjs', ['app.mjs', 'text/javascript']],
    ['/cultivation.mjs', ['cultivation.mjs', 'text/javascript']],
    ['/cultivation-view.mjs', ['cultivation-view.mjs', 'text/javascript']],
    ['/cultivation-surface.mjs', ['cultivation-surface.mjs', 'text/javascript']],
    ['/cultivation-art.mjs', ['cultivation-art.mjs', 'text/javascript']],
    ...cultivationArtAssets,
    ['/model.mjs', ['model.mjs', 'text/javascript']],
    ['/catalogue.mjs', ['catalogue.mjs', 'text/javascript']],
    ['/chronology.mjs', ['chronology.mjs', 'text/javascript']],
    ['/history.mjs', ['history.mjs', 'text/javascript']],
    ['/history-view.mjs', ['history-view.mjs', 'text/javascript']],
    ['/workshop.mjs', ['workshop.mjs', 'text/javascript']],
    ['/development.mjs', ['development.mjs', 'text/javascript']],
    ['/working.mjs', ['working.mjs', 'text/javascript']],
    ['/canvas-surface.mjs', ['canvas-surface.mjs', 'text/javascript']],
    ['/technique-design.mjs', ['technique-design.mjs', 'text/javascript']],
    ['/technique-surface.mjs', ['technique-surface.mjs', 'text/javascript']],
    ['/technique-workshop.mjs', ['technique-workshop.mjs', 'text/javascript']],
    ['/planning.mjs', ['planning.mjs', 'text/javascript']],
    ['/graph.mjs', ['graph.mjs', 'text/javascript']],
    ['/api/atlas', ['atlas.json', 'application/json']],
    ['/api/sync', [null, 'application/json']]
]);

export function createAtlasServer({ launcher = false } = {}) {
    const identity = launcher && {
        service: ATLAS_SERVICE,
        checkout: realpathSync.native(fileURLToPath(new URL('../../', import.meta.url))),
        instance: randomUUID()
    };
    const server = createServer(async (request, response) => {
        const urlPath = request.url?.split('?')[0];
        if (identity && urlPath === LAUNCHER_PATH) {
            if (request.headers.host !== `127.0.0.1:${server.address()?.port}` || request.headers.origin) {
                response.writeHead(403).end();
            } else if (request.method === 'GET') {
                response.writeHead(200, {
                    'Content-Type': 'application/json',
                    'Cache-Control': 'no-store'
                }).end(JSON.stringify(identity));
            } else if (request.method === 'POST' && request.headers['x-lore-atlas-instance'] === identity.instance) {
                server.close();
                response.writeHead(204, { Connection: 'close' }).end();
            } else {
                response.writeHead(403).end();
            }
            return;
        }

        const file = files.get(urlPath);
        if (!file || !['GET', 'HEAD'].includes(request.method)) {
            response.writeHead(404).end('Not found');
            return;
        }

        try {
            const bytes = file[0]
                ? await readFile(new URL(file[0], import.meta.url))
                : Buffer.from(JSON.stringify(await checkSync()));
            response.writeHead(200, {
                'Content-Type': `${file[1]}; charset=utf-8`,
                'Content-Length': bytes.length,
                'Cache-Control': 'no-store',
                'X-Content-Type-Options': 'nosniff',
                'Content-Security-Policy': cultivationArtAssets.has(urlPath)
                    ? "default-src 'none'; sandbox"
                    : "default-src 'self'; style-src 'self'; img-src 'self' data:; object-src 'none'; frame-ancestors 'none'"
            });
            response.end(request.method === 'HEAD' ? undefined : bytes);
        } catch (error) {
            if (cultivationArtAssets.has(urlPath) && error.code === 'ENOENT') {
                response.writeHead(404).end('Artwork unavailable');
                return;
            }
            console.error(error);
            response.writeHead(500).end('Atlas asset could not be read');
        }
    });
    return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const port = Number(process.argv[2] ?? ATLAS_PORT);
    if (!Number.isInteger(port) || port < 1024 || port > 65535) {
        throw new Error('Choose a port between 1024 and 65535.');
    }
    createAtlasServer({ launcher: true }).listen(port, '127.0.0.1', () => {
        console.log(`Lore Atlas · http://127.0.0.1:${port}/`);
    });
}
