import assert from 'node:assert/strict';
import { test } from 'node:test';
import data from './atlas.json' with { type: 'json' };
import { DEFAULT_FILTERS, emptyFocus, makeModel } from './model.mjs';
import { newComponent, newDesign, replaceDesign, reviewDesign, techniqueBrief, techniqueDesigns, templates } from './technique-design.mjs';
import { emptyWork, loadWork, portableWork, propose, readWork, saveWork, workingView } from './working.mjs';
import { bucket, workshop } from './workshop.mjs';

const all = { ...DEFAULT_FILTERS, region: 'all', authority: 'all', knowledge: 'all' };
const publicOnly = { ...all, knowledge: 'public' };
const model = makeModel(data);
const source = 'power.sword-canon', publicClaim = 'claim.tech-sword-canon-cultivation-philosophy';
const secretClaim = 'claim.demon-secret';
const root = { id: 'local.sample-legacy', kind: 'scripture', label: 'Disposable Rainglass Scripture',
    description: 'Explore whether a bell can stand in for a breath.', era: '', region: '' };
const combat = { ...root, id: 'local.sample-art', kind: 'technique', label: 'Disposable Mist Ribbon', description: '' };
const idea = { id: 'idea.sample', text: 'Discuss if novices need a pause.', status: 'In development', attachments: [root.id] };
const bond = { id: 'bond.sample', subject: root.id, target: 'org.celestial-sword', label: 'Compare legacy', description: '', directed: true };
const layout = { event:'event.garden-walk', scope:'open', x: 75, y: 95 };
const read = (work, index = model) => readWork(JSON.stringify(work), index);
const ref = (layer, id) => ({ id, basis: layer.referenceBasis(id) });

function setup(index = model) {
    const work = propose(index, emptyWork(), layout.event, 'in', 'era.dao-wars');
    work.layouts.push(layout);
    for (const row of [root, combat, bond, idea]) {
        work[bucket(row.id)].push({ ...row, basis: workshop(index, work, all).basis(row) });
    }
    return work;
}
function fixture() {
    const work = setup();
    const layer = workshop(model, work, all);
    const linked = { ...newComponent('node.link', 'Linked technique', combat.label, 0), refs: [ref(layer, combat.id)] };
    const open = { ...newComponent('node.question', 'Open question', 'Would a pause interrupt it?', 1), state: 'Open question' };
    const branch = { ...newComponent('node.branch', 'Resonance pattern', 'Silent return', 2),
        state: 'Alternative idea', refs: [ref(layer, publicClaim)], description: 'Try a second mechanism.' };
    const secret = { ...newComponent('node.restricted', 'General note', 'Disposable restricted component', 3),
        refs: [ref(layer, secretClaim)] };
    const edges = [
        { id: 'edge.requires', from: linked.id, to: open.id, label: 'Requires', state: 'Working proposal', notes: 'The dependency is unresolved.' },
        { id: 'edge.alternative', from: open.id, to: branch.id, label: 'Alternative to', state: 'Alternative idea', notes: '' },
        { id: 'edge.loop', from: branch.id, to: linked.id, label: 'Recirculates to', state: 'Needs reconciliation', notes: 'Uncertain return path.' },
        { id: 'edge.restricted', from: secret.id, to: linked.id, label: 'Enables', state: 'Working proposal', notes: 'Disposable restricted connection.' }
    ];
    const design = { ...newDesign(root.id, 'Blank canvas', ref(layer, source), assert.fail),
        classification: 'Sect legacy', nodes: [linked, open, branch, secret], edges };
    return replaceDesign(replaceDesign(work, design), newDesign(combat.id, 'Blank canvas', null, assert.fail));
}
function projection(work, filters = all, index = model, sync) {
    const layer = workshop(index, work, filters, sync);
    return { layer, designs: techniqueDesigns(work, layer) };
}

test('saves a sentence and an empty draft, and offers optional templates with no invented text or connections', () => {
    const storage = { getItem(key) { return this[key] ?? null; }, setItem(key, value) { this[key] = value; } };
    const work = setup();
    const empty = newDesign(root.id, 'Blank canvas', null, assert.fail);
    saveWork(storage, replaceDesign(work, empty), model);
    assert.deepEqual(loadWork(storage, model).designs, [empty]);
    assert.equal(loadWork(storage, model).entities[0].description, root.description);
    for (const [name, cards] of templates) {
        let i = 0;
        const design = newDesign(root.id, name, null, prefix => prefix + '.' + ++i);
        assert.equal(design.nodes.length, cards.length);
        assert.ok(design.nodes.every(node => node.description === '' && node.refs.length === 0));
        assert.deepEqual(design.edges, []);
        read(replaceDesign(work, design));
    }
});

test('supports branching, cycles, custom labels and stable semantics after rearranging cards', () => {
    const work = fixture();
    const { layer, designs } = projection(work);
    const design = designs.get(root.id);
    const review = reviewDesign(design, layer);
    assert.deepEqual(review.map(issue => issue.kind), [
        'Open question', 'Alternative idea', 'Unfinished dependencies', 'Alternative idea', 'Needs reconciliation'
    ]);
    const focus = { ...emptyFocus(), ids: [root.id, combat.id], notes: [{ type: 'Objective', text: 'Session objective for testing' }] };
    const brief = techniqueBrief([...designs.values()], layer, model, focus, true);
    assert.match(brief, /Sect legacy/);
    assert.match(brief, /Disposable Mist Ribbon/);
    assert.match(brief, /Compare legacy/);
    assert.match(brief, /Discuss if novices need a pause/);
    assert.match(brief, /Recirculates to/);
    assert.match(brief, /Session objective for testing/);
    assert.match(brief, /Documented design · asserted · unspecified/);
    assert.match(brief, /https:\/\/github\.com\//);
    const moved = { ...design, nodes: design.nodes.map(node => ({ ...node, x: -111, y: 515 })) };
    assert.equal(techniqueBrief([moved, designs.get(combat.id)], layer, model, focus, true), brief);
    assert.doesNotMatch(techniqueBrief([design], layer, model, focus, false), /Session objective for testing/);
    assert.equal(model.entities.has(root.id), false);
});

test('migrates v2 fingerprints, entities, connections, ideas and chronology and round trips v3 backups', () => {
    const old = setup();
    const { designs, ...v2 } = old;
    assert.deepEqual(read({ ...v2, version: 2 }), old);
    const work = fixture();
    assert.deepEqual(read(portableWork(workingView(model, all, work), work)), work);
    const [design] = work.designs;
    const [node] = design.nodes;
    const [edge] = design.edges;
    for (const patch of [
        { entity: 'power.sword-canon' }, { entity: 'local.removed' }, { status: 'Approved' }, { source: { id: 'claim.nope', basis: '00000000' } },
        { nodes: [node, node] }, { nodes: [{ ...node, x: 1e10 }] },
        { nodes: [{ ...node, refs: [{ id: 'claim.secret', basis: 'invalid' }] }] },
        { edges: [edge, edge] }, { edges: [{ ...edge, to: edge.from }] },
        { edges: [{ ...edge, to: 'node.unavailable' }] }
    ]) assert.throws(() => read({ ...work, designs: [{ ...design, ...patch }] }), /Invalid or unsupported/);
    assert.throws(() => read({ ...work, designs: [design, design] }));
});

test('preserves missing references and reports changed index pins or active Sync findings', () => {
    const work = fixture();
    const revised = structuredClone(data);
    const claim = revised.claims.find(row => row.id === publicClaim);
    claim.object.value = 'Changed index wording.';
    const missing = 'claim.disposable-missing';
    work.designs[0].nodes[0].refs.push({ id: missing, basis: '00000000' });
    const index = makeModel(revised);
    const { layer, designs } = projection(read(work, index), all, index, {
        findings: [{ level:'review', claims:[secretClaim], sourceIds: [] },
            { level:'unavailable', sourceIds: claim.evidence.map(pin => pin.source) }]
    });
    const review = reviewDesign(designs.get(root.id), layer);
    assert.ok(review.some(item => item.text.includes('Missing reference · ' + missing)));
    assert.ok(review.some(item => item.text.includes('Silent return · Linked material changed')));
    assert.ok(review.some(item => item.text.includes('Silent return · Source verification unavailable')));
    assert.ok(review.some(item => item.text.includes('Disposable restricted component · Linked material changed')));
    assert.match(techniqueBrief([...designs.values()], layer, index, emptyFocus(), false), /Changed index wording/);
    assert.ok(portableWork(workingView(index, all, work), work).designs[0].nodes[0].refs.some(item => item.id === missing));
});

test('filters evidence, dependent components and relationships from briefs and portable files', () => {
    const work = fixture();
    for (const filters of [publicOnly, { ...all, authority: 'designed' }]) {
        const { layer, designs } = projection(work, filters);
        const visible = designs.get(root.id);
        assert.equal(visible.nodes.length, 3);
        assert.equal(visible.edges.length, 3);
        assert.doesNotMatch(techniqueBrief([visible], layer, model, emptyFocus(), false), /claim\.demon-secret|Disposable restricted|\[Approved · asserted · secret\]/);
        const backup = portableWork(workingView(model, filters, work), work);
        assert.doesNotMatch(JSON.stringify(backup), /claim\.demon-secret|Disposable restricted/);
        assert.deepEqual(read(backup), backup);
    }
    const restricted = projection(work, { ...publicOnly, authority: 'superseded' });
    assert.ok(!restricted.designs.has(root.id));
    assert.ok(!restricted.layer.lookup(root.id));
    assert.ok(!restricted.layer.lookup(idea.id));
    assert.ok(!restricted.layer.lookup(bond.id));
    assert.ok(restricted.designs.has(combat.id));
});
