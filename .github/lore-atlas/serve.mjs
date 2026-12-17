import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { checkSync } from './sync.mjs';

const files = new Map([
    ['/', ['workspace.html', 'text/html']],
    ['/style.css', ['style.css', 'text/css']],
    ['/favicon.svg', ['favicon.svg', 'image/svg+xml']],
    ['/app.mjs', ['app.mjs', 'text/javascript']],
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

export function createAtlasServer() {
    return createServer(async (request, response) => {
        const urlPath = request.url?.split('?')[0];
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
                'Content-Security-Policy': "default-src 'self'; style-src 'self'; img-src 'self' data:; object-src 'none'; frame-ancestors 'none'"
            });
            response.end(request.method === 'HEAD' ? undefined : bytes);
        } catch (error) {
            console.error(error);
            response.writeHead(500).end('Atlas asset could not be read');
        }
    });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const port = Number(process.argv[2] ?? 4176);
    if (!Number.isInteger(port) || port < 1024 || port > 65535) {
        throw new Error('Choose a port between 1024 and 65535.');
    }
    createAtlasServer().listen(port, '127.0.0.1', () => {
        console.log(`Lore Atlas · http://127.0.0.1:${port}/`);
    });
}
