import { AUTHORITY, groupOf } from './model.mjs';
import { chronologyConflicts, describeTime, hasChronology, inKnowledge, isHistorical, relativeGroups, timeRelations } from './chronology.mjs';

export const GLOBAL_HISTORY = Object.freeze({ kind: 'global' });
export const NO_REGION = 'unassigned';

export const inEra = (event, id) => event.eras.includes(id) || event.context.some(context =>
    ['transition', 'approximate'].includes(context.relation) && context.eras.includes(id));

export function historyView(model, filters, scope = GLOBAL_HISTORY, regional = false) {
    const label = id => model.entities.get(id)?.label ?? id;
    const visible = model.claims.filter(claim => inKnowledge(claim, filters.knowledge) &&
        (filters.authority === 'all' || filters.authority === claim.disposition));
    const eventIds = new Set([...model.discoverable[filters.knowledge]].filter(id => isHistorical(model.entities.get(id))));
    const regions = [...model.entities.values()].filter(entity => entity.kind === 'region');
    const allRelations = timeRelations(visible, eventIds);
    const conflicts = chronologyConflicts(allRelations);
    const events = new Map();
    const overviews = new Map();
    for (const claim of visible) {
        if (claim.predicate !== 'overview') continue;
        if (!overviews.has(claim.subject)) overviews.set(claim.subject, []);
        overviews.get(claim.subject).push(claim);
    }
    for (const id of eventIds) {
        const overview = overviews.get(id) ?? [];
        const extraTiming = visible.filter(claim => claim.subject === id && claim.predicate === 'chronology');
        const active = [...overview, ...extraTiming].filter(claim => claim.disposition !== 'superseded');
        const chronology = active.length ? active : [...overview, ...extraTiming];
        if (!chronology.length) continue;
        const accounts = chronology.filter(claim => claim.predicate === 'overview');
        const placeClaims = chronology.flatMap(claim => claim.places ?? []);
        const eras = [...new Set(chronology.map(claim => claim.time?.era).filter(Boolean))];
        const context = chronology.flatMap(claim => claim.time?.eraPlacement ?? []);
        const locations = [...new Set(placeClaims.filter(place => place.precision === 'region').map(place => place.entity))];
        if (filters.region === NO_REGION ? locations.length : filters.region !== 'all' && !locations.includes(filters.region)) continue;
        const relations = allRelations.filter(edge => edge.subject === id || edge.target === id);
        const statuses = new Set((accounts.length ? accounts : chronology).map(claim => claim.disposition));
        const issueRecords = model.issuesByEntity.get(id) ?? [];
        const chronologyIssues = conflicts.filter(conflict => conflict.ids.includes(id));
        const timing = chronology.flatMap(claim => describeTime(claim.time, label));
        const measures = chronology.flatMap(claim => describeTime({ date: claim.time?.date, duration: claim.time?.duration }, label));
        events.set(id, { id, label: label(id), statuses: [...statuses], eras, context, locations, relations,
            summary: (accounts[0] ?? chronology[0]).object.value, timing: [...new Set(timing)], measures: [...new Set(measures)],
            issues: issueRecords, conflicts: chronologyIssues,
            hasArchivedAccount: active.length > 0 && [...overview, ...extraTiming].some(claim => claim.disposition === 'superseded'),
            hasDate: chronology.some(claim => claim.time?.date), hasApproximation: chronology.some(claim =>
                claim.time?.duration?.exactness === 'approximate' || claim.time?.eraPlacement?.relation === 'approximate' ||
                claim.time?.relative?.some(item => item.certainty === 'approximate')),
            hasRestrictedQuestion: visible.some(claim => claim.subject === id && claim.predicate === 'open_question') });
    }
    const eraIds = [...new Set([...(model.history?.eraOrder ?? []),
        ...[...model.entities.values()].filter(entity => entity.kind === 'era').map(entity => entity.id)])];
    const eras = eraIds.map(id => ({ id, label: label(id), accounts: overviews.get(id) ?? [], aliases: model.entities.get(id)?.aliases ?? [],
        issues: model.issuesByEntity.get(id) ?? [], count: [...events.values()].filter(event => inEra(event, id)).length,
        assigned: [...events.values()].filter(event => event.eras.includes(id)).length }));
    const sequences = (model.history?.sequences ?? []).map(sequence => ({ ...sequence,
        events: sequence.events.filter(id => events.has(id)) })).filter(sequence => sequence.events.length);
    const unassigned = [...events.values()].filter(event => !event.eras.length);
    let title = 'Global history';
    let entries = [...events.values()];
    if (scope.kind === 'era') {
        title = label(scope.id);
        entries = entries.filter(event => inEra(event, scope.id));
    } else if (scope.kind === 'sequence') {
        const sequence = model.history?.sequences.find(item => item.id === scope.id);
        title = sequence?.label ?? 'Historical sequence';
        entries = entries.filter(event => sequence?.events.includes(event.id));
    } else if (scope.kind === 'unassigned') {
        title = 'Era unassigned';
        entries = unassigned;
    } else if (scope.kind === 'involvement') {
        title = `History linked to ${label(scope.id)}`;
        const linked = new Set(visible.filter(claim => claim.object.entity &&
            (claim.subject === scope.id || claim.object.entity === scope.id))
            .map(claim => claim.subject === scope.id ? claim.object.entity : claim.subject));
        entries = entries.filter(event => event.id === scope.id || linked.has(event.id));
    }
    const ids = entries.map(event => event.id);
    const review = conflicts.filter(conflict => conflict.ids.some(id => ids.includes(id)));
    const relatedSequences = scope.kind === 'era' ? sequences.filter(sequence => sequence.events.some(id => ids.includes(id))) : sequences;
    const lanes = regional ? [...regions, { id: NO_REGION, label: 'Region unassigned' }]
        .filter(region => filters.region === 'all' || filters.region === region.id)
        .map(region => ({ ...region, ids: entries.filter(event => region.id === NO_REGION ? !event.locations.length : event.locations.includes(region.id))
            .map(event => event.id).sort((a, b) => label(a).localeCompare(label(b))) })) : [];
    const groups = regional ? [] : relativeGroups(ids, allRelations, review, label);
    return { title, scope, regional, eras, events, entries, review, lanes, groups, label, sequences: relatedSequences,
        unassignedCount: unassigned.length, regionlessCount: entries.filter(event => !event.locations.length).length };
}

export function eventMarkers(event) {
    const markers = [];
    if (event.conflicts.length) markers.push('Ordering conflict');
    if (event.eras.length > 1) markers.push('Multiple era placements');
    if (!event.eras.length) markers.push(event.context.length ? 'Qualified era placement' : 'Era unassigned');
    if (event.hasDate) markers.push('Recorded date label');
    if (event.hasApproximation) markers.push('Approximate timing');
    if (event.hasArchivedAccount) markers.push('Superseded account available');
    const active = event.relations.filter(edge => edge.claim.disposition !== 'superseded');
    if (active.some(edge => edge.recorded && ['before', 'after'].includes(edge.relation))) markers.push('Relative order');
    if (active.some(edge => edge.recorded && ['during', 'overlaps'].includes(edge.relation))) markers.push('Recorded overlap');
    if (active.some(edge => !edge.recorded)) markers.push('Candidate timing');
    if (!event.hasDate && !active.length) markers.push(event.eras.length ? 'Position within era open' : 'Relative position open');
    if (event.locations.length > 1) markers.push('Cross-region');
    if (!event.locations.length) markers.push('Region unassigned');
    if (event.issues.some(issue => issue.kind === 'source_conflict')) markers.push('Source conflict');
    if (event.issues.some(issue => issue.kind === 'deliberate_mystery')) markers.push('Intentional mystery');
    return markers;
}

export function describeRelation(edge, label) {
    const name = edge.relation === 'approximate_offset_from' ? 'approximately offset from' : edge.relation;
    const certainty = edge.claim.disposition === 'superseded' ? 'Superseded' : edge.recorded ? 'Recorded' :
        edge.certainty === 'approximate' ? 'Approximate' : 'Candidate';
    return `${label(edge.subject)} ${name} ${label(edge.target)} (${certainty} · ${AUTHORITY[edge.claim.disposition]})`;
}

export function eventEvidence(model, id, filters) {
    const visible = model.claims.filter(claim => inKnowledge(claim, filters.knowledge) &&
        (filters.authority === 'all' || claim.disposition === filters.authority));
    const eventIds = new Set([...model.discoverable[filters.knowledge]].filter(other => isHistorical(model.entities.get(other))));
    const assertions = visible.filter(claim => claim.subject === id && hasChronology(claim));
    const relations = timeRelations(visible, eventIds);
    const links = relations.filter(edge => edge.subject === id || edge.target === id);
    const sourceClaims = [...new Set([...assertions, ...links.map(link => link.claim)])];
    const participants = visible.filter(claim => claim.object.entity === id && claim.predicate === 'participates_in');
    const factions = participants.filter(claim => groupOf(model.entities.get(claim.subject)) === 'Faction');
    return { assertions, links, sourceClaims, participants, factions,
        conflicts: chronologyConflicts(relations).filter(conflict => conflict.ids.includes(id)) };
}
