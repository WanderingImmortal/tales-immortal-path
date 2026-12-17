import assert from 'node:assert/strict';
import childProcess, { execFileSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { openRepository } from './git-source.mjs';
import { loadFocus, makeModel, saveFocus } from './model.mjs';
import { buildReport } from './sync.mjs';
import { validateAtlas } from './validate.mjs';

const doc = 'docs/ideas/war.md';
const indexPath = '.github/lore-atlas/atlas.json';
const opening = '# War\n\n## Passage\n';
const ending = '\n## Other material\n\nOther prose.\n';
const text = `${opening}The gate held.\nTwo armies withdrew.\n${ending}`;
const registry = 'const FACTION_DEFINITIONS = {\n    sword: {\n        name: "Sword",\n    },\n    other: {\n        name: "Other",\n    },\n};\n';

function fixture(t) {
    const root = mkdtempSync(join(tmpdir(), 'atlas-sync-'));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    const git = (...args) => execFileSync('git', ['-c','user.name=Atlas test','-c','user.email=atlas@example.test', ...args],
        { cwd: root, encoding: 'utf8' }).trim();
    function write(path, body) {
        mkdirSync(dirname(join(root,path)), { recursive: true });
        writeFileSync(join(root,path), body);
    }
    function commit(message) {
        git('add','-A');
        git('commit','-qm',message);
        return git('rev-parse','HEAD');
    }
    git('init', '-q', '-b', 'main');
    write(doc, text);
    write('data.js', registry);
    write('game.js', 'const irrelevant = true;\n');
    const revision = commit('Evidence');
    const data = {
        schemaVersion: 1,
        sources: [{ id: 'src.war', channel: 'main_note', path: doc, revision, lines: { start: 3, end: 5 }, availability: 'verified' }],
        entities: [
            { id: 'event.siege', kind: 'event', label: 'Siege' },
            { id: 'person.defender', kind: 'person', label: 'Defender' },
            { id: 'org.sword', kind: 'faction', label: 'Sword' }
        ],
        claims: [
            { id: 'claim.siege', subject: 'event.siege', predicate: 'overview', object: { value: 'Held.' },
                disposition: 'approved', truth: 'asserted', visibility: { level: 'public' },
                evidence: [{ source: 'src.war', role: 'approval' }] },
            { id: 'claim.participation', subject: 'person.defender', predicate: 'participates_in', object: { entity: 'event.siege' },
                disposition: 'approved', truth: 'asserted', visibility: { level: 'private' },
                evidence: [{ source: 'src.related', role: 'approval' }] }
        ],
        issues: []
    };
    data.sources.push({ id: 'src.related', channel: 'main_note', path: doc, revision, lines: { start: 7, end: 9 }, availability: 'verified' });
    write(indexPath, JSON.stringify(data));
    const base = commit('Record baseline');
    const policy = {
        coverageBaseline: base,
        registryWatches: [{ path: 'data.js', revision: base, registry: 'FACTION_DEFINITIONS', entries: { sword: ['org.sword'] } }],
        deferrals: []
    };
    return {
        data, policy, root, write, commit, git,
        report: options => buildReport({ data, policy, repo: openRepository(root), ...options })
    };
}

test('Sync hides background Git and explicit GitHub CLI consoles on Windows', async t => {
    const f = fixture(t);
    f.data.sources[1].pr = 42;
    f.write(indexPath, JSON.stringify(f.data));
    f.write('.github/lore-atlas/maintenance.json', JSON.stringify(f.policy));
    const directory = join(f.root, '.github', 'lore-atlas');
    for (const module of ['sync.mjs', 'git-source.mjs', 'source-review.mjs', 'chronology.mjs']) {
        copyFileSync(new URL(module, import.meta.url), join(directory, module));
    }
    const { checkSync } = await import(pathToFileURL(join(directory, 'sync.mjs')));
    const commands = [];
    const run = execFileSync;
    t.mock.method(childProcess, 'execFileSync', (file, args, options) => {
        commands.push({ file, windowsHide: options.windowsHide, stdio: options.stdio });
        if (file === 'gh') return JSON.stringify({ state: 'OPEN', headRefOid: f.data.sources[1].revision });
        return run(file, args, options);
    });
    syncBuiltinESMExports();
    try {
        const automatic = await checkSync();
        assert.equal(automatic.sources[0].status, 'current');
        assert.ok(commands.some(command => command.file === 'git'));
        assert.ok(commands.every(command => command.file !== 'gh'));

        const refreshed = await checkSync({ refresh: true });
        assert.equal(refreshed.sources[1].draftState, 'OPEN');
        assert.equal(refreshed.sources[1].status, 'current');
        assert.equal(commands.filter(command => command.file === 'gh').length, 1);
        for (const command of commands) {
            assert.equal(command.windowsHide, true, command.file);
            assert.deepEqual(command.stdio, ['ignore', 'pipe', 'pipe'], command.file);
        }
    } finally {
        t.mock.restoreAll();
        syncBuiltinESMExports();
    }
});

test('a substantive passage edit cites its affected event and adjacent claims, and a scoped deferral expires', t => {
    const f = fixture(t);
    f.write(doc, text.replace('The gate held.', 'The gate fell.'));
    const report = f.report();
    const finding = report.findings.find(item => item.code === 'evidence-changed');
    assert.deepEqual(finding.claims, ['claim.siege']);
    assert.deepEqual(finding.entities, ['event.siege']);
    assert.deepEqual(finding.dependentClaims, ['claim.participation']);
    assert.equal(report.sources[0].indexedRevision, f.data.sources[0].revision);
    assert.equal(f.report().counts.review, 1);
    f.policy.deferrals.push({ finding: finding.id, scope: 'Tianjing account', reason: 'Compare both chronicles.' });
    assert.equal(f.report().counts.deferred, 1);
    assert.equal(f.report().counts.review, 0);
    f.write(doc, text.replace('The gate held.', 'The gate briefly reopened.'));
    assert.equal(f.report().counts.deferred, 0);
    assert.equal(f.report().counts.review, 1);
});

test('historical evidence and a contested sequence are indexed in dependency review', t => {
    const f = fixture(t);
    f.data.entities.push({ id: 'event.surrender', kind: 'agreement', label: 'Surrender' });
    f.data.history = { eraOrder: [], sequences: [{ id: 'history.war', label: 'War',
        events: ['event.siege', 'event.surrender'], evidence: [{ source: 'src.war', role: 'supports' }] }] };
    const order = {
        id: 'claim.surrender-order', subject: 'event.surrender', predicate: 'chronology', object: { value: 'Order of the surrender.' },
        disposition: 'designed', truth: 'asserted', visibility: { level: 'public' },
        evidence: [{ source: 'src.war', role: 'supports' }], time: { relative: [{ relation: 'after', target: 'event.siege', certainty: 'asserted' }] }
    };
    f.data.claims.push(order);
    f.write(doc, text.replace('Two armies withdrew.', 'Only the first army withdrew.'));
    const stale = f.report().findings.find(item => item.code === 'evidence-changed');
    assert.ok(stale.claims.includes(order.id));
    assert.deepEqual(stale.sequences, ['history.war']);

    f.data.claims.push({ ...order, id: 'claim.surrender-alternative', disposition: 'provisional',
        time: { relative: [{ relation: 'before', target: 'event.siege', certainty: 'proposed' }] } });
    const conflict = f.report().findings.find(item => item.code === 'history-order-conflict');
    assert.equal(conflict.level, 'review');
    assert.ok(conflict.claims.includes('claim.surrender-alternative'));
    assert.deepEqual(conflict.sequences, ['history.war']);
});

test('unrelated prose and shifted lines preserve evidence without stale warnings', t => {
    const f = fixture(t);
    f.write(doc, text + '\nExtra appendix prose.\n');
    let report = f.report();
    assert.equal(report.counts.review, 0);
    assert.equal(report.sources[0].outsideExcerptChanged, true);
    f.write(doc, text.replace(opening, '# War\n\nIntroduction.\n\n## Passage\n'));
    report = f.report();
    assert.equal(report.counts.review, 0);
    assert.equal(report.sources[0].status, 'relocated');
    assert.equal(report.sources[0].currentLines.start, 5);
    assert.ok(report.findings.some(item => item.code === 'evidence-moved'));
});

test('whole sections can move and a heading change leaves its pinned locator intact', t => {
    const f = fixture(t);
    f.data.sources[0].section = 'Passage';
    delete f.data.sources[0].lines;
    f.write(doc, '# War\n\n## Other material\n\nOther prose.\n\n## Passage\nThe gate held.\nTwo armies withdrew.\n');
    const report = f.report();
    assert.equal(report.sources[0].currentLines.start, 7);
    assert.equal(report.counts.review, 0);
    assert.equal(report.counts.structural, 0);
});

test('renames are located in committed and unstaged work, and removals require review', t => {
    const f = fixture(t);
    const renamed = 'docs/ideas/new-war.md';
    renameSync(join(f.root, doc), join(f.root, renamed));
    assert.equal(f.report().sources[0].currentPath, renamed);
    f.commit('Rename the note');
    const report = f.report();
    assert.equal(report.sources[0].status, 'relocated');
    assert.equal(report.sources[0].currentPath, renamed);
    rmSync(join(f.root, renamed));
    assert.ok(f.report().findings.some(item => item.code === 'source-removed' && item.level === 'review'));
});

test('draft lifecycle observations and unavailable pins remain separate from claim disposition', t => {
    const f = fixture(t);
    const source = f.data.sources[0];
    source.pr = 91;
    source.channel = 'open_pr';
    f.data.claims[0].disposition = 'provisional';
    const unavailable = structuredClone(source);
    unavailable.id = 'src.unavailable';
    unavailable.revision = 'a'.repeat(40);
    f.data.sources.push(unavailable);
    const drafts = { 91: { state: 'CLOSED', head: f.git('rev-parse','HEAD'), checkedAt: '2026-01-01T00:00:00Z' } };
    const report = f.report({ drafts });
    assert.ok(report.findings.some(item => item.code === 'draft-lifecycle'));
    assert.ok(report.findings.some(item => item.code === 'pinned-unavailable'));
    assert.equal(f.data.claims[0].disposition, 'provisional');
    const merged = f.report({ drafts: { 91: { ...drafts[91], state: 'MERGED', mergeCommit: drafts[91].head } } });
    assert.ok(merged.findings.some(item => item.code === 'draft-lifecycle'));
    assert.equal(f.data.claims[0].disposition, 'provisional');

    const advanced = f.report({ drafts: { 91: { ...drafts[91], state: 'OPEN', head: 'c'.repeat(40) } } });
    assert.ok(advanced.findings.some(item => item.code === 'draft-advanced'));
    assert.ok(advanced.findings.some(item => item.code === 'current-unavailable'));
});

test('unrelated gameplay and other registry entries do not trigger reviews', t => {
    const f = fixture(t);
    f.write('game.js', 'const irrelevant = false;\n');
    f.write('data.js', registry.replace('"Other"', '"Different"'));
    assert.deepEqual(f.report().findings, []);
    f.write('data.js', registry.replace('"Sword"', '"New Sword"'));
    const finding = f.report().findings.find(item => item.code === 'registry-changed');
    assert.deepEqual(finding.entities, ['org.sword']);
    assert.equal(finding.level, 'review');
    f.write('docs/ideas/unindexed.md', '# Unindexed lore\nDraft source.\n');
    assert.equal(f.report().counts.coverage, 1);
});

test('new and superseded claims are reported separately, with the old evidence retained', t => {
    const f = fixture(t);
    f.data.claims[0].disposition = 'superseded';
    f.data.claims.push({ ...f.data.claims[0], id: 'claim.revised', disposition: 'approved', supersedes: ['claim.siege'] });
    const report = f.report();
    assert.ok(report.findings.some(item => item.code === 'claim-indexed' && item.claims.includes('claim.revised')));
    assert.ok(report.findings.some(item => item.code === 'claim-superseded' && item.claims.includes('claim.siege')));
    assert.equal(f.data.claims[0].evidence[0].source, 'src.war');
    assert.equal(report.counts.review, 0);
});

test('bulk additions keep exact claim IDs in the machine-readable sync report', t => {
    const f = fixture(t);
    const added = Array.from({ length: 13 }, (_, index) => ({ ...f.data.claims[0], id: `claim.added-${index}` }));
    f.data.claims.push(...added);
    const report = f.report();
    assert.deepEqual(report.indexChanges.added, added.map(claim => claim.id));
    assert.equal(report.counts.info, 1);
    assert.equal(report.findings[0].code, 'claim-indexed-batch');
});

test('runtime external IDs watch their exact records and cite dependent indexed claims', t => {
    const f = fixture(t);
    const revision = f.git('rev-parse', 'HEAD');
    f.policy.registryWatches = [];
    f.data.sources.push({ id: 'src.sword-runtime', path: 'data.js', revision, channel: 'runtime', lines: { start: 2, end: 4 } });
    f.data.entities.find(entity => entity.id === 'org.sword').externalIds = [
        { source: 'src.sword-runtime', registry: 'FACTION_DEFINITIONS', key: 'sword' }
    ];
    f.data.claims.push({ ...f.data.claims[0], id: 'claim.sword-runtime', subject: 'org.sword',
        disposition: 'implementation', evidence: [{ source: 'src.sword-runtime', role: 'runtime_support' }] });
    f.write('data.js', registry.replace('"Other"', '"Revised Other"'));
    assert.equal(f.report().counts.review, 0);
    f.write('data.js', registry.replace('"Sword"', '"Revised Sword"'));
    const findings = f.report().findings.filter(finding => ['registry-changed', 'evidence-changed'].includes(finding.code));
    assert.equal(findings.length, 2);
    for (const finding of findings) {
        assert.ok(finding.entities.includes('org.sword'));
        assert.ok(finding.claims.includes('claim.sword-runtime'));
    }
});

test('focus follows a rename and redirect and retains removed IDs, objectives and notes', () => {
    let value;
    const storage = { getItem: () => value, setItem: (_, next) => { value = next; } };
    saveFocus(storage, {
        name: 'Capital', objectives: 'Review sources', ids: ['person.defender', 'person.old', 'person.removed'],
        neighbors: true, notes: [{ type: 'Parked idea', text: 'Read the second account.' }]
    });
    const model = makeModel({ entities: [
        { id: 'person.defender', label: 'New name' },
        { id: 'person.old', label: 'Old', redirectTo: 'person.defender' }
    ], sources: [], claims: [], issues: [] });
    const focus = loadFocus(model, storage);
    assert.deepEqual(focus.ids, ['person.defender','person.removed']);
    assert.equal(focus.objectives, 'Review sources');
    assert.equal(focus.notes[0].text, 'Read the second account.');
    saveFocus(storage, focus);
    assert.deepEqual(loadFocus(model, storage), focus);
});

test('structural validation rejects invalid schema, conflicting IDs, bad references and incomplete deferrals', t => {
    const f = fixture(t);
    const schema = JSON.parse(readFileSync(new URL('../../docs/audits/lore-atlas-phase-1/atlas.schema.json', import.meta.url)));
    validateAtlas(f.data, schema, f.policy);
    const invalid = structuredClone(f.data);
    invalid.claims[0].visibility.level = 'widespread';
    assert.throws(() => validateAtlas(invalid, schema, f.policy), /visibility/);
    invalid.claims[0].visibility.level = 'public';
    invalid.entities.push(invalid.entities[0]);
    assert.throws(() => validateAtlas(invalid, schema, f.policy), /Duplicate stable ID/);
    invalid.entities.pop();
    invalid.claims[1].object.entity = 'person.defender';
    assert.throws(() => validateAtlas(invalid, schema, f.policy), /Participation must target an event/);
    invalid.claims[1].object.entity = 'event.siege';
    invalid.claims[0].evidence[0].source = 'src.absent';
    assert.throws(() => validateAtlas(invalid, schema, f.policy), /Unknown source/);
    invalid.claims[0].evidence[0].source = 'src.war';
    f.policy.deferrals.push({ finding: 'evidence-changed:0000000000000000', reason: 'Waiting for review' });
    assert.throws(() => validateAtlas(invalid, schema, f.policy), /reason, and affected scope/);
});

test('invalid immutable evidence ranges are structural failures', t => {
    const f = fixture(t);
    f.data.sources[0].lines.end = 900;
    const report = f.report();
    assert.equal(report.counts.structural, 1);
    assert.ok(report.findings.some(item => item.code === 'invalid-pinned-locator'));
});
