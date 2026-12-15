import {
    AUTHORITY, COLLECTIONS, DEFAULT_FILTERS, GAP_LABEL, GRAPH_PAGE_SIZE, RELATIONSHIP_GROUPS, discussionBrief, edgeLabel, emptyFocus,
    entityClaims, findEntities, graphPage, groupOf, loadFocus, makeModel, neighborhood, orderForPages, project, resolveEntityId, saveFocus, timeline, visibleTo
} from './model.mjs';
import { createGraph } from './graph.mjs';

const el = id => document.getElementById(id);
const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);

const LABEL_GROUPS = ['Faction', 'Character', 'Event', 'Place', 'Region', 'Office', 'Era', 'Concept'];
const GAP_COLOR = {
    development_gap: '#79b5d8', deliberate_mystery: '#b6a1da', source_conflict: '#e59a86',
    identity_review: '#d6b171', provisional: '#c6a86e'
};
const GAP_ORDER = ['source_conflict', 'development_gap', 'identity_review', 'deliberate_mystery', 'provisional'];
const GAP_LEGEND = { ...GAP_LABEL, provisional: 'Provisional material' };
const NOTE_LABELS = ['Question', 'Objective', 'Decision', 'Parked idea'];

let model;
let focus = emptyFocus();
let projection;
let fullProjection;
let pageIndex = 0;
let localGraph = null;
let filters = { ...DEFAULT_FILTERS };
let selected = 'person.flame-emperor';
let view = 'graph';
let inspectorTab = 'profile';
let gaps = false;
let collection = 'Capital Turn';
let graph;
let toastTimer;
let syncReport;
let syncPending = false;

function announce(message) {
    clearTimeout(toastTimer);
    el('toast').textContent = message;
    el('toast').hidden = false;
    toastTimer = setTimeout(() => { el('toast').hidden = true; }, 3200);
}

function buttonEntity(id, label = model.entities.get(id)?.label) {
    return `<button class="entity-link" type="button" data-entity-link="${escape(id)}">${escape(label)} <span aria-hidden="true">›</span></button>`;
}

function entityLinks(ids) {
    return [...new Set(ids)].filter(id => model.entities.has(id)).map(id => buttonEntity(id)).join('');
}

function sourceLinks(ids) {
    return [...new Set(ids)].filter(id => model.sources.has(id)).map(id => {
        const source = model.sources.get(id);
        const channel = source.pr ? `PR #${source.pr}` : ({ runtime: 'Runtime', audit: 'Audit' }[source.channel] ?? 'Main');
        return `<a class="source-link" href="${escape(source.url)}" target="_blank" rel="noopener noreferrer">
            <span>${escape(source.owningScope)}</span><small>${escape(channel)} · ${escape(source.revision.slice(0, 7))} ›</small></a>`;
    }).join('');
}

function issueCategories(id) {
    const types = new Set((model.issuesByEntity.get(id) ?? []).map(issue => issue.kind));
    if (entityClaims(model, id, filters.knowledge).some(claim =>
        ['provisional', 'author_direction_in_review'].includes(claim.disposition))) types.add('provisional');
    return types;
}

function gapPalette() {
    const colors = new Map();
    if (!gaps) return colors;
    for (const entity of projection.nodes) {
        const types = issueCategories(entity.id);
        const mark = GAP_ORDER.find(kind => types.has(kind));
        if (mark) colors.set(entity.id, GAP_COLOR[mark]);
    }
    return colors;
}

function filterLists() {
    const entities = [...model.entities.values()];
    const list = kind => entities.filter(entity => entity.kind === kind).map(({id,label}) => [id,label]);
    return {
        type: ['Entity type', [['all','All entities'], ...LABEL_GROUPS.map(label => [label, label === 'Office' ? 'Offices' : label + 's'])]],
        region: ['Region', [['all','All regions'], ...list('region')]],
        era: ['Era', [['all','All eras'], ...list('era')]],
        relationship: ['Relationship', [['all','All relationships'], ...Object.entries(RELATIONSHIP_GROUPS)]],
        authority: ['Lore authority', [['all','All authority levels'], ...Object.entries(AUTHORITY)
            .filter(([id]) => model.claims.some(claim => claim.disposition === id))]],
        knowledge: ['Information visibility', [['public','Public & unspecified'],['all','All recorded knowledge']]]
    };
}

function drawFilters() {
    el('filters').innerHTML = Object.entries(filterLists()).map(([key,[label, choices]]) =>
        `<label for="filter-${key}">${label}<select id="filter-${key}" data-filter="${key}">
            ${choices.map(([value,name]) => `<option value="${escape(value)}" ${filters[key] === value ? 'selected' : ''}>${escape(name)}</option>`).join('')}
        </select></label>`).join('');
    const legendKeys = ['development_gap', 'source_conflict', 'identity_review', 'deliberate_mystery', 'provisional'];
    el('gap-key').innerHTML = legendKeys.map(key => `<span class="gap-${key}"><i></i>${GAP_LEGEND[key]}</span>`).join('');
    el('gap-key').hidden = !gaps;
    el('toggle-gaps').setAttribute('aria-checked', String(gaps));
    el('collection-name').textContent = localGraph === 'focus' ? 'Current focus'
        : localGraph ? `Connections · ${model.entities.get(localGraph).label}` : collection;
    el('collection-picker').value = collection;
}

function drawSearch() {
    const area = el('search-results');
    const query = el('search').value.trim();
    area.hidden = !query;
    if (!query) return;
    const matches = findEntities(model, query, filters.knowledge).slice(0, 12);
    area.innerHTML = matches.length ? matches.map(entity => `<button type="button" data-entity-link="${escape(entity.id)}" data-search-result>
        <strong>${escape(entity.label)}</strong><small>${escape(groupOf(entity))}</small></button>`).join('') :
        '<p class="muted">No matching entities.</p>';
}

function drawChrome() {
    const count = el('focus-count');
    count.textContent = focus.ids.length;
    count.hidden = !focus.ids.length;
    el('map-scope').textContent = filters.region === 'all' ? 'All regions' : model.entities.get(filters.region).label;
    el('view-title').textContent = view === 'graph' ? 'Relationship map' : 'Historical timeline';
    el('canvas-status-label').textContent = filters.authority === 'all' ? 'All indexed evidence' : AUTHORITY[filters.authority] + ' evidence';
    el('export-button').hidden = view !== 'graph';
    el('graph-view').hidden = view !== 'graph';
    el('timeline-view').hidden = view !== 'timeline';
    el('workspace-footer').hidden = view !== 'graph';
    el('empty-graph').hidden = projection.nodes.length > 0;
    for (const button of document.querySelectorAll('[data-view]')) button.setAttribute('aria-pressed', String(button.dataset.view === view));
    if (view === 'graph') {
        const pageCount = Math.ceil(fullProjection.nodes.length / GRAPH_PAGE_SIZE);
        el('projection-count').textContent = `${fullProjection.nodes.length} entities · ${fullProjection.edges.length} relationships${pageCount > 1 ? ` · ${projection.nodes.length} on this page` : ''}`;
        el('graph-pages').hidden = pageCount <= 1;
        el('page-number').textContent = `${pageIndex + 1} / ${pageCount}`;
        el('previous-page').disabled = pageIndex === 0;
        el('next-page').disabled = pageIndex >= pageCount - 1;
    }
}

function claimEvidence(claim) {
    return `<details class="claim-evidence"><summary>Evidence</summary>${sourceLinks(claim.evidence.map(ref => ref.source))}</details>`;
}

function claimItem(claim) {
    const qualifiers = [AUTHORITY[claim.disposition], claim.truth !== 'asserted' ? claim.truth : '', claim.visibility.level !== 'public' ? claim.visibility.level : '', claim.qualifiers?.note]
        .filter(Boolean).join(' · ');
    return `<div class="claim"><p>${escape(claim.object.value)}</p><small>${escape(qualifiers)}</small>${claimEvidence(claim)}</div>`;
}

function recordSection(title, claims, missing = 'Undeveloped in this slice.') {
    return `<section class="profile-section"><h3>${title}</h3>${claims.length ? claims.map(claimItem).join('') : `<p class="missing">${missing}</p>`}</section>`;
}

function linkedSection(title, claims, id) {
    return `<section class="profile-section"><h3>${title}</h3>${claims.length ? `<div class="linked-list">${claims.map(claim => {
        const outgoing = claim.subject === id;
        const other = outgoing ? claim.object.entity : claim.subject;
        const label = edgeLabel(claim);
        const time = [model.entities.get(claim.time?.era)?.label, claim.time?.note].filter(Boolean).join(' · ');
        const bounds = [['From', claim.time?.startEvent], ['Until', claim.time?.endEvent]].filter(([, event]) => event);
        return `<div>${buttonEntity(other)}<small>${claim.qualifiers?.symmetric ? '↔' : outgoing ? '→' : '←'} ${escape(label)} · ${escape(AUTHORITY[claim.disposition])}${time ? ` · ${escape(time)}` : ''}</small>
            ${bounds.map(([when, event]) => `<div><small>${when}</small> ${buttonEntity(event)}</div>`).join('')}
            ${claim.qualifiers?.note ? `<small>${escape(claim.qualifiers.note)}</small>` : ''}${claimEvidence(claim)}</div>`;
    }).join('')}</div>` : '<p class="missing">No indexed connections.</p>'}</section>`;
}

function drawInspector() {
    const entity = model.entities.get(selected);
    const claims = entityClaims(model, entity.id, filters.knowledge);
    if (!findEntities(model, '', filters.knowledge).some(item => item.id === entity.id)) {
        el('inspection').innerHTML = '<p class="empty-state">This selection is outside the information visibility filter.</p>';
        return;
    }
    const subjects = claims.filter(claim => claim.subject === entity.id && !claim.object.entity);
    const facts = name => subjects.filter(claim => claim.predicate === name);
    const links = claims.filter(claim => claim.object.entity);
    const connected = claim => model.entities.get(claim.subject === entity.id ? claim.object.entity : claim.subject);
    const issues = model.issuesByEntity.get(entity.id) ?? [];
    const aliases = entity.aliases ?? [];
    const sources = [...claims, ...issues, ...aliases].flatMap(item => item.evidence.map(ref => ref.source));
    const hasFocus = focus.ids.includes(entity.id);
    const profile = groupOf(entity);
    const authority = facts('overview')[0]?.disposition ?? subjects[0]?.disposition;
    let content;
    if (inspectorTab === 'sources') {
        content = `<section class="profile-section"><h3>Indexed evidence</h3>${sourceLinks(sources) || '<p class="missing">No visible evidence references.</p>'}</section>`;
    } else if (inspectorTab === 'gaps') {
        content = `<section class="profile-section"><h3>Questions and conflicts</h3>${issues.length ? issues.map(issue =>
            `<article class="gap-record"><span class="tag gap-${escape(issue.kind)}">${escape(GAP_LABEL[issue.kind])}</span>
            <p>${escape(issue.question)}</p><small>${escape(issue.ownerScope ?? '')}</small>
            ${sourceLinks(issue.evidence.map(item => item.source))}</article>`).join('') : '<p class="missing">No questions recorded for this profile.</p>'}</section>`;
        content += recordSection('Provisional profile claims', subjects.filter(claim => ['provisional', 'author_direction_in_review'].includes(claim.disposition)), 'No provisional profile assertions in this view.');
    } else {
        const summary = facts('overview');
        content = `<section class="profile-section"><h3>Overview</h3>${summary.length ? summary.map(claimItem).join('') : '<p class="missing">No overview at this information visibility.</p>'}</section>`;
        if (profile === 'Character') {
            content += recordSection('Cultivation & attainment', facts('cultivation'));
            content += recordSection('Abilities & characteristics', facts('ability'));
            content += recordSection('Current status or fate', facts('fate'));
        }
        if (profile === 'Event') {
            const places = summary.flatMap(claim => (claim.places ?? []).map(place => place.entity));
            const ordering = summary.flatMap(claim => (claim.time?.relative ?? []).map(item =>
                `<div><small>${escape(item.relation)} · ${escape(item.certainty)}</small> ${buttonEntity(item.target)}</div>`));
            content += `<section class="profile-section"><h3>Place & order</h3>${entityLinks(places) || '<p class="missing">Location unassigned.</p>'}${ordering.join('')}</section>`;
            content += recordSection('Consequences', facts('consequence'));
        }
        const historical = links.filter(claim => groupOf(connected(claim)) === 'Event');
        const affiliations = links.filter(claim => groupOf(connected(claim)) === 'Faction' && ['leads','represents','defends','acts_for','affiliated_with'].includes(claim.predicate));
        const remaining = links.filter(claim => !historical.includes(claim) && !affiliations.includes(claim));
        if (profile === 'Character') content += linkedSection('Faction affiliations', affiliations, entity.id);
        if (profile === 'Event') content += linkedSection('Participants & factions', links, entity.id);
        else content += linkedSection('Historical involvement', historical, entity.id)
            + linkedSection('Relationships', profile === 'Character' ? remaining : [...affiliations, ...remaining], entity.id);
        if (facts('account').length) content += recordSection('Other accounts', facts('account'));
        if (facts('open_question').length) content += recordSection('Restricted open questions', facts('open_question'));
        const regions = subjects.flatMap(claim => (claim.places ?? []).filter(place => place.precision === 'region').map(place => place.entity))
            .filter(id => id !== entity.id);
        if (regions.length && profile !== 'Event') content += `<section class="profile-section"><h3>Regions in indexed evidence</h3>${entityLinks(regions)}</section>`;
        if (issues.length) content += `<button type="button" class="text-button inspect-questions" data-inspector-tab="gaps">Review ${issues.length} open ${issues.length === 1 ? 'question' : 'questions'} →</button>`;
    }
    el('inspection').innerHTML = `
        <div class="profile-header">
            <span class="tag entity-type ${profile.toLowerCase()}">${escape(profile)}</span>
            ${authority ? `<span class="tag authority">${escape(AUTHORITY[authority])}</span>` : ''}
            <h2>${escape(entity.label)}</h2>
            ${aliases.length ? `<p class="aliases">${aliases.map(alias => escape(alias.text)).join(' · ')}</p>` : ''}
            <button type="button" class="focus-button ${hasFocus ? 'in-focus' : ''}" data-action="toggle-selected-focus" aria-pressed="${hasFocus}">${hasFocus ? '✓ In focus' : '+ Add to focus'}</button>
            <button type="button" class="focus-button" data-action="show-connections">Show connections</button>
        </div>
        <div class="profile-tabs" role="group" aria-label="Inspector sections">
            ${[['profile','Profile'],['sources','Sources'],['gaps',`Gaps${issues.length ? ' ' + issues.length : ''}`]].map(([id,label]) =>
                `<button type="button" data-inspector-tab="${id}" aria-pressed="${inspectorTab === id}">${label}</button>`).join('')}
        </div>
        <div class="profile-body">${content}</div>`;
}

function drawTimeline() {
    const { phases, undated } = timeline(model, filters, collection);
    const renderCard = claim => {
        const participants = entityClaims(model, claim.subject, filters.knowledge).filter(item =>
            item.object.entity === claim.subject && (filters.authority === 'all' || item.disposition === filters.authority));
        const locations = (claim.places ?? []).filter(place => place.precision === 'site');
        const time = claim.time;
        const relative = (time?.relative ?? []).map(item =>
            `<span>${escape(item.relation)} ${buttonEntity(item.target)}</span>`).join(' ');
        const consequence = entityClaims(model, claim.subject, filters.knowledge)
            .find(item => item.subject === claim.subject && item.predicate === 'consequence' &&
                (filters.authority === 'all' || item.disposition === filters.authority));
        return `<article class="time-card ${selected === claim.subject ? 'current' : ''}">
            <div class="time-meta"><span>${escape(model.entities.get(time?.era)?.label ?? 'Era unassigned')}</span>
                ${time?.duration ? `<span>~${escape(time.duration.value)} ${escape(time.duration.unit)}s</span>` : ''}
                <span class="tag">${escape(AUTHORITY[claim.disposition])}</span></div>
            <h3>${buttonEntity(claim.subject)}</h3><p>${escape(claim.object.value)}</p>
            ${relative ? `<div class="timeline-relatives">${relative}</div>` : ''}
            ${participants.length ? `<div class="timeline-links">${participants.map(item =>
                `<span>${buttonEntity(item.subject)} <small>${escape(edgeLabel(item))}</small></span>`).join('')}</div>` : ''}
            ${locations.length ? `<div class="timeline-links">${entityLinks(locations.map(place => place.entity))}</div>` : '<small class="missing">No specific site recorded.</small>'}
            ${consequence ? `<p class="consequence">${escape(consequence.object.value)}</p>` : ''}
        </article>`;
    };
    const count = phases.flat().length + undated.length;
    el('projection-count').textContent = `${count} events · Relative chronology`;
    el('timeline-view').innerHTML = count ? `<div class="timeline-intro"><span class="micro">Relative chronology</span>
        <p>Parallel entries share a row when the sources leave their order open.</p></div>
        ${phases.map(group => `<div class="time-row">${group.map(renderCard).join('')}</div>`).join('')}
        ${undated.length ? `<h2 class="floating-heading">Unplaced events</h2><div class="time-row floating">${undated.map(renderCard).join('')}</div>` : ''}` :
        '<p class="empty-state">No events match the selected region, era and authority.</p>';
}

function refresh(relayout = false, reveal = null) {
    fullProjection = project(model, filters, collection);
    if (localGraph) fullProjection = neighborhood(fullProjection,
        localGraph === 'focus' ? focus.ids : [localGraph], localGraph !== 'focus' || focus.neighbors);
    fullProjection = orderForPages(fullProjection);
    const previousPage = pageIndex;
    const target = reveal && fullProjection.nodes.findIndex(node => node.id === reveal);
    if (reveal && target >= 0) pageIndex = Math.floor(target / GRAPH_PAGE_SIZE);
    pageIndex = Math.min(pageIndex, Math.max(0, Math.ceil(fullProjection.nodes.length / GRAPH_PAGE_SIZE) - 1));
    const next = graphPage(fullProjection, pageIndex);
    const nodesChanged = next.nodes.length !== projection?.nodes.length ||
        next.nodes.some((node, index) => node.id !== projection.nodes[index].id);
    projection = next;
    drawChrome();
    drawFilters();
    drawSearch();
    drawInspector();
    if (view === 'timeline') drawTimeline();
    graph.update(projection, { selected, focus, gaps: gapPalette(), labels: true }, relayout || nodesChanged || pageIndex !== previousPage);
}

function openInspector() {
    el('atlas').classList.remove('hide-inspector');
    el('open-inspector').hidden = true;
}

function selectEntity(id, bringIntoView = false) {
    id = resolveEntityId(model, id);
    if (!model.entities.has(id)) return;
    selected = id;
    inspectorTab = 'profile';
    if (!entityClaims(model, id, filters.knowledge).length && filters.knowledge === 'public' &&
        entityClaims(model, id, 'all').length) {
        // A deliberately selected private profile still opens without switching the visibility filter.
        announce('This profile has evidence in the all-knowledge view.');
    }
    openInspector();
    refresh(false, id);
    graph.centerOn(id);
    if (bringIntoView && matchMedia('(max-width: 760px)').matches) {
        el('inspector').scrollIntoView({ block: 'start', behavior: 'instant' });
    }
}

function persistFocus() {
    try {
        saveFocus(localStorage, focus);
    } catch {
        announce('Local storage is unavailable. Export the session to keep a copy.');
    }
}

function toggleFocus(id) {
    const inFocus = focus.ids.includes(id);
    if (!inFocus && !model.entities.has(id)) return;
    focus.ids = inFocus ? focus.ids.filter(item => item !== id) : [...focus.ids, id];
    persistFocus();
    refresh();
    if (el('session-dialog').open) drawSession();
    announce(inFocus ? 'Removed from focus' : 'Added to focus');
}

function drawSession() {
    const restrictedIds = new Set(findEntities(model, '', filters.knowledge).map(entity => entity.id));
    el('session-body').innerHTML = `
        <label>Focus name<input id="focus-name" value="${escape(focus.name)}" placeholder="e.g. Phoenix succession" maxlength="100"></label>
        <div class="session-members">${focus.ids.map(id => `<span class="focus-chip">${escape(
            !model.entities.has(id) ? `Unavailable profile · ${id}`
                : restrictedIds.has(id) ? model.entities.get(id).label : 'Restricted entity')}
            <button type="button" data-remove-focus="${escape(id)}" aria-label="Remove from focus">×</button></span>`).join('')
            || '<p class="missing">Shift-select graph nodes or use Add to focus in the inspector.</p>'}</div>
        <label class="check-label"><input id="focus-neighbors" type="checkbox" ${focus.neighbors ? 'checked' : ''}> Include direct neighbours</label>
        <label>Session objectives<textarea id="focus-objectives" rows="3" placeholder="One objective per line">${escape(focus.objectives)}</textarea></label>
        <section class="session-notes">
            <div class="section-title"><h3>Local notes</h3><button type="button" class="text-button" data-action="export-session">Export notes ↓</button></div>
            <form id="note-form"><label>Note type<select id="note-type">${NOTE_LABELS.map(type => `<option>${type}</option>`).join('')}</select></label>
                <label>Note<textarea id="note-text" required rows="2" maxlength="4000"></textarea></label>
                <button type="submit" class="quiet">Add note</button></form>
            <div class="note-list">${focus.notes.map((note,index) => `<article><div class="section-title">
                <span class="tag">${escape(note.type)}</span><button type="button" class="icon-button" data-delete-note="${index}" aria-label="Delete note">×</button></div>
                <p>${escape(note.text)}</p></article>`).join('') || '<p class="missing">Notes are saved on this device.</p>'}</div>
        </section>
        <div class="dialog-actions"><button type="button" class="text-button" data-action="clear-focus" ${focus.ids.length ? '' : 'disabled'}>Clear selection</button>
            <button type="button" class="quiet" data-action="show-focus-graph" ${focus.ids.length ? '' : 'disabled'}>Map focus</button>
            <button type="button" class="primary" data-action="close-dialog">Done</button></div>`;
}

function drawPrompt() {
    const scope = el('prompt-scope').value;
    el('prompt-output').value = discussionBrief(model, focus, scope === 'focus' ? focus.ids : [selected],
        el('prompt-mode').value, filters, { includeNotes: el('include-notes').checked });
}

function download(name, type, contents) {
    const url = URL.createObjectURL(new Blob([contents], { type }));
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportGraph(scope) {
    const entries = Object.entries(filterLists()).map(([key,[, choices]]) =>
        choices.find(([value]) => value === filters[key])?.[1]).filter(Boolean);
    const pageCount = Math.ceil(fullProjection.nodes.length / GRAPH_PAGE_SIZE);
    const scopeLabel = [el('collection-name').textContent, pageCount > 1 ? `Page ${pageIndex + 1} of ${pageCount}` : null].filter(Boolean);
    const output = graph.export(scope, [[...scopeLabel, ...entries.slice(0,3)].join(' · '), entries.slice(3).join(' · ')]);
    if (!output) return announce('No in-view entities to export for that scope.');
    download(`lore-atlas-${scope}.svg`, 'image/svg+xml', output);
    el('export-dialog').close();
    announce('SVG downloaded');
}

function drawSync() {
    if (!syncReport) return;
    const { counts, checkedAt, currentRevision, indexDigest, findings, sources } = syncReport;
    const needsReview = counts.review + counts.structural;
    el('sync-indicator').dataset.state = needsReview ? 'review' : counts.unavailable ? 'pending' : 'checked';
    el('sync-summary').innerHTML = `
        <p><strong>${needsReview ? `${needsReview} ${needsReview === 1 ? 'finding' : 'findings'} to review`
            : counts.unavailable ? 'Local check complete · some evidence unavailable' : 'No active review findings'}</strong></p>
        <p class="muted">Checked ${escape(new Date(checkedAt).toLocaleString())} · Checkout ${escape(currentRevision?.slice(0, 12) ?? 'unavailable')} · Index ${escape(indexDigest.slice(0, 12))}</p>
        <p class="muted">Coverage is partial by design. Unavailable evidence ${counts.unavailable} · Coverage candidates ${counts.coverage} · Deferred ${counts.deferred}</p>`;
    const discoverable = new Set(findEntities(model, '', filters.knowledge).map(entity => entity.id));
    const visibleClaims = new Set(model.claims.filter(claim => visibleTo(claim, filters.knowledge)).map(claim => claim.id));
    const order = { structural: 0, review: 1, unavailable: 2, info: 3, coverage: 4 };
    const cards = [...findings].sort((first, second) => order[first.level] - order[second.level]).map(finding => {
        const navigable = finding.entities.filter(id => discoverable.has(id));
        const claimIds = finding.claims.filter(id => visibleClaims.has(id));
        return `<section class="sync-finding"><span class="tag">${escape(finding.deferral ? 'Deferred' : finding.level)}</span>
            <p>${escape(finding.detail)}</p>
            ${finding.path ? `<small>${escape(finding.path)}</small>` : ''}
            ${claimIds.length ? `<p class="sync-claims">Claims ${claimIds.map(escape).join(', ')}</p>` : ''}
            ${finding.deferral ? `<p>${escape(finding.deferral.scope)} · ${escape(finding.deferral.reason)}</p>` : ''}
            <div class="timeline-links">${navigable.slice(0, 12).map(id =>
                `<button class="entity-link" type="button" data-sync-entity="${escape(id)}">${escape(model.entities.get(id).label)} ›</button>`).join('')}</div>
        </section>`;
    }).join('');
    el('sync-report').innerHTML = `${cards}<details class="sync-sources">
        <summary>Evidence revisions (${sources.length})</summary>
        ${sources.map(source => `<p><strong>${escape(source.scope)}</strong> · ${escape(source.status)}
            <small>${escape(source.currentPath ?? source.path)}${source.currentLines ? `:${source.currentLines.start}–${source.currentLines.end}` : ''}</small>
            <small>Indexed ${escape(source.indexedRevision.slice(0, 12))} → current ${escape(source.currentRevision?.slice(0, 12) ?? 'unavailable')}
            ${source.pr ? ` · PR #${source.pr} ${escape(source.draftState)}${source.draftCheckedAt ? ` · observed ${escape(new Date(source.draftCheckedAt).toLocaleString())}` : ''}` : ''}</small></p>`).join('')}
        </details>`;
}

async function updateSync() {
    if (syncPending) return;
    syncPending = true;
    el('sync-summary').textContent = 'Checking local evidence…';
    try {
        const response = await fetch('/api/sync');
        if (!response.ok) throw new Error('Sync check unavailable.');
        syncReport = await response.json();
        drawSync();
    } catch {
        el('sync-indicator').dataset.state = 'pending';
        el('sync-summary').textContent = 'Check unavailable. Run node .github/lore-atlas/sync.mjs for details.';
        el('sync-report').replaceChildren();
        syncReport = undefined;
    } finally {
        syncPending = false;
    }
}

function preset(name) {
    collection = name;
    localGraph = null;
    pageIndex = 0;
    view = 'graph';
    filters = collectionFilters(name);
    gaps = name === 'War Legends';
    selected = preferredProfile(gaps ? 'person.soul-king' : 'person.flame-emperor');
    inspectorTab = 'profile';
    refresh(true);
    if (gaps) announce('War Legends · includes working-source evidence');
}

function collectionFilters(name) {
    return name === 'Capital Turn' ? { ...DEFAULT_FILTERS } : { ...DEFAULT_FILTERS, region: 'all', authority: 'all' };
}

function showLocalGraph(id) {
    localGraph = id;
    pageIndex = 0;
    collection = 'World Index';
    filters = { ...collectionFilters(collection), knowledge: filters.knowledge };
    view = 'graph';
    refresh(true, id === 'focus' ? null : id);
    if (matchMedia('(max-width: 760px)').matches) el('workspace').scrollIntoView({ block: 'start', behavior: 'instant' });
}

function preferredProfile(id) {
    const preferred = resolveEntityId(model, id);
    return model.entities.has(preferred) ? preferred
        : findEntities(model, '', filters.knowledge)[0]?.id ?? model.entities.keys().next().value;
}

const actions = {
    'toggle-explorer'() {
        const hidden = el('atlas').classList.toggle('hide-explorer');
        el('open-explorer').hidden = !hidden;
    },
    'toggle-inspector'() {
        const hidden = el('atlas').classList.toggle('hide-inspector');
        el('open-inspector').hidden = !hidden;
    },
    'reset-filters'() {
        filters = collectionFilters(collection);
        localGraph = null;
        pageIndex = 0;
        refresh(true);
    },
    'show-connections'() { showLocalGraph(selected); },
    'show-focus-graph'() { el('session-dialog').close(); showLocalGraph('focus'); },
    'previous-page'() { pageIndex = Math.max(0, pageIndex - 1); refresh(true); },
    'next-page'() { pageIndex++; refresh(true); },
    'toggle-gaps'() { gaps = !gaps; refresh(); },
    'capital-preset'() { preset('Capital Turn'); },
    'legends-preset'() { preset('War Legends'); },
    'toggle-selected-focus'() { toggleFocus(selected); },
    'focus-session'() { drawSession(); el('session-dialog').showModal(); },
    'open-sync'() {
        if (syncReport) drawSync();
        else void updateSync();
        el('sync-dialog').showModal();
    },
    'check-sync'() { void updateSync(); },
    'clear-focus'() { focus.ids = []; persistFocus(); drawSession(); refresh(); },
    'prompt-dialog'() {
        el('prompt-scope').value = focus.ids.length ? 'focus' : 'entity';
        drawPrompt();
        el('prompt-dialog').showModal();
    },
    async 'copy-prompt'() {
        try {
            await navigator.clipboard.writeText(el('prompt-output').value);
            announce('Brief copied');
        } catch {
            el('prompt-output').focus();
            el('prompt-output').select();
            announce(document.execCommand('copy') ? 'Brief copied' : 'Brief selected. Use your copy shortcut.');
        }
    },
    'export-session'() {
        download('lore-atlas-session.json', 'application/json', JSON.stringify({ ...focus, format: 'lore-atlas-session-v1' }, null, 2));
        announce('Session notes downloaded');
    },
    'export-dialog'() { el('export-dialog').showModal(); },
    'export-focus'() { exportGraph('focus'); },
    'export-visible'() { exportGraph('visible'); },
    'close-dialog'(button) { button.closest('dialog').close(); },
    'zoom-in'() { graph.zoom(1.25); },
    'zoom-out'() { graph.zoom(.8); },
    fit() { graph.fit(); },
    'reset-layout'() { graph.reset(); }
};

function bind() {
    document.addEventListener('click', event => {
        const button = event.target.closest('button');
        if (!button) return;
        if (button.dataset.action) actions[button.dataset.action]?.(button);
        if (button.dataset.syncEntity) {
            el('sync-dialog').close();
            selectEntity(button.dataset.syncEntity, true);
        }
        if (button.dataset.view) { view = button.dataset.view; refresh(); }
        if (button.dataset.entityLink) {
            if (button.hasAttribute('data-search-result')) el('search').value = '';
            selectEntity(button.dataset.entityLink, true);
        }
        if (button.dataset.inspectorTab) {
            inspectorTab = button.dataset.inspectorTab;
            drawInspector();
            el('inspection').querySelector(`[data-inspector-tab="${inspectorTab}"]`)?.focus();
        }
        if (button.dataset.removeFocus) toggleFocus(button.dataset.removeFocus);
        if (button.dataset.deleteNote !== undefined) {
            focus.notes.splice(Number(button.dataset.deleteNote), 1);
            persistFocus();
            drawSession();
        }
    });
    document.addEventListener('change', event => {
        const element = event.target;
        if (element.dataset.filter) {
            filters[element.dataset.filter] = element.value;
            if (element.dataset.filter === 'region' && collection === 'Capital Turn' && element.value !== DEFAULT_FILTERS.region) {
                collection = 'World Index';
                localGraph = null;
            }
            pageIndex = 0;
            refresh(true);
            el(element.id)?.focus();
        }
        if (element.id === 'collection-picker') preset(element.value);
        if (element.id === 'focus-neighbors') {
            focus.neighbors = element.checked;
            persistFocus();
            refresh();
        }
        if (element.closest('#prompt-form')) drawPrompt();
    });
    document.addEventListener('input', ({target}) => {
        if (target.id === 'search') drawSearch();
        if (target.id === 'focus-name' || target.id === 'focus-objectives') {
            focus[target.id === 'focus-name' ? 'name' : 'objectives'] = target.value;
            persistFocus();
        }
    });
    document.addEventListener('submit', event => {
        event.preventDefault();
        if (event.target.id !== 'note-form') return;
        const text = el('note-text').value.trim();
        if (!text) return;
        focus.notes.push({ type: el('note-type').value, text });
        persistFocus();
        drawSession();
        el('note-text').focus();
    });
    document.addEventListener('keydown', event => {
        if (event.key === '/' && !event.target.closest('input, textarea, select') && !document.querySelector('dialog[open]')) {
            event.preventDefault();
            el('atlas').classList.remove('hide-explorer');
            el('open-explorer').hidden = true;
            el('search').focus();
        }
        if (event.target.id === 'search' && event.key === 'Enter') {
            el('search-results').querySelector('button')?.click();
        }
        if (event.target.id === 'search' && event.key === 'Escape') {
            el('search').value = '';
            drawSearch();
        }
    });
}

try {
    const response = await fetch('/api/atlas');
    if (!response.ok) throw new Error(`Atlas data returned HTTP ${response.status}.`);
    model = makeModel(await response.json());
    selected = preferredProfile(selected);
    focus = loadFocus(model, localStorage);
    el('collection-picker').innerHTML = COLLECTIONS.map(name => `<option>${name}</option>`).join('');
    el('relationship-legend').innerHTML = Object.entries(RELATIONSHIP_GROUPS)
        .map(([key,label]) => `<span class="legend-${key}"><i></i>${label}</span>`).join('');
    graph = createGraph(el('graph'), {
        select: id => selectEntity(id, true), toggleFocus,
        zoom: value => { el('zoom-value').textContent = `${Math.round(value * 100)}%`; }
    });
    if (matchMedia('(max-width: 900px)').matches) actions['toggle-explorer']();
    if (matchMedia('(max-width: 760px)').matches) el('graph-legend').open = false;
    bind();
    refresh(true);
    void updateSync();
} catch (error) {
    console.error(error);
    el('projection-count').textContent = 'Atlas unavailable. Launch it with the local Atlas server.';
    el('atlas').classList.add('load-error');
}
