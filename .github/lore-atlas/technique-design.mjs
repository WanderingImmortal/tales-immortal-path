import { AUTHORITY, edgeLabel, groupOf, isTechnique } from './model.mjs';
import { fields, statuses, validId } from './workshop.mjs';

export const componentTypes = [
    'Foundational principle', 'Cultivation philosophy', 'Power source', 'Dao or intent', 'Activation method',
    'Internal process', 'External manifestation', 'Effect or capability', 'Prerequisite', 'Cultivation realm',
    'Refinement target', 'Material requirement', 'Cost', 'Limitation', 'Risk or failure condition', 'Countermeasure',
    'Mastery or progression stage', 'Historical origin', 'Open question', 'General note', 'Linked technique'
];
export const connectionTypes = [
    'Requires', 'Enables', 'Produces', 'Develops into', 'Derives from', 'Restricts', 'Consumes',
    'Risks', 'Counters', 'Alternative to', 'Part of'
];
export const techniqueKind = profile => profile.kind === 'inheritance' ? 'Inheritance' : groupOf(profile);
export const designStates = ['Working proposal', 'Alternative idea', 'Open question', 'Needs reconciliation'];
export const templates = new Map([
    ['Blank canvas', []],
    ['Cultivation method, Canon or Scripture', [
        ['Cultivation philosophy', 'Philosophy'], ['Foundational principle'], ['Internal process', 'Cultivation process'],
        ['Mastery or progression stage', 'Realm progression'], ['Effect or capability', 'Adaptations'], ['Limitation', 'Limitations']
    ]],
    ['Combat technique', [
        ['Power source'], ['Activation method', 'Activation'], ['External manifestation', 'Manifestation'],
        ['Effect or capability', 'Effect'], ['Cost'], ['Limitation', 'Limitations'], ['Countermeasure', 'Potential counters']
    ]],
    ['Body refinement art', [
        ['Refinement target'], ['Internal process', 'Method'], ['Material requirement', 'Required materials'],
        ['Effect or capability', 'Bodily adaptations'], ['Risk or failure condition', 'Risks']
    ]],
    ['Soul art', [
        ['General note', 'Soul interaction'], ['Prerequisite', 'Prerequisites'], ['Internal process', 'Mechanism'],
        ['Effect or capability', 'Effect'], ['Countermeasure', 'Resistance'], ['Risk or failure condition', 'Consequences']
    ]],
    ['Formation', [
        ['Foundational principle', 'Governing principles'], ['Material requirement', 'Components'], ['General note', 'Arrangement'],
        ['Power source'], ['Effect or capability', 'Intended effect'], ['Risk or failure condition', 'Failure conditions']
    ]]
]);
const string = (value, limit = 20000) => typeof value === 'string' && value.length <= limit;
const named = value => string(value, 100) && Boolean(value.trim());
const position = value => Number.isFinite(value) && Math.abs(value) <= 100000;
const componentId = (id, prefix) => validId(id) && id.startsWith(prefix + '.');
const reference = ref => fields(ref, 'basis id') && validId(ref.id) &&
    !/^(history|idea|node|edge)\./.test(ref.id) && typeof ref.basis === 'string' && /^[0-9a-f]{8}$/.test(ref.basis);

export function validateDesigns(work, invalid) {
    const entities = new Map(work.entities.map(row => [row.id, row]));
    const seen = new Set();
    if (!Array.isArray(work.designs) || work.designs.length > 2000) invalid();
    for (const design of work.designs) {
        if (!fields(design, 'classification edges entity nodes source status') ||
            !componentId(design.entity, 'local') || seen.has(design.entity) ||
            !isTechnique({ kind: entities.get(design.entity)?.kind, local: true }) ||
            !string(design.classification, 100) || !statuses.includes(design.status) ||
            !Array.isArray(design.nodes) || design.nodes.length > 250 ||
            !Array.isArray(design.edges) || design.edges.length > 1000) invalid();
        seen.add(design.entity);
        if (design.source !== null) {
            if (!reference(design.source) || /^(local|bond|claim)\./.test(design.source.id)) invalid();
        }
        const nodes = new Set(), edges = new Set();
        for (const node of design.nodes) {
            if (!fields(node, 'description id refs state title type unfinished x y') ||
                !componentId(node.id, 'node') || nodes.has(node.id) ||
                !named(node.title) || !named(node.type) || !string(node.description) ||
                !designStates.includes(node.state) || typeof node.unfinished !== 'boolean' ||
                !position(node.x) || !position(node.y) || !Array.isArray(node.refs) || node.refs.length > 100 ||
                !node.refs.every(reference) || new Set(node.refs.map(ref => ref.id)).size !== node.refs.length) invalid();
            nodes.add(node.id);
        }
        for (const edge of design.edges) {
            if (!fields(edge, 'from id label notes state to') || !componentId(edge.id, 'edge') || edges.has(edge.id) ||
                !nodes.has(edge.from) || !nodes.has(edge.to) || edge.from === edge.to ||
                !named(edge.label) || !string(edge.notes) || !designStates.includes(edge.state)) invalid();
            edges.add(edge.id);
        }
    }
}

export function newComponent(id, type, title, index) {
    return { id, type, title, description: '', state: designStates[0], unfinished: false, refs: [],
        x: 120 + index % 3 * 315, y: 85 + Math.floor(index / 3) * 150 };
}

export function newDesign(entity, template, source, makeId) {
    return { entity, source, status: 'In development', classification: template === 'Blank canvas' ? '' : template,
        nodes: templates.get(template).map(([type, title = type], index) => newComponent(makeId('node'), type, title, index)), edges: [] };
}

export function replaceDesign(work, design) {
    return { ...work, designs: work.designs.some(row => row.entity === design.entity)
        ? work.designs.map(row => row.entity === design.entity ? design : row) : [...work.designs, design] };
}

export function techniqueDesigns(work, layer, includeLocal) {
    const allowed = ref => {
        const item = layer.reference(ref.id);
        if (!item) return layer.unrestricted && !includeLocal;
        return !item.local || !includeLocal || includeLocal(item.id);
    };
    const result = new Map();
    for (const design of work.designs) {
        const profile = layer.profiles.get(design.entity);
        if (!profile || (includeLocal && !includeLocal(profile.id)) || (design.source && !allowed(design.source))) continue;
        const nodes = design.nodes.filter(node => node.refs.every(allowed));
        const ids = new Set(nodes.map(node => node.id));
        result.set(design.entity, { ...design, nodes, edges: design.edges.filter(edge => ids.has(edge.from) && ids.has(edge.to)) });
    }
    return result;
}

export function reviewDesign(design, layer) {
    const issues = [];
    const add = (id, kind, text) => issues.push({ id, kind, text });
    const title = new Map(design.nodes.map(node => [node.id, node.title]));
    const label = edge => title.get(edge.from) + ' → ' + title.get(edge.to) + ' (' + edge.label + ')';
    const reviewRef = (ref, id, context) => {
        for (const text of layer.referenceWarnings(ref)) add(id, 'Source references', context + ' · ' + text);
    };
    if (design.source) reviewRef(design.source, design.entity, 'Indexed starting point');
    for (const node of design.nodes) {
        for (const ref of node.refs) reviewRef(ref, node.id, node.title);
        if (node.state !== 'Working proposal') add(node.id, node.state, node.title);
        if (node.type === 'Open question' && node.state !== 'Open question') add(node.id, 'Open question', node.title);
        if (node.unfinished) add(node.id, 'Unfinished dependencies', node.title + ' is marked unfinished');
    }
    const unfinished = new Set(design.nodes.filter(node => node.unfinished || node.state === 'Open question' ||
        node.type === 'Open question').map(node => node.id));
    for (const edge of design.edges) {
        if (edge.state !== 'Working proposal') add(edge.id, edge.state, label(edge));
        if (edge.label === 'Requires' && unfinished.has(edge.to)) add(edge.id, 'Unfinished dependencies', label(edge));
    }
    return issues;
}

export function describeClaim(claim, layer) {
    const subject = layer.label(claim.subject);
    const value = claim.object.entity ? layer.label(claim.object.entity) : claim.object.value;
    return subject + ' · ' + edgeLabel(claim) + ' · ' + value +
        (claim.qualifiers?.note ? ' · ' + claim.qualifiers.note : '');
}

const promptMode = {
    discuss: 'Discuss these local designs as working proposals.',
    audit: 'Review these local designs against the indexed evidence and flag questions for the author.',
    handover: 'Continue this authoring session using the local designs and the indexed evidence below.'
};

export function techniqueBrief(designs, layer, model, focus, includeNotes, mode = 'discuss') {
    const lines = ['Technique Workshop · discussion brief',
        promptMode[mode] + ' Cite indexed evidence with its recorded disposition and keep open questions for author review.'];
    const citations = new Set(), evidence = new Map();
    const mention = ref => {
        const item = layer.reference(ref.id);
        if (!item) return 'Unavailable · ' + ref.id;
        if (item.local) return 'Local proposal · ' + layer.label(item.id);
        for (const claim of layer.referenceClaims(ref.id)) evidence.set(claim.id, claim);
        return item.object ? 'Indexed claim · ' + describeClaim(item, layer) : 'Indexed profile · ' + layer.label(item.id);
    };
    for (const design of designs) {
        const profile = layer.profiles.get(design.entity);
        const numbered = new Map(design.nodes.map((node, index) => [node.id, index + 1]));
        const nodeLabel = id => numbered.get(id) + '. ' + design.nodes[numbered.get(id) - 1].title;
        lines.push('', 'Working design · ' + profile.label,
            'Classification · ' + techniqueKind(profile) + (design.classification ? ' / ' + design.classification : '') + ' · ' + design.status);
        if (design.source) lines.push('Working proposal for ' + mention(design.source));
        if (profile.description) lines.push('', 'Author notes', profile.description);
        if (design.nodes.length) lines.push('', 'Conceptual components · local proposals');
        for (const node of design.nodes) {
            lines.push('- ' + nodeLabel(node.id) + ' [' + node.type + ' · ' + node.state + ']');
            if (node.description) lines.push('  ' + node.description);
            for (const ref of node.refs) lines.push('  References ' + mention(ref));
        }
        if (design.edges.length) lines.push('', 'Conceptual relationships · local proposals');
        for (const edge of design.edges) {
            lines.push('- ' + nodeLabel(edge.from) + ' → ' + nodeLabel(edge.to) + ' · ' + edge.label + ' [' + edge.state + ']');
            if (edge.notes) lines.push('  ' + edge.notes);
        }
        const related = layer.attached(design.entity);
        if (related.length) lines.push('', 'Attached ideas and Atlas relationships · local proposals');
        for (const row of related) {
            if (row.text) lines.push('- [' + row.status + '] ' + row.text);
            if (row.target) {
                lines.push('- ' + layer.label(row.id) + (row.description ? ' · ' + row.description : ''));
                for (const id of [row.subject, row.target]) if (id !== design.entity) lines.push('  Linked ' + mention({ id }));
            }
        }
        const review = reviewDesign(design, layer);
        if (review.length) lines.push('', 'Workshop review', ...review.map(issue => '- ' + issue.kind + ' · ' + issue.text));
    }
    const members = focus.ids.map(layer.resolve).filter(id => layer.reference(id));
    if (evidence.size) lines.push('', 'Indexed evidence · recorded dispositions and visibility');
    for (const claim of evidence.values()) {
        const refs = claim.evidence.map(ref => {
            citations.add(ref.source);
            return ref.source;
        });
        lines.push('- [' + AUTHORITY[claim.disposition] + ' · ' + claim.truth + ' · ' + claim.visibility.level + '] ' +
            describeClaim(claim, layer) + ' [' + refs.join(', ') + ']');
    }
    if (citations.size) lines.push('', 'Citations', ...[...citations].map(id => '- [' + id + '] ' + model.sources.get(id).url));
    if (includeNotes && (focus.name || focus.objectives || focus.notes.length || members.length)) {
        lines.push('', 'Focus session · local notes');
        if (focus.name) lines.push('Focus · ' + focus.name);
        if (members.length) lines.push('Visible focus items · ' + members.map(layer.label).join(' · '));
        if (focus.objectives) lines.push('Objectives\n' + focus.objectives);
        for (const note of focus.notes) lines.push('- ' + note.type + ' · ' + note.text);
    }
    return lines.join('\n');
}
