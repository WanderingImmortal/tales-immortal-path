import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, openSync, closeSync, realpathSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ATLAS_ADDRESS, ATLAS_PORT, ATLAS_SERVICE, LAUNCHER_PATH } from './launcher-address.mjs';

const gitOperationPaths = [
    'MERGE_HEAD', 'CHERRY_PICK_HEAD', 'REVERT_HEAD', 'rebase-merge', 'rebase-apply',
    'sequencer', 'BISECT_START'
];

function git(checkout, args, timeout = 5000) {
    const result = spawnSync('git', ['-c', 'credential.interactive=never', ...args], {
        cwd: checkout,
        encoding: 'utf8',
        env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'Never' },
        timeout,
        windowsHide: true
    });
    return {
        code: result.status,
        out: result.stdout?.trim() ?? '',
        error: result.error?.code === 'ENOENT'
            ? 'Git is unavailable. Install Git for Windows and add it to PATH for update checks.'
            : result.error?.message ?? result.stderr?.trim() ?? ''
    };
}

function readGit(checkout, ...args) {
    const result = git(checkout, args);
    if (result.code !== 0) throw new Error(result.error || 'Git could not read this checkout.');
    return result.out;
}

function updateSnapshot(checkout) {
    const branch = readGit(checkout, 'rev-parse', '--abbrev-ref', 'HEAD');
    if (branch !== 'main') throw new Error(`This checkout is on ${branch === 'HEAD' ? 'a detached revision' : branch}. Updates are available from a clean main checkout.`);

    const operationPaths = readGit(checkout, 'rev-parse', '--path-format=absolute',
        ...gitOperationPaths.flatMap(path => ['--git-path', path]));
    if (operationPaths.split('\n').some(path => existsSync(path.trimEnd()))) {
        throw new Error('A Git operation is in progress. Finish it in your development tools before using the launcher to update.');
    }
    if (readGit(checkout, '--no-optional-locks', 'status', '--porcelain=v1', '--untracked-files=all', '--ignore-submodules=none')) {
        throw new Error('This checkout has local changes. Finish your work or use a separate clean main checkout to update.');
    }

    const remote = git(checkout, ['config', '--get', 'branch.main.remote']).out;
    const mergeRef = git(checkout, ['config', '--get', 'branch.main.merge']).out;
    const upstream = git(checkout, ['rev-parse', '--symbolic-full-name', '@{upstream}']).out;
    if (!remote || remote === '.' || mergeRef !== 'refs/heads/main' || !upstream.startsWith('refs/remotes/')) {
        throw new Error('This checkout has no configured remote main branch. Use a main checkout that tracks its remote.');
    }
    return { head: readGit(checkout, 'rev-parse', 'HEAD'), remote, upstream };
}

export function checkUpdate(checkout) {
    try {
        const snapshot = updateSnapshot(checkout);
        const { head, remote, upstream } = snapshot;
        const fetched = git(checkout, [
            'fetch', '--no-tags', '--no-recurse-submodules', '--no-write-fetch-head',
            '--', remote, `refs/heads/main:${upstream}`
        ], 15000);
        if (fetched.code !== 0) {
            return { notice: `Could not check for updates. Check your internet connection or Git access.\n\n${fetched.error}` };
        }
        const target = readGit(checkout, 'rev-parse', upstream);
        if (head === target) return {};

        const ancestor = (older, newer) => {
            const result = git(checkout, ['merge-base', '--is-ancestor', older, newer]);
            if (result.code === 0 || result.code === 1) return result.code === 0;
            throw new Error(result.error || 'Git could not compare the local and remote versions.');
        };
        if (ancestor(head, target)) return { update: { ...snapshot, target } };
        if (ancestor(target, head)) {
            return { notice: 'Local main has commits ahead of remote main. Review them in your development tools before updating.' };
        }
        return { notice: 'Local and remote main have diverged. Review both histories in your development tools before updating.' };
    } catch (error) {
        return { notice: `Update skipped.\n\n${error.message}` };
    }
}

export function applyUpdate(checkout, update) {
    const current = updateSnapshot(checkout);
    if (current.head !== update.head || current.remote !== update.remote ||
        current.upstream !== update.upstream || readGit(checkout, 'rev-parse', current.upstream) !== update.target) {
        throw new Error('The checkout or remote revision changed after the update check. Launch again to review the latest update.');
    }
    readGit(checkout, '-c', 'submodule.recurse=false', 'merge', '--ff-only', '--no-autostash',
        '--no-overwrite-ignore', update.target);
}

async function request(address, path, options) {
    return fetch(address + path, {
        ...options,
        redirect: 'error',
        // An open Atlas tab can be running the local Git evidence check.
        signal: AbortSignal.timeout(30000),
        headers: { Connection: 'close', ...options?.headers }
    });
}

export async function findAtlas(address, checkout) {
    let response;
    try {
        response = await request(address, LAUNCHER_PATH);
    } catch (error) {
        if (error.cause?.code === 'ECONNREFUSED') return null;
        if (error.name === 'TimeoutError') {
            throw new Error(`The service at ${address} did not respond in time. If Lore Atlas is checking its sources, wait for it to finish and try again.`);
        }
        throw new Error(`The service at ${address} did not identify itself as Lore Atlas. Close it using its own controls and try again.`);
    }
    const identity = response.ok ? await response.json().catch(() => null) : null;
    if (identity?.service !== ATLAS_SERVICE || typeof identity.checkout !== 'string' ||
        typeof identity.instance !== 'string' || !/^[0-9a-f-]{36}$/.test(identity.instance)) {
        throw new Error(`The service at ${address} did not identify itself as Lore Atlas. Close it using its own controls and try again. For an older Atlas started in a terminal, press Ctrl+C in that terminal.`);
    }
    if (identity.checkout !== checkout) {
        throw new Error(`Lore Atlas is already running from:\n${identity.checkout}\n\nRun the shortcut installer from that checkout and use Stop Lore Atlas, or close its original terminal.`);
    }
    return identity;
}

export async function stopAtlas(address, checkout) {
    const identity = await findAtlas(address, checkout);
    if (!identity) return false;
    const response = await request(address, LAUNCHER_PATH, {
        method: 'POST',
        headers: { 'X-Lore-Atlas-Instance': identity.instance }
    });
    if (response.status !== 204) throw new Error('Lore Atlas changed while stopping. Try the stop shortcut again.');
    const deadline = Date.now() + 5000;
    while (Date.now() < deadline) {
        if (!await findAtlas(address, checkout)) return true;
        await delay(100);
    }
    throw new Error('Lore Atlas is still listening. Wait a moment and try the stop shortcut again.');
}

export async function ensureAtlas(address, checkout, log) {
    if (!await findAtlas(address, checkout)) {
        mkdirSync(dirname(log), { recursive: true });
        const output = openSync(log, 'w');
        let child;
        try {
            child = spawn(process.execPath, [join(checkout, '.github', 'lore-atlas', 'serve.mjs'), new URL(address).port], {
                cwd: checkout,
                detached: true,
                windowsHide: true,
                stdio: ['ignore', output, output]
            });
        } finally {
            closeSync(output);
        }
        let startError;
        child.on('error', error => { startError = error; });
        child.unref();
        const deadline = Date.now() + 10000;
        while (!await findAtlas(address, checkout)) {
            if (startError || child.exitCode !== null || child.signalCode !== null || Date.now() >= deadline) {
                throw new Error(`Lore Atlas could not start. Check the server log, then try again.\n\n${log}`);
            }
            await delay(100);
        }
    }

    const pages = await Promise.allSettled(['/', '/api/atlas'].map(path => request(address, path, { method: 'HEAD' })));
    if (pages.some(page => page.status === 'rejected' || !page.value.ok)) {
        throw new Error(`Lore Atlas answered but could not read its files. Use the stop shortcut, check your checkout and try again.\n\nServer log (shortcut launches): ${log}`);
    }
}

export async function launchAtlas({ address, checkout, log, chooseUpdate, notify, open }) {
    const { update, notice } = checkUpdate(checkout);
    if (notice) notify(`${notice}\n\nChoose OK to open the currently installed Lore Atlas.`);
    if (update) {
        const choice = chooseUpdate();
        if (choice === 'Cancel') return;
        if (choice === 'Yes') {
            await stopAtlas(address, checkout);
            try {
                applyUpdate(checkout, update);
            } catch (error) {
                notify(`The update could not be applied.\n\n${error.message}\n\nChoose OK to open the current checkout.`);
            }
        }
    }
    await ensureAtlas(address, checkout, log);
    open(address + '/');
}

function powershell(command, values = {}) {
    const result = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', command], {
        encoding: 'utf8',
        env: { ...process.env, ...values },
        windowsHide: true
    });
    if (result.status !== 0) throw new Error(result.error?.message || result.stderr?.trim() || 'Windows PowerShell could not complete the action.');
    return result.stdout.trim();
}

function dialog(message, buttons = 'OK', icon = 'Information') {
    const defaultButton = buttons === 'YesNoCancel' ? 'Button2' : 'Button1';
    return powershell([
        '$ErrorActionPreference = "Stop"',
        'Add-Type -AssemblyName System.Windows.Forms',
        `[System.Windows.Forms.MessageBox]::Show($env:LORE_ATLAS_MESSAGE, "Wandering Immortal Lore Atlas", "${buttons}", "${icon}", "${defaultButton}", "DefaultDesktopOnly")`
    ].join('; '), { LORE_ATLAS_MESSAGE: message });
}

async function main(mode) {
    if (process.platform !== 'win32') throw new Error('Use the Windows shortcut on Windows. On this computer, run node .github/lore-atlas/serve.mjs.');
    const lock = createServer(socket => socket.end());
    try {
        await new Promise((resolve, reject) => {
            lock.once('error', reject);
            lock.listen(`\\\\.\\pipe\\${ATLAS_SERVICE}-${ATLAS_PORT}`, resolve);
        });
        const checkout = realpathSync.native(fileURLToPath(new URL('../../', import.meta.url)));
        const address = ATLAS_ADDRESS;
        if (mode === 'stop') {
            const stopped = await stopAtlas(address, checkout);
            dialog(stopped ? 'Lore Atlas has stopped. You can close its browser tabs.' : 'Lore Atlas is already stopped.');
        } else {
            await launchAtlas({
                address,
                checkout,
                log: join(process.env.LOCALAPPDATA || tmpdir(), 'Wandering Immortal Lore Atlas', 'server.log'),
                chooseUpdate: () => dialog(
                    'A Lore Atlas repository update is available.\n\nYes: Update and launch.\nNo: Launch the installed version.\nCancel: Close the launcher.',
                    'YesNoCancel', 'Question'
                ),
                notify: message => dialog(message),
                open: url => powershell('$ErrorActionPreference = "Stop"; Start-Process -FilePath $env:LORE_ATLAS_URL', { LORE_ATLAS_URL: url })
            });
        }
    } catch (error) {
        dialog(error.code === 'EADDRINUSE' ? 'Another Lore Atlas shortcut is already running. Finish that action and try again.' : error.message,
            'OK', 'Error');
    } finally {
        if (lock.listening) lock.close();
    }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    main(process.argv[2]).catch(error => {
        console.error(error.message);
        process.exitCode = 1;
    });
}
