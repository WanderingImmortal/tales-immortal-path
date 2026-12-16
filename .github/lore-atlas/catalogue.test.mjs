import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { techniqueCatalogue } from './catalogue.mjs';
import { historyView } from './history.mjs';
import { discussionBrief, DEFAULT_FILTERS, emptyFocus, entityClaims, makeModel, project, TECHNIQUE_COLLECTION } from './model.mjs';
import { registryEntry } from './source-review.mjs';
import { validateAtlas } from './validate.mjs';
import { emptyWork, readWork, workingBrief, workingView } from './working.mjs';
import { workshop } from './workshop.mjs';

const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const data = read('atlas.json');
const model = makeModel(data);
const filters = { ...DEFAULT_FILTERS, region: 'all', authority: 'all' };
const edict = 'power.tian-edict';
const solitary = 'power.solitary-sword';
const ids = (query, options = {}) => techniqueCatalogue(model, workshop(model, emptyWork(), { ...filters, ...options }),
    { ...filters, ...options }, query, false).rows.map(row => row.entity.id);

test('catalogue search, facets and authority use indexed evidence', () => {
    assert.deepEqual(ids({ text: '真阴经', classification: 'Scripture' }), ['power.true-yin-scripture']);
    assert.ok(ids({ path: 'Body', faction: 'org.vajra-ridge' }).includes('power.vessel-canon'));
    assert.ok(ids({ principle: 'Sword Dao', classification: 'Canon', region: 'place.heartlands' }).includes('power.sword-canon'));
    assert.ok(ids({ practitioner: 'person.tian-immortal', era: 'era.dao-wars', region: 'place.heartlands' }).includes(edict));
    assert.ok(ids({ status: 'Lost' }).includes('power.iron-crucible-legacy'));
    assert.ok(ids({ status: 'Incomplete' }).includes('power.devouring-abridged'));
    assert.ok(ids({}, { authority: 'implementation' }).includes('power.edge-tempering'));
    assert.ok(!ids({}, { authority: 'approved' }).includes('power.edge-tempering'));
    assert.ok(!ids({ practitioner: 'person.yun-jian' }).includes('power.sword-canon'));
});

test('graph, history and briefs preserve roles and visibility', () => {
    const known = { ...filters, knowledge: 'all' };
    const ordinary = project(model, known, 'World Index');
    assert.ok(!ordinary.nodes.some(node => node.id === edict || node.id === solitary));
    const graph = project(model, known, TECHNIQUE_COLLECTION);
    assert.ok(graph.edges.some(c => c.subject === 'person.yun-jian' && c.predicate === 'safeguards_technique'));
    assert.ok(!graph.edges.some(c => c.subject === 'person.yun-jian' && c.predicate === 'mastered_technique'));
    assert.ok(graph.edges.some(c => c.subject === 'power.devouring-abridged' && c.predicate === 'derived_from'));
    assert.ok(graph.nodes.some(node => node.id === solitary));
    assert.ok(!project(model, filters, TECHNIQUE_COLLECTION).nodes.some(node => node.id === solitary));
    assert.deepEqual(historyView(model, filters, { kind: 'involvement', id: edict }).entries.map(event => event.id), ['event.ember-crown']);
    assert.ok(!ids({ text: 'solitary sword path' }).length);
    assert.deepEqual(ids({ text: 'solitary sword path', status: 'Restricted', visibility: 'restricted' }, known), [solitary]);
    const publicBrief = discussionBrief(model, emptyFocus(), ['person.sword-immortal'], 'audit', filters);
    const privateBrief = discussionBrief(model, emptyFocus(), [solitary], 'audit', known);
    assert.doesNotMatch(publicBrief, /Solitary Sword Path/);
    assert.match(privateBrief, /Sword Immortal.*Practises.*Solitary Sword Path/);
    assert.match(privateBrief, /94471abf6fd44080fe8e4701fb7f800a312ce54e/);
});

test('provisional Canons round trip with v2 workspace data and inherit cited context through connections', () => {
    const work = emptyWork();
    const base = workshop(model, work, filters);
    const canon = { id: 'local.example-canon', kind: 'canon', label: 'Example working Canon',
        description: 'Question about lineage access', region: '', era: '' };
    work.entities.push({ ...canon, basis: base.basis(canon) });
    const layer = workshop(model, work, filters);
    const bond = { id: 'bond.example-canon', subject: canon.id, target: 'power.sword-canon',
        label: 'Compare chapter access', directed: true, description: '' };
    work.relationships.push({ ...bond, basis: layer.basis(bond) });
    assert.deepEqual(readWork(JSON.stringify(work), model), work);
    const working = workshop(model, work, filters);
    assert.ok(techniqueCatalogue(model, working, filters, { classification: 'Canon' }, true).rows
        .some(row => row.entity.id === canon.id));
    assert.ok(!model.entities.has(canon.id));
    const brief = workingBrief(model, workingView(model, filters, work), emptyFocus(), [canon.id], 'discuss', true);
    assert.match(brief, /Local proposals and author ideas · non-canonical/);
    assert.match(brief, /Example working Canon/);
    assert.match(brief, /Celestial Sword Canon/);
    assert.match(brief, /celestial-sword-sect\.md#L440-L456/);
});

test('source validation rejects incompatible technique links and exposure of restricted identities', () => {
    const schema = read('../../docs/audits/lore-atlas-phase-1/atlas.schema.json');
    const policy = read('maintenance.json');
    const mutated = structuredClone(data);
    const id = entityClaims(model, solitary, 'all').find(c => c.predicate === 'practices_technique').id;
    const link = mutated.claims.find(c => c.id === id);
    link.visibility.level = 'public';
    assert.throws(() => validateAtlas(mutated, schema, policy), /Public claim reveals a restricted technique/);
    link.visibility.level = 'restricted';
    link.object.entity = 'place.heartlands';
    assert.throws(() => validateAtlas(mutated, schema, policy), /Invalid actor or technique/);
});

test('runtime synchronization locates named combat entries and stable method IDs', () => {
    const source = readFileSync(new URL('../../data.js', import.meta.url), 'utf8');
    const attack = registryEntry(source, 'TECHNIQUE_POOL', 'Heavenly Sword Qi');
    const manual = registryEntry(source, 'CULTIVATION_METHOD_POOL', 'crimson_harvest_breath');
    assert.match(attack, /Condensed sword intent/);
    assert.doesNotMatch(attack, /Phantom Blade/);
    assert.match(manual, /stampsNature: 'blood_fiend'/);
    assert.doesNotMatch(manual, /redwell_well_breath/);
});
