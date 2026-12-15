export const KIND_LABEL = {
    person: 'Character', being: 'Character', faction: 'Faction', polity: 'Faction',
    event: 'Event', agreement: 'Event', place: 'Place', site: 'Place', region: 'Region', era: 'Era'
};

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
    possible_discovery_at: ['event', 'Possible discovery', 'Participation']
};
export const RELATIONSHIP_GROUPS = Object.fromEntries(Object.values(PREDICATE).map(([kind,,label]) => [kind, label]));
export const DEFAULT_FILTERS = Object.freeze({
    type: 'all', region: 'place.heartlands', era: 'all',
    relationship: 'all', authority: 'approved', knowledge: 'public'
});
const OPEN_FILTERS = Object.fromEntries(Object.keys(DEFAULT_FILTERS).map(key => [key, 'all']));

export function groupOf(entity) {
    return KIND_LABEL[entity.kind] ?? entity.kind;
}

export function edgeLabel(claim) {
    return claim.qualifiers?.role ?? PREDICATE[claim.predicate]?.[1] ?? claim.predicate.replaceAll('_', ' ');
}

export function visibleTo(claim, knowledge) {
    return knowledge === 'all' || ['public', 'unspecified'].includes(claim.visibility.level);
}

function addIndex(index, key, record) {
    if (!index.has(key)) index.set(key, []);
    index.get(key).push(record);
}

export function makeModel(data) {
    const entities = new Map(data.entities.map(entity => [entity.id, entity]));
    const sources = new Map(data.sources.map(source => [source.id, source]));
    const claimsByEntity = new Map();
    const issuesByEntity = new Map();
    for (const claim of data.claims) {
        addIndex(claimsByEntity, claim.subject, claim);
        if (claim.object.entity && claim.object.entity !== claim.subject) {
            addIndex(claimsByEntity, claim.object.entity, claim);
        }
    }
    for (const issue of data.issues) {
        for (const id of issue.subjects) addIndex(issuesByEntity, id, issue);
    }
    return { ...data, entities, sources, claimsByEntity, issuesByEntity };
}

function inContext(claim, filters) {
    return visibleTo(claim, filters.knowledge) &&
        (filters.authority === 'all' || claim.disposition === filters.authority) &&
        (filters.era === 'all' || claim.time?.era === filters.era) &&
        (filters.region === 'all' || claim.places?.some(place => place.entity === filters.region));
}

function sourceScope(model, collection) {
    if (collection !== 'War Legends') return null;
    return new Set(model.claims.filter(claim =>
        claim.evidence.some(ref => model.sources.get(ref.source)?.pr === 266)
    ).flatMap(claim => [claim.subject, claim.object.entity].filter(Boolean)));
}

export function project(model, filters, collection) {
    const scope = sourceScope(model, collection);
    const contexts = model.claims.filter(claim => inContext(claim, filters) &&
        (!scope || scope.has(claim.subject)));
    const included = new Set(contexts.flatMap(claim => [claim.subject, claim.object.entity].filter(Boolean)));
    const connected = new Set(contexts.filter(claim => PREDICATE[claim.predicate])
        .flatMap(claim => [claim.subject, claim.object.entity]));
    const nodes = [...model.entities.values()].filter(entity =>
        included.has(entity.id) && (filters.type === 'all'
            ? ['Faction', 'Character', 'Event'].includes(groupOf(entity)) || connected.has(entity.id)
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

export function findEntities(model, query, knowledge) {
    const discoverable = new Set(model.claims.filter(claim => visibleTo(claim, knowledge))
        .flatMap(claim => [claim.subject, claim.object.entity].filter(Boolean)));
    const terms = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
    return [...model.entities.values()].filter(entity => {
        const keywords = [entity.label, groupOf(entity), ...(entity.aliases ?? []).map(alias => alias.text)]
            .join(' ').toLocaleLowerCase();
        return discoverable.has(entity.id) && terms.every(term => keywords.includes(term));
    }).sort((first, second) => first.label.localeCompare(second.label));
}

export function entityClaims(model, id, knowledge) {
    return (model.claimsByEntity.get(id) ?? []).filter(claim => visibleTo(claim, knowledge));
}

export function timeline(model, filters, collection) {
    const scope = sourceScope(model, collection);
    const entries = model.claims.filter(claim => claim.predicate === 'overview' &&
        groupOf(model.entities.get(claim.subject)) === 'Event' && inContext(claim, filters) &&
        (!scope || scope.has(claim.subject)));
    const byId = new Map(entries.map(claim => [claim.subject, claim]));
    const prerequisites = new Map(entries.map(claim => [claim.subject, new Set()]));
    const anchors = new Map(entries.map(claim => [claim.subject, new Set()]));

    for (const claim of entries) {
        for (const relation of claim.time?.relative ?? []) {
            if (relation.certainty !== 'asserted' || !byId.has(relation.target)) continue;
            if (relation.relation === 'before') {
                prerequisites.get(relation.target).add(claim.subject);
            } else if (['after', 'during'].includes(relation.relation)) {
                prerequisites.get(claim.subject).add(relation.target);
            }
            anchors.get(claim.subject).add(relation.target);
            anchors.get(relation.target).add(claim.subject);
        }
    }

    // Group events at the same causal depth rather than giving each a fabricated position.
    const phases = [];
    const placed = new Set();
    while (placed.size < prerequisites.size) {
        const next = [...prerequisites].filter(([id, dependencies]) =>
            !placed.has(id) && [...dependencies].every(dependency => placed.has(dependency)));
        if (!next.length) throw new Error('The historical constraints contain a cycle.');
        for (const [id] of next) placed.add(id);
        const anchored = next.filter(([id]) => anchors.get(id).size).map(([id]) => byId.get(id));
        if (anchored.length) phases.push(anchored);
    }
    return { phases, undated: entries.filter(claim => !anchors.get(claim.subject).size) };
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

const PROMPT_OPENING = {
    discuss: 'Help me run a focused Wandering Immortal worldbuilding discussion. Discuss the questions and present options for author review. Treat proposals as proposals and keep deliberate mysteries open.',
    audit: 'Audit the following Wandering Immortal lore. Compare the evidence, identify gaps and competing accounts, and leave the owning lore and decisions unchanged.',
    handover: 'Continue this Wandering Immortal Lore Atlas session. The selected scope, sourced claims and local working notes follow. Keep established lore, candidate ideas, and session decisions distinct.'
};

export function discussionBrief(model, focus, ids, mode, filters, { includeNotes } = {}) {
    const projection = project(model, filters);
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
    const lines = [PROMPT_OPENING[mode], '', 'Selected profiles'];
    const refs = new Set();
    const knownIssues = new Set();
    const printLabel = id => model.entities.get(id)?.label ?? id;
    const relatedEvents = new Set();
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
        const qualifier = claim.qualifiers?.note ? ` — ${claim.qualifiers.note}` : '';
        lines.push(`- [${AUTHORITY[claim.disposition]} · ${claim.truth} · ${claim.visibility.level}${time}] ${printLabel(claim.subject)} — ${edgeLabel(claim)}: ${target ? printLabel(target) : claim.object.value}${qualifier}`);
        if (target && groupOf(model.entities.get(target)) === 'Event') relatedEvents.add(target);
        if (groupOf(model.entities.get(claim.subject)) === 'Event') relatedEvents.add(claim.subject);
        for (const {source} of claim.evidence) refs.add(source);
    }
    if (relatedEvents.size) {
        lines.push('', 'Historical context');
        for (const claim of model.claims) {
            if (claim.predicate !== 'overview' || !relatedEvents.has(claim.subject) ||
                !visibleTo(claim, filters.knowledge) ||
                (filters.authority !== 'all' && claim.disposition !== filters.authority)) continue;
            const ordering = (claim.time?.relative ?? []).map(item => `${item.relation} ${printLabel(item.target)} (${item.certainty})`);
            const locations = (claim.places ?? []).map(place => printLabel(place.entity));
            lines.push(`- ${printLabel(claim.subject)} — ${claim.object.value}${ordering.length ? ` Order: ${ordering.join(', ')}.` : ''}${locations.length ? ` Locations: ${locations.join(', ')}.` : ''}`);
            for (const {source} of claim.evidence) refs.add(source);
        }
    }
    for (const id of related) {
        for (const issue of model.issuesByEntity.get(id) ?? []) knownIssues.add(issue);
    }
    lines.push('', 'Open questions');
    for (const issue of knownIssues) {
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
