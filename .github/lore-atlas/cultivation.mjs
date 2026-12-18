import { AUTHORITY, discussionBrief, edgeLabel, indexIssueVisible, PROMPT_OPENING, resolveEntityId, visibleTo } from './model.mjs';

export const ROLE = {
    realm: 'Realm', substage: 'Substage', threshold: 'Mortal threshold',
    transitional_state: 'Transitional state', attainment: 'Attainment', proposed_realm: 'Proposed realm'
};

export const REVIEW = {
    runtime_defect: 'Confirmed runtime defect',
    implementation_inconsistency: 'Implementation inconsistency',
    source_contradiction: 'Source contradiction',
    lore_awaiting_implementation: 'Lore awaiting implementation',
    runtime_needs_lore: 'Runtime needs lore explanation',
    author_decision: 'Unresolved author decision',
    missing_development: 'Missing development',
    deliberate_mystery: 'Deliberate mystery',
    parked: 'Parked or superseded'
};

export const REALM_FACETS = {
    nature: 'Fundamental nature', internal_progress: 'Internal progression', breakthrough: 'Breakthrough',
    capabilities: 'Capabilities', lifespan: 'Lifespan & ageing', limitations: 'Limitations',
    context: 'Practitioners, techniques & history'
};

export const ROUTE_FACETS = {
    requirements: 'Prerequisites & readiness', method: 'Breakthrough method', transformation: 'Internal transformation',
    costs: 'Resource & time costs', trial: 'Tribulation or challenge', origin: 'Origin of the challenge',
    success: 'Success conditions', commitment: 'Realm commitment point', failure: 'Failure outcomes',
    recovery: 'Recovery & retry', quality: 'Resulting quality & lasting effects'
};

export const CHALLENGE = {
    heavenly: 'Heavenly tribulation', transformation: 'Internal transformation challenge',
    mental: 'Heart or mental tribulation', dao: 'Dao-related challenge', other: 'Other or custom challenge',
    none: 'No distinct tribulation'
};

export const STAGE_PRESENTATION = {
    sequence: 'Substage', optional: 'Optional refinement or preparation', threshold: 'Attainment threshold',
    transition: 'Transitional state', alternative: 'Alternative development', failure: 'Failure outcome',
    recovery: 'Recovery state', component: 'Training component', quality: 'Seal quality', preparation: 'Readiness preparation'
};

const LOCAL_LINKS = {
    realm: 'Proposed realm after', state: 'Proposed transitional state after',
    substage: 'Proposed substage of', route: 'Proposed breakthrough route'
};

export function cultivationView(model, filters, layer, sync) {
    const resolve = id => resolveEntityId(model, id);
    const allows = claim => claim && visibleTo(claim, filters.knowledge) &&
        (filters.authority === 'all' || filters.authority === claim.disposition);
    const claims = ids => (ids ?? []).map(id => model.claimsById.get(id)).filter(allows);
    const profiles = new Map(), paths = new Map(), routes = new Map(), issues = new Map();
    const projection = model.cultivation;
    const label = id => profiles.get(resolve(id))?.label ?? model.entities.get(resolve(id))?.label;
    const indexedLabel = id => layer?.profiles.get(resolve(id))?.label ?? label(id);
    const watched = new Set();

    for (const ladder of projection?.ladders ?? []) {
        const evidence = claims(ladder.claimIds);
        const id = resolve(ladder.path);
        if (!model.entities.has(id)) continue;
        const path = { ...ladder, id, label: label(id), evidence, members: [], routes: [] };
        const seen = new Map();
        for (const member of ladder.members) {
            const id = resolve(member.entity), parent = member.parent && resolve(member.parent);
            const evidence = claims(member.claimIds);
            if (!evidence.length || !model.entities.has(id)) continue;
            seen.set(id, { ...member, id, parent, path: path.id, evidence, label: member.label ?? label(id) });
        }
        // A child carries its parent placement only while that parent is visible.
        const placed = item => !item.parent || (seen.has(item.parent) && placed(seen.get(item.parent)));
        for (const member of seen.values()) {
            if (!placed(member)) continue;
            path.members.push(member);
            profiles.set(member.id, member);
        }
        if (!evidence.length && !path.members.length) continue;
        paths.set(id, path);
        profiles.set(id, path);
        for (const route of ladder.transitions) {
            const id = resolve(route.id), from = resolve(route.from), to = resolve(route.to);
            const evidence = claims(route.claimIds);
            if (!evidence.length || !profiles.has(from) || !profiles.has(to) || !model.entities.has(id)) continue;
            const challenges = (route.challenges ?? []).flatMap(challenge => {
                const supporting = claims(challenge.claimIds);
                return supporting.length === challenge.claimIds.length ? [{ ...challenge, evidence: supporting }] : [];
            });
            const item = { ...route, id, from, to, path: path.id, label: label(id), evidence, challenges };
            path.routes.push(item);
            routes.set(id, item);
            profiles.set(id, item);
        }
    }
    const indexed = new Set(profiles.keys());
    const profileFacets = new Map();
    const profileClaims = new Map();
    for (const [stored, facets] of Object.entries(projection?.facetClaims ?? {})) {
        const id = resolve(stored);
        if (!indexed.has(id)) continue;
        if (!profileFacets.has(id)) profileFacets.set(id, {});
        const result = profileFacets.get(id);
        for (const [key, ids] of Object.entries(facets)) result[key] = [...new Set([...result[key] ?? [], ...ids])];
    }
    for (const [stored, claims] of model.claimsByEntity) {
        const id = resolve(stored);
        if (indexed.has(id)) profileClaims.set(id, [...profileClaims.get(id) ?? [], ...claims]);
    }
    const indexedRoutes = new Set((projection?.ladders ?? []).flatMap(path => path.transitions.map(row => resolve(row.id))));
    for (const row of layer?.links.values() ?? []) {
        if (!row.local || !row.directed) continue;
        const type = /^bond\.cultivation-(realm|state|substage|route)\./.exec(row.id)?.[1];
        if (!type) continue;
        const parent = profiles.get(row.subject);
        const target = layer.profiles.get(row.target);
        if (!parent || !target || !parent.path && !paths.has(parent.id)) continue;
        const path = paths.get(parent.path ?? parent.id);
        if (type === 'route') {
            if (!profiles.has(row.target) || row.subject === row.target) continue;
            const item = { ...row, kind: 'alternative', from: row.subject, to: row.target, path: path.id, evidence: [], challenges: [] };
            path.routes.push(item);
            routes.set(row.id, item);
            profiles.set(row.id, item);
        } else if (target.local && !profiles.has(target.id)) {
            const role = { realm: 'proposed_realm', state: 'transitional_state', substage: 'substage' }[type];
            const item = { ...target, role, parent: parent.id, path: path.id, evidence: [] };
            path.members.push(item);
            profiles.set(item.id, item);
        }
    }
    for (const link of projection?.issueLinks ?? []) {
        const issue = model.issuesById.get(link.issue);
        if (!issue || !indexIssueVisible(model, issue, filters) ||
            issue.subjects.some(subject => indexedRoutes.has(resolve(subject)) && !routes.has(resolve(subject)))) continue;
        const subjects = issue.subjects.map(resolve).filter(id => profiles.has(id) || layer?.profiles.has(id));
        const evidence = claims(link.claimIds);
        issues.set(issue.id, { ...issue, ...link, subjects, evidence });
    }
    const bySubject = new Map();
    for (const issue of issues.values()) {
        for (const id of issue.subjects) {
            if (!bySubject.has(id)) bySubject.set(id, []);
            bySubject.get(id).push(issue);
        }
    }
    for (const finding of sync?.findings ?? []) {
        if (!['review', 'structural', 'unavailable'].includes(finding.level)) continue;
        for (const id of [...finding.entities ?? [], ...finding.cultivation?.profiles ?? []]) {
            if (indexed.has(resolve(id)) && [...finding.claims ?? []].some(id => allows(model.claimsById.get(id)))) watched.add(resolve(id));
        }
        for (const id of finding.cultivation?.issues ?? []) {
            if (issues.has(id)) watched.add(id);
        }
    }

    function facets(id) {
        const raw = { ...profileFacets.get(id) };
        const related = profileClaims.get(id)?.filter(claim => claim.object.entity) ?? [];
        if (profiles.has(id) && related.length) raw.context = [...new Set([...raw.context ?? [], ...related.map(claim => claim.id)])];
        return Object.fromEntries(Object.entries(raw).map(([key, ids]) => [key, claims(ids)
            .filter(claim => model.entities.has(resolve(claim.subject)) &&
                (!claim.object.entity || model.entities.has(resolve(claim.object.entity))))]));
    }

    function dependencies(issue) {
        const get = list => list.map(id => issues.get(id)).filter(Boolean);
        return {
            required: get(issue.dependsOn),
            related: get(issue.relatedIssues ?? []),
            dependents: [...issues.values()].filter(row => row.dependsOn.includes(issue.id))
        };
    }

    return { paths, profiles, routes, issues, bySubject, watched, facets, dependencies, label: indexedLabel, layer, filters };
}

export function cultivationProposal(work, layer, { type, parent, target, name, text }, withWork) {
    if (!Object.hasOwn(LOCAL_LINKS, type) || !parent || !layer.lookup(parent)) return;
    name = name.trim();
    text = text.trim();
    if (type === 'route' && (!target || target === parent || !layer.lookup(target))) return;
    if (type !== 'route' && !name && !text) return;
    const seed = crypto.randomUUID();
    const id = 'local.cultivation-' + seed;
    const entity = { id, kind: type === 'realm' ? 'attainment' : 'concept',
        label: name || text.slice(0, 100), description: text, era: '', region: '' };
    const edge = { id: 'bond.cultivation-' + type + '.' + seed, subject: parent,
        target: type === 'route' ? target : id, label: type === 'route' && name ? name : LOCAL_LINKS[type],
        description: type === 'route' ? text : '', directed: true };
    const entities = type === 'route' ? work.entities : [...work.entities, { ...entity, basis: layer.basis(entity) }];
    const basis = (withWork && type !== 'route' ? withWork({ ...work, entities }) : layer).basis(edge);
    const relationships = [...work.relationships, { ...edge, basis }];
    return { work: { ...work, entities, relationships }, id: type === 'route' ? edge.id : id };
}

export function cultivationBrief(model, view, focus, ids, mode, includeNotes) {
    const picks = [...new Set(ids.map(id => resolveEntityId(model, id)))].filter(id => view.profiles.has(id) || view.issues.has(id));
    if (!picks.length) return 'No selected cultivation records are available under the active filters.';
    const scope = new Set(picks);
    const issues = new Set();
    const routes = new Set();
    for (const id of picks) {
        const path = view.paths.get(id);
        if (path) {
            for (const member of path.members) scope.add(member.id);
            for (const route of path.routes) routes.add(route.id);
        }
        const route = view.routes.get(id);
        if (route) routes.add(id);
        const issue = view.issues.get(id);
        if (issue) {
            issues.add(issue);
            for (const subject of issue.subjects) scope.add(subject);
        }
    }
    for (const route of view.routes.values()) {
        const from = view.profiles.get(route.from);
        const to = view.profiles.get(route.to);
        const includes = item => scope.has(item.id) || scope.has(item.parent);
        if (scope.has(route.id) || includes(from) && includes(to)) routes.add(route.id);
    }
    // Keep a route-only brief on the exact route and its endpoints. The issue
    // can still show the directly competing account from its designated claims.
    for (const id of routes) scope.add(id);
    for (const id of [...scope]) for (const issue of view.bySubject.get(id) ?? []) issues.add(issue);
    const label = id => view.profiles.get(id)?.label ?? view.label(id) ?? id;
    const refs = new Set();
    const used = new Set();
    const cite = claim => {
        if (used.has(claim.id)) return [];
        used.add(claim.id);
        for (const { source } of claim.evidence) refs.add(source);
        const detail = claim.object.entity ? `${edgeLabel(claim)} · ${label(claim.object.entity)}` : claim.object.value;
        return [`- [${AUTHORITY[claim.disposition]} · ${claim.truth} · ${claim.visibility.level}] ${label(claim.subject)} · ${detail} (${claim.evidence.map(ref => ref.source).join(', ')})`];
    };
    const named = [...scope].filter(id => view.profiles.has(id));
    const lines = [PROMPT_OPENING[mode], '', 'Cultivation Focus', ...picks.map(id => `- ${view.issues.get(id)?.ownerScope ?? label(id)}`), '',
        'Profiles and breakthroughs'];
    for (const id of named) {
        const profile = view.profiles.get(id);
        if (profile.local) continue;
        lines.push(`- ${label(id)}${profile.from ? ` · ${label(profile.from)} → ${label(profile.to)}` : ''}`);
        const challenges = profile.challenges ?? [];
        if (challenges.length) lines.push(`  Challenges: ${challenges.map(row => CHALLENGE[row.kind]).join(', ')}`);
        lines.push(...[...profile.evidence, ...Object.values(view.facets(id)).flat(),
            ...challenges.flatMap(row => row.evidence)].flatMap(cite));
    }
    lines.push('', 'Review questions and dependencies');
    for (const issue of issues) {
        const dependencies = view.dependencies(issue);
        lines.push(`- [${REVIEW[issue.category]}] ${issue.ownerScope} · ${issue.question} (${issue.finding})`);
        if (dependencies.required.length) lines.push('  Depends on ' + dependencies.required.map(row => row.ownerScope).join(', '));
        if (dependencies.dependents.length) lines.push('  Needed by ' + dependencies.dependents.map(row => row.ownerScope).join(', '));
        refs.add(issue.finding);
        issue.evidence.forEach(claim => lines.push(...cite(claim)));
    }
    const attached = new Set();
    for (const id of scope) {
        for (const row of view.layer.attached(id)) attached.add(row);
        if (view.layer.records.has(id)) attached.add(view.layer.records.get(id));
    }
    if (attached.size) {
        lines.push('', 'Local proposals and ideas');
        for (const row of attached) {
            const refs = row.attachments ?? (row.target ? [row.subject, row.target] : []);
            const topical = row.breakthrough ? [
                label(row.breakthrough.route), ROUTE_FACETS[row.breakthrough.facet],
                row.breakthrough.challenge && 'Proposed challenge: ' + CHALLENGE[row.breakthrough.challenge]
            ].filter(Boolean).join(' · ') : '';
            lines.push(`- ${topical ? topical + ' — ' : ''}${row.text ?? [row.label, row.description].filter(Boolean).join(' · ')}${refs.length ? ` (attached to ${refs.map(label).join(', ')})` : ''}`);
        }
    }
    if (includeNotes) {
        lines.push('', 'Author notes', ...[focus.name, focus.objectives].filter(Boolean),
            ...focus.notes.map(note => `- ${note.type} · ${note.text}`));
    }
    lines.push('', 'Pinned sources');
    for (const id of refs) {
        const source = model.sources.get(id);
        if (source) lines.push(`- ${id} · ${source.owningScope} · ${source.pr ? `PR #${source.pr}` : source.channel} · ${source.url}`);
    }
    const context = ids.map(id => resolveEntityId(model, id)).filter(id => !picks.includes(id) && view.layer.profiles.has(id));
    if (context.length) lines.push('', 'Other explicitly selected Atlas context',
        discussionBrief(model, { ...focus, neighbors: false }, context, mode, view.filters, { includeNotes: false }));
    return lines.join('\n');
}
