import assert from 'node:assert/strict';
import { test } from 'node:test';
import data from './atlas.json' with { type: 'json' };
import { DEFAULT_FILTERS, emptyFocus, makeModel } from './model.mjs';
import { historyView } from './history.mjs';
import { emptyWork, loadWork, portableWork, propose, readWork, saveWork, workingBrief, workingView } from './working.mjs';

const model = makeModel(data);
const filters = { ...DEFAULT_FILTERS, region: 'all', authority: 'all' };
const all = { ...filters, knowledge: 'all' };
const first = 'event.first-cascade', second = 'event.second-cascade', third = 'event.third-cascade';
const garden = 'event.garden-walk', seven = 'event.seven-days', sky = 'era.imperial-sky';
const add = (event, relation, target, work = emptyWork()) => propose(model, work, event, relation, target);
const view = work => workingView(model, filters, work);
const layout = { scope: 'history.dustbone-cascades', event: first, x: 901.5, y: -234 };

test('workspace round trip preserves layouts without changing any evidence, ordering or sequence', () => {
    const before = structuredClone(data);
    const storage = { setItem(key, value) { this[key] = value; }, getItem(key) { return this[key] ?? null; } };
    assert.deepEqual(loadWork(storage,model), emptyWork());
    const work = { ...emptyWork(), layouts: [layout] };
    saveWork(storage,work,model);
    const projection = view(loadWork(storage,model));
    assert.deepEqual(projection.history.groups,historyView(model,filters).groups);
    assert.deepEqual(projection.history.events,historyView(model,filters).events);
    assert.deepEqual(projection.edges,view(emptyWork()).edges);
    assert.deepEqual(projection.conflicts,[]);
    assert.deepEqual(readWork(JSON.stringify(portableWork(projection,work)),model),work);
    const proposed = add(first,'in',sky,work);
    saveWork(storage,proposed,model);
    assert.deepEqual(loadWork(storage,model),proposed);
    assert.deepEqual(data,before);
});

test('import rejects malformed versions, extra fields, unsafe coordinates, wrong kinds and duplicate edits', () => {
    const work = add(first,'before',second);
    const [row] = work.proposals;
    for (const change of [{ version: 4 }, { format: 'atlas' }, { claims: [] },
        { layouts: [layout,layout] }, { layouts: [{ ...layout, x: 1e12 }] }, { layouts: [{ ...layout, y: null }] },
        { proposals: [row,row] }, ...[{ target: first }, { basis: null }, { relation: 'during' }, { target: 'person.flame-emperor' },
            { target: sky }, { event: '<svg>' }, { evidence: [] }].map(p => ({ proposals: [{ ...row,...p }] }))]) {
        assert.throws(() => readWork(JSON.stringify({ ...work,...change }), model));
    }
});

test('preserves sourced membership and detects indirect sequence reversals, overlap and proposal cycles', () => {
    const reversed = view(add(first,'after',third));
    const issue = reversed.conflicts.find(i => i.kind === 'cycle');
    assert.match(issue.message,/Dustbone dynastic cascades/);
    assert.ok(issue.ids.includes(second));
    assert.ok(issue.sources.includes('src.dustbone-sequence'));
    assert.ok(issue.detail.some(d => d.includes('Recorded')));
    assert.deepEqual(reversed.history.sequences,view(emptyWork()).history.sequences);
    assert.ok(view(add(first,'overlaps',third)).conflicts.some(i => i.kind === 'overlap'));
    const pair = add(first,'before',garden);
    assert.ok(view(add(first,'after',garden,pair)).conflicts.some(i => i.kind === 'cycle'));
    assert.ok(view(add(first,'overlaps',garden,pair)).conflicts.some(i => i.kind === 'overlap'));
    assert.ok(view(add(garden,'before','event.tian-siege')).conflicts.some(i => i.kind === 'overlap'));
    assert.ok(view(add('event.golden-flourish','after','event.golden-decline')).conflicts.some(i => i.kind === 'cycle'));
});

test('checks known eras, bounds and transitive paths through unplaced events, leaving candidates unsettled', () => {
    const moved = view(add(garden,'in',sky));
    assert.equal(moved.placements.get(garden),sky);
    assert.deepEqual(moved.recorded.get(garden),['era.dao-wars']);
    assert.ok(moved.conflicts.some(i => i.kind === 'era' && i.sources.length));
    assert.ok(view(add('event.sunless-bleed','in',sky)).conflicts.some(i => i.kind === 'era'));
    assert.ok(view(add(first,'in',sky)).conflicts.some(i => i.kind === 'era-order' && i.ids.includes(second)));
    assert.ok(view(add(first,'in',sky,add(second,'in','era.dao-wars'))).conflicts.some(i => i.kind === 'era-order'));
    assert.deepEqual(view(add(first,'in','era.warring-states')).conflicts,[]);
    assert.deepEqual(view(add('event.soul-king-clash','in',sky)).recorded.get('event.soul-king-clash'),[]);
    assert.ok(view(add('event.charter','overlaps',seven)).conflicts.some(i => i.kind === 'era-overlap'));
});

test('changes to pins, claims, sequence membership and Sync findings prompt review without rewriting work', () => {
    const work = add(first,'after',third);
    const saved = structuredClone(work);
    for (const mutate of [
        copy => { copy.sources.find(s => s.id === 'src.dustbone-sequence').revision = 'a'.repeat(40); },
        copy => { copy.claims.find(c => c.subject === third).time.era = sky; },
        copy => { copy.history.sequences[1].events.pop(); }
    ]) {
        const copy = structuredClone(data);
        mutate(copy);
        assert.ok(workingView(makeModel(copy),filters,work).reviews.length);
    }
    const sync = { findings: [{ level: 'review',sourceIds: ['src.dustbone-sequence'] }] };
    assert.equal(workingView(model,filters,work,sync).reviews.length,1);
    assert.deepEqual(work,saved);
});

test('renames, redirects, new records and unavailable IDs retain recoverable layouts and proposals', () => {
    const copy = structuredClone(data);
    const work = { ...add(first,'in',sky), layouts: [layout] };
    const entity = copy.entities.find(e => e.id === first);
    entity.label = 'Test rename';
    assert.equal(workingView(makeModel(copy),all,work).reviews.length,0);
    const replacement = 'event.test-replacement';
    entity.redirectTo = replacement;
    copy.entities.push({ id: replacement, label: 'Replacement', kind: 'event' });
    copy.claims.push({ ...copy.claims.find(c => c.subject === first), subject: replacement, id: 'claim.test-new' });
    copy.history.sequences[1].events.push(replacement);
    const changed = workingView(makeModel(copy),all,work);
    assert.ok(changed.events.has(replacement));
    assert.equal(changed.layouts[0].event,replacement);
    assert.equal(changed.placements.get(replacement),sky);
    assert.ok(changed.reviews.length);
    copy.entities = copy.entities.filter(e => e.id !== first);
    copy.claims = copy.claims.filter(c => c.subject !== first);
    const missing = workingView(makeModel(copy),all,work);
    assert.ok(missing.reviews.length);
    assert.deepEqual(portableWork(missing,work),work);
});

test('restricted and authority-filtered records stay out of visible work, conflicts and discussion', () => {
    const hidden = 'event.void-ascension';
    const work = add(hidden,'after','event.tian-breakthrough');
    const publicView = view(work);
    assert.deepEqual(portableWork(publicView,work),emptyWork());
    assert.equal(publicView.conflicts.length,0);
    assert.equal(workingView(model,all,work).conflicts.length,1);
    const brief = workingBrief(model,publicView,emptyFocus(),[hidden,'event.tian-breakthrough'],'audit',true);
    assert.doesNotMatch(brief,/privately Ascends|void-ascension/);
    const approved = workingView(model,{ ...filters,authority: 'approved' },add(second,'after',third));
    assert.deepEqual(approved.proposals,[]);
    assert.deepEqual(approved.conflicts,[]);
    assert.deepEqual(view(emptyWork()).edges.filter(e => e.claim.disposition === 'superseded'),[]);
});

test('discussion scopes include evidence, participants and optional existing focus context, never unrelated proposals', () => {
    const work = add(first,'in',sky,add(seven,'before',garden));
    const focus = { ...emptyFocus(), ids: [seven,'person.flame-emperor'], objectives: 'Check ordering', notes: [{type:'Question',text:'Test note'}] };
    const brief = include => workingBrief(model,view(work),focus,focus.ids,'handover',include);
    for (const text of ['Recorded chronology','Working proposals','loops back','Flame Emperor','Test note','Check ordering','https://github.com/']) {
        assert.ok(brief(true).includes(text),text);
    }
    assert.doesNotMatch(brief(false),/Test note|Check ordering|First Cascade/);
});
