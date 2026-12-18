import { CHALLENGE, cultivationView, ROUTE_FACETS } from './cultivation.mjs';
import { AUTHORITY, KIND_LABEL, edgeLabel, groupOf, isTechnique, resolveEntityId, visibleTo } from './model.mjs';

export const statuses = ['Parked', 'Ready for discussion', 'In development', 'Resolved', 'Discarded'];
export const buckets = { local: 'entities', bond: 'relationships', idea: 'ideas' };
export function bucket(id) {
    const prefix = id.split('.')[0];
    return Object.hasOwn(buckets,prefix) ? buckets[prefix] : undefined;
}
export const validId = id => typeof id === 'string' && id.length <= 160 && /^[a-z][a-z0-9-]*[.][a-z0-9][a-z0-9.-]*$/.test(id);
export const fields = (object, names) => object && typeof object === 'object' && !Array.isArray(object) &&
    Object.keys(object).length === names.split(' ').length && Object.keys(object).sort().join(' ') === names;
const string = (value, limit = 20000) => typeof value === 'string' && value.length <= limit;
const required = (value, limit) => string(value, limit) && !!value.trim();

export function validateRecords(work, model, invalid) {
    const claims = new Map(model.claims.map(c => [c.id, c]));
    const sequences = new Set(model.history.sequences.map(s => s.id));
    const entity = id => validId(id) && !/^(idea|claim|bond|history)\./.test(id) && !claims.has(id) && !sequences.has(id);
    for (const [prefix, key] of Object.entries(buckets)) {
        const rows = work[key];
        if (!Array.isArray(rows) || rows.length > 2000 || new Set(rows.map(r => r?.id)).size !== rows.length) invalid();
        for (const row of rows) {
            if (!validId(row?.id) || !row.id.startsWith(prefix + '.') || row.id.endsWith('.') || model.entities.has(row.id) ||
                !string(row.basis,8) || !/^[0-9a-f]{8}$/.test(row.basis)) invalid();
            if (prefix === 'local') {
                if (!fields(row,'basis description era id kind label region') || !required(row.label,100) ||
                    !string(row.kind) || !Object.hasOwn(KIND_LABEL,row.kind) || !string(row.description) ||
                    !['era','region'].every(key => row[key] === '' || (entity(row[key]) && !bucket(row[key]) &&
                        (!model.entities.has(row[key]) || model.entities.get(row[key]).kind === key)))) invalid();
            } else if (prefix === 'bond') {
                if (!fields(row,'basis description directed id label subject target') || !required(row.label,100) ||
                    !string(row.description) || typeof row.directed !== 'boolean' || !entity(row.subject) ||
                    !entity(row.target) || row.subject === row.target) invalid();
            } else {
                const scoped = Object.hasOwn(row, 'breakthrough');
                if (!fields(row, scoped ? 'attachments basis breakthrough id status text' : 'attachments basis id status text') ||
                    !required(row.text) || !statuses.includes(row.status) || !Array.isArray(row.attachments) ||
                    row.attachments.length > 100 || new Set(row.attachments).size !== row.attachments.length ||
                    !row.attachments.every(id => validId(id) && !id.startsWith('idea.') &&
                        (!claims.has(id) || claims.get(id).object.entity))) invalid();
                if (scoped) {
                    const scope = row.breakthrough;
                    const hasChallenge = scope && Object.hasOwn(scope, 'challenge');
                    if (!fields(scope, hasChallenge ? 'challenge facet route' : 'facet route') ||
                        !validId(scope.route) || !/^(transition\.|bond\.cultivation-route\.)/.test(scope.route) ||
                        !row.attachments.includes(scope.route) || !Object.hasOwn(ROUTE_FACETS, scope.facet) ||
                        (hasChallenge && (scope.facet !== 'trial' || !Object.hasOwn(CHALLENGE, scope.challenge)))) invalid();
                }
            }
        }
    }
}

export function fingerprint(value) {
    const text = JSON.stringify(value);
    let hash = 2166136261;
    for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
    return (hash >>> 0).toString(16).padStart(8, '0');
}

export function references(row) {
    if (row.attachments) return row.attachments;
    if (row.target) return [row.subject, row.target];
    return [row.region, row.era].filter(Boolean);
}

// Keep local material out of the claim index. Only this projection joins it to
// evidence. Resolve old IDs for display, retaining the original IDs on disk.
export function workshop(model, work, filters, sync) {
    const resolve = id => resolveEntityId(model,id);
    const unrestricted = filters.knowledge === 'all' && filters.authority === 'all';
    const visible = c => visibleTo(c, filters.knowledge) && (filters.authority === 'all' || filters.authority === c.disposition);
    const profiles = new Map(), links = new Map(), sequences = new Map(), records = new Map(), warnings = new Map();
    const claims = new Map(model.claims.map(c => [c.id,c]));
    const groups = new Map(model.history.sequences.map(s => [s.id,s]));
    const locals = new Map([...work.entities, ...work.relationships, ...work.ideas].map(r => [r.id,r]));
    const hiddenCultivation = new Set();
    const cultivationLinks = work.relationships.filter(row => row.id.startsWith('bond.cultivation-'));
    if (!unrestricted && (cultivationLinks.length || work.ideas.some(row => row.breakthrough))) {
        const indexed = cultivationView(model, filters).profiles;
        const references = (model.cultivation?.ladders ?? []).flatMap(path =>
            [path.path, ...path.members.map(member => member.entity), ...path.transitions.map(route => route.id)]);
        for (const id of references.map(resolve)) if (!indexed.has(id)) hiddenCultivation.add(id);
        // A local realm or substage follows the visibility of its placement.
        // Repeat because restored workspace links can arrive in any order.
        let previous;
        do {
            previous = hiddenCultivation.size;
            for (const row of cultivationLinks) {
                if (!hiddenCultivation.has(resolve(row.subject)) && !hiddenCultivation.has(resolve(row.target))) continue;
                hiddenCultivation.add(row.id);
                if (!row.id.startsWith('bond.cultivation-route.') && row.target.startsWith('local.cultivation-')) {
                    hiddenCultivation.add(row.target);
                }
            }
        } while (hiddenCultivation.size !== previous);
    }
    const related = new Map();
    // Era and region pickers use the same navigation metadata as the explorer.
    // They do not supply assertions to the authority-filtered view.
    const geography = new Map([...model.entities].filter(([id,e]) =>
        ['era','region'].includes(e.kind) && !e.redirectTo && model.discoverable[filters.knowledge].has(id)));
    const visibleClaims = model.claims.filter(visible);
    const claimRecords = new Map(visibleClaims.map(claim => [claim.id, claim]));
    for (const c of visibleClaims) {
        for (const id of [c.subject,c.object.entity].filter(Boolean)) {
            const profile = model.entities.get(id);
            if (profile && !profile.redirectTo) profiles.set(id,profile);
            if (!related.has(id)) related.set(id,[]);
            related.get(id).push(c);
        }
        if (c.object.entity) links.set(c.id,{ ...c, target: resolve(c.object.entity), subject: resolve(c.subject), label: edgeLabel(c) });
    }
    for (const s of groups.values()) {
        const events = s.events.filter(id => profiles.has(id));
        if (events.length) sequences.set(s.id,{ ...s,events });
    }
    const lookup = id => profiles.get(resolve(id)) ?? links.get(id) ?? sequences.get(id) ?? records.get(id);
    const label = id => {
        const item = lookup(id) ?? geography.get(resolve(id));
        if (!item) return unrestricted ? 'Unavailable · ' + id : 'Restricted or unavailable';
        if (item.text) return item.text.slice(0,80);
        if (!item.target) return item.label;
        const name = key => profiles.get(resolve(key))?.label ?? 'Unavailable';
        return name(item.subject) + (item.directed === false || item.qualifiers?.symmetric ? ' — ' : ' → ') +
            name(item.target) + ' · ' + item.label;
    };

    // Snapshot the linked records and source pins, never the text itself. A
    // change to a linked local record also invites review of dependent ideas.
    const cache = new Map();
    function snapshot(id) {
        if (cache.has(id)) return cache.get(id);
        const key = resolve(id);
        const item = model.entities.get(key) ?? claims.get(key) ?? groups.get(key) ?? locals.get(key);
        const evidence = model.entities.has(key) ? [...model.claimsByEntity.get(key) ?? [], ...model.issuesByEntity.get(key) ?? [],
            ...item.aliases ?? []] : [item];
        const sources = [...new Set(evidence.flatMap(c => c?.evidence?.map(ref => ref.source) ?? []))];
        const result = { sources, hash: fingerprint([key,item,evidence,sources.map(s => model.sources.get(s))]) };
        cache.set(id,result);
        return result;
    }
    const basis = row => fingerprint(references(row).map(id => snapshot(id).hash));
    const changed = new Set(sync?.findings.filter(f => ['review','structural'].includes(f.level))
        .flatMap(f => [...f.sourceIds ?? [], ...f.entities ?? [], ...f.claims ?? [], ...f.sequences ?? []]) ?? []);
    const unavailable = new Set(sync?.findings.filter(f => f.level === 'unavailable')
        .flatMap(f => f.sourceIds ?? []) ?? []);
    const designSources = new Map(work.designs.map(design => [design.entity, design.source]));
    for (const row of locals.values()) {
        const source = designSources.get(row.id);
        if (!unrestricted && source && !profiles.has(resolve(source.id))) continue;
        const refs = references(row);
        const accessible = id => row.kind ? geography.has(resolve(id)) : lookup(id);
        if (!unrestricted && (hiddenCultivation.has(row.id) ||
            !refs.every(id => accessible(id) && !hiddenCultivation.has(resolve(id))))) continue;
        const issues = [];
        for (const id of refs) {
            if (!accessible(id)) issues.push('Missing reference · ' + id);
            if (resolve(id) !== id) issues.push('Redirected · ' + id + ' → ' + label(id));
            if (changed.has(resolve(id)) || snapshot(id).sources.some(s => changed.has(s)) || warnings.has(id)) {
                issues.push('Review linked material · ' + label(id));
            }
        }
        if (row.target && resolve(row.subject) === resolve(row.target)) issues.push('Both endpoints now resolve to the same profile.');
        if (basis(row) !== row.basis) issues.push('Linked records or source pins have changed. Check before saving again.');
        if (issues.length) warnings.set(row.id,issues);
        records.set(row.id,row);
        if (row.kind) profiles.set(row.id,{ ...row, local:true });
        if (row.target) links.set(row.id,{ ...row, subject:resolve(row.subject), target:resolve(row.target), local:true });
    }

    function members(ids) {
        const result = new Set(ids.map(resolve).filter(lookup));
        for (const id of result) {
            const row = records.get(id);
            const link = links.get(id);
            const children = link ? [link.subject,link.target] : row?.attachments ?? sequences.get(id)?.events ?? [];
            for (const child of children.map(resolve)) if (lookup(child)) result.add(child);
        }
        return result;
    }
    function matches(row, query, focusIds) {
        const ids = members([row.id]);
        if (query.kind === 'technique' && !isTechnique(profiles.get(row.id)) ||
            query.status && row.status !== query.status || query.entity && !ids.has(query.entity) ||
            query.focus && !focusIds.some(id => ids.has(id))) return false;
        const contexts = [...ids].flatMap(id => [lookup(id), ...related.get(id) ?? []]);
        if (query.region && !ids.has(query.region) && !contexts.some(c => c.region === query.region ||
            c.places?.some(p => p.entity === query.region))) return false;
        return !query.era || ids.has(query.era) || contexts.some(c => c.era === query.era ||
            c.time?.era === query.era || c.time?.eraPlacement?.eras.includes(query.era));
    }
    const byAttachment = new Map();
    for (const row of records.values()) {
        for (const ref of new Set(references(row).map(resolve))) {
            if (!byAttachment.has(ref)) byAttachment.set(ref,[]);
            byAttachment.get(ref).push(row);
        }
    }
    const attached = id => byAttachment.get(resolve(id)) ?? [];

    const reference = id => profiles.get(resolve(id)) ?? claimRecords.get(id) ?? (links.get(id)?.local ? links.get(id) : undefined);
    function referenceClaims(id) {
        const claim = claimRecords.get(id);
        if (claim) return [claim];
        const profile = profiles.get(resolve(id));
        return profile?.local ? [] : related.get(resolve(id)) ?? [];
    }
    function referenceWarnings(ref) {
        const item = reference(ref.id);
        if (!item) return unrestricted ? ['Missing reference · ' + ref.id] : [];
        const messages = [];
        const key = resolve(ref.id);
        if (key !== ref.id) messages.push('Redirected · ' + ref.id + ' → ' + label(key));
        const sources = unrestricted ? snapshot(ref.id).sources : referenceClaims(ref.id).flatMap(claim => claim.evidence.map(pin => pin.source));
        const name = item.object ? edgeLabel(item) : label(key);
        if ((unrestricted && snapshot(ref.id).hash !== ref.basis) ||
            (unrestricted && changed.has(key)) || sources.some(source => changed.has(source)) || warnings.has(key)) {
            messages.push('Linked material changed · ' + name);
        }
        if (sources.some(source => unavailable.has(source))) messages.push('Source verification unavailable · ' + name);
        return messages;
    }
    return { profiles, geography, links, sequences, records, warnings, lookup, label, resolve, basis, members, matches, attached, unrestricted, reference, referenceClaims, referenceWarnings,
        referenceBasis: id => snapshot(id).hash, claimRecords };
}

export function overlay(projection, layer, filters, includeTechniques = false) {
    if (filters.relationship !== 'all') return projection;
    const nodes = [...projection.nodes, ...[...layer.profiles.values()].filter(e => e.local &&
        (includeTechniques || !isTechnique(e)) &&
        (filters.type === 'all' || groupOf(e) === filters.type || filters.type === 'Technique' && isTechnique(e)) &&
        (filters.region === 'all' || !e.region || layer.resolve(e.region) === filters.region) &&
        (filters.era === 'all' || !e.era || layer.resolve(e.era) === filters.era))];
    const ids = new Set(nodes.map(n => n.id));
    const edges = [...layer.links.values()].filter(e => e.local && e.subject !== e.target &&
        ids.has(e.subject) && ids.has(e.target)).map(e => ({ ...e, object:{ entity:e.target },
            qualifiers:{ role:e.label, symmetric:!e.directed } }));
    return { nodes, edges:[...projection.edges,...edges] };
}

export function discussionSelection(layer, ids) {
    const selected = new Set(ids.map(layer.resolve).filter(layer.lookup));
    const roots = layer.members([...selected]);
    for (const id of roots) {
        // Include direct proposals about the chosen profiles or about a local
        // profile mentioned in an idea. Do not recursively pull in the world.
        if (!selected.has(id) && !layer.records.get(id)?.kind) continue;
        for (const row of layer.attached(id)) if (row.target) selected.add(row.id);
    }
    for (const id of [...selected]) {
        for (const row of layer.attached(id)) if (row.attachments) selected.add(row.id);
    }
    const members = layer.members([...selected]);
    const intro = [];
    const lines = [];
    for (const id of members) {
        const row = layer.records.get(id);
        if (row) {
            if (row.text) lines.push('- Idea [' + row.status + '] ' + row.text,
                '  Attached to ' + (row.attachments.map(layer.label).join(' · ') || 'general workspace'));
            else lines.push('- Working ' + (row.kind ? groupOf(row) : 'relationship') + ' · ' + layer.label(id),
                ...[row.description, ...[row.region,row.era].filter(Boolean).map(layer.label)].filter(Boolean).map(v => '  ' + v));
            for (const warning of layer.warnings.get(id) ?? []) lines.push('  Review · ' + warning);
        }
    }
    const indexed = [...members].filter(id => !layer.records.has(id) && !layer.profiles.has(id))
        .map(id => '- ' + layer.label(id) + (layer.links.has(id) ? ' [' + AUTHORITY[layer.links.get(id).disposition] + ']' : ' · sequence'));
    if (lines.length) intro.push('', 'Local proposals and author ideas · non-canonical', ...lines);
    if (indexed.length) intro.push('', 'Linked index entries', ...indexed);
    return { ids:[...members].filter(id => layer.profiles.has(id)), intro };
}
