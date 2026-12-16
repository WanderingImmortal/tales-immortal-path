export const isHistorical = entity => ['event', 'agreement'].includes(entity?.kind);
export const hasChronology = claim => ['overview', 'chronology'].includes(claim.predicate);

export function inKnowledge(claim, knowledge) {
    return knowledge === 'all' || ['public', 'unspecified'].includes(claim.visibility.level);
}

export function established(claim) {
    return ['approved', 'designed'].includes(claim.disposition) && claim.truth === 'asserted';
}

export function recordedOrder(claim, relation) {
    return established(claim) && relation.certainty === 'asserted';
}

export function describeTime(time, label) {
    if (!time) return [];
    const parts = [];
    if (time.era) parts.push(label(time.era));
    if (time.eraPlacement) {
        const { relation, eras } = time.eraPlacement;
        const [first, last] = eras.map(label);
        parts.push({ approximate: `Around ${first}`, before: `Before ${first}`, after: `After ${first}`,
            transition: `${first} / ${last} transition` }[relation]);
    }
    if (time.date) parts.push(`${time.date.label} (${time.date.calendar}, ${time.date.precision})`);
    if (time.duration) {
        const { value, unit, exactness } = time.duration;
        const measure = unit === 'other' ? time.duration.note ?? 'recorded units' : `${unit}${value === 1 ? '' : 's'}`;
        parts.push(`${exactness === 'approximate' ? '~' : ''}${value} ${measure}`);
    }
    if (time.note) parts.push(time.note.replace(/\b(?:era|event)\.[a-z0-9-]+/g, id => label(id)));
    return parts;
}

export function timeRelations(claims, events) {
    return claims.filter(claim => hasChronology(claim) && events.has(claim.subject))
        .flatMap(claim => (claim.time?.relative ?? []).filter(item => events.has(item.target))
            .map(item => ({ ...item, subject: claim.subject, claim, recorded: recordedOrder(claim, item) })));
}

export function before(edge) {
    if (edge.relation === 'before') return [edge.subject, edge.target];
    if (edge.relation === 'after') return [edge.target, edge.subject];
    return [];
}

export function reachability(edges) {
    const successors = new Map();
    for (const edge of edges) {
        const [from, to] = before(edge);
        if (!from) continue;
        if (!successors.has(from)) successors.set(from, new Set());
        successors.get(from).add(to);
    }
    const reach = new Map();
    for (const id of successors.keys()) {
        const reached = new Set();
        const stack = [...successors.get(id)];
        while (stack.length) {
            const next = stack.pop();
            if (reached.has(next)) continue;
            reached.add(next);
            stack.push(...successors.get(next) ?? []);
        }
        reach.set(id, reached);
    }
    return reach;
}

export function precedencePath(edges, reach, from, to) {
    return edges.filter(edge => {
        const [start, end] = before(edge);
        return start && (start === from || reach.get(from)?.has(start)) && (end === to || reach.get(end)?.has(to));
    });
}

export function chronologyConflicts(relations) {
    const active = relations.filter(edge => edge.claim.disposition !== 'superseded');
    const reach = reachability(active);
    const conflicts = [];
    const assigned = new Set();
    for (const [id, successors] of reach) {
        if (!successors.has(id) || assigned.has(id)) continue;
        const ids = [...successors].filter(other => reach.get(other)?.has(id));
        const members = new Set(ids);
        ids.forEach(other => assigned.add(other));
        const edges = active.filter(edge => before(edge).length && members.has(edge.subject) && members.has(edge.target));
        conflicts.push({ kind: 'cycle', ids, edges });
    }
    for (const overlap of active.filter(edge => ['during', 'overlaps'].includes(edge.relation))) {
        const [from, to] = reach.get(overlap.subject)?.has(overlap.target)
            ? [overlap.subject, overlap.target] : [overlap.target, overlap.subject];
        if (!reach.get(from)?.has(to)) continue;
        const pathEdges = precedencePath(active, reach, from, to);
        conflicts.push({ kind: 'overlap', ids: [...new Set([from, to, ...pathEdges.flatMap(edge => before(edge))])], edges: [overlap, ...pathEdges] });
    }
    return conflicts;
}

export function relativeGroups(ids, relations, conflicts, label) {
    const included = new Set(ids);
    const contested = new Set(conflicts.flatMap(conflict => conflict.ids));
    const outgoing = new Map(ids.map(id => [id, new Set()]));
    const adjacent = new Map(ids.map(id => [id, new Set()]));
    for (const edge of relations) {
        if (!edge.recorded || !included.has(edge.subject) || !included.has(edge.target) ||
            contested.has(edge.subject) || contested.has(edge.target)) continue;
        const [from, to] = before(edge);
        if (!from) continue;
        outgoing.get(from).add(to);
        adjacent.get(from).add(to);
        adjacent.get(to).add(from);
    }
    const remaining = new Set(ids.toSorted((a, b) => label(a).localeCompare(label(b))));
    const chains = [];
    const unplaced = [];
    for (const first of remaining) {
        const members = [first];
        remaining.delete(first);
        for (const id of members) {
            for (const other of adjacent.get(id)) {
                if (remaining.delete(other)) members.push(other);
            }
        }
        if (members.length === 1) {
            unplaced.push(first);
            continue;
        }
        const indegree = new Map(members.map(id => [id, 0]));
        for (const id of members) for (const next of outgoing.get(id)) indegree.set(next, indegree.get(next) + 1);
        const queue = members.filter(id => indegree.get(id) === 0);
        for (const id of queue) {
            for (const next of outgoing.get(id)) {
                indegree.set(next, indegree.get(next) - 1);
                if (indegree.get(next) === 0) queue.push(next);
            }
        }
        chains.push(queue);
    }
    return { chains, unplaced };
}
