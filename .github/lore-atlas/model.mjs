import { chronologyConflicts, describeTime, hasChronology, isHistorical, timeRelations } from './chronology.mjs';

export const KIND_LABEL = {
    person: 'Character', being: 'Character', faction: 'Faction', polity: 'Faction',
    event: 'Event', agreement: 'Event', place: 'Place', site: 'Place', region: 'Region', era: 'Era',
    office: 'Office', dynasty: 'Faction', concept: 'Concept', ability: 'Concept', attainment: 'Concept',
    inheritance: 'Concept', treasure: 'Concept', physique: 'Concept',
    technique: 'Technique', canon: 'Canon', scripture: 'Scripture'
};

export const TECHNIQUE_FIELDS = {
    technique_classification: 'Classification',
    cultivation_path: 'Cultivation path',
    cultivation_principle: 'Dao & principles',
    cultivation_philosophy: 'Cultivation philosophy',
    technique_capability: 'Purpose & capabilities',
    technique_requirement: 'Requirements & restrictions',
    technique_limitation: 'Costs & limitations',
    technique_origin: 'Historical origin',
    technique_status: 'Availability & inheritance status',
    legacy_gap: 'Foundational legacy development'
};
export const TECHNIQUE_RELATIONSHIPS = {
    founded_on: 'Foundational legacy',
    signature_art: 'Signature art',
    legacy_art: 'Supporting legacy',
    created_technique: 'Created',
    safeguards_technique: 'Safeguards',
    owns_technique: 'Owns',
    inherited_technique: 'Inherited access',
    shares_technique: 'Shares access',
    stole_technique: 'Stole',
    studies_technique: 'Studies',
    practices_technique: 'Practises',
    mastered_technique: 'Mastered',
    used_technique: 'Demonstrated use',
    derived_from: 'Derived from',
    part_of_legacy: 'Part of lineage',
    technique_at_event: 'Recorded at event'
};
export const PRACTITIONER_RELATIONSHIPS = new Set(['practices_technique', 'mastered_technique', 'used_technique']);
export const TECHNIQUE_COLLECTION = 'Technique Index';
export const AUTHORITY = {
    approved: 'Approved', designed: 'Documented design', author_direction_in_review: 'Author direction in review',
    provisional: 'Provisional', implementation: 'Implemented', superseded: 'Superseded', unresolved: 'Unresolved'
};
export const GAP_LABEL = {
    development_gap: 'Underdeveloped', deliberate_mystery: 'Intentional mystery', source_conflict: 'Source conflict',
    identity_review: 'Identity question', unavailable_evidence: 'Evidence unavailable', runtime_migration: 'Runtime difference'
};
export const PREDICATE = {
    elder_sibling_of: ['family', 'Elder sibling', 'Kinship'],
    participates_in: ['event', 'Participates', 'Participation'],
    represents: ['political', 'Represents', 'Faction & office'],
    leads: ['political', 'Leads', 'Faction & office'],
    allied_with: ['political', 'Allied', 'Faction & office'],
    acts_for: ['political', 'Acts for', 'Faction & office'],
    defends: ['political', 'Defends', 'Faction & office'],
    succeeds: ['political', 'Succeeds', 'Faction & office'],
    advises: ['political', 'Advises', 'Faction & office'],
    creates: ['political', 'Creates', 'Faction & office'],
    opposes: ['conflict', 'Opposes', 'Conflict'],
    executes: ['conflict', 'Executes', 'Conflict'],
    possible_discovery_at: ['geography', 'Possible discovery', 'Geography & access'],
    kinship: ['family', 'Kinship', 'Kinship'],
    mentors: ['mentorship', 'Mentorship', 'Mentorship'],
    affiliated_with: ['political', 'Affiliation', 'Faction & office'],
    political_tie: ['political', 'Political tie', 'Faction & office'],
    conflict_with: ['conflict', 'Conflict', 'Conflict'],
    association: ['event', 'Association', 'Participation'],
    historical_association: ['event', 'Historical connection', 'Participation'],
    location_association: ['geography', 'Location association', 'Geography & access'],
    ...Object.fromEntries(Object.entries(TECHNIQUE_RELATIONSHIPS).map(([key, name]) =>
        [key, ['technique', name, 'Cultivation legacies']]))
};
export const RELATIONSHIP_GROUPS = Object.fromEntries(Object.values(PREDICATE).map(([kind,,label]) => [kind, label]));
export const DEFAULT_FILTERS = Object.freeze({
    type: 'all', region: 'place.heartlands', era: 'all',
    relationship: 'all', authority: 'approved', knowledge: 'public'
});
const OPEN_FILTERS = Object.fromEntries(Object.keys(DEFAULT_FILTERS).map(key => [key, 'all']));
export const COLLECTIONS = ['Capital Turn', 'War Legends', 'Ancients & Sites', 'Faction Index', 'World Index', TECHNIQUE_COLLECTION];
export const GRAPH_PAGE_SIZE = 32;
const CAPITAL_ENTITIES = new Set([
    "era.dao-wars",
    "era.imperial-sky",
    "place.heartlands",
    "place.tianjing",
    "place.ember-crown",
    "place.solitary-sword",
    "place.lotus-valley",
    "place.ashen-garden",
    "place.emberwild",
    "org.tian",
    "org.celestial-sword",
    "org.golden-phoenix",
    "org.jade-lotus",
    "org.heavenly-demon",
    "org.void-temple",
    "org.hollow-throne",
    "org.sanctuary",
    "person.tian-immortal",
    "person.tian-emperor",
    "person.sword-immortal",
    "person.flame-emperor",
    "person.phoenix-immortal",
    "person.leng-shuyu",
    "person.heavenly-demon",
    "person.demon-blood-clone",
    "person.soul-king",
    "person.sanctuary-zither",
    "person.river-time-envoy",
    "person.black-flame-queen",
    "event.tian-siege",
    "event.garden-walk",
    "event.seven-days",
    "event.ember-crown",
    "event.phoenix-truce",
    "event.lotus-bluff",
    "event.archive-oath",
    "event.charter",
    "event.soul-king-clash",
    "event.time-envoy-battle"
]);

export function groupOf(entity) {
    return entity.catalogued ? 'Technique' : KIND_LABEL[entity.kind] ?? entity.kind;
}

export const isTechnique = entity => Boolean(entity?.catalogued) ||
    (entity?.local && ['technique', 'canon', 'scripture', 'inheritance'].includes(entity.kind));

export function edgeLabel(claim) {
    return claim.qualifiers?.role ?? PREDICATE[claim.predicate]?.[1] ??
        TECHNIQUE_FIELDS[claim.predicate] ?? claim.predicate.replaceAll('_', ' ');
}

export function visibleTo(claim, knowledge) {
    return knowledge === 'all' || ['public', 'unspecified'].includes(claim.visibility.level);
}

function addIndex(index, key, record) {
    if (!index.has(key)) index.set(key, []);
    index.get(key).push(record);
}

export function makeModel(data) {
    const techniques = new Set(data.claims.filter(c => c.predicate === 'technique_classification').map(c => c.subject));
    const entities = new Map(data.entities.map(entity => [entity.id, techniques.has(entity.id)
        ? { ...entity, catalogued: true } : entity]));
    const sources = new Map(data.sources.map(source => [source.id, source]));
    const claimsByEntity = new Map();
    const issuesByEntity = new Map();
    for (const claim of data.claims) {
        addIndex(claimsByEntity, claim.subject, claim);
        if (claim.object.entity && claim.object.entity !== claim.subject) {
            addIndex(claimsByEntity, claim.object.entity, claim);
        }
    }
    const discoverable = { public: new Set(), all: new Set() };
    const legendIds = new Set(['person.da-chi']);
    for (const claim of data.claims) {
        const endpoints = [claim.subject, claim.object.entity].filter(Boolean);
        for (const id of endpoints) {
            discoverable.all.add(id);
            if (visibleTo(claim, 'public')) discoverable.public.add(id);
            if (claim.evidence.some(ref => sources.get(ref.source)?.pr === 266)) legendIds.add(id);
        }
    }
    const searchEntries = [...entities.values()].map(entity => [entity,
        [entity.label, groupOf(entity), ...(entity.aliases ?? []).map(alias => alias.text)].join(' ').toLowerCase()
    ]).sort(([first], [second]) => first.label.localeCompare(second.label));
    for (const issue of data.issues) {
        for (const id of issue.subjects) addIndex(issuesByEntity, id, issue);
    }
    const claimsById = new Map(data.claims.map(claim => [claim.id, claim]));
    const issuesById = new Map(data.issues.map(issue => [issue.id, issue]));
    const cultivationIssues = new Map((data.cultivation?.issueLinks ?? []).map(link => [link.issue, link]));
    return { ...data, entities, sources, claimsByEntity, claimsById, issuesByEntity, issuesById, cultivationIssues,
        discoverable, legendIds, searchEntries, techniques };
}

// The issue question and citation can identify competing accounts. Only show
// them when the current view permits all of the designated supporting claims.
export function indexIssueVisible(model, issue, filters) {
    const link = model.cultivationIssues?.get(issue.id);
    return !link || link.claimIds.every(id => {
        const claim = model.claimsById.get(id);
        return claim && visibleTo(claim, filters.knowledge) &&
            (filters.authority === 'all' || filters.authority === claim.disposition);
    });
}

function inAuthorityAndTime(claim, filters) {
    return visibleTo(claim, filters.knowledge) &&
        (filters.authority === 'all' || claim.disposition === filters.authority) &&
        (filters.era === 'all' || claim.time?.era === filters.era);
}

function matchesRegion(claim, region) {
    return region === 'all' || (claim.places ?? []).some(place => place.entity === region);
}

function sourceScope(model, collection) {
    if (collection === 'Capital Turn') return CAPITAL_ENTITIES;
    if (collection === 'War Legends') return model.legendIds;
    if (collection === 'Ancients & Sites') {
        const ages = new Set(['era.primordial', 'era.early-heaven', 'era.golden', 'era.warring-states']);
        return new Set([
            ...[...model.entities.values()].filter(entity => entity.kind === 'site' || ages.has(entity.id)).map(entity => entity.id),
            ...model.claims.filter(claim => ages.has(claim.time?.era) ||
                claim.evidence.some(ref => /^(src\.(taxonomy|hunt|sites|prisoner|grounds|scratch|dune)-)/.test(ref.source)))
                .flatMap(claim => [claim.subject, claim.object.entity].filter(Boolean))
        ]);
    }
    if (collection === 'Faction Index') {
        return new Set([...model.entities.values()].filter(entity => groupOf(entity) === 'Faction').map(entity => entity.id));
    }
    return null;
}

export function project(model, filters, collection, { techniques = false } = {}) {
    const scope = sourceScope(model, collection);
    const techniqueIndex = collection === TECHNIQUE_COLLECTION;
    const includeTechniques = techniqueIndex || techniques || filters.type === 'Technique' || filters.relationship === 'technique';
    const touchesTechnique = claim => model.techniques.has(claim.subject) || model.techniques.has(claim.object.entity);
    const eligible = model.claims.filter(claim => inAuthorityAndTime(claim, filters) &&
        (techniqueIndex ? touchesTechnique(claim) : includeTechniques || !touchesTechnique(claim)) &&
        (!scope || (scope.has(claim.subject) && (!claim.object.entity || scope.has(claim.object.entity)))));
    const regionalMembers = new Set();
    if (filters.region !== 'all') {
        for (const claim of eligible) {
            if (!matchesRegion(claim, filters.region)) continue;
            regionalMembers.add(claim.subject);
            if (claim.object.entity) regionalMembers.add(claim.object.entity);
        }
    }
    const contexts = eligible.filter(claim => matchesRegion(claim, filters.region) ||
        (claim.object.entity && !claim.places?.some(place => place.precision === 'region') &&
            (regionalMembers.has(claim.subject) || regionalMembers.has(claim.object.entity))));
    const included = new Set(contexts.flatMap(claim => [claim.subject, claim.object.entity].filter(Boolean)));
    const connected = new Set(contexts.filter(claim => PREDICATE[claim.predicate])
        .flatMap(claim => [claim.subject, claim.object.entity]));
    const nodes = [...model.entities.values()].filter(entity =>
        included.has(entity.id) && (filters.type === 'all'
            ? collection !== 'Capital Turn' || ['Faction', 'Character', 'Event'].includes(groupOf(entity)) || connected.has(entity.id)
            : groupOf(entity) === filters.type));
    const ids = new Set(nodes.map(node => node.id));
    const edges = contexts.filter(claim => PREDICATE[claim.predicate] &&
        ids.has(claim.subject) && ids.has(claim.object.entity) &&
        (filters.relationship === 'all' || PREDICATE[claim.predicate][0] === filters.relationship));
    if (filters.relationship !== 'all') {
        const related = new Set(edges.flatMap(edge => [edge.subject, edge.object.entity]));
        return { nodes: nodes.filter(node => related.has(node.id)), edges };
    }
    return { nodes, edges };
}

export function neighborhood(projection, ids, includeNeighbors = true) {
    const selected = new Set(ids);
    const connected = includeNeighbors ? projection.edges.filter(edge =>
        selected.has(edge.subject) || selected.has(edge.object.entity)) : [];
    const members = new Set([...ids, ...connected.flatMap(edge => [edge.subject, edge.object.entity])]);
    return {
        nodes: projection.nodes.filter(node => members.has(node.id)),
        edges: projection.edges.filter(edge => members.has(edge.subject) && members.has(edge.object.entity))
    };
}

export function graphPage(projection, page, size = GRAPH_PAGE_SIZE) {
    const nodes = projection.nodes.slice(page * size, (page + 1) * size);
    const ids = new Set(nodes.map(node => node.id));
    return { nodes, edges: projection.edges.filter(edge => ids.has(edge.subject) && ids.has(edge.object.entity)) };
}

export function orderForPages(projection) {
    if (projection.nodes.length <= GRAPH_PAGE_SIZE) return projection;
    const byId = new Map(projection.nodes.map(node => [node.id, node]));
    const neighbors = new Map();
    for (const edge of projection.edges) {
        addIndex(neighbors, edge.subject, edge.object.entity);
        addIndex(neighbors, edge.object.entity, edge.subject);
    }
    const remaining = new Set(byId.keys());
    const ordered = [];
    for (const id of remaining) {
        const queue = [id];
        remaining.delete(id);
        for (let index = 0; index < queue.length; index++) {
            const current = queue[index];
            ordered.push(byId.get(current));
            for (const neighbor of neighbors.get(current) ?? []) {
                if (remaining.delete(neighbor)) queue.push(neighbor);
            }
        }
    }
    return { nodes: ordered, edges: projection.edges };
}

export function findEntities(model, query, knowledge) {
    const ids = model.discoverable[knowledge] ?? model.discoverable.public;
    const terms = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
    return model.searchEntries.filter(([entity, keywords]) =>
        ids.has(entity.id) && terms.every(term => keywords.includes(term))).map(([entity]) => entity);
}

export function entityClaims(model, id, knowledge) {
    return (model.claimsByEntity.get(id) ?? []).filter(claim => visibleTo(claim, knowledge));
}

export function focusMembers(focus, edges) {
    const members = new Set(focus.ids);
    if (focus.neighbors) {
        for (const edge of edges) {
            if (focus.ids.includes(edge.subject) || focus.ids.includes(edge.object.entity)) {
                members.add(edge.subject);
                members.add(edge.object.entity);
            }
        }
    }
    return members;
}

const NOTE_TYPES = new Set(['Question', 'Objective', 'Decision', 'Parked idea']);
const STORE_KEY = 'wandering-immortal-atlas-session-v1';
export function emptyFocus() {
    return { name: '', objectives: '', ids: [], neighbors: false, notes: [] };
}

export function resolveEntityId(model, id) {
    const visited = new Set();
    let current = id;
    while (model.entities.get(current)?.redirectTo) {
        if (visited.has(current)) return id;
        visited.add(current);
        current = model.entities.get(current).redirectTo;
    }
    return model.entities.has(current) ? current : id;
}

export function loadFocus(model, storage) {
    try {
        const saved = JSON.parse(storage.getItem(STORE_KEY));
        if (!saved || !Array.isArray(saved.ids) || !Array.isArray(saved.notes)) return emptyFocus();
        return {
            name: typeof saved.name === 'string' ? saved.name : '',
            objectives: typeof saved.objectives === 'string' ? saved.objectives : '',
            ids: [...new Set(saved.ids.filter(id => typeof id === 'string' && id)
                .map(id => resolveEntityId(model, id)))],
            neighbors: saved.neighbors === true,
            notes: saved.notes.filter(note => NOTE_TYPES.has(note?.type) && typeof note.text === 'string')
                .map(({ type, text }) => ({ type, text }))
        };
    } catch {
        return emptyFocus();
    }
}

export function saveFocus(storage, focus) {
    storage.setItem(STORE_KEY, JSON.stringify(focus));
}

export const PROMPT_OPENING = {
    discuss: 'Help me run a focused Wandering Immortal worldbuilding discussion. Discuss the questions and present options for author review. Treat proposals as proposals and keep deliberate mysteries open.',
    audit: 'Audit the following Wandering Immortal lore. Compare the evidence, identify gaps and competing accounts, and leave the owning lore and decisions unchanged.',
    handover: 'Continue this Wandering Immortal Lore Atlas session. The selected scope, sourced claims and local working notes follow. Keep established lore, candidate ideas, and session decisions distinct.'
};

export function discussionBrief(model, focus, ids, mode, filters, { includeNotes, intro = [] } = {}) {
    const projection = project(model, filters, undefined, { techniques: true });
    const allowed = new Set(findEntities(model, '', filters.knowledge).map(node => node.id));
    const selected = [...new Set(ids)].filter(id => allowed.has(id));
    const related = new Set(selected);
    if (focus.neighbors) {
        for (const edge of projection.edges) {
            if (selected.includes(edge.subject) || selected.includes(edge.object.entity)) {
                related.add(edge.subject);
                related.add(edge.object.entity);
            }
        }
    }
    const lines = [PROMPT_OPENING[mode], ...intro, '', 'Selected profiles'];
    const refs = new Set();
    const knownIssues = new Set();
    const printLabel = id => model.entities.get(id)?.label ?? id;
    const relatedEvents = new Set(selected.filter(id => isHistorical(model.entities.get(id))));
    for (const id of selected) {
        const entity = model.entities.get(id);
        const aliases = (entity.aliases ?? []).map(alias => alias.text);
        lines.push(`- ${entity.label} (${groupOf(entity)}${aliases.length ? `; aliases: ${aliases.join(', ')}` : ''})`);
        for (const mark of entity.aliases ?? []) for (const ref of mark.evidence) refs.add(ref.source);
    }

    lines.push('', 'Source-backed claims and relationships');
    for (const claim of model.claims) {
        if (!visibleTo(claim, filters.knowledge) ||
            (filters.authority !== 'all' && claim.disposition !== filters.authority) ||
            (!related.has(claim.subject) && !related.has(claim.object.entity))) continue;
        const target = claim.object.entity;
        if (target && filters.relationship !== 'all' && PREDICATE[claim.predicate]?.[0] !== filters.relationship) continue;
        const time = claim.time?.era ? ` · ${printLabel(claim.time.era)}` : '';
        const event = claim.time?.startEvent;
        const anchoredUse = claim.predicate === 'used_technique' && allowed.has(event);
        const notes = [claim.time?.note, claim.qualifiers?.note, anchoredUse && printLabel(event)].filter(Boolean);
        const qualifier = notes.length ? ` — ${notes.join(' · ')}` : '';
        lines.push(`- [${AUTHORITY[claim.disposition]} · ${claim.truth} · ${claim.visibility.level}${time}] ${printLabel(claim.subject)} — ${edgeLabel(claim)}: ${target ? printLabel(target) : claim.object.value}${qualifier}`);
        if (target && groupOf(model.entities.get(target)) === 'Event') relatedEvents.add(target);
        if (anchoredUse) relatedEvents.add(event);
        if (groupOf(model.entities.get(claim.subject)) === 'Event') relatedEvents.add(claim.subject);
        for (const {source} of claim.evidence) refs.add(source);
    }
    if (relatedEvents.size) {
        lines.push('', 'Historical context');
        const historical = model.claims.filter(claim => visibleTo(claim, filters.knowledge) &&
            (filters.authority === 'all' || claim.disposition === filters.authority));
        const eventIds = new Set([...allowed].filter(id => isHistorical(model.entities.get(id))));
        const relations = timeRelations(historical, eventIds);
        for (const id of relatedEvents) {
            const assertions = historical.filter(claim => claim.subject === id && hasChronology(claim));
            const links = relations.filter(edge => edge.subject === id || edge.target === id);
            const participants = historical.filter(claim => claim.predicate === 'participates_in' && claim.object.entity === id);
            const timeLabel = claim => describeTime(claim.time, printLabel).join(' · ');
            for (const claim of assertions) {
                const location = (claim.places ?? []).map(place => printLabel(place.entity)).join(', ');
                lines.push(`- ${printLabel(id)} [${AUTHORITY[claim.disposition]}] ${timeLabel(claim) || 'Chronological placement open'}` +
                    (location ? ` · Locations: ${location}` : ''));
            }
            for (const edge of links) {
                lines.push(`- ${printLabel(edge.subject)} ${edge.relation.replaceAll('_', ' ')} ${printLabel(edge.target)}` +
                    ` (${edge.certainty}, ${AUTHORITY[edge.claim.disposition]})${edge.note ? ` · ${edge.note}` : ''}`);
            }
            for (const claim of participants) {
                lines.push(`- ${printLabel(claim.subject)} · ${edgeLabel(claim)} · ${printLabel(id)} [${AUTHORITY[claim.disposition]}]`);
            }
            if (!participants.length) lines.push(`- ${printLabel(id)} has no structured participants in this view.`);
            if (!links.some(edge => edge.recorded)) lines.push(`- ${printLabel(id)} has no recorded relative link in this view.`);
            for (const claim of [...assertions, ...links.map(edge => edge.claim), ...participants]) {
                for (const {source} of claim.evidence) refs.add(source);
            }
            for (const issue of model.issuesByEntity.get(id) ?? []) knownIssues.add(issue);
        }
        for (const conflict of chronologyConflicts(relations).filter(item => item.ids.some(id => relatedEvents.has(id)))) {
            lines.push(`- Review ${conflict.kind === 'cycle' ? 'a relative order cycle' : 'competing overlap and precedence'} involving ${conflict.ids.map(printLabel).join(', ')}.`);
            for (const edge of conflict.edges) for (const {source} of edge.claim.evidence) refs.add(source);
        }
    }
    for (const id of related) {
        for (const issue of model.issuesByEntity.get(id) ?? []) knownIssues.add(issue);
    }
    lines.push('', 'Open questions');
    for (const issue of [...knownIssues].filter(issue => indexIssueVisible(model, issue, filters))) {
        lines.push(`- [${GAP_LABEL[issue.kind]}] ${issue.question}`);
        for (const {source} of issue.evidence) refs.add(source);
    }
    if (!knownIssues.size) lines.push('- No indexed open questions for this selection.');

    if (includeNotes && (focus.name || focus.objectives || focus.notes.length)) {
        lines.push('', 'Local session context (working notes only)');
        if (focus.name) lines.push(`Focus: ${focus.name}`);
        if (focus.objectives) lines.push(`Objectives:\n${focus.objectives}`);
        for (const note of focus.notes) lines.push(`- ${note.type}: ${note.text}`);
    }
    lines.push('', 'Evidence');
    for (const id of refs) {
        const source = model.sources.get(id);
        lines.push(`- ${source.owningScope}: ${source.url}`);
    }
    return lines.join('\n');
}
