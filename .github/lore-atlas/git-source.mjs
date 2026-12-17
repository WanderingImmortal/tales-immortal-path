import { execFileSync } from 'node:child_process';
import { readFileSync, realpathSync } from 'node:fs';
import { isAbsolute, relative, resolve } from 'node:path';

export function openRepository(root) {
    const env = { ...process.env, GIT_NO_LAZY_FETCH: '1', GIT_OPTIONAL_LOCKS: '0' };
    function git(...args) {
        return execFileSync('git', args, {
            cwd: root, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
            timeout: 8000, maxBuffer: 8 * 1024 * 1024, windowsHide: true
        });
    }

    function optional(...args) {
        try {
            return git(...args);
        } catch {
            return null;
        }
    }

    function workingFile(path) {
        try {
            const directory = realpathSync(root);
            const file = realpathSync(resolve(directory, path));
            const within = relative(directory, file);
            if (!within || within.startsWith('..') || isAbsolute(within)) return null;
            return readFileSync(file, 'utf8');
        } catch (error) {
            if (['ENOENT', 'ENOTDIR', 'EISDIR'].includes(error.code)) return null;
            throw error;
        }
    }

    const diffs = new Map();
    const untracked = () => (git('ls-files', '-z', '--others', '--exclude-standard', '--', 'docs/')).split('\0').filter(Boolean);
    function changes(revision, current) {
        const key = `${revision}:${current ?? ''}`;
        if (diffs.has(key)) return diffs.get(key);
        const lines = git('diff', '--name-status', '-z', '--find-renames', revision, ...(current ? [current] : []), '--').split('\0');
        const entries = [];
        for (let index = 0; lines[index];) {
            const status = lines[index++][0];
            const path = lines[index++];
            if (status === 'R' || status === 'C') entries.push({ status, previous: path, path: lines[index++] });
            else entries.push({ status, path });
        }
        if (!current) entries.push(...untracked().map(path => ({ status: 'A', path })));
        diffs.set(key, entries);
        return entries;
    }

    const revisions = new Map();
    function commit(revision) {
        if (!revisions.has(revision)) {
            revisions.set(revision, optional('rev-parse', '--verify', '--end-of-options', `${revision}^{commit}`)?.trim() || null);
        }
        return revisions.get(revision);
    }
    const blobs = new Map();
    return {
        head: commit('HEAD'), commit, changes,
        contains(revision) {
            return optional('merge-base', '--is-ancestor', revision, 'HEAD') !== null;
        },
        blob(revision, path) {
            const key = `${revision ?? ''}:${path}`;
            if (!blobs.has(key)) blobs.set(key, revision ? optional('show', `${revision}:${path}`) : workingFile(path));
            return blobs.get(key);
        }
    };
}
