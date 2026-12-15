import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
    DEFAULT_FILTERS, GRAPH_PAGE_SIZE, discussionBrief, emptyFocus, entityClaims, findEntities,
    graphPage, makeModel, neighborhood, orderForPages, project, timeline
} from './model.mjs';

const model = makeModel(JSON.parse(readFileSync(new URL('atlas.json', import.meta.url), 'utf8')));
const filters = { ...DEFAULT_FILTERS, region: 'all', authority: 'all' };
const regionalProfiles = new Map([
    ['place.heartlands', 'person.yun-jian'], ['place.frostbite', 'org.yin-maiden'],
    ['place.dustbone', 'place.threshold'], ['place.jade', 'org.storm-dragon'], ['place.emberwild', 'org.emberwild']
]);

test('the expanded index retains all Phase 1 entity IDs with evidence', () => {
    for (const file of ['characters.md', 'entities.md', 'history.md']) {
        const audit = readFileSync(new URL(`../../docs/audits/lore-atlas-phase-1/${file}`, import.meta.url), 'utf8');
        for (const [, id] of audit.matchAll(/^\| `((?:org|person|place|power|era|event)\.[\w-]+)`/gm)) {
            assert.ok(model.entities.has(id), `Indexed profile missing for ${id}`);
            assert.ok(entityClaims(model, id, 'all').length, `Indexed claim missing for ${id}`);
        }
    }
});

test('every regional collection is searchable and graph pages cover the full projection', () => {
    for (const [region, id] of regionalProfiles) {
        const { label } = model.entities.get(id);
        assert.ok(findEntities(model, label, 'public').some(item => item.id === id));
        assert.ok(project(model, { ...filters, region }, 'World Index').nodes.some(item => item.id === id));
    }
    const projection = orderForPages(project(model, { ...filters, knowledge: 'all' }, 'World Index'));
    const seen = new Set();
    for (let index = 0; index < Math.ceil(projection.nodes.length / GRAPH_PAGE_SIZE); index++) {
        const page = graphPage(projection, index);
        const ids = new Set(page.nodes.map(item => item.id));
        assert.ok(ids.size <= GRAPH_PAGE_SIZE);
        for (const id of ids) {
            assert.ok(!seen.has(id));
            seen.add(id);
        }
        for (const edge of page.edges) assert.ok(ids.has(edge.subject) && ids.has(edge.object.entity));
    }
    assert.equal(seen.size, model.entities.size);
});

test('cross-region links and two eras retain their separate terms and authority', () => {
    const war = { ...filters, era: 'era.dao-wars' };
    const peace = { ...filters, era: 'era.imperial-sky' };
    const warEdges = project(model, war, 'World Index').edges;
    const peaceEdges = project(model, peace, 'World Index').edges;
    assert.ok(warEdges.some(edge => edge.id === 'claim.phoenix-lotus-war' && edge.time.endEvent === 'event.lotus-retreat'));
    assert.ok(peaceEdges.some(edge => edge.id === 'claim.phoenix-lotus-charter' && edge.disposition === 'designed'));
    assert.ok(!peaceEdges.some(edge => edge.id === 'claim.phoenix-lotus-war' || edge.id === 'claim.rel-lotus-caravans'));
    const dustboneWar = project(model, { ...war, region: 'place.dustbone' }, 'World Index');
    assert.ok(dustboneWar.edges.some(edge => edge.id === 'claim.rel-lotus-caravans' &&
        edge.subject === 'org.jade-lotus' && edge.object.entity === 'org.dune-riders'));
    const timelineResult = timeline(model, { ...filters, knowledge: 'all' }, 'World Index');
    const phaseOf = id => timelineResult.phases.findIndex(phase => phase.some(claim => claim.subject === id));
    assert.ok(phaseOf('event.first-cascade') >= 0);
    assert.ok(phaseOf('event.second-cascade') > phaseOf('event.first-cascade'));
    assert.ok(timelineResult.undated.some(claim => claim.subject === 'event.prisoner-lineage'));
});

test('restricted draft accounts and open questions follow knowledge and authority into prompts', () => {
    const id = 'person.dune-sovereign';
    const account = 'claim.dune-draft-steward';
    const neighbors = neighborhood(project(model, filters, 'World Index'), [id]);
    assert.ok(neighbors.nodes.some(node => node.id === id));
    assert.ok(!findEntities(model, 'Redwell graft partnership', 'public').length);
    assert.ok(findEntities(model, 'Redwell graft partnership', 'all').length);
    assert.ok(!entityClaims(model, id, 'public').some(claim => claim.id === account));
    assert.ok(entityClaims(model, id, 'all').some(claim => claim.id === account));
    const publicBrief = discussionBrief(model, emptyFocus(), [id], 'audit', filters);
    const developerBrief = discussionBrief(model, emptyFocus(), [id], 'audit', { ...filters, knowledge: 'all' });
    const approvedBrief = discussionBrief(model, emptyFocus(), [id], 'audit', { ...filters, knowledge: 'all', authority: 'approved' });
    assert.doesNotMatch(publicBrief, /sustains a grand array out of responsibility/);
    assert.match(developerBrief, /sustains a grand array out of responsibility/);
    assert.match(developerBrief, /94471abf6fd44080fe8e4701fb7f800a312ce54e/);
    assert.doesNotMatch(approvedBrief, /sustains a grand array out of responsibility/);
});
