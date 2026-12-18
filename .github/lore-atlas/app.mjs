import {
    AUTHORITY, COLLECTIONS, DEFAULT_FILTERS, GAP_LABEL, GRAPH_PAGE_SIZE, PRACTITIONER_RELATIONSHIPS, RELATIONSHIP_GROUPS, discussionBrief, edgeLabel, emptyFocus,
    entityClaims, findEntities, graphPage, groupOf, isTechnique, loadFocus, makeModel, neighborhood, orderForPages, project,
    resolveEntityId, saveFocus, indexIssueVisible, TECHNIQUE_COLLECTION, TECHNIQUE_FIELDS, TECHNIQUE_RELATIONSHIPS, visibleTo
} from './model.mjs';
import { renderCatalogue, renderTechniqueRows, techniqueCatalogue } from './catalogue.mjs';
import { cultivationView } from './cultivation.mjs';
import { createCultivation } from './cultivation-view.mjs';
import { createPlanning } from './planning.mjs';
import { workshop, overlay } from './workshop.mjs';
import { workingView, workingBrief } from './working.mjs';
import { createTechniqueWorkshop } from './technique-workshop.mjs';
import { createDevelopment } from './development.mjs';
import { createGraph } from './graph.mjs';
import { describeTime } from './chronology.mjs';
import { describeRelation, eventEvidence, GLOBAL_HISTORY, historyView, NO_REGION } from './history.mjs';
import { historySvg, renderHistory } from './history-view.mjs';

const el = id => document.getElementById(id);
const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);

const LABEL_GROUPS = ['Faction', 'Character', 'Event', 'Place', 'Region', 'Office', 'Era', 'Concept', 'Technique'];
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
const HISTORY_FILTERS = { ...DEFAULT_FILTERS, region: 'all', authority: 'all' };
let graphFilters = filters;
let historyFilters = { ...HISTORY_FILTERS };
let historyScope = GLOBAL_HISTORY;
let historyRegional = false;
let historyProjection;
let inspectorTab = 'profile';
let gaps = false;
let collection = 'Capital Turn';
let graph, planning, development, techniqueWorkshop, cultivation, layer;
let showTechniquePanel = true;
let showLocal = false, connecting = null;
const inboxFilters = { ...HISTORY_FILTERS };
const techniqueFilters = { ...HISTORY_FILTERS };
const workshopFilters = { ...HISTORY_FILTERS };
const cultivationFilters = { ...HISTORY_FILTERS };
let techniqueQuery = {};
let canvasSelection, previousSelection, cultivationSelection, selectionBeforeCultivation;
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

function profileIssueVisible(issue) {
    const previousIssue = !issue.id.startsWith('issue.cult-');
    return indexIssueVisible(model, issue, view === 'graph' && previousIssue ? { ...filters, authority: 'all' } : filters);
}

function issueCategories(id) {
    const types = new Set((model.issuesByEntity.get(id) ?? []).filter(profileIssueVisible).map(issue => issue.kind));
    const claims = entityClaims(model, id, filters.knowledge);
    if (claims.some(claim => claim.predicate === 'legacy_gap')) types.add('development_gap');
    if (claims.some(claim =>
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
    const choices = {
        type: ['Entity type', [['all','All entities'], ...LABEL_GROUPS.map(label => [label, label === 'Office' ? 'Offices' : label + 's'])]],
        region: ['Region', [['all','All regions'], ...list('region')]],
        era: ['Era', [['all','All eras'], ...list('era')]],
        relationship: ['Relationship', [['all','All relationships'], ...Object.entries(RELATIONSHIP_GROUPS)]],
        authority: ['Lore authority', [['all','All authority levels'], ...Object.entries(AUTHORITY)
            .filter(([id]) => model.claims.some(claim => claim.disposition === id))]],
        knowledge: ['Information visibility', [['public','Public & unspecified'],['all','All recorded knowledge']]]
    };
    if (['inbox','techniques','workshop','cultivation'].includes(view)) return { authority:choices.authority, knowledge:choices.knowledge };
    if (view === 'graph') return choices;
    choices.region[1].push([NO_REGION, 'Region unassigned']);
    const { region, authority, knowledge } = choices;
    return { region, authority, knowledge };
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
        : localGraph ? `Connections · ${layer.links.get(localGraph)?.label ?? layer.label(localGraph)}` : collection;
    el('collection-picker').value = collection;
    el('graph-collections').hidden = view !== 'graph';
}

function drawSearch() {
    const area = el('search-results');
    const query = el('search').value.trim();
    area.hidden = !query;
    if (!query) return;
    const local = [...layer.profiles.values()].filter(e => e.local && e.label.toLowerCase().includes(query.toLowerCase()) &&
        (view !== 'cultivation' || !cultivation.owns(e.id) || cultivation.canShow(e.id)));
    const indexed = findEntities(model, query, filters.knowledge).filter(entity =>
        view !== 'cultivation' || !cultivation.owns(entity.id) || cultivation.canShow(entity.id));
    const matches = [...local, ...indexed].slice(0, 12);
    area.innerHTML = matches.length ? matches.map(entity => `<button type="button" data-entity-link="${escape(entity.id)}" data-search-result>
        <strong>${escape(entity.label)}</strong><small>${entity.local ? 'Local · ' : ''}${escape(groupOf(entity))}</small></button>`).join('') :
        '<p class="muted">No matching entities.</p>';
}

function drawChrome() {
    const count = el('focus-count');
    count.textContent = focus.ids.length;
    count.hidden = !focus.ids.length;
    el('gap-overlay').hidden = ['workshop','cultivation'].includes(view);
    el('map-scope').hidden = ['workshop','cultivation'].includes(view);
    el('map-scope').textContent = filters.region === 'all' ? 'All regions' : model.entities.get(filters.region)?.label ?? 'Region unassigned';
    const inbox = view === 'inbox';
    el('inbox').hidden = !inbox;
    el('catalogue').hidden = view !== 'techniques';
    el('workspace').dataset.view = view;
    el('cultivation-view').hidden = view !== 'cultivation';
    if (view !== 'cultivation') el('cultivation-panel').hidden = true;
    el('technique-workshop').hidden = view !== 'workshop';
    el('open-workshop').hidden = view !== 'techniques';
    el('new-entity').hidden = ['workshop','cultivation'].includes(view);
    el('new-connection').hidden = ['workshop','cultivation'].includes(view);
    el('explorer-filters').hidden = view === 'techniques';
    el('new-entity').textContent = view === 'techniques' ? '+ Technique' : '+ Entity';
    el('new-entity').dataset.newKind = view === 'techniques' ? 'technique' : '';
    el('export-button').hidden = inbox || ['techniques','cultivation'].includes(view);
    el('inbox-files').hidden = !inbox && !['workshop','cultivation'].includes(view);
    el('layer-switch').hidden = inbox || view === 'timeline' || view === 'workshop';
    el('layer-switch').textContent = connecting ? 'Cancel connection' : showLocal ? 'Hide local work' : 'Show local work';
    el('layer-switch').setAttribute('aria-pressed',String(showLocal));
    el('local-key').hidden = !showLocal;
    el('view-title').textContent = {
        inbox: 'Development inbox', graph: 'Relationship map', canvas: 'Chronology canvas',
        timeline: 'Historical timeline', techniques: 'Techniques & inheritances', workshop: 'Technique Workshop', cultivation: 'Cultivation Atlas'
    }[view];
    el('canvas-status-label').textContent = filters.authority === 'all' ? 'All indexed evidence' : AUTHORITY[filters.authority] + ' evidence';
    if (connecting) el('canvas-status-label').textContent = 'Choose a second node · From ' + layer.label(connecting);
    el('graph-view').hidden = view !== 'graph';
    el('planning').hidden = view !== 'canvas';
    el('plan-panel').hidden = view !== 'canvas';
    el('technique-panel').hidden = view !== 'workshop' || !showTechniquePanel;
    if (view !== 'canvas') el('inspection').hidden = view === 'workshop' && showTechniquePanel;
    el('timeline-view').hidden = view !== 'timeline';
    el('workspace-footer').hidden = view !== 'graph';
    el('empty-graph').hidden = !projection || projection.nodes.length > 0;
    for (const button of document.querySelectorAll('[data-view]')) button.setAttribute('aria-pressed', String(button.dataset.view === view));
    if (view === 'graph') {
        const pageCount = Math.ceil(fullProjection.nodes.length / GRAPH_PAGE_SIZE);
        el('projection-count').textContent = `${fullProjection.nodes.length} entities · ${fullProjection.edges.length} ${fullProjection.edges.length === 1 ? 'relationship' : 'relationships'}${pageCount > 1 ? ` · ${projection.nodes.length} on this page` : ''}`;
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

function linkedSection(title, claims, id, showBoth = false) {
    return `<section class="profile-section"><h3>${title}</h3>${claims.length ? `<div class="linked-list">${claims.map(claim => {
        const outgoing = claim.subject === id;
        const other = outgoing ? claim.object.entity : claim.subject;
        const label = edgeLabel(claim);
        const time = [model.entities.get(claim.time?.era)?.label, claim.time?.note].filter(Boolean).join(' · ');
        const bounds = [['From', claim.time?.startEvent], ['Until', claim.time?.endEvent]].filter(([, event]) => event);
        const markers = [AUTHORITY[claim.disposition], claim.truth !== 'asserted' && claim.truth,
            claim.visibility.level !== 'public' && claim.visibility.level, time].filter(Boolean).join(' · ');
        return `<div>${buttonEntity(other)}${showBoth ? buttonEntity(claim.object.entity) : ''}<small>${claim.qualifiers?.symmetric ? '↔' : outgoing || showBoth ? '→' : '←'} ${escape(label)} · ${escape(markers)}</small>
            ${bounds.map(([when, event]) => `<div><small>${when}</small> ${buttonEntity(event)}</div>`).join('')}
            ${claim.qualifiers?.note ? `<small>${escape(claim.qualifiers.note)}</small>` : ''}${claimEvidence(claim)}
            ${layer.links.has(claim.id) ? `<button class="text-button" data-inspect="${escape(claim.id)}">Inspect relationship & ideas ›</button>` : ''}</div>`;
    }).join('')}</div>` : '<p class="missing">No indexed connections.</p>'}</section>`;
}

function drawInspector() {
    const entity = model.entities.get(selected);
    if (!entity) {
        el('inspection').innerHTML = development.inspector(selected);
        return;
    }
    const profile = groupOf(entity);
    const technique = isTechnique(entity);
    const historicalProfile = profile === 'Event' || profile === 'Era';
    const claims = entityClaims(model, entity.id, filters.knowledge).filter(claim =>
        view === 'graph' || (view === 'timeline' && !historicalProfile) || filters.authority === 'all' ||
        claim.disposition === filters.authority);
    if (!findEntities(model, '', filters.knowledge).some(item => item.id === entity.id)) {
        el('inspection').innerHTML = '<p class="empty-state">This selection is outside the information visibility filter.</p>';
        return;
    }
    const subjects = claims.filter(claim => claim.subject === entity.id && !claim.object.entity);
    const facts = name => subjects.filter(claim => claim.predicate === name);
    const links = claims.filter(claim => claim.object.entity);
    const connected = claim => model.entities.get(claim.subject === entity.id ? claim.object.entity : claim.subject);
    const techniqueLinks = links.filter(claim => isTechnique(connected(claim)) || Object.hasOwn(TECHNIQUE_RELATIONSHIPS, claim.predicate));
    const ordinaryLinks = links.filter(claim => !techniqueLinks.includes(claim));
    const issues = (model.issuesByEntity.get(entity.id) ?? []).filter(profileIssueVisible);
    const aliases = entity.aliases ?? [];
    const history = profile === 'Event' ? eventEvidence(model, entity.id,
        view !== 'graph' ? filters : { ...filters, authority: 'all' }) : null;
    const sources = [...claims, ...issues, ...aliases, ...history?.sourceClaims ?? []].flatMap(item => item.evidence.map(ref => ref.source));
    const hasFocus = focus.ids.includes(entity.id);
    const cultivationLink = view !== 'cultivation' && cultivation.owns(entity.id) ?
        `<button class="quiet compact" type="button" data-open-cultivation="${escape(entity.id)}">Open in Cultivation</button>` : '';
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
        if (facts('legacy_gap').length) content += recordSection('Foundational legacy development', facts('legacy_gap'));
    } else {
        const summary = facts('overview');
        content = `<section class="profile-section"><h3>Overview</h3>${summary.length ? summary.map(claimItem).join('') : '<p class="missing">No overview at this information visibility.</p>'}</section>`;
        if (profile === 'Character') {
            content += recordSection('Cultivation & attainment', facts('cultivation'));
            content += recordSection('Abilities & characteristics', facts('ability'));
            content += recordSection('Current status or fate', facts('fate'));
        }
        if (technique) {
            for (const [key, title] of Object.entries(TECHNIQUE_FIELDS)) {
                if (facts(key).length) content += recordSection(title, facts(key));
            }
        }
        if (profile === 'Faction') {
            content += '<section class="profile-section"><h3>Cultivation legacies</h3>' +
                '<button class="text-button" data-action="browse-faction-techniques">Browse faction techniques ›</button>' +
                (techniqueLinks.length ? '<button class="text-button" data-action="map-faction-techniques">Map cultivation legacies ›</button>' : '') + '</section>';
            if (facts('legacy_gap').length) content += recordSection('Foundational legacy development', facts('legacy_gap'));
            if (facts('cultivation_philosophy').length) content += recordSection('Cultivation philosophy', facts('cultivation_philosophy'));
            for (const [key, title] of [['founded_on','Foundational legacy'], ['signature_art','Signature arts'], ['legacy_art','Supporting legacies']]) {
                const rows = techniqueLinks.filter(claim => claim.predicate === key);
                if (rows.length) content += linkedSection(title, rows, entity.id);
            }
            const otherArts = techniqueLinks.filter(claim => !['founded_on','signature_art','legacy_art'].includes(claim.predicate));
            if (otherArts.length) content += linkedSection('Custody, transmission & historical use', otherArts, entity.id);
            const practitioners = [...new Set(techniqueLinks.map(connected).filter(isTechnique).map(art => art.id))]
                .flatMap(id => entityClaims(model, id, filters.knowledge))
                .filter(claim => PRACTITIONER_RELATIONSHIPS.has(claim.predicate) &&
                    (filters.authority === 'all' || claim.disposition === filters.authority || view === 'graph'));
            if (practitioners.length) content += linkedSection('Documented practitioners & feats', practitioners, entity.id, true);
        } else if (technique || techniqueLinks.length) {
            content += linkedSection(technique ? 'Lineage, people & recorded uses' :
                profile === 'Character' ? 'Personal cultivation & techniques' : 'Techniques in this account',
            technique ? links : techniqueLinks, entity.id);
        }
        if (history) {
            const label = id => model.entities.get(id)?.label ?? id;
            const places = history.assertions.flatMap(claim => (claim.places ?? []).map(place => place.entity));
            const timed = history.assertions.filter(claim => claim.time).map(claim => {
                const timing = describeTime(claim.time, label).join(' · ');
                return `<div class="claim"><p>${escape(timing || 'Chronological placement open')}</p><small>${escape(AUTHORITY[claim.disposition])} · ${escape(claim.visibility.level)}</small>
                    ${claim.predicate === 'chronology' ? `<p>${escape(claim.object.value)}</p>` : ''}${claimEvidence(claim)}</div>`;
            }).join('');
            const related = history.links.map(edge => `<div class="claim"><p>${escape(describeRelation(edge, label))}</p>
                ${edge.note ? `<p>${escape(edge.note)}</p>` : ''}${buttonEntity(edge.subject === entity.id ? edge.target : edge.subject)}
                <small>${escape(edge.claim.visibility.level)}</small>${claimEvidence(edge.claim)}</div>`).join('');
            content += `<section class="profile-section"><h3>Geography</h3>${entityLinks(places) || '<p class="missing">Location unassigned.</p>'}</section>
                <section class="profile-section"><h3>Chronology & related events</h3>
                ${history.conflicts.length ? '<p class="history-warning">Timing claims conflict. Review the cited links.</p>' : ''}
                ${timed || '<p class="missing">Era and date unassigned.</p>'}${related || '<p class="missing">No relative event links in this view.</p>'}</section>`;
            content += recordSection('Causes', facts('cause')) + recordSection('Consequences', facts('consequence'));
        }
        const historical = ordinaryLinks.filter(claim => groupOf(connected(claim)) === 'Event');
        const affiliations = ordinaryLinks.filter(claim => groupOf(connected(claim)) === 'Faction' && ['leads','represents','defends','acts_for','affiliated_with'].includes(claim.predicate));
        const remaining = ordinaryLinks.filter(claim => !historical.includes(claim) && !affiliations.includes(claim));
        if (profile === 'Character') content += linkedSection('Faction affiliations', affiliations, entity.id);
        if (profile === 'Event') {
            const factions = history.factions;
            content += linkedSection('Participants & factions', history.participants.filter(claim => !factions.includes(claim)), entity.id);
            if (factions.length) content += linkedSection('Faction participation', factions, entity.id);
            const other = ordinaryLinks.filter(claim => !history.participants.includes(claim));
            if (other.length) content += linkedSection('Other historical relationships', other, entity.id);
        }
        else if (!technique) content += linkedSection('Historical involvement', historical, entity.id)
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
            <h2 tabindex="-1">${escape(entity.label)}</h2>
            ${aliases.length ? `<p class="aliases">${aliases.map(alias => escape(alias.text)).join(' · ')}</p>` : ''}
            <button type="button" class="focus-button ${hasFocus ? 'in-focus' : ''}" data-action="toggle-selected-focus" aria-pressed="${hasFocus}">${hasFocus ? '✓ In focus' : '+ Add to focus'}</button>
            <button type="button" class="focus-button" data-action="show-connections">${profile === 'Event' ? 'Show relationship graph' : 'Show connections'}</button>
            ${layer.profiles.has(selected) ? development.attach(selected) + development.start(selected) : ''}
            ${cultivationLink}
            ${technique ? techniqueWorkshop.buttonsFor(selected) : ''}
            ${['Character', 'Faction', 'Era', 'Event', 'Technique'].includes(profile) ? `<button type="button" class="focus-button" data-action="show-profile-history">${historicalProfile ? 'Open in timeline' : 'Historical involvement'}</button>` : ''}
        </div>
        <div class="profile-tabs" role="group" aria-label="Inspector sections">
            ${[['profile','Profile'],['sources','Sources'],['gaps',`Gaps${issues.length ? ' ' + issues.length : ''}`]].map(([id,label]) =>
                `<button type="button" data-inspector-tab="${id}" aria-pressed="${inspectorTab === id}">${label}</button>`).join('')}
        </div>
        <div class="profile-body">${development.related(selected)}${content}</div>`;
}

function drawTimeline() {
    const pane = el('timeline-view');
    const expanded = [...pane.querySelectorAll('[data-lane-details][open]')].map(details => details.dataset.laneDetails);
    historyProjection = historyView(model, filters, historyScope, historyRegional);
    el('projection-count').textContent = `${historyProjection.entries.length} indexed events · ${historyProjection.title}`;
    pane.innerHTML = renderHistory(historyProjection, { selected, focus, gaps, sourceLinks, buttonEntity });
    for (const lane of expanded) {
        const details = pane.querySelector(`[data-lane-details="${CSS.escape(lane)}"]`);
        if (details) details.open = true;
    }
}

function drawCatalogue(resultsOnly = false) {
    const pane = el('catalogue');
    const expanded = el('technique-facets')?.open;
    const catalogue = techniqueCatalogue(model, layer, filters, techniqueQuery, showLocal);
    el('projection-count').textContent = `${catalogue.rows.length} ${catalogue.rows.length === 1 ? 'profile' : 'profiles'}`;
    if (resultsOnly) {
        el('technique-results').innerHTML = renderTechniqueRows(catalogue.rows, selected, escape);
        el('clear-technique-filters').hidden = !Object.values(techniqueQuery).some(Boolean);
        return;
    }
    pane.innerHTML = renderCatalogue(catalogue, techniqueQuery, filters, filterLists(), selected, escape);
    el('technique-facets').open = expanded ?? false;
}

function refresh(relayout = false, reveal = null) {
    layer = workshop(model,planning.work,filters,syncReport);
    if (connecting && !layer.profiles.has(connecting)) connecting = null;
    const graphFocus = { ...focus, ids:[...layer.members(focus.ids)].filter(id => layer.profiles.has(id)) };
    if (view !== 'graph') {
        drawChrome();
        techniqueWorkshop.draw({ layer, focus, filters, view });
        development.draw({ layer, selected, focus, view });
        drawFilters();
        if (view === 'cultivation') {
            const hasPanel = cultivation.draw({ filters, selected, focus, layer, sync: syncReport, showLocal });
            el('inspection').hidden = hasPanel;
            drawSearch();
            if (!hasPanel) {
                if (!selected) el('inspection').innerHTML = '<p class="missing">Select a realm or breakthrough to inspect its evidence.</p>';
                else if (cultivation.owns(selected)) el('inspection').innerHTML = '<p class="missing">This selection is unavailable under the current filters.</p>';
                else drawInspector();
            }
            return;
        }
        drawSearch();
        if (view === 'canvas') {
            el('inspection').hidden = !planning.draw({ filters, selected, focus, gaps, sync: syncReport, showLocal });
        } else if (view === 'timeline') drawTimeline();
        else if (view === 'techniques') drawCatalogue();
        drawInspector();
        return;
    }
    const techniques = localGraph === 'focus' ? focus.neighbors || graphFocus.ids.some(id => isTechnique(layer.profiles.get(id)))
        : Boolean(localGraph && (isTechnique(layer.profiles.get(localGraph)) || layer.records.has(localGraph)));
    fullProjection = project(model, filters, collection, { techniques });
    if (showLocal) fullProjection = overlay(fullProjection, layer, filters,
        techniques || collection === TECHNIQUE_COLLECTION || filters.type === 'Technique');
    if (localGraph) {
        const ids = localGraph === 'focus' ? graphFocus.ids : [...layer.members([localGraph])];
        fullProjection = neighborhood(fullProjection,ids,localGraph === 'focus' ? focus.neighbors : !layer.links.has(localGraph));
    }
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
    techniqueWorkshop.draw({ layer, focus, filters, view });
    development.draw({ layer, selected, focus, view });
    drawFilters();
    drawSearch();
    drawInspector();
    graph.update(projection, { selected, focus:graphFocus, gaps: gapPalette(), labels: true }, relayout || nodesChanged || pageIndex !== previousPage);
}

function openInspector() {
    el('atlas').classList.remove('hide-inspector');
    el('open-inspector').hidden = true;
}

function selectEntity(id, bringIntoView = false, locateCultivation = bringIntoView) {
    id = resolveEntityId(model, id);
    if (!model.entities.has(id) && !layer.lookup(id) && !cultivation.owns(id)) return;
    if (view === 'workshop') showTechniquePanel = false;
    selected = id;
    inspectorTab = 'profile';
    if (!entityClaims(model, id, filters.knowledge).length && filters.knowledge === 'public' &&
        entityClaims(model, id, 'all').length) {
        // A deliberately selected private profile still opens without switching the visibility filter.
        announce('This profile has evidence in the all-knowledge view.');
    }
    openInspector();
    refresh(false, id);
    if (view === 'cultivation') cultivation.reveal(id, locateCultivation);
    if (view === 'graph') graph.centerOn(id);
    if (bringIntoView) el('inspector').scrollTop = 0;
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
    if (!inFocus && !model.entities.has(id) && !layer.lookup(id) && !cultivation.owns(id)) return;
    focus.ids = inFocus ? focus.ids.filter(item => item !== id) : [...focus.ids, id];
    persistFocus();
    refresh();
    if (el('session-dialog').open) drawSession();
    announce(inFocus ? 'Removed from focus' : 'Added to focus');
}

function drawSession() {
    function focusLabel(id) {
        if (cultivation.owns(id) && view === 'cultivation') return cultivation.label(id) ?? 'Unavailable cultivation item';
        const issue = model.issuesById.get(id);
        if (issue && model.cultivationIssues.has(id)) return indexIssueVisible(model, issue, filters) ?
            issue.ownerScope ?? issue.question : 'Restricted item';
        if (layer.lookup(id)) return layer.label(id);
        if (model.entities.has(id)) return model.discoverable[filters.knowledge].has(id) ? model.entities.get(id).label : 'Restricted entity';
        if (model.claims.some(c => c.id === id) || model.history.sequences.some(s => s.id === id) ||
            ['ideas','relationships','entities'].some(key => planning.work[key].some(row => row.id === id))) return 'Restricted item';
        return 'Unavailable profile · ' + id;
    }
    el('session-body').innerHTML = `
        <label>Focus name<input id="focus-name" value="${escape(focus.name)}" placeholder="e.g. Phoenix succession" maxlength="100"></label>
        <div class="session-members">${focus.ids.map(id => `<span class="focus-chip">${escape(focusLabel(id))}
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
                <p>${escape(note.text)}</p>
                <button type="button" class="text-button" data-note-idea="${index}">Copy to Inbox</button></article>`).join('') || '<p class="missing">Notes are saved on this device.</p>'}</div>
        </section>
        <div class="dialog-actions"><button type="button" class="text-button" data-action="clear-focus" ${focus.ids.length ? '' : 'disabled'}>Clear selection</button>
            <button type="button" class="quiet" data-action="show-focus-graph" ${focus.ids.length ? '' : 'disabled'}>Map focus</button>
            <button type="button" class="primary" data-action="close-dialog">Done</button></div>`;
}

function drawPrompt() {
    const scope = el('prompt-scope').value;
    if (view === 'canvas' && scope === 'canvas') {
        el('prompt-output').value = planning.brief(el('prompt-mode').value, el('include-notes').checked);
        return;
    }
    const notes = el('include-notes').checked;
    const mode = el('prompt-mode').value;
    const ids = scope === 'focus' ? focus.ids : [selected];
    if (ids.some(id => cultivation.owns(id))) {
        el('prompt-output').value = cultivation.brief(filters, layer, syncReport, focus, ids, mode, notes);
        return;
    }
    if (scope === 'technique') {
        el('prompt-output').value = techniqueWorkshop.brief(null, notes, mode) || 'Open a visible technique design to generate a brief.';
        return;
    }
    const technique = techniqueWorkshop.brief(ids, scope === 'entity' && notes, mode);
    if (scope === 'entity' && technique) {
        el('prompt-output').value = technique;
        return;
    }
    let base;
    if (view === 'canvas' || ids.some(id => !model.entities.has(id) || layer.attached(id).length)) {
        const context = workingView(model,{ ...filters, region:'all', relationship:'all' },planning.work,syncReport);
        base = workingBrief(model,context,focus,ids,mode,notes);
    } else {
        base = discussionBrief(model, focus, ids, mode, filters, { includeNotes: notes });
    }
    el('prompt-output').value = technique ? base + '\n\n' + technique : base;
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

function exportHistory(focusOnly) {
    const labels = Object.entries(filterLists()).map(([key, [, choices]]) => choices.find(([id]) => id === filters[key])?.[1]);
    const output = historySvg(historyProjection, labels, focusOnly ? focus.ids : null);
    if (!output) return announce('No historical events to export in that scope.');
    download('lore-atlas-timeline.svg', 'image/svg+xml', output);
    el('export-dialog').close();
    announce('Timeline SVG downloaded');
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
    const progression = cultivationView(model, filters, layer);
    const cards = [...findings].sort((first, second) => order[first.level] - order[second.level]).map(finding => {
        const navigable = finding.entities.filter(id => discoverable.has(id));
        const claimIds = finding.claims.filter(id => visibleClaims.has(id));
        const profiles = claimIds.length ? (finding.cultivation?.profiles ?? []).map(id => progression.profiles.get(resolveEntityId(model, id))).filter(Boolean) : [];
        const issues = (finding.cultivation?.issues ?? []).map(id => progression.issues.get(id)).filter(Boolean);
        const sequences = (model.history?.sequences ?? []).filter(sequence => finding.sequences?.includes(sequence.id) &&
            sequence.events.some(id => discoverable.has(id)));
        return `<section class="sync-finding"><span class="tag">${escape(finding.deferral ? 'Deferred' : finding.level)}</span>
            <p>${escape(finding.detail)}</p>
            ${finding.path ? `<small>${escape(finding.path)}</small>` : ''}
            ${claimIds.length ? `<p class="sync-claims">Claims ${claimIds.map(escape).join(', ')}</p>` : ''}
            ${finding.deferral ? `<p>${escape(finding.deferral.scope)} · ${escape(finding.deferral.reason)}</p>` : ''}
            <div class="timeline-links">${navigable.slice(0, 12).map(id =>
                `<button class="entity-link" type="button" data-sync-entity="${escape(id)}">${escape(model.entities.get(id).label)} ›</button>`).join('')}
                ${[...profiles, ...issues.map(issue => ({ id: issue.id, label: issue.ownerScope ?? issue.question }))].slice(0, 12)
                    .map(row => `<button class="entity-link" type="button" data-sync-cultivation="${escape(row.id)}">${escape(row.label)} ›</button>`).join('')}
                ${sequences.map(sequence => `<button class="entity-link" type="button" data-sync-sequence="${escape(sequence.id)}">${escape(sequence.label)} ›</button>`).join('')}</div>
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
        refresh();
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

function switchView(next) {
    if (view === next) return;
    connecting = null;
    const knowledge = filters.knowledge;
    if (view === 'graph') graphFilters = filters;
    else if (view === 'timeline' || view === 'canvas') historyFilters = filters;
    if (view === 'canvas') {
        canvasSelection = selected;
        if (el('inspection').hidden) selected = previousSelection;
    }
    if (view === 'cultivation') {
        cultivationSelection = selected;
        selected = selectionBeforeCultivation;
    }
    if (next === 'cultivation') {
        selectionBeforeCultivation = selected;
        selected = cultivationSelection ?? null;
        inspectorTab = 'profile';
    }
    view = next;
    if (view === 'workshop') showTechniquePanel = true;
    if (view === 'canvas') {
        previousSelection = selected;
        selected = canvasSelection ?? model.history.eraOrder[0];
        inspectorTab = 'profile';
    }
    filters = view === 'inbox' ? inboxFilters : view === 'techniques' ? techniqueFilters : view === 'workshop' ? workshopFilters : view === 'cultivation' ? cultivationFilters : view !== 'graph' ? historyFilters : graphFilters;
    filters.knowledge = knowledge;
}

function navigateHistory(kind = 'global', id) {
    switchView('timeline');
    historyScope = { kind, id };
    historyRegional = false;
    if (kind === 'involvement') filters.region = 'all';
    refresh();
    el('timeline-view').scrollTop = 0;
    (el('history-heading') ?? el('timeline-view').querySelector('[data-history-kind="global"]'))?.focus({ preventScroll: true });
}

function preset(name) {
    switchView('graph');
    collection = name;
    localGraph = null;
    pageIndex = 0;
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

function showLocalGraph(id, graphCollection = 'World Index') {
    const authority = view !== 'graph' || !model.entities.has(id) && id !== 'focus' ? filters.authority : 'all';
    if (id === 'focus' && focus.ids.some(ref => layer.records.has(ref))) showLocal = true;
    switchView('graph');
    localGraph = id;
    pageIndex = 0;
    collection = graphCollection;
    filters = { ...collectionFilters(collection), authority, knowledge: filters.knowledge };
    refresh(true, id === 'focus' ? null : id);
    if (matchMedia('(max-width: 760px)').matches) el('workspace').scrollIntoView({ block: 'start', behavior: 'instant' });
}

function preferredProfile(id) {
    const preferred = resolveEntityId(model, id);
    return model.entities.has(preferred) ? preferred
        : findEntities(model, '', filters.knowledge)[0]?.id ?? model.entities.keys().next().value;
}

const actions = {
    'clear-technique-filters'() { techniqueQuery = {}; drawCatalogue(); el('technique-search').focus(); },
    'browse-faction-techniques'() {
        techniqueQuery = { faction: selected };
        switchView('techniques');
        refresh();
        el('catalogue').scrollTop = 0;
        el('technique-search').focus({ preventScroll: true });
    },
    'map-faction-techniques'() { showLocalGraph(selected, TECHNIQUE_COLLECTION); },
    'inbox-files'() { planning.showFiles(); },
    'toggle-layer'() {
        if (connecting) connecting = null;
        else showLocal = !showLocal;
        if (!showLocal && localGraph && layer.records.has(localGraph)) localGraph = null;
        refresh(true);
    },
    'toggle-explorer'() {
        const hidden = el('atlas').classList.toggle('hide-explorer');
        el('open-explorer').hidden = !hidden;
    },
    'toggle-inspector'() {
        const hidden = el('atlas').classList.toggle('hide-inspector');
        el('open-inspector').hidden = !hidden;
    },
    'reset-filters'() {
        if (['inbox','techniques','workshop','cultivation'].includes(view)) Object.assign(filters,HISTORY_FILTERS);
        else filters = view !== 'graph' ? { ...HISTORY_FILTERS } : collectionFilters(collection);
        localGraph = null;
        pageIndex = 0;
        refresh(true);
    },
    'show-connections'() { showLocalGraph(selected); },
    'show-profile-history'() {
        const profile = groupOf(model.entities.get(selected));
        if (profile === 'Era') navigateHistory('era', selected);
        else navigateHistory('involvement', selected);
        if (matchMedia('(max-width: 760px)').matches) el('workspace').scrollIntoView({ block: 'start', behavior: 'instant' });
    },
    'history-relative'() { historyRegional = false; refresh(); el('timeline-view').querySelector('[data-action="history-relative"]')?.focus(); },
    'history-regional'() { historyRegional = true; refresh(); el('timeline-view').querySelector('[data-action="history-regional"]')?.focus(); },
    'history-regionless'() {
        filters.region = NO_REGION;
        historyRegional = true;
        refresh();
        el('timeline-view').querySelector('[data-action="history-regional"]')?.focus();
    },
    'history-add-view'() {
        const ids = historyProjection.entries.map(event => event.id);
        focus.ids = [...new Set([...focus.ids, ...ids])];
        persistFocus();
        refresh();
        el('timeline-view').querySelector('[data-action="history-add-view"]')?.focus();
        announce(`${ids.length} events in this view added to focus`);
    },
    'show-focus-graph'() {
        el('session-dialog').close();
        const cultivationId = focus.ids.find(id => cultivation.owns(id));
        if (cultivationId && focus.ids.every(id => cultivation.owns(id))) {
            switchView('cultivation');
            selectEntity(cultivationId, true);
        } else showLocalGraph('focus');
    },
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
    'prompt-dialog'(button, single = false, useDesign = false) {
        el('prompt-scope').querySelector('[value="canvas"]').hidden = view !== 'canvas';
        el('prompt-scope').querySelector('[value="entity"]').hidden = view === 'canvas' && el('inspection').hidden;
        const onDesign = view === 'workshop' && Boolean(techniqueWorkshop.active);
        el('prompt-scope').querySelector('[value="technique"]').hidden = !onDesign;
        el('prompt-scope').value = useDesign ? 'technique' : single ? 'entity' : view === 'canvas' ? 'canvas' :
            focus.ids.length ? 'focus' : onDesign ? 'technique' : 'entity';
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
    'export-dialog'() {
        if (view === 'workshop') return techniqueWorkshop.export();
        if (view === 'canvas') {
            const labels = Object.entries(filterLists()).map(([key, [, choices]]) => choices.find(([id]) => id === filters[key])?.[1]);
            planning.export(labels);
            return;
        }
        el('export-title').textContent = view === 'timeline' ? 'Export timeline' : 'Export graph';
        el('export-description').textContent = view === 'timeline' ? 'The SVG includes this historical view and its uncertainty labels.' :
            'The SVG uses the current graph filters and information visibility.';
        el('export-visible').textContent = view === 'timeline' ? 'Export historical view' : 'Export filtered graph';
        el('export-dialog').showModal();
    },
    'export-focus'() { if (view === 'timeline') exportHistory(true); else exportGraph('focus'); },
    'export-visible'() { if (view === 'timeline') exportHistory(false); else exportGraph('visible'); },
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
        if (button.dataset.syncCultivation) {
            el('sync-dialog').close();
            const authority = filters.authority;
            switchView('cultivation');
            filters.authority = authority;
            selectEntity(button.dataset.syncCultivation, true);
        }
        if (button.dataset.syncSequence) {
            el('sync-dialog').close();
            navigateHistory('sequence', button.dataset.syncSequence);
        }
        if (button.dataset.view) {
            const authority = filters.authority;
            switchView(button.dataset.view);
            if (button.id === 'open-workshop') filters.authority = authority;
            if (view === 'techniques' && !isTechnique(layer.profiles.get(selected))) {
                selected = 'power.sword-canon';
                inspectorTab = 'profile';
            }
            refresh(view === 'graph');
            if (view === 'workshop') techniqueWorkshop.fit();
        }
        if (button.dataset.historyKind) navigateHistory(button.dataset.historyKind, button.dataset.historyId);
        if (button.dataset.historyFocus) {
            const lane = button.closest('.history-lane')?.getAttribute('aria-label');
            toggleFocus(button.dataset.historyFocus);
            const scope = lane ? `.history-lane[aria-label="${CSS.escape(lane)}"] ` : '';
            el('timeline-view').querySelector(`${scope}[data-history-focus="${CSS.escape(button.dataset.historyFocus)}"]`)?.focus({ preventScroll: true });
        }
        if (button.dataset.cultivationRecord) {
            const row = layer.records.get(button.dataset.cultivationRecord);
            if (row) development.edit(row.id.split('.')[0], row);
        }
        if (button.dataset.openCultivation) {
            switchView('cultivation');
            selectEntity(button.dataset.openCultivation, true);
        }
        if (button.dataset.entityLink) {
            if (button.hasAttribute('data-search-result') && cultivation.owns(button.dataset.entityLink)) switchView('cultivation');

            if (button.hasAttribute('data-search-result')) el('search').value = '';
            selectEntity(button.dataset.entityLink, true);
            if (event.detail === 0 && ['timeline','techniques'].includes(view)) el('inspection').querySelector('.profile-header h2')?.focus();
        }
        if (button.dataset.inspectorTab) {
            inspectorTab = button.dataset.inspectorTab;
            drawInspector();
            el('inspection').querySelector(`[data-inspector-tab="${inspectorTab}"]`)?.focus();
        }
        if (button.dataset.removeFocus) toggleFocus(button.dataset.removeFocus);
        if (button.dataset.noteIdea !== undefined) {
            el('session-dialog').close();
            development.edit('idea',{ text:focus.notes[button.dataset.noteIdea].text });
        }
        if (button.dataset.deleteNote !== undefined) {
            focus.notes.splice(Number(button.dataset.deleteNote), 1);
            persistFocus();
            drawSession();
        }
    });
    document.addEventListener('change', event => {
        const element = event.target;
        if (element.dataset.techniqueFilter) {
            techniqueQuery[element.dataset.techniqueFilter] = element.value;
            drawCatalogue();
            el(element.id)?.focus();
        }
        if (element.dataset.filter) {
            filters[element.dataset.filter] = element.value;
            if (element.dataset.filter === 'knowledge') techniqueQuery = { text: techniqueQuery.text };
            if (view === 'graph' && element.dataset.filter === 'region' && collection === 'Capital Turn' && element.value !== DEFAULT_FILTERS.region) {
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
        if (target.id === 'technique-search') {
            techniqueQuery.text = target.value;
            drawCatalogue(true);
        }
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
    el('relationship-legend').insertAdjacentHTML('beforeend','<span id="local-key" hidden>┄ Local proposal</span>');
    planning = createPlanning(model, {
        currentFilters: () => filters,
        afterReplace() {
            localGraph = canvasSelection = connecting = cultivationSelection = null;
            techniqueWorkshop.reset();
            previousSelection = preferredProfile('person.flame-emperor');
            selected = view === 'cultivation' ? null : previousSelection;
        },
        select: (id, reveal = true) => selectEntity(id, reveal), toggleFocus, refresh, escape, download, announce, sourceLinks, openInspector
    });
    techniqueWorkshop = createTechniqueWorkshop(model, {
        planning, escape, announce, download, sourceLinks, toggleFocus,
        open() {
            const authority = filters.authority;
            switchView('workshop');
            filters.authority = authority;
            showTechniquePanel = true;
            openInspector();
            refresh();
            techniqueWorkshop.fit();
            el('view-title').focus({ preventScroll: true });
            if (matchMedia('(max-width: 760px)').matches) el('workspace').scrollIntoView({ block: 'start' });
        },
        showPanel(reveal) {
            showTechniquePanel = true;
            openInspector();
            el('technique-panel').hidden = false;
            el('inspection').hidden = true;
            if (reveal && matchMedia('(max-width: 760px)').matches) el('inspector').scrollIntoView({ block: 'start' });
        },
        showProfile(id) {
            if (isTechnique(layer.profiles.get(id)) && model.entities.has(id)) {
                const authority = filters.authority;
                switchView('techniques');
                filters.authority = authority;
            }
            selectEntity(id, true);
        },
        openBrief: () => actions['prompt-dialog'](null, false, true)
    });
    cultivation = createCultivation(model, {
        planning, escape, sourceLinks, buttonEntity, announce,
        select(id, reveal, locate) {
            selectEntity(id, reveal, locate);
            el('cultivation-panel').querySelector('h2')?.focus({ preventScroll: true });
        },
        addFocus(ids) {
            focus.ids = [...new Set([...focus.ids, ...ids])];
            persistFocus();
            refresh();
            announce('Cultivation selection added to focus');
        },
        openBrief: () => actions['prompt-dialog'](null, true),
        openWork() { showLocal = true; },
        editIdea: (route, facet) => development.edit('idea', { attachments: [route], breakthrough: { route, facet } }),
        createLayer: work => workshop(model, work, filters, syncReport)
    });
    development = createDevelopment({
        planning, escape, sourceLinks, announce, techniqueWorkshop,
        select(id, reveal) {
            if (view === 'techniques' && isTechnique(layer.profiles.get(id))) showLocal = true;
            selectEntity(id, reveal);
        },
        prompt:() => actions['prompt-dialog'](null,true),
        connect(id) { connecting = id; refresh(); el('workspace').scrollIntoView(); },
        map(id, keepMap = false) {
            showLocal = true;
            if (keepMap) {
                refresh(false,id);
                if (projection.nodes.some(e => e.id === id)) return selectEntity(id,true);
            }
            showLocalGraph(id);
            selectEntity(id);
        },
        locate(id) {
            switchView('canvas');
            showLocal = true;
            filters.region = 'all';
            refresh();
            planning.locate(id);
        },
        remove(id) {
            if (localGraph === id) localGraph = null;
            if (focus.ids.includes(id)) toggleFocus(id);
            selectEntity(preferredProfile('person.flame-emperor'));
        }
    });
    graph = createGraph(el('graph'), {
        select(id) {
            if (!connecting) return selectEntity(id,true);
            if (connecting === id) return announce('Choose another node.');
            const subject = connecting;
            connecting = null;
            refresh();
            development.edit('bond',{ subject, target:id });
        },
        edge:id => selectEntity(id,true), toggleFocus,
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
