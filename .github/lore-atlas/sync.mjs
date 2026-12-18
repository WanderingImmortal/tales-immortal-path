import { execFileSync } from 'node:child_process';
import { readFile, mkdir, rename, writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { openRepository } from './git-source.mjs';
import { compareSource, hash, registryEntry } from './source-review.mjs';
import { chronologyConflicts, isHistorical, timeRelations } from './chronology.mjs';

const directory = new URL('./', import.meta.url);
const root = fileURLToPath(new URL('../../', directory));
const atlasPath = '.github/lore-atlas/atlas.json';
const cache = new URL('.cache/drafts.json', directory);
const remote = 'WanderingImmortal/tales-immortal-path';

function claimEndpoints(claim) {
    return [claim.subject, claim.object.entity].filter(Boolean);
}

function affected(data, sourceIds, entityIds, claimIds) {
    const fromSource = item => item.evidence?.some(ref => sourceIds.includes(ref.source));
    const issues = data.issues.filter(fromSource);
    const claims = data.claims.filter(claim => fromSource(claim) || claimIds.includes(claim.id));
    const entities = new Set([
        ...entityIds, ...claims.flatMap(claimEndpoints), ...issues.flatMap(issue => issue.subjects),
        ...data.entities.filter(entity => entity.aliases?.some(fromSource) ||
            entity.externalIds?.some(ref => sourceIds.includes(ref.source))).map(entity => entity.id)
    ]);
    const direct = new Set([...claimIds, ...claims.map(claim => claim.id)]);
    const dependents = data.claims.filter(claim => !direct.has(claim.id) &&
        ([...claimEndpoints(claim), claim.time?.startEvent, claim.time?.endEvent, claim.time?.era,
            ...(claim.time?.eraPlacement?.eras ?? []),
            ...(claim.time?.relative ?? []).map(item => item.target), claim.qualifiers?.allegiance].some(id => entities.has(id)) ||
            claim.supersedes?.some(id => direct.has(id)) ||
            claim.issues?.some(id => issues.some(issue => issue.id === id))));
    const cultivation = {
        profiles: [], issues: []
    };
    if (data.cultivation) {
        const touches = ids => ids.some(id => direct.has(id));
        const profiles = new Set();
        for (const ladder of data.cultivation.ladders) {
            const pathChanged = touches(ladder.claimIds) || entities.has(ladder.path);
            if (pathChanged) profiles.add(ladder.path);
            for (const member of ladder.members) {
                if (touches(member.claimIds) || entities.has(member.entity)) {
                    profiles.add(member.entity);
                    profiles.add(ladder.path);
                }
            }
            for (const route of ladder.transitions) {
                if (touches(route.claimIds) || route.challenges?.some(challenge => touches(challenge.claimIds)) ||
                    entities.has(route.id)) {
                    profiles.add(route.id);
                    profiles.add(route.from);
                    profiles.add(route.to);
                    profiles.add(ladder.path);
                }
            }
        }
        for (const [id, facets] of Object.entries(data.cultivation.facetClaims)) {
            if (touches(Object.values(facets).flat())) profiles.add(id);
        }
        cultivation.profiles = [...profiles].sort();
        cultivation.issues = data.cultivation.issueLinks.filter(link =>
            sourceIds.includes(link.finding) || touches(link.claimIds) || issues.some(issue => issue.id === link.issue))
            .map(link => link.issue);
    }
    return {
        ...(cultivation.profiles.length || cultivation.issues.length ? { cultivation } : {}),
        entities: [...entities].sort(), claims: [...direct].sort(), issues: issues.map(issue => issue.id),
        dependentClaims: dependents.map(claim => claim.id).sort(),
        sequences: (data.history?.sequences ?? []).filter(sequence => fromSource(sequence) ||
            sequence.events.some(id => entities.has(id))).map(sequence => sequence.id)
    };
}

export function validatePolicy(policy, entityIds) {
    if (!/^[a-f0-9]{40}$/.test(policy.coverageBaseline) ||
        !Array.isArray(policy.registryWatches) || !Array.isArray(policy.deferrals)) {
        throw new Error('Invalid Atlas maintenance policy.');
    }
    const watchKeys = new Set();
    for (const watch of policy.registryWatches) {
        if (!/^[\w./-]+\.js$/.test(watch.path) || watch.path.startsWith('/') || watch.path.includes('..') ||
            !/^[a-f0-9]{40}$/.test(watch.revision) || !/^[A-Z][A-Z0-9_]+$/.test(watch.registry) ||
            !Object.keys(watch.entries ?? {}).length) {
            throw new Error(`Invalid registry watch for ${watch.path}.`);
        }
        for (const [key, ids] of Object.entries(watch.entries)) {
            const watchKey = `${watch.path}:${watch.registry}.${key}`;
            if (watchKeys.has(watchKey) || !/^\w+$/.test(key) || !Array.isArray(ids) ||
                !ids.length || ids.some(id => !entityIds.has(id))) throw new Error(`Invalid watch entry ${watchKey}.`);
            watchKeys.add(watchKey);
        }
    }
    const deferredIds = new Set();
    for (const entry of policy.deferrals) {
        if (!/^[a-z-]+:[a-f0-9]{16}$/.test(entry.finding) || deferredIds.has(entry.finding) ||
            !entry.reason?.trim() || !entry.scope?.trim()) {
            throw new Error('A deferral needs a unique finding ID, a reason, and affected scope.');
        }
        deferredIds.add(entry.finding);
    }
}

export function buildReport({ data, policy, repo, drafts = {}, base, now = new Date() }) {
    const findings = [];
    const sources = [];
    const indexChanges = { added: [], superseded: [] };
    const claimIds = new Set(data.claims.map(claim => claim.id));
    const activeClaimIds = new Set(data.claims.filter(claim => claim.disposition !== 'superseded').map(claim => claim.id));
    const coverageBase = base ? repo.commit(base) : repo.commit(policy.coverageBaseline);
    const recordedObservations = new Set();

    function add({ code, level, detail, version = '', key, sourceIds = [], entityIds = [], claimIds = [], path }) {
        const id = `${code}:${hash(`${key}\n${version}`).slice(0, 16)}`;
        const deferral = level === 'review' ? policy.deferrals.find(entry => entry.finding === id) : undefined;
        findings.push({ id, code, level, detail, sourceIds, path, ...affected(data, sourceIds, entityIds, claimIds), ...(deferral && { deferral }) });
    }

    if (!repo.head) {
        add({ code: 'checkout-unavailable', level: 'unavailable', detail: 'No Git checkout was detected. Historical evidence and changes cannot be compared.', key: 'HEAD' });
    }
    for (const source of data.sources) {
        const record = { id: source.id, path: source.path, scope: source.owningScope ?? source.id,
            indexedRevision: source.revision, currentRevision: repo.head, ...(source.pr && { pr: source.pr }) };
        let current = repo.head ? { revision: null } : null;
        if (source.pr) {
            const observation = drafts[source.pr];
            const local = repo.commit(`refs/remotes/origin/pr/${source.pr}`);
            const merged = observation?.state === 'MERGED';
            const head = merged ? (observation.mergeCommit ?? repo.head) : (observation?.head ?? local);
            const mergedInCheckout = merged && head && repo.contains(head);
            record.currentRevision = mergedInCheckout ? repo.head : head;
            record.draftState = observation?.state ?? 'unknown';
            record.draftCheckedAt = observation?.checkedAt ?? null;
            current = head ? { revision: mergedInCheckout ? null : head } : null;

            if (!recordedObservations.has(source.pr)) {
                recordedObservations.add(source.pr);
                const target = data.sources.filter(item => item.pr === source.pr);
                const sourceIds = target.map(item => item.id);
                const key = `pr-${source.pr}`;
                if (observation?.state === 'UNAVAILABLE') {
                    add({ code: 'draft-unavailable', level: 'unavailable', key, sourceIds,
                        detail: `PR #${source.pr} metadata could not be refreshed. Any local draft comparison is an offline snapshot.` });
                }
                if (['MERGED', 'CLOSED'].includes(observation?.state)) {
                    add({ code: 'draft-lifecycle', level: 'review', key, sourceIds, version: `${observation.state}:${head}`,
                        detail: `PR #${source.pr} is ${observation.state.toLowerCase()}. Review the current owning source and preserve the indexed disposition unless explicitly approved.` });
                } else if (head && target.some(item => item.revision !== head)) {
                    add({ code: 'draft-advanced', level: 'info', key, sourceIds, version: head,
                        detail: `PR #${source.pr} has a different observed head. Review passage findings below; its indexed citations remain pinned.` });
                }
            }
        }

        const result = compareSource(repo, source, current, record);
        sources.push(record);
        if (result) {
            const onlyHistoricalClaims = result.level === 'review' &&
                data.claims.some(claim => claim.evidence.some(ref => ref.source === source.id)) &&
                !data.claims.some(claim => activeClaimIds.has(claim.id) && claim.evidence.some(ref => ref.source === source.id)) &&
                !data.issues.some(issue => issue.state === 'open' && issue.evidence.some(ref => ref.source === source.id)) &&
                !data.history?.sequences.some(sequence => sequence.evidence.some(ref => ref.source === source.id)) &&
                !data.entities.some(entity => entity.aliases?.some(alias => alias.evidence.some(ref => ref.source === source.id)) ||
                    entity.externalIds?.some(ref => ref.source === source.id));
            add({ ...result, level: onlyHistoricalClaims ? 'info' : result.level,
                detail: onlyHistoricalClaims ? `${result.detail} This citation supports superseded claims.` : result.detail,
                key: source.id, sourceIds: [source.id], path: record.currentPath ?? source.path });
        }
    }

    const watches = policy.registryWatches.flatMap(watch => Object.entries(watch.entries)
        .map(([key, entityIds]) => ({ ...watch, key, entityIds, revision: repo.commit(watch.revision) })));
    for (const entity of data.entities) {
        for (const item of entity.externalIds ?? []) {
            const source = data.sources.find(candidate => candidate.id === item.source);
            if (source?.channel === 'runtime') watches.push({
                path: source.path, registry: item.registry, key: item.key, entityIds: [entity.id],
                sourceId: source.id, revision: repo.commit(source.revision)
            });
        }
    }

    for (const watch of watches) {
        const key = `${watch.path}:${watch.registry}.${watch.key}`;
        const sourceIds = watch.sourceId ? [watch.sourceId] : [];
        const addWatch = (code, level, detail, version) => add({
            code, level, detail, version, key, sourceIds, path: watch.path, entityIds: watch.entityIds
        });
        if (!watch.revision || !repo.head) {
            addWatch('registry-unavailable', 'unavailable', `No baseline or checkout for ${key}.`);
            continue;
        }
        const old = registryEntry(repo.blob(watch.revision, watch.path), watch.registry, watch.key);
        const current = registryEntry(repo.blob(null, watch.path), watch.registry, watch.key);
        if (old === null) addWatch('registry-locator', 'review', `The baseline registry entry ${key} could not be located.`);
        else if (old !== current) addWatch('registry-changed', 'review',
            current === null ? `The runtime entry ${key} was removed or its locator no longer matches.`
                : `The runtime entry ${key} changed. Review the index and reachable behavior independently.`,
            current === null ? 'missing' : hash(current));
    }

    if (coverageBase && repo.head) {
        const indexedPaths = new Set(sources.flatMap(source => [source.path, source.currentPath]));
        for (const change of repo.changes(coverageBase)) {
            if (!['A','M','R'].includes(change.status) || !/^docs\/ideas\/.+\.md$/.test(change.path) ||
                change.path.endsWith('/README.md') || indexedPaths.has(change.path) || indexedPaths.has(change.previous)) continue;
            add({ code: 'coverage-candidate', level: 'coverage', key: change.path, path: change.path,
                detail: 'Changed topic note without a direct index citation. Review relevance when expanding coverage.' });
        }
        const previousText = repo.blob(coverageBase, atlasPath);
        if (previousText) {
            const previous = JSON.parse(previousText);
            const before = new Map(previous.claims.map(claim => [claim.id, claim]));
            for (const claim of data.claims) {
                const old = before.get(claim.id);
                if (!old) indexChanges.added.push(claim.id);
                else if (old.disposition !== 'superseded' && claim.disposition === 'superseded') indexChanges.superseded.push(claim.id);
            }
            for (const [code, ids, action] of [
                ['claim-indexed', indexChanges.added, 'added to the index'],
                ['claim-superseded', indexChanges.superseded, 'marked superseded']
            ]) {
                if (ids.length > 12) {
                    add({ code: `${code}-batch`, level: 'info', key: coverageBase, version: ids.join('\n'),
                        detail: `${ids.length} claims were ${action}. The sync JSON lists every claim ID under indexChanges.` });
                } else {
                    for (const id of ids) add({ code, level: 'info', key: id,
                        detail: `${id} was ${action}.`, claimIds: [id] });
                }
            }
            for (const old of previous.claims) {
                if (!claimIds.has(old.id)) add({
                    code: 'claim-removed', level: 'review', key: old.id,
                    detail: `${old.id} was removed. Review history and dependent records.`,
                    entityIds: claimEndpoints(old), claimIds: [old.id]
                });
            }
        }
    } else if (repo.head) {
        add({ code: 'coverage-base-unavailable', level: 'unavailable', key: base ?? policy.coverageBaseline,
            detail: 'The coverage comparison base is unavailable. Existing pinned passages are checked independently.' });
    }

    const events = new Set(data.entities.filter(isHistorical).map(entity => entity.id));
    for (const conflict of chronologyConflicts(timeRelations(data.claims, events))) {
        const claimIds = [...new Set(conflict.edges.map(edge => edge.claim.id))].sort();
        const version = conflict.edges.map(edge => JSON.stringify([edge.claim.id, edge.subject, edge.relation, edge.target, edge.certainty])).sort().join('\n');
        add({ code: 'history-order-conflict', level: 'review', key: conflict.kind, version,
            detail: conflict.kind === 'cycle' ? 'Relative timing claims form a cycle.' : 'Timing claims give both overlap and precedence.',
            entityIds: conflict.ids, claimIds, sourceIds: [...new Set(conflict.edges.flatMap(edge => edge.claim.evidence.map(ref => ref.source)))] });
    }

    const counts = Object.fromEntries(['review','structural','unavailable','coverage','info'].map(level =>
        [level, findings.filter(finding => finding.level === level && !finding.deferral).length]));
    counts.deferred = findings.filter(finding => finding.deferral).length;
    return {
        checkedAt: now.toISOString(), currentRevision: repo.head, indexDigest: hash(JSON.stringify(data)),
        coverageBase, coverage: 'Partial by design',
        sources, findings, counts, indexChanges
    };
}

export function formatReport(report) {
    const output = [
        `Lore Atlas synchronisation · ${report.checkedAt}`,
        `Checkout ${report.currentRevision ?? 'unavailable'} (working tree included)`,
        `Index ${report.indexDigest.slice(0, 12)} · Coverage ${report.coverage.toLowerCase()} · Comparison base ${report.coverageBase ?? 'unavailable'}`,
        `${report.counts.structural} structural · ${report.counts.review} review · ${report.counts.unavailable} unavailable · ${report.counts.coverage} coverage · ${report.counts.info} informational · ${report.counts.deferred} deferred`,
        '', 'Evidence revisions'
    ];
    for (const source of report.sources) {
        const locator = source.indexedLines ? `:${source.indexedLines.start}–${source.indexedLines.end}` : '';
        const state = source.pr
            ? ` · PR #${source.pr} ${source.draftState}${source.draftCheckedAt ? ` as of ${source.draftCheckedAt}` : ' (offline lifecycle unknown)'}` : '';
        output.push(`  ${source.status.padEnd(11)} ${source.id} · ${source.path}${locator}${source.section ? ` · ${source.section}` : ''}`);
        const location = source.currentLines ? ` · ${source.currentPath}:${source.currentLines.start}–${source.currentLines.end}`
            : source.currentSectionLine ? ` · near ${source.currentPath}:${source.currentSectionLine}` : '';
        output.push(`               indexed ${source.indexedRevision} → current ${source.currentRevision ?? 'unavailable'}${location}${state}${source.outsideExcerptChanged ? ' · other lines changed' : ''}`);
    }
    for (const finding of report.findings) {
        output.push('', `[${finding.deferral ? 'deferred' : finding.level}] ${finding.id} · ${finding.path ?? finding.sourceIds.join(', ')}`, finding.detail);
        if (finding.entities.length) output.push(`  Entities/events ${finding.entities.join(', ')}`);
        if (finding.claims.length) output.push(`  Cited claims ${finding.claims.join(', ')}`);
        if (finding.issues.length) output.push(`  Cited gaps ${finding.issues.join(', ')}`);
        if (finding.dependentClaims.length) output.push(`  Related claims to inspect ${finding.dependentClaims.join(', ')}`);
        if (finding.cultivation?.profiles.length) output.push(`  Cultivation profiles ${finding.cultivation.profiles.join(', ')}`);
        if (finding.cultivation?.issues.length) output.push(`  Cultivation questions ${finding.cultivation.issues.join(', ')}`);
        if (finding.sequences.length) output.push(`  Historical sequences ${finding.sequences.join(', ')}`);
        if (finding.deferral) output.push(`  Scope ${finding.deferral.scope} · Reason ${finding.deferral.reason}`);
    }
    return output.join('\n');
}

async function readJson(path, fallback) {
    try {
        return JSON.parse(await readFile(path, 'utf8'));
    } catch (error) {
        if (error.code === 'ENOENT' && fallback !== undefined) return fallback;
        throw error;
    }
}

async function refreshDrafts(data) {
    const drafts = {};
    for (const number of new Set(data.sources.map(source => source.pr).filter(Boolean))) {
        const checkedAt = new Date().toISOString();
        try {
            const response = JSON.parse(execFileSync('gh', ['pr', 'view', String(number), '-R', remote,
                '--json', 'state,headRefOid,mergeCommit'], {
                encoding: 'utf8', timeout: 15000, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true
            }));
            drafts[number] = { checkedAt, state: response.state, head: response.headRefOid, mergeCommit: response.mergeCommit?.oid };
        } catch {
            drafts[number] = { checkedAt, state: 'UNAVAILABLE' };
        }
    }
    await mkdir(new URL('.cache/', directory), { recursive: true });
    const temporary = new URL(`.cache/drafts-${process.pid}.json`, directory);
    await writeFile(temporary, JSON.stringify(drafts, null, 2) + '\n');
    await rename(temporary, cache);
    return drafts;
}

export async function checkSync({ refresh = false, base } = {}) {
    const [data, policy] = await Promise.all([readJson(new URL('atlas.json', directory)), readJson(new URL('maintenance.json', directory))]);
    validatePolicy(policy, new Set(data.entities.map(entity => entity.id)));
    const drafts = refresh ? await refreshDrafts(data) : await readJson(cache, {});
    const repo = openRepository(root);
    return buildReport({ data, policy, repo, drafts, base });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    try {
        const args = process.argv.slice(2);
        let base;
        for (let index = 0; index < args.length; index++) {
            const flag = args[index];
            if (flag === '--base' && args[index + 1] && !args[index + 1].startsWith('-')) base = args[++index];
            else if (!['--json','--refresh-drafts'].includes(flag)) throw new Error('Usage: node .github/lore-atlas/sync.mjs [--base <revision>] [--json] [--refresh-drafts]');
        }
        const report = await checkSync({ base, refresh: args.includes('--refresh-drafts') });
        console.log(args.includes('--json') ? JSON.stringify(report, null, 2) : formatReport(report));
        if (report.counts.structural) process.exitCode = 1;
    } catch (error) {
        console.error(error.message);
        process.exitCode = 1;
    }
}
