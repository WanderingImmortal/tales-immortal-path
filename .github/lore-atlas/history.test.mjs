import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { describeTime, relativeGroups, timeRelations, chronologyConflicts } from './chronology.mjs';
import { eventEvidence, eventMarkers, historyView, NO_REGION } from './history.mjs';
import { historySvg } from './history-view.mjs';
import { DEFAULT_FILTERS, discussionBrief, emptyFocus, makeModel } from './model.mjs';
import { validateAtlas } from './validate.mjs';

const read = file => JSON.parse(readFileSync(new URL(file, import.meta.url), 'utf8'));
const data = read('atlas.json');
const model = makeModel(data);
const filters = { ...DEFAULT_FILTERS, region: 'all', authority: 'all' };
const sequence = id => ({ kind: 'sequence', id: `history.${id}` });
const event = id => `event.${id}`;

test('the qualitative era spine retains the working era and qualified placements', () => {
    const overview = historyView(model, filters);
    assert.deepEqual(overview.eras.map(era => era.id), data.history.eraOrder);
    const golden = overview.eras.find(era => era.id === 'era.golden');
    assert.equal(golden.count, 2);
    assert.ok(golden.accounts.every(claim => ['provisional', 'author_direction_in_review'].includes(claim.disposition)));
    for (const id of ['era.primordial', 'era.early-heaven']) {
        const view = historyView(model, filters, { kind: 'era', id });
        assert.ok(view.entries.some(item => item.id === event('primordial-seal') && !item.eras.length));
    }
    const unassigned = historyView(model, filters, { kind: 'unassigned' });
    assert.ok(unassigned.entries.some(item => item.id === event('prisoner-lineage') && !item.hasDate));
    assert.ok(!unassigned.entries.some(item => item.id === event('third-cascade')));
});

test('parallel geography shares records and distinguishes overlap from era membership', () => {
    const view = historyView(model, filters, { kind: 'era', id: 'era.dao-wars' }, true);
    assert.equal(view.lanes.length, 6);
    const found = view.lanes.filter(lane => lane.ids.includes(event('forgers-war')));
    assert.deepEqual(found.map(lane => lane.id).sort(), ['place.frostbite', 'place.heartlands']);
    assert.equal(view.entries.filter(item => item.id === event('forgers-war')).length, 1);
    assert.ok(eventMarkers(view.events.get(event('tian-breakthrough'))).includes('Recorded overlap'));
    assert.ok(!eventMarkers(view.events.get(event('jade-sea-war'))).includes('Recorded overlap'));
    const unassigned = historyView(model, { ...filters, region: NO_REGION }, { kind: 'era', id: 'era.dao-wars' }, true);
    assert.deepEqual(unassigned.lanes.map(lane => lane.id), [NO_REGION]);
    assert.ok(unassigned.entries.every(item => !item.locations.length));
});

test('local order uses recorded anchors and leaves unknown eras and dates open', () => {
    const view = historyView(model, filters, sequence('dustbone-cascades'));
    assert.deepEqual(view.groups.chains, [[event('first-cascade'), event('second-cascade'), event('third-cascade')]]);
    assert.deepEqual(view.events.get(event('first-cascade')).eras, []);
    assert.equal(view.events.get(event('first-cascade')).hasDate, false);
    assert.deepEqual(view.events.get(event('second-cascade')).eras, []);
    assert.equal(view.events.get(event('second-cascade')).hasDate, false);
    const birth = model.claims.find(claim => claim.id === 'claim.pinwright-era-of-birth');
    assert.equal(birth.disposition, 'approved');
    assert.equal(birth.object.entity, 'era.early-heaven');
    assert.equal(birth.time.era, 'era.early-heaven');
    assert.equal(birth.time.date, undefined);
    const fate = model.claims.find(claim => claim.id === 'claim.fate-pinwright');
    assert.equal(fate.time.era, undefined);
    assert.equal(fate.time.date, undefined);
    const capital = historyView(model, filters, sequence('capital-turn'));
    const chain = capital.groups.chains.find(ids => ids.includes(event('seven-days')));
    assert.ok(chain.indexOf(event('garden-walk')) < chain.indexOf(event('seven-days')));
    assert.ok(chain.indexOf(event('seven-days')) < chain.indexOf(event('ember-crown')));
    assert.ok(capital.events.get(event('seven-days')).timing.some(text => text.startsWith('~7 days')) ||
        capital.events.get(event('seven-days')).timing.includes('~7 days'));
    assert.deepEqual(describeTime({ date: { label: 'Sixth morning', calendar: 'Source calendar', precision: 'day' },
        duration: { value: 1, unit: 'day', exactness: 'exact' } }, id => id), ['Sixth morning (Source calendar, day)', '1 day']);
});

test('cyclic precedence and competing overlap are reported while other events stay usable', () => {
    const claim = (subject, relation, target, disposition = 'designed') => ({
        subject, predicate: 'chronology', disposition, truth: 'asserted', time: { relative: [{ relation, target, certainty: 'asserted' }] }
    });
    const events = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
    const links = timeRelations([
        claim('a', 'before', 'b'), claim('b', 'before', 'a', 'provisional'), claim('b', 'before', 'c'),
        claim('d', 'overlaps', 'e'), claim('d', 'before', 'e'), claim('f', 'before', 'g'),
        claim('g', 'before', 'f', 'superseded')
    ], new Set(events));
    const conflicts = chronologyConflicts(links);
    assert.deepEqual(conflicts.map(item => item.kind), ['cycle', 'overlap']);
    assert.deepEqual(conflicts[0].ids.toSorted(), ['a', 'b']);
    assert.deepEqual(relativeGroups(events, links, conflicts, id => id), { chains: [['f','g']], unplaced: ['a','b','c','d','e'] });
    assert.deepEqual(relativeGroups(['c', 'd'], timeRelations([claim('c', 'during', 'd')], new Set(events)), [], id => id),
        { chains: [], unplaced: ['c','d'] });
});

test('historical evidence, archived forks and export obey authority and knowledge', () => {
    const publicBreakthrough = eventEvidence(model, event('tian-breakthrough'), filters);
    assert.ok(publicBreakthrough.links.every(edge => ![edge.subject, edge.target].includes(event('void-ascension'))));
    assert.ok(eventEvidence(model, event('tian-breakthrough'), { ...filters, knowledge: 'all' }).links
        .some(edge => edge.subject === event('void-ascension') && edge.relation === 'before'));
    assert.ok(eventEvidence(model, event('ember-crown'), filters).assertions.some(claim => claim.disposition === 'superseded'));
    assert.ok(!eventEvidence(model, event('ember-crown'), { ...filters, authority: 'approved' }).assertions.some(claim => claim.disposition === 'superseded'));
    const focused = historyView(model, filters, sequence('capital-turn'));
    const svg = historySvg(focused, ['All regions', 'Public & unspecified'], [event('ember-crown')]);
    assert.match(svg, /Superseded account available/);
    assert.doesNotMatch(svg, /First attempt|Void Seeker|role="button"|<script/);
    const archived = historyView(model, { ...filters, authority: 'superseded' }, sequence('capital-turn'));
    assert.equal(archived.entries.length, 1);
    assert.match(historySvg(archived, ['Superseded']), /Immediate pursuit|Superseded/);
    const brief = discussionBrief(model, emptyFocus(), [event('ember-crown')], 'audit', filters);
    for (const phrase of ['Seven Days', 'Stand at Ember Crown', 'Flame Emperor', 'https://github.com/']) assert.ok(brief.includes(phrase));
});

test('historical metadata validates its references without rejecting conflicting accounts', () => {
    const schema = read('../../docs/audits/lore-atlas-phase-1/atlas.schema.json');
    const policy = read('maintenance.json');
    const changed = structuredClone(data);
    const reversed = changed.claims.find(claim => claim.id === 'claim.seven-days');
    reversed.time.relative[0].relation = 'before';
    changed.claims.find(claim => claim.id === 'claim.garden').time.relative.push({ relation: 'before', target: event('seven-days'), certainty: 'asserted' });
    assert.doesNotThrow(() => validateAtlas(changed, schema, policy));
    assert.ok(historyView(makeModel(changed), filters, sequence('capital-turn')).review.length);
    changed.history.sequences[0].events.push('person.flame-emperor');
    assert.throws(() => validateAtlas(changed, schema, policy), /Invalid event/);
});
