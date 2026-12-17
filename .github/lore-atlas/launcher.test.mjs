import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { appendFileSync, copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { applyUpdate, checkUpdate, ensureAtlas, findAtlas, launchAtlas, stopAtlas } from './launcher.mjs';
import { LAUNCHER_PATH } from './launcher-address.mjs';

function fixture(t) {
    const folder = realpathSync.native(mkdtempSync(join(tmpdir(), 'lore atlas launcher ')));
    t.after(() => rmSync(folder, { recursive: true, force: true, maxRetries: 5 }));
    return folder;
}

function git(cwd, ...args) {
    return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function commit(cwd, message) {
    git(cwd, 'add', '.');
    git(cwd, '-c', 'user.name=Atlas Test', '-c', 'user.email=atlas@example.test', 'commit', '-m', message);
    return git(cwd, 'rev-parse', 'HEAD');
}

test('checks configured remote main and applies only the approved fast-forward', async t => {
    const folder = fixture(t);
    git(folder, 'init', '--initial-branch=main', 'upstream');
    const upstream = join(folder, 'upstream');
    writeFileSync(join(upstream, 'world.txt'), 'original');
    writeFileSync(join(upstream, '.gitignore'), 'notes.txt\n');
    const original = commit(upstream, 'Initial');
    git(folder, 'clone', '--origin', 'source', upstream, 'my checkout');
    const checkout = join(folder, 'my checkout');
    assert.deepEqual(checkUpdate(checkout), {});

    writeFileSync(join(upstream, 'world.txt'), 'updated');
    writeFileSync(join(upstream, 'notes.txt'), 'tracked upstream');
    git(upstream, 'add', '-f', 'notes.txt');
    const target = commit(upstream, 'Remote changes');
    const { update } = checkUpdate(checkout);
    assert.equal(update.target, target);
    assert.equal(git(checkout, 'rev-parse', 'HEAD'), original);

    await launchAtlas({
        address: 'http://127.0.0.1:1',
        checkout,
        chooseUpdate: () => 'Cancel',
        notify: assert.fail,
        open: assert.fail
    });
    assert.equal(git(checkout, 'rev-parse', 'HEAD'), original);

    const untracked = join(checkout, 'draft.txt');
    writeFileSync(untracked, 'local draft');
    assert.match(checkUpdate(checkout).notice, /local changes/);
    assert.throws(() => applyUpdate(checkout, update), /local changes/);
    assert.equal(readFileSync(untracked, 'utf8'), 'local draft');
    rmSync(untracked);

    git(checkout, 'switch', '-c', 'other-work');
    assert.match(checkUpdate(checkout).notice, /other-work/);
    git(checkout, 'switch', 'main');

    const ignored = join(checkout, 'notes.txt');
    writeFileSync(ignored, 'local notes');
    assert.throws(() => applyUpdate(checkout, update), /would be overwritten/);
    assert.equal(readFileSync(ignored, 'utf8'), 'local notes');
    rmSync(ignored);

    applyUpdate(checkout, update);
    assert.equal(git(checkout, 'rev-parse', 'HEAD'), target);
    assert.deepEqual(checkUpdate(checkout), {});

    writeFileSync(join(checkout, 'local.txt'), 'ahead');
    commit(checkout, 'Local changes');
    assert.match(checkUpdate(checkout).notice, /ahead/);

    writeFileSync(join(upstream, 'world.txt'), 'diverges');
    commit(upstream, 'More remote changes');
    assert.match(checkUpdate(checkout).notice, /diverged/);

    git(checkout, 'remote', 'set-url', 'source', join(folder, 'unavailable'));
    assert.match(checkUpdate(checkout).notice, /Could not check for updates/);
});

async function localAddress(t, handler) {
    const server = createServer(handler).listen(0, '127.0.0.1');
    await once(server, 'listening');
    t.after(() => server.close());
    return { address: `http://127.0.0.1:${server.address().port}`, server };
}

test('launches, reuses, updates, stops and restarts Atlas from a path with spaces', async t => {
    const folder = fixture(t);
    const upstream = join(folder, 'upstream');
    const checkout = join(folder, 'my atlas checkout');
    const atlas = join(upstream, '.github', 'lore-atlas');
    mkdirSync(atlas, { recursive: true });
    const source = fileURLToPath(new URL('.', import.meta.url));
    for (const file of readdirSync(source).filter(name => /\.(mjs|html|json)$/.test(name))) {
        copyFileSync(join(source, file), join(atlas, file));
    }
    git(upstream, 'init', '--initial-branch=main');
    const original = commit(upstream, 'Atlas fixture');
    git(folder, 'clone', upstream, checkout);

    const { address, server } = await localAddress(t);
    await new Promise(resolve => server.close(resolve));
    const log = join(folder, 'logs', 'server.log');
    t.after(async () => {
        // Fixture removal can run first, but the live server keeps its identity.
        await stopAtlas(address, checkout);
    });

    let opened;
    const options = {
        address, checkout, log, chooseUpdate: assert.fail, notify: assert.fail,
        open: url => { opened = url; }
    };
    await launchAtlas(options);
    assert.equal(opened, address + '/');
    const first = await findAtlas(address, checkout);
    for (const file of ['technique-design.mjs', 'technique-surface.mjs', 'technique-workshop.mjs']) {
        const response = await fetch(`${opened}${file}`);
        assert.equal(response.status, 200, file);
        assert.match(response.headers.get('content-type'), /^text\/javascript\b/, file);
        assert.equal(await response.text(), readFileSync(join(atlas, file), 'utf8'), file);
    }
    await ensureAtlas(address, checkout, log);
    assert.deepEqual(await findAtlas(address, checkout), first);
    await assert.rejects(() => stopAtlas(address, join(checkout, 'other checkout')), /already running from/);

    const denied = await fetch(address + LAUNCHER_PATH, {
        method: 'POST',
        headers: { Origin: 'https://another.example', 'X-Lore-Atlas-Instance': first.instance }
    });
    assert.equal(denied.status, 403);

    appendFileSync(join(atlas, 'workspace.html'), '\n<!-- Atlas update fixture -->');
    const target = commit(upstream, 'Change an Atlas asset');
    await launchAtlas({ ...options, chooseUpdate: () => 'No' });
    assert.equal(git(checkout, 'rev-parse', 'HEAD'), original);
    assert.deepEqual(await findAtlas(address, checkout), first);
    await launchAtlas({ ...options, chooseUpdate: () => 'Yes' });
    assert.equal(git(checkout, 'rev-parse', 'HEAD'), target);
    const updated = await findAtlas(address, checkout);
    assert.notEqual(updated.instance, first.instance);
    assert.match(await (await fetch(address)).text(), /Atlas update fixture/);

    assert.equal(await stopAtlas(address, checkout), true);
    assert.equal(await stopAtlas(address, checkout), false);
    git(checkout, 'remote', 'set-url', 'origin', join(folder, 'unavailable'));
    await launchAtlas({
        ...options,
        notify: message => assert.match(message, /Could not check for updates/)
    });
    assert.notEqual((await findAtlas(address, checkout)).instance, updated.instance);
    assert.equal(await stopAtlas(address, checkout), true);

    rmSync(join(checkout, '.github', 'lore-atlas', 'serve.mjs'));
    await assert.rejects(() => ensureAtlas(address, checkout, log), /could not start/);
    assert.match(readFileSync(log, 'utf8'), /MODULE_NOT_FOUND/);
});

test('leaves an unrelated service alone', async t => {
    const { address } = await localAddress(t, (request, response) => response.end('Unrelated'));
    await assert.rejects(() => ensureAtlas(address, 'unused', 'unused'), /did not identify/);
    await assert.rejects(() => stopAtlas(address, 'unused'), /did not identify/);
    assert.equal(await (await fetch(address)).text(), 'Unrelated');
});
