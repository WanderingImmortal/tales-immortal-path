import { cultivationArtAssets, visibleCultivationArt } from './cultivation-art.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { cultivationBrief, cultivationProposal, cultivationView } from './cultivation.mjs';
import { DEFAULT_FILTERS, emptyFocus, loadFocus, makeModel, saveFocus } from './model.mjs';
import { registryEntry } from './source-review.mjs';
import { buildReport } from './sync.mjs';
import { validateAtlas } from './validate.mjs';
import { emptyWork, loadWork, portableWork, readWork, saveWork, workingView } from './working.mjs';
import { workshop } from './workshop.mjs';

const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const data = read('atlas.json');
const schema = read('../../docs/audits/lore-atlas-phase-1/atlas.schema.json');
const policy = read('maintenance.json');
const filters = { ...DEFAULT_FILTERS, region: 'all', authority: 'all', knowledge: 'public' };
const model = makeModel(data);
const layer = (work = emptyWork(), index = model, settings = filters) => workshop(index, work, settings);
const projection = () => cultivationView(model, filters, layer());
const pick = (value, ids, notes = false) => cultivationBrief(model, value, { ...emptyFocus(), name: 'Core workshop',
    objectives: 'Compare commitment points', notes: [{ type: 'Question', text: 'What should survive a failed trial?' }] }, ids, 'discuss', notes);

test('serves listed artwork separately and only displays art for visible supporting evidence', () => {
    assert.equal(cultivationArtAssets.size, 3);
    for (const [url, [file, type]] of cultivationArtAssets) {
        assert.equal(url, '/' + file);
        assert.match(type, /^image\/(svg\+xml|png|webp)$/);
        assert.ok(readFileSync(new URL(file, import.meta.url)).length > 0);
    }
    const view = projection();
    assert.equal(visibleCultivationArt(model, view, true).size, 3);
    assert.equal(visibleCultivationArt(model, view, false).size, 0);
    assert.ok(!visibleCultivationArt(model, view, true).has('realm.qi-foundation'));
    const modified = structuredClone(data);
    modified.claims.find(claim => claim.id === 'claim.cult-qi-condensation-nature').visibility.level = 'secret';
    const index = makeModel(modified);
    const publicView = cultivationView(index, filters, layer(emptyWork(), index));
    assert.ok(publicView.profiles.has('realm.qi-condensation'));
    assert.ok(!visibleCultivationArt(index, publicView, true).has('realm.qi-condensation'));
});

test('maps the actual 27 runtime names and indices with independent path order and sourced staged forms', () => {
    const registry = readFileSync(new URL('../../data.js', import.meta.url), 'utf8');
    const current = data.cultivation.ladders.filter(path => path.kind === 'contemporary');
    assert.equal(current.length, 3);
    const view = projection();
    for (const path of current) {
        const names = JSON.parse(/realms: (\[[^\]]+\])/.exec(registryEntry(registry, 'PATHS', path.path.split('.')[1]))[1]);
        const indexed = path.members.filter(row => row.runtimeIndex !== undefined);
        assert.deepEqual(indexed.map(row => row.label), names);
        assert.deepEqual(indexed.map(row => row.runtimeIndex), names.map((_, i) => i));
    }
    assert.equal(view.profiles.get('stage.qi-foundation-peak').role, 'substage');
    assert.equal(view.profiles.get('stage.qi-initial-core').role, 'transitional_state');
    assert.equal(view.profiles.get('stage.soul-pseudo').role, 'threshold');
    assert.equal(view.profiles.get('stage.god-devouring').role, 'attainment');
    assert.equal(view.paths.get('power.dharma').coverage, 'unknown');
    assert.deepEqual(view.paths.get('power.dharma').members, []);
    const creator = view.paths.get('power.chaos').members.filter(row => row.parent === 'realm.chaos-creator');
    assert.deepEqual(creator.map(row => [row.id, row.presentation.position]),
        [['stage.chaos-heaven', 1], ['stage.chaos-dao', 2], ['stage.chaos-reality', 3]]);
    assert.ok(creator.every(row => row.evidence.every(claim => claim.disposition === 'provisional')));
    assert.ok(view.paths.get('path.retired-soul').members.every(row =>
        row.evidence.every(claim => claim.disposition === 'superseded')));
    assert.ok(view.paths.get('path.upper-qi').members.every(row => row.order === undefined));
    assert.deepEqual(view.paths.get('path.upper-qi').members.map(row => row.role), Array(3).fill('proposed_realm'));
    for (const route of view.paths.get('path.soul').routes.filter(row => row.account === 'god-sustainment')) {
        assert.ok(view.profiles.has(route.to));
    }
});

test('indexes the sourced Qi bands and keeps exceptional and parallel states out of ordinary progression', () => {
    const qc = readFileSync(new URL('../../qc-depth.js', import.meta.url), 'utf8');
    const runtime = /const QC_BAND_STAGES = \[([^\]]+)\]/.exec(qc)[1].match(/[a-z]+/g);
    const view = projection();
    const qi = view.paths.get('path.qi');
    const bands = qi.members.filter(row => row.parent === 'realm.qi-condensation' && row.presentation.position);
    assert.deepEqual(bands.map(row => row.id.split('-').at(-1)), runtime);
    assert.deepEqual(bands.map(row => row.presentation.position), [1, 2, 3, 4]);
    assert.equal(bands.at(-1).presentation.kind, 'optional');
    assert.equal(view.profiles.get('stage.qi-broken-core').presentation.kind, 'failure');
    assert.equal(view.profiles.get('stage.qi-initial-core').presentation.kind, 'transition');
    assert.equal(view.profiles.get('stage.body-inner-mid').presentation.group, 'Older soak account');
    assert.equal(view.profiles.get('stage.soul-spirit-foundation').presentation.kind, 'preparation');
    assert.ok(view.paths.get('path.soul').members.every(row => row.presentation?.kind !== 'sequence'));
});

test('distinguishes sourced challenges, explicit absence and unspecified information', () => {
    const route = 'transition.qi-chamber-core';
    const dataWithoutOrigin = structuredClone(data);
    const origin = dataWithoutOrigin.claims.find(row => row.id === 'claim.cult-milestone-qi-chamber-core-origin');
    origin.visibility.level = 'secret';
    const limited = makeModel(dataWithoutOrigin);
    const limitedView = cultivationView(limited, filters, layer(emptyWork(), limited));
    const view = projection();
    assert.deepEqual(view.routes.get(route).challenges.map(row => row.kind), ['transformation', 'heavenly']);
    assert.deepEqual(limitedView.routes.get(route).challenges.map(row => row.kind), ['transformation']);
    assert.deepEqual(view.routes.get('transition.soul-seed-to-birth').challenges.map(row => row.kind), ['none']);
    assert.deepEqual(view.routes.get('transition.soul-birth-heart-demon').challenges.map(row => row.kind), ['mental']);
    assert.deepEqual(view.routes.get('transition.body-vessel-rule').challenges, []);
    assert.match(pick(view, [route]), /Internal transformation challenge, Heavenly tribulation/);
});

test('scoped breakthrough ideas remain local, appear in Focus and round-trip through v3', () => {
    const id = 'transition.qi-chamber-core';
    const work = emptyWork();
    const record = {
        id: 'idea.chamber-trial', attachments: [id], status: 'In development', text: 'What could a separate challenge test?',
        breakthrough: { route: id, facet: 'trial', challenge: 'other' }
    };
    record.basis = layer(work).basis(record);
    const saved = readWork(JSON.stringify({ ...work, ideas: [record] }), model);
    assert.deepEqual(saved.ideas, [record]);
    const all = { ...filters, knowledge: 'all' };
    assert.deepEqual(portableWork(workingView(model, all, saved), saved), saved);
    const view = cultivationView(model, filters, layer(saved));
    const brief = pick(view, [id]);
    assert.match(brief, /Tribulation or challenge · Proposed challenge: Other or custom challenge/);
    assert.match(brief, /What could a separate challenge test/);
    assert.equal(view.routes.get(id).challenges.length, 2);
    assert.throws(() => readWork(JSON.stringify({ ...work, ideas: [{ ...record, attachments: [] }] }), model));
});

test('distinguishes two commitments for the Foundation-to-Core crossing and the Soul loss from design', () => {
    const view = projection();
    const routes = view.paths.get('path.qi').routes.filter(route => route.to === 'realm.qi-core');
    assert.equal(routes.length, 2);
    assert.match(view.facets(routes[0].id).commitment[0].object.value, /before/);
    assert.match(view.facets(routes[1].id).commitment[0].object.value, /only after/);
    assert.equal(view.issues.get('issue.cult-c-soul-02').category, 'runtime_defect');
    assert.equal(view.issues.get('issue.cult-g-soul-02').category, 'author_decision');
    assert.match(view.issues.get('issue.cult-c-soul-02').evidence[0].object.value, /9 to 0/);
    const issue = view.issues.get('issue.cult-g-qi-02');
    assert.deepEqual(view.dependencies(issue).required.map(row => row.id), ['issue.cult-g-qi-01', 'issue.cult-g-qi-07']);
    assert.ok(view.dependencies(issue).dependents.some(row => row.id === 'issue.cult-g-qi-03'));
    const brief = pick(view, ['transition.qi-ordinary-core'], true);
    assert.match(brief, /Commits Core Formation and lifespan before/);
    assert.match(brief, /only after a passing trial/);
    assert.match(brief, /What should survive a failed trial/);
    assert.match(brief, /https:\/\/github\.com/);
    assert.doesNotMatch(brief, /Divine Soul|Dao Manifestation|Demi-Saint/);
    assert.match(pick(view, ['realm.qi-foundation', 'realm.qi-core']), /Condense Core/);
    assert.match(pick(view, ['issue.cult-g-shared-02']), /Qi|Saintly Flesh/);
});

test('honors secret route evidence and authority on ladder, issues and discussion brief', () => {
    const modified = structuredClone(data);
    const secretIds = modified.cultivation.ladders[0].transitions[1].claimIds;
    for (const claim of modified.claims.filter(row => secretIds.includes(row.id))) claim.visibility.level = 'secret';
    const index = makeModel(modified);
    const publicView = cultivationView(index, filters, layer(emptyWork(), index));
    assert.ok(!publicView.routes.has('transition.qi-chamber-core'));
    assert.ok(!publicView.issues.has('issue.cult-c-qi-02'));
    const brief = pick(publicView, ['realm.qi-foundation', 'realm.qi-core']);
    assert.doesNotMatch(brief, /Condense Core|only after a passing trial/);
    const settings = { ...filters, knowledge: 'all' };
    const complete = cultivationView(index, settings, layer(emptyWork(), index, settings));
    assert.ok(complete.routes.has('transition.qi-chamber-core'));
    assert.ok(complete.issues.has('issue.cult-c-qi-02'));
    const runtime = cultivationView(index, { ...settings, authority:'implementation' }, layer());
    assert.ok(runtime.routes.has('transition.qi-chamber-core'));
    assert.ok(!runtime.profiles.has('realm.upper-qi-ancestor-realm'));
    assert.doesNotMatch(pick(runtime, ['realm.qi-foundation']), /proposed entry/);
});

test('checks stray references and compatible topology while allowing explicit recovery and separate accounts', () => {
    validateAtlas(data, schema, policy);
    const modified = structuredClone(data);
    const route = modified.cultivation.ladders[0].transitions[0];
    const [from, to] = [route.from, route.to];
    [route.from, route.to] = [to, from];
    assert.throws(() => validateAtlas(modified, schema, policy), /must advance/);
    route.kind = 'alternative';
    const support = modified.cultivation.ladders[0].transitions[2];
    assert.equal(support.from, 'realm.qi-condensation');
    route.from = support.to;
    route.to = support.from;
    assert.throws(() => validateAtlas(modified, schema, policy), /advancement cycle/);
    route.kind = 'recovery';
    validateAtlas(modified, schema, policy);
    route.claimIds = ['claim.no-such-claim'];
    assert.throws(() => validateAtlas(modified, schema, policy), /Unknown cultivation claim/);
    const parent = modified.cultivation.ladders[0].members.find(member => member.parent);
    parent.parent = 'realm.body-external';
    route.claimIds = data.cultivation.ladders[0].transitions[0].claimIds;
    assert.throws(() => validateAtlas(modified, schema, policy), /Invalid cultivation parent/);
    const redirect = structuredClone(data);
    redirect.entities.find(row => row.id === 'realm.qi-foundation').redirectTo = 'realm.qi-condensation';
    assert.throws(() => validateAtlas(redirect, schema, policy), /Duplicate cultivation identity/);
    const stage = structuredClone(data);
    stage.cultivation.ladders[0].members.find(item => item.entity === 'stage.qi-condensation-mid').presentation.position = 1;
    assert.throws(() => validateAtlas(stage, schema, policy), /Duplicate cultivation identity or position/);
    const challenge = structuredClone(data);
    challenge.cultivation.ladders[0].transitions[1].challenges[0].claimIds = ['claim.cult-body-external-nature'];
    assert.throws(() => validateAtlas(challenge, schema, policy), /Unknown cultivation claim|outside this route/);
});

test('redirected cultivation profiles retain their facets, routes, Focus and Sync findings', () => {
    const modified = structuredClone(data);
    const before = 'realm.qi-foundation', after = 'realm.qi-foundation-current';
    modified.entities.find(row => row.id === before).redirectTo = after;
    modified.entities.push({ id: after, kind: 'attainment', label: 'Foundation Establishment' });
    validateAtlas(modified, schema, policy);
    const index = makeModel(modified);
    const sync = { findings: [{ level: 'review', entities: [before], claims: ['claim.cult-qi-foundation-nature'] }] };
    const view = cultivationView(index, filters, layer(emptyWork(), index), sync);
    assert.ok(view.watched.has(after));
    assert.match(view.facets(after).nature[0].object.value, /stable basis/);
    assert.equal(view.routes.get('transition.qi-ordinary-core').from, after);
    assert.ok(view.issues.get('issue.cult-c-qi-02').subjects.includes(after));
    const brief = cultivationBrief(index, view, emptyFocus(), [before], 'discuss', false);
    assert.match(brief, /stable basis/);
});

test('stores brief ideas, proposed realms and routes in workspace v3 and retains missing IDs', () => {
    const old = readWork(JSON.stringify(emptyWork()), model);
    const idea = cultivationProposal(old, layer(old), { type: 'realm', parent: 'realm.qi-foundation', name: '',
        text: 'Try a one-sentence realm sketch.' }, layer);
    const branch = cultivationProposal(idea.work, layer(idea.work), { type: 'route', parent: idea.id, target: 'realm.qi-core',
        name: 'A second crossing', text: '' }, layer);
    const substage = cultivationProposal(branch.work, layer(branch.work), { type: 'substage', parent: idea.id,
        name: 'Draft quality', text: '' }, layer);
    const proposal = substage.work;
    const blobs = new Map();
    const storage = { getItem: key => blobs.get(key) ?? null, setItem: (key, text) => blobs.set(key, text) };
    const all = { ...filters, knowledge: 'all' };
    saveWork(storage, proposal, model);
    assert.deepEqual(loadWork(storage, model), proposal);
    const backup = portableWork(workingView(model, all, proposal), proposal);
    assert.deepEqual(readWork(JSON.stringify(backup), model), proposal);
    const view = cultivationView(model, filters, layer(backup));
    assert.ok(view.profiles.get(idea.id).local);
    assert.ok(view.profiles.get(substage.id).local);
    assert.ok(view.routes.get(branch.id).local);
    assert.match(pick(view, [idea.id]), /one-sentence realm sketch/);
    const workFocus = { ...emptyFocus(), ids: [branch.id, 'transition.qi-chamber-core'] };
    saveFocus(storage, workFocus);
    assert.deepEqual(loadFocus(model, storage), workFocus);
    proposal.relationships[0].subject = 'realm.retired-fixture-id';
    assert.equal(readWork(JSON.stringify(proposal), model).relationships[0].subject, 'realm.retired-fixture-id');
});

test('Sync connects changed route evidence with both mapped endpoints and the contradiction', () => {
    const source = data.sources.find(row => row.id === 'src.cult-condense-outcome');
    const path = data.cultivation.ladders[0];
    const route = path.transitions.find(row => row.id === 'transition.qi-chamber-core');
    const issue = data.issues.find(row => row.id === 'issue.cult-c-qi-02');
    const scoped = { ...data, sources:[source], claims:data.claims.filter(row => route.claimIds.includes(row.id)),
        issues:[issue], history:{ eraOrder:[], sequences:[] } };
    const old = Array.from({ length: source.lines.end }, (_, i) => 'source line ' + i).join('\n');
    const repo = {
        head: source.revision, commit: value => value, contains: () => true,
        blob(revision, file) {
            if (file !== source.path) return null;
            return revision ? old : old.replace('source line ' + (source.lines.start - 1), 'changed evidence');
        },
        changes: () => []
    };
    const report = buildReport({ data: scoped, policy, repo, drafts: {} });
    const finding = report.findings.find(row => row.code === 'evidence-changed');
    assert.ok(finding.cultivation.profiles.includes(route.id));
    assert.ok(finding.cultivation.profiles.includes(route.from));
    assert.ok(finding.cultivation.profiles.includes(route.to));
    assert.ok(finding.cultivation.issues.includes(issue.id));
    const view = cultivationView(model, filters, layer(), report);
    assert.ok(view.watched.has(route.id));
    assert.equal(view.routes.get(route.id).to, route.to);
});
