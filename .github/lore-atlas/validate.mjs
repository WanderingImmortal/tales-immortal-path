import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import Ajv2020 from 'ajv/dist/2020.js';
import { makeModel, PREDICATE } from './model.mjs';
import { checkSync, validatePolicy } from './sync.mjs';

const directory = new URL('./', import.meta.url);
const repo = 'https://github.com/WanderingImmortal/tales-immortal-path';

function acyclic(ids, dependencies, label) {
    const complete = new Set();
    const path = new Set();
    function visit(id) {
        assert.ok(!path.has(id), `${label} cycle at ${id}`);
        if (complete.has(id)) return;
        path.add(id);
        for (const dependency of dependencies(id)) visit(dependency);
        path.delete(id);
        complete.add(id);
    }
    ids.forEach(visit);
}

export function validateAtlas(data, schema, policy) {
    const ajv = new Ajv2020({ allErrors: true, strictTypes: false });
    ajv.addFormat('uri', value => URL.canParse(value));
    const validate = ajv.compile(schema);
    assert.ok(validate(data), ajv.errorsText(validate.errors, { separator: '\n' }));

    const ids = new Set();
    for (const records of [data.sources, data.entities, data.claims, data.issues]) {
        for (const record of records) {
            assert.ok(!ids.has(record.id), `Duplicate stable ID ${record.id}`);
            ids.add(record.id);
        }
    }
    const model = makeModel(data);
    const issues = new Set(data.issues.map(issue => issue.id));
    const claims = new Map(data.claims.map(claim => [claim.id, claim]));
    const hasEntity = id => assert.ok(model.entities.has(id), `Unknown entity ${id}`);
    const isEvent = id => ['event', 'agreement'].includes(model.entities.get(id)?.kind);
    const requireEvidence = evidence => {
        for (const ref of evidence) assert.ok(model.sources.has(ref.source), `Unknown source ${ref.source}`);
    };
    function requireTime(time) {
        if (time?.era) assert.equal(model.entities.get(time.era)?.kind, 'era', `Invalid era ${time.era}`);
        for (const id of [time?.startEvent, time?.endEvent, ...(time?.relative ?? []).map(item => item.target)].filter(Boolean)) {
            assert.ok(isEvent(id), `Invalid event reference ${id}`);
        }
    }

    for (const source of data.sources) {
        const segments = source.path.split('/');
        assert.ok(segments.every(segment => segment && !['.','..'].includes(segment)) &&
            !/[\\\r\n\0:]/.test(source.path), `Invalid repository path for ${source.id}`);
        assert.equal(source.channel === 'open_pr', Boolean(source.pr), `Invalid PR scope for ${source.id}`);
        if (source.lines) assert.ok(source.lines.end >= source.lines.start, `Reversed lines for ${source.id}`);
        const range = source.lines ? `#L${source.lines.start}-L${source.lines.end}` : '';
        const permalink = `${repo}/blob/${source.revision}/${segments.map(encodeURIComponent).join('/')}`;
        if (source.url) assert.ok(source.url === permalink + range ||
            (!range && source.section && source.url.startsWith(permalink + '#')), `Invalid pinned URL for ${source.id}`);
    }

    const externalKeys = new Set();
    for (const entity of data.entities) {
        if (entity.redirectTo) hasEntity(entity.redirectTo);
        for (const alias of entity.aliases ?? []) {
            requireEvidence(alias.evidence);
            requireTime(alias.time);
        }
        for (const id of entity.externalIds ?? []) {
            const source = model.sources.get(id.source);
            assert.ok(source?.channel === 'runtime', `External ID ${id.key} requires runtime evidence`);
            const key = `${source.path}:${id.registry}.${id.key}`;
            assert.ok(!externalKeys.has(key), `Conflicting external ID ${key}`);
            externalKeys.add(key);
        }
    }
    acyclic([...model.entities.keys()], id => [model.entities.get(id).redirectTo].filter(Boolean), 'Entity redirect');

    const sequence = new Map();
    for (const claim of data.claims) {
        hasEntity(claim.subject);
        const target = claim.object.entity;
        if (target) {
            hasEntity(target);
            assert.ok(Object.hasOwn(PREDICATE, claim.predicate), `Unmapped relationship ${claim.predicate}`);
        }
        if (claim.predicate === 'participates_in') {
            assert.ok(isEvent(target), `Participation must target an event: ${claim.id}`);
        }
        requireEvidence(claim.evidence);
        if (claim.disposition === 'approved') {
            assert.ok(claim.evidence.some(ref => ref.role === 'approval' &&
                ['main_note','author_record'].includes(model.sources.get(ref.source).channel)),
                `Approved claim needs owning approval evidence: ${claim.id}`);
        }
        for (const id of [...(claim.visibility.holders ?? []), ...(claim.visibility.reportedBy ?? [])]) hasEntity(id);
        for (const id of claim.issues ?? []) assert.ok(issues.has(id), `Unknown issue ${id}`);
        for (const id of claim.supersedes ?? []) {
            assert.ok(claims.has(id), `Unknown superseded claim ${id}`);
            assert.equal(claims.get(id).disposition, 'superseded', `Replaced claim ${id} requires superseded disposition`);
        }
        requireTime(claim.time);
        for (const place of claim.places ?? []) {
            if (place.entity) assert.ok(['site','place','region'].includes(model.entities.get(place.entity)?.kind), `Invalid place for ${claim.id}`);
        }
        if (claim.qualifiers?.allegiance) hasEntity(claim.qualifiers.allegiance);

        if (claim.predicate === 'overview' && isEvent(claim.subject) && claim.disposition !== 'superseded') {
            for (const anchor of claim.time?.relative ?? []) {
                if (anchor.certainty !== 'asserted' || !['before', 'after', 'during'].includes(anchor.relation)) continue;
                const [later, earlier] = anchor.relation === 'before' ? [anchor.target, claim.subject] : [claim.subject, anchor.target];
                if (!sequence.has(later)) sequence.set(later, []);
                sequence.get(later).push(earlier);
            }
        }
    }
    acyclic([...claims.keys()], id => claims.get(id).supersedes ?? [], 'Claim supersession');
    acyclic([...sequence.keys()], id => sequence.get(id) ?? [], 'Asserted historical sequence');
    for (const issue of data.issues) {
        requireEvidence(issue.evidence);
        issue.subjects.forEach(hasEntity);
    }
    validatePolicy(policy, new Set(model.entities.keys()));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const read = async path => JSON.parse(await readFile(new URL(path, directory), 'utf8'));
    const [data, schema, policy] = await Promise.all([
        read('atlas.json'), read('../../docs/audits/lore-atlas-phase-1/atlas.schema.json'), read('maintenance.json')
    ]);
    validateAtlas(data, schema, policy);
    const report = await checkSync();
    assert.equal(report.counts.structural, 0, report.findings.filter(item =>
        item.level === 'structural').map(item => `${item.path}: ${item.detail}`).join('\n'));
    console.log(`Validated schema and references for ${data.entities.length} entities, ${data.claims.length} claims and ${data.issues.length} gap records.`);
    console.log(`${report.sources.filter(source => source.indexedLines).length}/${data.sources.length} pinned locators checked locally. Run sync.mjs for review, availability and coverage findings.`);
}
