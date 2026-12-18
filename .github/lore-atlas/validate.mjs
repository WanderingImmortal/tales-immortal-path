import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import Ajv2020 from 'ajv/dist/2020.js';
import { groupOf, makeModel, resolveEntityId, PREDICATE, TECHNIQUE_FIELDS, TECHNIQUE_RELATIONSHIPS, visibleTo } from './model.mjs';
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

function validateCultivation(model) {
    if (!model.cultivation) return;
    const { ladders, facetClaims, issueLinks } = model.cultivation;
    const entity = id => {
        assert.ok(model.entities.has(id), `Unknown cultivation entity ${id}`);
        return resolveEntityId(model, id);
    };
    const support = (ids, subject) => {
        for (const id of ids) {
            const claim = model.claimsById.get(id);
            assert.ok(claim, `Unknown cultivation claim ${id}`);
            if (subject) assert.ok([claim.subject, claim.object.entity].filter(Boolean).map(entity).includes(subject),
                `Cultivation claim ${id} does not support ${subject}`);
        }
    };
    const profiles = new Set(), placed = new Set();
    const unique = (set, id) => {
        assert.ok(!set.has(id), `Duplicate cultivation identity or position ${id}`);
        set.add(id);
    };
    for (const ladder of ladders) {
        const path = entity(ladder.path);
        unique(profiles, path);
        support(ladder.claimIds, path);
        const order = new Set(), runtime = new Set(), members = new Map(), stagePositions = new Set();
        for (const member of ladder.members) {
            const id = entity(member.entity);
            unique(profiles, id);
            members.set(id, member);
            support(member.claimIds, id);
            if (member.order !== undefined) unique(order, member.order);
            if (member.runtimeIndex !== undefined) {
                assert.ok(ladder.kind === 'contemporary' && member.role === 'realm' && !member.parent &&
                    member.order === member.runtimeIndex + 1, `Invalid runtime realm mapping for ${id}`);
                unique(runtime, member.runtimeIndex);
            }
        }
        if (ladder.kind === 'contemporary') assert.equal(runtime.size, 9, `Expected nine runtime realm mappings for ${path}`);
        if (ladder.coverage === 'unknown') assert.ok(!order.size, `Unknown progression cannot assign positions to ${path}`);
        for (const [id, member] of members) {
            if (member.parent) assert.ok(members.has(entity(member.parent)) && member.order === undefined,
                `Invalid cultivation parent for ${id}`);
            if (member.presentation) {
                const { kind, position, group } = member.presentation;
                assert.ok(member.parent, `Stage presentation requires a parent: ${id}`);
                if (kind === 'sequence') assert.ok(position, `Sourced sequence requires a position: ${id}`);
                if (position) {
                    assert.ok(['sequence','optional'].includes(kind), `Unordered stage type cannot have a position: ${id}`);
                    unique(stagePositions, JSON.stringify([entity(member.parent), group ?? '', position]));
                }
                if (group) assert.ok(position, `Sequence group requires a position: ${id}`);
            }
            if (['substage', 'threshold', 'transitional_state'].includes(member.role)) assert.ok(member.parent,
                `Missing cultivation parent for ${id}`);
        }
        acyclic([...members.keys()], id => [members.get(id).parent].filter(Boolean).map(entity), 'Cultivation parent');
        const anchors = id => members.get(id).parent ? anchors(entity(members.get(id).parent)) : id;
        const advancing = [];
        for (const route of ladder.transitions) {
            const id = entity(route.id);
            unique(profiles, id);
            const from = entity(route.from), to = entity(route.to);
            assert.ok(members.has(from) && members.has(to) && from !== to, `Invalid cultivation endpoints for ${id}`);
            support(route.claimIds, id);
            for (const challenge of route.challenges ?? []) {
                support(challenge.claimIds);
                for (const claimId of challenge.claimIds) {
                    assert.ok([id, path, from, to].includes(entity(model.claimsById.get(claimId).subject)),
                        `Challenge evidence is outside this route: ${claimId}`);
                }
            }
            if (['recovery', 'failure'].includes(route.kind)) continue;
            const start = anchors(from), end = anchors(to);
            const fromOrder = members.get(start).order, toOrder = members.get(end).order;
            if (route.kind === 'breakthrough' && fromOrder !== undefined && toOrder !== undefined) {
                assert.ok(fromOrder < toOrder, `Ordinary cultivation route must advance: ${id}`);
            }
            advancing.push({ from, to, account: route.account });
        }
        for (const account of new Set([undefined, ...advancing.map(route => route.account)])) {
            const routes = advancing.filter(route => !route.account || route.account === account);
            acyclic([...members.keys()], id => routes.filter(route => route.from === id).map(route => route.to), 'Cultivation advancement');
        }
    }
    for (const [id, facets] of Object.entries(facetClaims)) {
        assert.ok(profiles.has(entity(id)), `Invalid cultivation profile for facets: ${id}`);
        for (const ids of Object.values(facets)) support(ids);
    }
    for (const link of issueLinks) {
        unique(placed, link.issue);
        assert.ok(model.issuesById.has(link.issue), `Unknown cultivation issue ${link.issue}`);
        assert.ok(model.sources.has(link.finding), `Unknown audit finding ${link.finding}`);
        support(link.claimIds);
    }
    const dependencies = new Map(issueLinks.map(link => [link.issue, link.dependsOn]));
    for (const link of issueLinks) {
        for (const id of [...link.dependsOn, ...link.relatedIssues ?? []]) {
            assert.ok(dependencies.has(id) && id !== link.issue, `Invalid cultivation issue reference: ${id}`);
        }
    }
    acyclic([...dependencies.keys()], id => dependencies.get(id), 'Cultivation issue dependency');
}

export function validateAtlas(data, schema, policy) {
    const ajv = new Ajv2020({ allErrors: true, strictTypes: false });
    ajv.addFormat('uri', value => URL.canParse(value));
    const validate = ajv.compile(schema);
    assert.ok(validate(data), ajv.errorsText(validate.errors, { separator: '\n' }));

    const ids = new Set();
    for (const records of [data.sources, data.entities, data.claims, data.issues, data.history?.sequences ?? []]) {
        for (const record of records) {
            assert.ok(!ids.has(record.id), `Duplicate stable ID ${record.id}`);
            ids.add(record.id);
        }
    }
    const model = makeModel(data);
    const visibleTechniques = new Set(data.claims.filter(c =>
        c.predicate === 'technique_classification' && visibleTo(c, 'public')).map(c => c.subject));
    const issues = new Set(data.issues.map(issue => issue.id));
    const claims = new Map(data.claims.map(claim => [claim.id, claim]));
    const hasEntity = id => assert.ok(model.entities.has(id), `Unknown entity ${id}`);
    const isEvent = id => ['event', 'agreement'].includes(model.entities.get(id)?.kind);
    const requireEra = id => assert.equal(model.entities.get(id)?.kind, 'era', `Invalid era ${id}`);
    const requireEvidence = evidence => {
        for (const ref of evidence) assert.ok(model.sources.has(ref.source), `Unknown source ${ref.source}`);
    };
    function requireTime(time) {
        if (time?.era) requireEra(time.era);
        for (const id of time?.eraPlacement?.eras ?? []) requireEra(id);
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
        if (Object.hasOwn(TECHNIQUE_FIELDS, claim.predicate)) {
            const factionDetail = ['legacy_gap', 'cultivation_philosophy'].includes(claim.predicate) &&
                groupOf(model.entities.get(claim.subject)) === 'Faction';
            assert.ok(factionDetail || model.techniques.has(claim.subject), `Technique field needs a profile: ${claim.id}`);
            assert.ok(typeof claim.object.value === 'string' && claim.object.value.trim(), `Empty technique field: ${claim.id}`);
        }
        if (Object.hasOwn(TECHNIQUE_RELATIONSHIPS, claim.predicate)) {
            if (['technique_at_event','derived_from','part_of_legacy'].includes(claim.predicate)) {
                assert.ok(model.techniques.has(claim.subject) &&
                    (claim.predicate === 'technique_at_event' ? isEvent(target) : model.techniques.has(target)),
                `Invalid technique or related endpoint: ${claim.id}`);
            } else {
                const groups = ['founded_on','signature_art','legacy_art'].includes(claim.predicate)
                    ? ['Faction'] : ['Faction', 'Character'];
                assert.ok(model.techniques.has(target) && groups.includes(groupOf(model.entities.get(claim.subject))),
                    `Invalid actor or technique: ${claim.id}`);
            }
        }
        const techniqueIds = [claim.subject, target].filter(id => model.techniques.has(id));
        if (techniqueIds.length) {
            assert.ok(!visibleTo(claim, 'public') || techniqueIds.every(id => visibleTechniques.has(id)),
                `Public claim reveals a restricted technique: ${claim.id}`);
            if (claim.disposition === 'implementation' && (Object.hasOwn(TECHNIQUE_FIELDS, claim.predicate) ||
                Object.hasOwn(TECHNIQUE_RELATIONSHIPS, claim.predicate))) {
                assert.ok(claim.evidence.some(ref => ref.role === 'runtime_support' &&
                    model.sources.get(ref.source).channel === 'runtime'), `Technique implementation needs runtime evidence: ${claim.id}`);
            }
        }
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

        if (claim.predicate === 'chronology') assert.ok(isEvent(claim.subject) && !target && claim.time,
            `Chronology claim needs an event, a statement and time metadata: ${claim.id}`);
    }
    acyclic([...claims.keys()], id => claims.get(id).supersedes ?? [], 'Claim supersession');
    for (const id of data.history?.eraOrder ?? []) requireEra(id);
    for (const sequence of data.history?.sequences ?? []) {
        requireEvidence(sequence.evidence);
        for (const id of sequence.events) assert.ok(isEvent(id), `Invalid event ${id} in ${sequence.id}`);
    }
    for (const issue of data.issues) {
        requireEvidence(issue.evidence);
        issue.subjects.forEach(hasEntity);
    }
    validateCultivation(model);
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
