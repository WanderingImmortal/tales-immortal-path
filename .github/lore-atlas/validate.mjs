import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { AUTHORITY, DEFAULT_FILTERS, GAP_LABEL, makeModel, PREDICATE, project, timeline } from './model.mjs';

const directory = new URL('./', import.meta.url);
const root = fileURLToPath(new URL('../../', directory));
const data = JSON.parse(await readFile(new URL('atlas.json', directory), 'utf8'));
const schema = JSON.parse(await readFile(new URL('docs/audits/lore-atlas-phase-1/atlas.schema.json', new URL('../../', directory)), 'utf8'));
assert.equal(data.schemaVersion, schema.properties.schemaVersion.const);
for (const key of schema.required) assert.ok(Object.hasOwn(data, key), `Missing ${key}`);

const ids = new Set();
for (const key of ['sources', 'entities', 'claims', 'issues']) {
    assert.ok(Array.isArray(data[key]), `${key} must be an array`);
    for (const record of data[key]) {
        assert.match(record.id, new RegExp(schema.$defs.id.pattern));
        assert.ok(!ids.has(record.id), `Duplicate id ${record.id}`);
        ids.add(record.id);
    }
}

const model = makeModel(data);
const issues = new Set(data.issues.map(issue => issue.id));
const claims = new Set(data.claims.map(claim => claim.id));
const hasEntity = id => assert.ok(model.entities.has(id), `Unknown entity ${id}`);
const requireEvidence = (evidence, id) => {
    assert.ok(evidence?.length, `No evidence for ${id}`);
    for (const ref of evidence) {
        assert.ok(model.sources.has(ref.source), `Unknown source ${ref.source} in ${id}`);
        assert.ok(schema.$defs.evidence.properties.role.enum.includes(ref.role), `Unknown evidence role for ${id}`);
    }
};

let locallyVerified = 0;
const external = [];
for (const source of data.sources) {
    assert.match(source.revision, /^[a-f0-9]{40}$/);
    assert.ok(source.path.startsWith('docs/ideas/') && !source.path.includes('..'), `Invalid path for ${source.id}`);
    const url = new URL(source.url);
    const path = `/WanderingImmortal/tales-immortal-path/blob/${source.revision}/${source.path}`;
    assert.equal(url.origin, 'https://github.com');
    assert.equal(url.pathname, path);
    assert.ok(source.lines.start > 0 && source.lines.end >= source.lines.start, `Invalid lines for ${source.id}`);
    assert.equal(url.hash, `#L${source.lines.start}-L${source.lines.end}`);

    try {
        execFileSync('git', ['cat-file', '-e', `${source.revision}^{commit}`], { cwd: root, stdio: 'ignore' });
    } catch {
        // The app uses pinned open-PR citations without needing those refs fetched for local launch.
        external.push(source.id);
        continue;
    }
    const text = execFileSync('git', ['show', `${source.revision}:${source.path}`], { cwd: root, encoding: 'utf8' });
    assert.ok(source.lines.end <= text.trimEnd().split('\n').length, `Stale line locator for ${source.id}`);
    locallyVerified++;
}
for (const entity of data.entities) {
    assert.ok(entity.label.trim() && schema.$defs.entity.properties.kind.enum.includes(entity.kind), entity.id);
    if (entity.redirectTo) hasEntity(entity.redirectTo);
    for (const alias of entity.aliases ?? []) requireEvidence(alias.evidence, entity.id);
}
for (const claim of data.claims) {
    hasEntity(claim.subject);
    const target = claim.object.entity;
    assert.notEqual(Boolean(target), Object.hasOwn(claim.object,'value'), `Provide exactly one object form for ${claim.id}`);
    if (target) {
        hasEntity(target);
        assert.ok(PREDICATE[claim.predicate], `Unmapped relationship ${claim.predicate}`);
    }
    assert.ok(AUTHORITY[claim.disposition], `Invalid authority for ${claim.id}`);
    assert.ok(schema.$defs.claim.properties.truth.enum.includes(claim.truth), `Invalid truth scope for ${claim.id}`);
    assert.ok(schema.$defs.visibility.properties.level.enum.includes(claim.visibility.level), `Invalid audience for ${claim.id}`);
    for (const id of [...(claim.visibility.holders ?? []), ...(claim.visibility.reportedBy ?? [])]) hasEntity(id);
    requireEvidence(claim.evidence, claim.id);
    if (claim.disposition === 'approved') {
        assert.ok(claim.evidence.some(ref => ref.role === 'approval' && model.sources.get(ref.source).channel === 'main_note'),
            `Approved claim needs owning main evidence: ${claim.id}`);
    }
    for (const id of claim.issues ?? []) assert.ok(issues.has(id), `Unknown issue ${id}`);
    for (const id of claim.supersedes ?? []) assert.ok(claims.has(id), `Unknown superseded claim ${id}`);
    if (claim.time?.era) assert.equal(model.entities.get(claim.time.era)?.kind, 'era', `Invalid era for ${claim.id}`);
    for (const id of [claim.time?.startEvent, claim.time?.endEvent, ...(claim.time?.relative ?? []).map(item => item.target)].filter(Boolean)) {
        assert.ok(['event','agreement'].includes(model.entities.get(id)?.kind), `Invalid event reference ${id}`);
    }
    for (const place of claim.places ?? []) {
        if (place.precision !== 'unknown') assert.ok(['site','place','region'].includes(model.entities.get(place.entity)?.kind), claim.id);
    }
    if (claim.qualifiers?.allegiance) hasEntity(claim.qualifiers.allegiance);
}
for (const issue of data.issues) {
    assert.ok(GAP_LABEL[issue.kind], issue.id);
    requireEvidence(issue.evidence, issue.id);
    issue.subjects.forEach(hasEntity);
}

const wholeAtlas = Object.fromEntries(Object.keys(DEFAULT_FILTERS).map(key => [key, 'all']));
const sequence = timeline(model, wholeAtlas);
const phases = new Map(sequence.phases.flatMap((phase, index) => phase.map(event => [event.subject, index])));
assert.ok(phases.get('event.garden-walk') < phases.get('event.seven-days'));
assert.ok(phases.get('event.seven-days') < phases.get('event.ember-crown'));
assert.ok(phases.get('event.ember-crown') < phases.get('event.phoenix-truce'));
assert.ok(sequence.undated.some(claim => claim.subject === 'event.time-envoy-battle'));
const publicGraph = project(model, DEFAULT_FILTERS);
assert.ok(publicGraph.nodes.some(({ id }) => id === 'person.flame-emperor'));
assert.ok(!publicGraph.edges.some(({ id }) => id === 'claim.demon-clone'));
assert.ok(project(model, wholeAtlas, 'War Legends').nodes.some(({ id }) => id === 'person.soul-king'));
console.log(`Validated ${data.entities.length} entities, ${data.claims.length} claims and ${data.issues.length} gap records.`);
console.log(`Checked ${locallyVerified} pinned source files locally. Source refs outside this checkout: ${external.join(', ') || 'none'}.`);
