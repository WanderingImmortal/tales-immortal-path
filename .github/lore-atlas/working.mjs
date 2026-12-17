import { before, chronologyConflicts, established, hasChronology, isHistorical, precedencePath, reachability, timeRelations } from './chronology.mjs';
import { describeRelation, historyView } from './history.mjs';
import { discussionBrief, resolveEntityId, visibleTo } from './model.mjs';
import { discussionSelection, fields, fingerprint, validId, validateRecords, workshop } from './workshop.mjs';
import { techniqueDesigns, validateDesigns } from './technique-design.mjs';

const key = 'wandering-immortal-atlas-workspace';
export const emptyWork = () => ({ format: 'lore-atlas-workspace', version: 3, designs: [], layouts: [], proposals: [], entities: [], relationships: [], ideas: [] });
export const maxBytes = 2_000_000;
const validPosition = n => Number.isFinite(n) && Math.abs(n) <= 100000;
export function readWork(text, model) {
    const invalid = () => { throw new Error('Invalid or unsupported Atlas workspace.'); };
    if (text.length > maxBytes || new TextEncoder().encode(text).length > maxBytes) invalid();
    let work = JSON.parse(text);
    if (fields(work,'format layouts proposals version') && work.version === 1) {
        work = { ...emptyWork(), ...work, version: 3 };
    } else if (fields(work,'entities format ideas layouts proposals relationships version') && work.version === 2) {
        work = { ...work, designs: [], version: 3 };
    }
    if (!fields(work,'designs entities format ideas layouts proposals relationships version') || work.format !== emptyWork().format || work.version !== 3 ||
        !Array.isArray(work.layouts) || !Array.isArray(work.proposals) ||
        work.layouts.length > 3000 || work.proposals.length > 500) invalid();
    validateRecords(work, model, invalid);
    validateDesigns(work, invalid);
    const locals = new Map(work.entities.map(e => [e.id,e]));
    // Preserve missing IDs for recovery after an index change. Reject known type mismatches.
    const event = id => {
        const entity = locals.get(id) ?? model.entities.get(id);
        return validId(id) && (entity ? isHistorical(entity) : /^(event|agreement|local)\./.test(id));
    };
    const era = id => validId(id) && (model.entities.has(id) ? model.entities.get(id).kind === 'era' : id.startsWith('era.'));
    const sequence = id => validId(id) && (id.startsWith('history.') || model.history.sequences.some(s => s.id === id));
    const seen = new Set();
    for (const row of work.layouts) {
        if (!fields(row, 'event scope x y') || !event(row.event) || !validPosition(row.x) || !validPosition(row.y) ||
            !(row.scope === 'open' || era(row.scope) || sequence(row.scope))) invalid();
        const token = row.scope + '/' + row.event;
        if (seen.has(token)) invalid();
        seen.add(token);
    }
    for (const row of work.proposals) {
        if (!fields(row, 'basis event relation target') || !event(row.event) || row.event === row.target ||
            !['in','before','after','overlaps'].includes(row.relation) ||
            !(row.relation === 'in' ? era(row.target) : event(row.target)) ||
            typeof row.basis !== 'string' || !/^[0-9a-f]{8}$/.test(row.basis)) invalid();
        const token = [row.event, row.relation, row.relation === 'in' ? '' : row.target].join('/');
        if (seen.has(token)) invalid();
        seen.add(token);
    }
    return work;
}

export function loadWork(storage, model) {
    const text = storage.getItem(key);
    return text === null ? emptyWork() : readWork(text, model);
}

export function saveWork(storage, work, model) {
    const text = JSON.stringify(work);
    readWork(text, model);
    storage.setItem(key, text);
}

// A change detector, never an authenticity check. Include incoming edges, sequence
// membership, era evidence and pins. Store no text or private labels in the file.
function basisFor(model, event, target) {
    const ids = new Set([event, target]);
    const claims = model.claims.filter(c => hasChronology(c) &&
        (ids.has(c.subject) || c.time?.relative?.some(r => ids.has(r.target))));
    const sequences = model.history.sequences.filter(s => s.events.some(id => ids.has(id)));
    const eras = new Set(claims.flatMap(c => [c.time?.era, ...c.time?.eraPlacement?.eras ?? []]).filter(Boolean));
    claims.push(...model.claims.filter(c => eras.has(c.subject) && hasChronology(c)));
    const sources = [...new Set([...claims, ...sequences].flatMap(c => c.evidence.map(r => r.source)))];
    const basis = fingerprint([event, target, model.history.eraOrder, claims, sequences, sources.map(id => model.sources.get(id))]);
    return { basis, sources };
}

export function propose(model, work, event, relation, target) {
    const { basis } = basisFor(model, event, target);
    const proposals = work.proposals.filter(row => resolveEntityId(model, row.event) !== event ||
        row.relation !== relation || (relation !== 'in' && resolveEntityId(model, row.target) !== target));
    return { ...work, proposals: [...proposals, { event, relation, target, basis }] };
}

function eraBounds(claim, order) {
    const { era, eraPlacement } = claim.time ?? {};
    if (era && order.includes(era)) return [order.indexOf(era), order.indexOf(era)];
    if (!eraPlacement) return;
    const [start, end] = eraPlacement.eras.map(id => order.indexOf(id));
    if (start < 0 || end < 0) return;
    if (eraPlacement.relation === 'before') return [0, start - 1];
    if (eraPlacement.relation === 'after') return [start + 1, order.length - 1];
    if (eraPlacement.relation === 'transition') return [start, end];
}

function checkOrder(history, edges, placements, claims, order) {
    const { label, sequences } = history;
    const issues = [];
    function flag(kind, ids, message, links = [], records = []) {
        const groups = sequences.filter(s => s.events.filter(id => ids.includes(id)).length >= 2);
        const evidence = [...new Set([...records, ...links.filter(e => !e.working).map(e => e.claim)])];
        const detail = records.map(c => label(c.subject) + ' · recorded ' +
            (c.time.era ? label(c.time.era) : c.time.eraPlacement.relation + ' ' + c.time.eraPlacement.eras.map(label).join(' / ')));
        detail.push(...links.map(e => e.working ? 'Working: ' + e.text : describeRelation(e, label)));
        for (const id of ids) if (placements.has(id)) detail.push('Working: ' + label(id) + ' in ' + label(placements.get(id)));
        const context = groups.length ? groups.map(s => s.label).join(', ') + ' · ' : '';
        issues.push({ kind, ids, message: context + message, detail, claims: evidence,
            sources: [...new Set([...evidence, ...groups].flatMap(c => c.evidence.map(r => r.source)))] });
    }
    for (const { kind, ids, edges: links } of chronologyConflicts(edges)) {
        flag(kind, ids, kind === 'cycle' ? 'The order loops back to ' + label(ids[0]) + '.' :
            'These events cannot overlap if one must finish before the other.', links);
    }
    // Compare qualitative bounds along the whole precedence path, including
    // intermediates with no known era. Do not turn sequence array order into edges.
    const bounds = new Map();
    for (const id of history.events.keys()) {
        const records = claims.filter(c => c.subject === id && established(c) && eraBounds(c, order));
        const proposed = placements.get(id);
        const ranges = records.map(c => eraBounds(c, order));
        if (proposed) {
            const index = order.indexOf(proposed);
            if (ranges.some(([lo, hi]) => index < lo || index > hi)) {
                flag('era', [id], label(id) + ' in ' + label(proposed) + ' falls outside its recorded era placement.', [], records);
            }
            ranges.push([index, index]);
        }
        if (ranges.length) bounds.set(id, { ranges, records });
    }
    const reach = reachability(edges);
    for (const [a, first] of bounds) for (const [b, second] of bounds) {
        if (a === b || !first.ranges.some(([lo]) => second.ranges.some(([, hi]) => lo > hi))) continue;
        const overlap = edges.filter(e => ['overlaps','during'].includes(e.relation) &&
            ((e.subject === a && e.target === b) || (e.subject === b && e.target === a)));
        const evidence = [...first.records, ...second.records];
        if (overlap.length) flag('era-overlap', [a,b], 'The era placements separate events that should overlap.', overlap, evidence);
        if (!reach.get(a)?.has(b)) continue;
        const links = precedencePath(edges, reach, a, b);
        flag('era-order', [...new Set(links.flatMap(before))], label(a) + ' should precede ' + label(b) +
            ', but its era comes later in the outline.', links, evidence);
    }
    return issues;
}

export function workingView(model, filters, work, sync, showLocal = true) {
    const layer = workshop(model,work,filters,sync);
    const localEvents = showLocal ? [...layer.profiles.values()].filter(e => e.local && isHistorical(e)) : [];
    const timeline = region => {
        const view = historyView(model, { ...filters, region });
        const label = view.label;
        view.label = id => layer.records.get(id)?.label ?? label(id);
        for (const row of localEvents) {
            const location = layer.resolve(row.region), era = layer.resolve(row.era);
            if (region !== 'all' && (location || 'unassigned') !== region) continue;
            const event = { id:row.id, label:row.label, local:true, statuses:[], issues:[], relations:[], context:[],
                eras:era ? [era] : [], timing:[], locations:location ? [location] : [] };
            view.events.set(row.id,event);
            view.entries.push(event);
        }
        return view;
    };
    // Region only crops the drawing. Cross-region paths still constrain the visible events.
    const history = timeline('all');
    const visible = filters.region === 'all' ? history : timeline(filters.region);
    const ids = new Set(history.events.keys());
    const claims = model.claims.filter(c => ids.has(c.subject) && hasChronology(c) && c.disposition !== 'superseded' &&
        visibleTo(c, filters.knowledge) && (filters.authority === 'all' || c.disposition === filters.authority));
    const edges = timeRelations(claims, ids);
    const proposals = [], layouts = [], reviews = [];
    const placements = new Map();
    const resolve = id => resolveEntityId(model, id);
    const eras = model.history.eraOrder;
    const unrestricted = filters.knowledge === 'all' && filters.authority === 'all' && filters.region === 'all';
    const missing = id => !model.entities.has(id) && !ids.has(id);
    const hidden = id => !showLocal && id.startsWith('local.') && work.entities.some(e => e.id === id);
    for (const row of work.layouts) {
        if (hidden(row.event)) continue;
        const event = resolve(row.event), scope = resolve(row.scope);
        const group = model.history.sequences.find(s => s.id === scope);
        const stale = missing(event) || (scope !== 'open' && !eras.includes(scope) && !group?.events.includes(event));
        if (stale && unrestricted) reviews.push({ row, ids: [event], message: 'Layout needs review · missing event or changed workspace membership: ' + row.event + ' / ' + row.scope });
        if (!stale && visible.events.has(event)) layouts.push({ event, scope, x: row.x, y: row.y, row });
    }
    for (const row of work.proposals) {
        if (hidden(row.event) || hidden(row.target)) continue;
        const event = resolve(row.event), target = resolve(row.target);
        const inEra = row.relation === 'in';
        if (missing(event) || missing(target) || event === target || (inEra && !eras.includes(target))) {
            if (unrestricted) reviews.push({ row, ids: [event,target], message: 'Missing or redirected endpoint · check ' + row.event + ' / ' + row.target });
            continue;
        }
        if (!ids.has(event) || (!inEra && !ids.has(target))) {
            if (unrestricted) reviews.push({ row, ids: [event,target], message: 'No current timing account for ' + row.event + ' / ' + row.target });
            continue;
        }
        const { basis, sources } = basisFor(model, event, target);
        const text = [history.label(event), row.relation, history.label(target)].join(' ');
        const change = sync?.findings.some(f => ['structural','review'].includes(f.level) && f.sourceIds?.some(id => sources.includes(id)));
        if (basis !== row.basis || change) {
            const evidence = claims.filter(c => c.subject === event || c.subject === target);
            reviews.push({ row, ids: [event,target], message: 'Evidence or membership changed. Recheck ' + text + '.',
                sources: evidence.flatMap(c => c.evidence.map(r => r.source)) });
        }
        proposals.push({ event, target, relation: row.relation, text, row });
        if (inEra) {
            if (placements.has(event)) reviews.push({ row, ids: [event], message: 'Redirected era proposals coincide. Review both placements.' });
            placements.set(event, target);
        } else edges.push({ subject: event, target, relation: row.relation, working: true, text, claim: { disposition: 'working' } });
    }
    const conflicts = checkOrder(history, edges, placements, claims, eras);
    const recorded = new Map([...ids].map(id => [id, [...new Set(claims.filter(c => c.subject === id && established(c))
        .map(c => c.time?.era).filter(Boolean))]]));
    return { ...visible, layer, history, filters, layouts, proposals, reviews, placements, edges, conflicts, recorded, unrestricted };
}

export function portableWork(view, work) {
    if (view.unrestricted) return work;
    const subset = { ...emptyWork() };
    const included = new Set();
    for (const key of ['entities','relationships','ideas']) {
        subset[key] = work[key].filter(row => {
            if (!view.layer.records.has(row.id) || !view.layer.matches(row,
                { region:view.filters.region === 'all' ? '' : view.filters.region }, [])) return false;
            const refs = row.attachments ?? (row.target ? [row.subject,row.target] : []);
            if (refs.some(id => view.layer.records.has(id) && !included.has(id))) return false;
            included.add(row.id);
            return true;
        });
    }
    return { ...subset, designs: [...techniqueDesigns(work, view.layer, id => included.has(id)).values()],
        layouts: view.layouts.map(item => item.row),
        proposals: view.proposals.filter(p => view.events.has(p.event) && (p.relation === 'in' || view.events.has(p.target))).map(p => p.row) };
}

export function workingBrief(model, view, focus, ids, mode, includeNotes) {
    const selection = discussionSelection(view.layer,ids);
    ids = [...ids.filter(id => model.entities.has(id)), ...selection.ids];
    const selected = new Set(ids.filter(id => view.events.has(id) ||
        (!isHistorical(model.entities.get(id)) && model.discoverable[view.filters.knowledge].has(id))));
    const touches = item => item.ids.some(id => selected.has(id));
    const findings = [...view.conflicts, ...view.reviews].filter(touches);
    const proposals = view.proposals.filter(p => selected.has(p.event) || selected.has(p.target));
    const context = new Set([...selected, ...findings.flatMap(f => f.ids), ...proposals.flatMap(p => [p.event,p.target])]);
    const groups = view.history.sequences.filter(s => s.events.some(id => context.has(id)));
    const refs = new Set(groups.flatMap(s => s.evidence.map(e => e.source)));
    const lines = [discussionBrief(model, focus, [...context], mode, view.filters, { includeNotes, intro:selection.intro }),
        '', 'Recorded chronology · approved and documented assertions'];
    for (const id of context) for (const era of view.recorded.get(id) ?? []) lines.push('- ' + view.label(id) + ' in ' + view.label(era));
    for (const edge of view.edges) if (edge.recorded && (context.has(edge.subject) || context.has(edge.target))) {
        lines.push('- ' + describeRelation(edge, view.label));
    }
    for (const group of groups) lines.push('- Sequence membership only · ' + group.label);
    lines.push('', 'Working proposals · non-canonical. Card positions carry no timing.', ...proposals.map(p => '- ' + p.text),
        '', 'Unresolved conflicts and review under the current filters');
    if (!findings.length) lines.push('None detected in this selection.');
    for (const issue of findings) {
        lines.push('- ' + issue.message, ...issue.detail ?? []);
        for (const source of issue.sources ?? []) refs.add(source);
    }
    for (const ref of refs) lines.push('- ' + model.sources.get(ref).url);
    return lines.join('\n');
}
