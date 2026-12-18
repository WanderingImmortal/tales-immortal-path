import { AUTHORITY, resolveEntityId } from './model.mjs';
import { visibleCultivationArt } from './cultivation-art.mjs';
import { createCultivationSurface } from './cultivation-surface.mjs';
import {
    CHALLENGE, cultivationBrief, cultivationProposal, cultivationView, REALM_FACETS, REVIEW, ROLE, ROUTE_FACETS, STAGE_PRESENTATION
} from './cultivation.mjs';

const pathTypes = { contemporary: 'Contemporary', historical: 'Historical', theoretical: 'Theoretical', alternative: 'Alternative' };
const routeTypes = { breakthrough: 'Breakthrough', alternative: 'Alternative route', failure: 'Failure route', recovery: 'Recovery route' };
const proposalTypes = { realm: 'New realm', state: 'Transitional state', substage: 'Substage', route: 'Alternative route' };

export function createCultivation(model, options) {
    const { planning, escape, sourceLinks, buttonEntity, select, addFocus, openBrief, openWork, editIdea, createLayer, announce } = options;
    const main = document.getElementById('cultivation-view');
    const toolbar = document.getElementById('cultivation-tools');
    const canvas = document.getElementById('cultivation-surface');
    const artworkDialog = document.getElementById('cultivation-art-dialog');
    const reviewDialog = document.getElementById('cultivation-review-dialog');
    const panel = document.getElementById('cultivation-panel');
    const dialog = document.getElementById('cultivation-editor');
    const form = document.getElementById('cultivation-form');
    const reviews = document.getElementById('cultivation-reviews');
    const stableIds = new Set((model.cultivation?.ladders ?? []).flatMap(path =>
        [path.path, ...path.members.map(row => row.entity), ...path.transitions.map(row => row.id)]
            .map(id => resolveEntityId(model, id))));
    let path = 'all', showHistory = false, issueType = '', showArt = true, zoom = 100;
    let projected, focus, selected, layer, filters, showLocal, sync, openArtwork, panelProfile, expandedMilestone, art = new Map();
    const failedArtwork = new Set();
    const expanded = new Set();

    const button = (label, action, id = '', css = 'quiet compact') =>
        `<button type="button" class="${css}" data-cultivation="${action}" data-id="${escape(id)}">${escape(label)}</button>`;
    const pick = (id, label) => button(label, 'select', id, 'entity-link');
    const name = id => projected.profiles.get(id)?.label ?? projected.label(id) ?? 'Unavailable profile';
    const title = issue => issue.ownerScope ?? issue.question;
    const fullView = () => cultivationView(model, filters, layer, sync);
    const stateTag = disposition => `<span class="tag">${escape(disposition === 'implementation' ? 'Runtime' : AUTHORITY[disposition])}</span>`;
    const tags = item => item.local ? '<span class="tag local-label">Local proposal</span>' :
        [...new Set(item.evidence.map(claim => claim.disposition))].map(stateTag).join('');
    const anchor = item => {
        let current = item;
        while (current?.parent) current = projected.profiles.get(current.parent);
        return current?.id;
    };
    const issuesFor = id => (projected.bySubject.get(id) ?? []);
    const surface = createCultivationSurface(canvas, {
        select: id => select(id, true, false),
        toggleFocus: id => addFocus([id]),
        zoom(value) {
            zoom = value;
            const output = toolbar.querySelector('output');
            if (output) output.textContent = value + '%';
        }
    });

    function drawCanvas(fit = false) {
        const choices = [...projected.paths.values()].filter(item => (item.kind !== 'contemporary') === showHistory);
        const paths = choices.filter(item => path === 'all' || path === item.id);
        const active = toolbar.contains(document.activeElement) ? document.activeElement : null;
        toolbar.innerHTML = `<div class="cultivation-controls">
            <select id="cultivation-section" aria-label="Collection">
                <option value="current" ${showHistory ? '' : 'selected'}>Contemporary</option>
                <option value="history" ${showHistory ? 'selected' : ''}>Historical &amp; alternative</option>
            </select>
            <select id="cultivation-path" aria-label="Path">
                <option value="all">All paths</option>
                ${choices.map(item => `<option value="${escape(item.id)}" ${item.id === path ? 'selected' : ''}>${escape(item.label)}</option>`).join('')}
            </select>
            <div class="cultivation-control-buttons" role="group" aria-label="Canvas zoom">
                <button type="button" class="quiet compact" data-cultivation="zoom-out" aria-label="Zoom out">−</button>
                <output aria-label="Canvas zoom level">${zoom}%</output>
                <button type="button" class="quiet compact" data-cultivation="zoom-in" aria-label="Zoom in">+</button>
            </div>
            <div class="cultivation-control-buttons">
                ${button('Fit all', 'fit-all')}${button('Fit path', 'fit-path')}${button('Reset view', 'reset')}
                <button type="button" class="quiet compact" data-cultivation="art" aria-pressed="${showArt}">Artwork</button>
                ${button('Review issues', 'review')}
            </div></div>`;
        if (active?.id) document.getElementById(active.id)?.focus({ preventScroll: true });
        else if (active?.dataset.cultivation) toolbar.querySelector(
            `[data-cultivation="${CSS.escape(active.dataset.cultivation)}"]`)?.focus({ preventScroll: true });
        art = visibleCultivationArt(model, projected, showArt);
        for (const [id, image] of art) if (failedArtwork.has(image.url)) art.delete(id);
        if (artworkDialog.open && !art.has(openArtwork)) artworkDialog.close();
        surface.update({ paths, expanded, expandedMilestone, showLocal, selected, focused: new Set(focus.ids), view: projected, art, fit });
        document.getElementById('cultivation-empty').hidden = Boolean(paths.length);
        document.getElementById('projection-count').textContent = showHistory ? 'Historical & alternative' :
            `${paths.reduce((total, item) => total + item.members.filter(member => member.runtimeIndex !== undefined).length, 0)} realm positions`;
    }

    function openIllustration(id) {
        const image = art.get(id);
        if (!image) return;
        openArtwork = id;
        const container = document.getElementById('cultivation-art-large');
        document.getElementById('cultivation-art-title').textContent = image.caption;
        container.innerHTML = `<img src="${escape(image.url)}" alt="${escape(image.alt)}">
            <figcaption>${escape(image.status)} · ${escape(image.caption)}</figcaption>`;
        container.querySelector('img').addEventListener('error', () => {
            failedArtwork.add(image.url);
            container.innerHTML = '<p class="missing">Illustration unavailable.</p>';
        }, { once: true });
        artworkDialog.showModal();
    }

    function panelIllustration(id) {
        const image = art.get(id);
        if (!image) return '';
        return `<figure class="cult-panel-art">
            <button type="button" data-cultivation="enlarge-art" data-id="${escape(id)}" class="cult-art-button"
                aria-label="Enlarge illustration: ${escape(image.caption)}">
                <img src="${escape(image.url)}" alt="${escape(image.alt)}">
            </button>
            <figcaption>${escape(image.status)} · ${escape(image.caption)}</figcaption>
        </figure>`;
    }

    function cardClaim(claim) {
        const target = claim.object.entity;
        return `<div class="claim">${target ? buttonEntity(target, name(target)) : `<p>${escape(claim.object.value)}</p>`}
            <small>${escape([AUTHORITY[claim.disposition], claim.truth === 'asserted' ? '' : claim.truth,
                claim.visibility.level === 'public' ? '' : claim.visibility.level, claim.qualifiers?.note].filter(Boolean).join(' · '))}</small>
            <details class="claim-evidence"><summary>Evidence</summary>${sourceLinks(claim.evidence.map(ref => ref.source))}</details>
        </div>`;
    }

    function issueButtons(items) {
        return items.map(issue => pick(issue.id, title(issue))).join('');
    }

    const backToCanvas = () => button('Back to canvas', 'canvas', '', 'text-button cultivation-back');

    function issueDetail(issue) {
        const deps = projected.dependencies(issue);
        return `<header class="profile-header">${backToCanvas()}<span class="tag" data-review-kind="${issue.category}">${REVIEW[issue.category]}</span>
            <h2 tabindex="-1">${escape(title(issue))}</h2><p>${escape(issue.question)}</p>
            <div class="profile-actions">${button('Add to focus', 'focus', issue.id)} ${button('Discussion brief', 'brief', issue.id)}</div></header>
            <section class="profile-section"><h3>Audit finding &amp; sources</h3>
                ${sourceLinks([issue.finding, ...model.issuesById.get(issue.id).evidence.map(ref => ref.source)])}
                ${issue.evidence.map(cardClaim).join('')}
            </section>
            <section class="profile-section"><h3>Affected profiles</h3>${issue.subjects.map(id =>
                projected.profiles.has(id) ? pick(id, name(id)) : buttonEntity(id, name(id))).join('')}</section>
            <section class="profile-section"><h3>Dependencies</h3>
                ${deps.required.length ? `<h4>Depends on</h4>${issueButtons(deps.required)}` : ''}
                ${deps.dependents.length ? `<h4>Needed by</h4>${issueButtons(deps.dependents)}` : ''}
                ${deps.related.length ? `<h4>Related audit questions</h4>${issueButtons(deps.related)}` : ''}
                ${filters.authority === 'all' && issue.prerequisite ? `<p class="muted">${escape(issue.prerequisite)}</p>` : ''}
                ${!deps.required.length && !deps.dependents.length && !deps.related.length && !issue.prerequisite ?
                    '<p class="missing">No dependency recorded.</p>' : ''}
            </section>`;
    }

    function facetContent(key, heading, item, evidence, local, open, isRoute) {
        const challenges = key === 'trial' ? item.challenges ?? [] : [];
        const associated = new Set(challenges.flatMap(row => row.evidence.map(claim => claim.id)));
        const detail = (evidence ?? []).filter(claim => !associated.has(claim.id));
        const ideaRows = isRoute ? local.filter(row => row.breakthrough?.facet === key) : [];
        return `<details class="cultivation-facet profile-section" data-cultivation-facet="${key}" ${open ? 'open' : ''}>
            <summary>${heading}</summary>
            ${challenges.map(row => `<div class="cult-challenge" data-challenge-kind="${row.kind}">
                <h4>${CHALLENGE[row.kind]}</h4>${row.evidence.map(cardClaim).join('')}</div>`).join('')}
            ${detail.map(cardClaim).join('')}
            ${!challenges.length && !detail.length ? '<p class="missing">Unspecified in the available evidence.</p>' : ''}
            ${ideaRows.map(row => `<div class="cult-facet-idea">
                <small>Local idea${row.breakthrough.challenge ? ' · Proposed ' + escape(CHALLENGE[row.breakthrough.challenge]) : ''}</small>
                ${buttonEntity(row.id, row.text.slice(0, 100))}</div>`).join('')}
            ${isRoute ? `<button type="button" class="text-button cult-facet-attach" data-cultivation="facet-idea"
                data-facet="${key}" data-id="${escape(item.id)}">Attach idea to this aspect</button>` : ''}
        </details>`;
    }

    function drawPanel() {
        const openFacets = panelProfile === selected && new Set([...panel.querySelectorAll('[data-cultivation-facet][open]')]
            .map(details => details.dataset.cultivationFacet));
        panelProfile = selected;
        const item = projected.profiles.get(selected);
        const issue = projected.issues.get(selected);
        const visible = item || issue;
        panel.hidden = !visible;
        if (!visible) return false;
        if (issue) {
            panel.innerHTML = issueDetail(issue);
            return true;
        }
        const isPath = projected.paths.has(item.id);
        const isRoute = projected.routes.has(item.id);
        const facetClaims = projected.facets(item.id);
        const groups = isRoute ? ROUTE_FACETS : isPath ? { nature: 'Cultivation tradition', context: REALM_FACETS.context } : REALM_FACETS;
        const adjacent = item.role === 'realm' && projected.paths.get(item.path).members.filter(member =>
            member.role === 'realm' && Math.abs(member.order - item.order) <= 1);
        const connected = !isRoute && !isPath ? projected.paths.get(item.path).routes.filter(route =>
            (route.from === item.id || route.to === item.id || anchor(projected.profiles.get(route.from)) === item.id ||
                anchor(projected.profiles.get(route.to)) === item.id) && (showLocal || !route.local)) : [];
        const members = !isRoute && !isPath ? projected.paths.get(item.path).members
            .filter(member => member.parent === item.id && (showLocal || !member.local)) : [];
        const local = layer.attached(item.id).filter(row => row.text || row.target ||
            layer.records.has(item.id));
        panel.innerHTML = `<header class="profile-header">${backToCanvas()}<span class="micro">${escape(isPath ? pathTypes[item.kind] :
            isRoute ? routeTypes[item.kind] : STAGE_PRESENTATION[item.presentation?.kind] ?? ROLE[item.role])}</span>
            <h2 tabindex="-1">${escape(item.label)}</h2>
            ${isRoute ? `<div class="cultivation-route-endpoints">${pick(item.from, name(item.from))} → ${pick(item.to, name(item.to))}</div>` : ''}
            <div class="cultivation-tags">${tags(item)}${projected.watched.has(item.id) ? '<span class="tag">Sync review</span>' : ''}</div>
            ${isRoute ? `<p class="cult-challenge-summary">${escape(item.challenges.map(row => CHALLENGE[row.kind]).join(' · ') || 'Challenge unspecified')}</p>` : ''}
            <div class="profile-actions">
                ${button(isPath ? 'Focus path' : 'Add to focus', 'focus', item.id)}
                ${adjacent?.length > 1 ? button('Focus adjacent realms', 'adjacent', item.id) : ''}
                ${button('Discussion brief', 'brief', item.id)}
                ${members.length ? button(expanded.has(item.id) ? 'Collapse details on canvas' : 'Expand details on canvas', 'expand', item.id) : ''}
                ${isRoute ? button(expandedMilestone === item.id ? 'Collapse milestone on canvas' : 'Expand milestone on canvas', 'expand', item.id) : ''}
                <button type="button" class="quiet compact" data-attach="${escape(item.id)}">Attach idea or context</button>
                ${button('New proposal', 'proposal', item.id)}
            </div></header>
            ${panelIllustration(item.id)}
            ${item.description ? `<p class="cultivation-local cultivation-local-text">${escape(item.description)}</p>` : ''}
            ${isPath && item.coverage === 'unknown' ? '<p class="missing">Progression unspecified.</p>' : ''}
            ${isPath ? item.evidence.filter(claim => !Object.values(facetClaims).flat().some(row => row.id === claim.id)).map(cardClaim).join('') : ''}
            ${Object.entries(groups).map(([key, heading]) => facetContent(key, heading, item, facetClaims[key], local,
                openFacets ? openFacets.has(key) : key === 'nature' || key === 'commitment' || isRoute && key === 'trial', isRoute)).join('')}
            ${connected.length ? `<section class="profile-section"><h3>Breakthroughs</h3>${connected.map(route => pick(route.id, route.label)).join('')}</section>` : ''}
            <section class="profile-section"><h3>Issues</h3>${issueButtons(issuesFor(item.id)) || '<p class="missing">No issues in this view.</p>'}</section>
            ${local.length ? `<section class="profile-section"><h3>Local proposals &amp; ideas</h3>${local.map(row => buttonEntity(row.id, row.text?.slice(0,100) || row.label)).join('')}</section>` : ''}
            ${item.local ? `<section class="profile-section"><button class="text-button" type="button" data-cultivation-record="${escape(item.id)}">Edit local proposal</button></section>` : ''}`;
        panel.querySelector('.cult-panel-art img')?.addEventListener('error', event => {
            const image = art.get(item.id);
            if (image) failedArtwork.add(image.url);
            event.target.closest('figure').remove();
        }, { once: true });
        return true;
    }

    function drawReviews() {
        if (!reviewDialog.open) return;
        const issueRows = [...projected.issues.values()].filter(issue =>
            path === 'all' || issue.subjects.some(id => id === path || projected.profiles.get(id)?.path === path));
        reviews.innerHTML = `<label>Issue type<select id="cultivation-issue-type"><option value="">All types</option>
            ${Object.entries(REVIEW).map(([key, label]) => `<option value="${key}" ${key === issueType ? 'selected' : ''}>${label}</option>`).join('')}</select></label>
            <div class="cultivation-issue-list">${issueRows.filter(issue => !issueType || issue.category === issueType).map(issue =>
                `<article><span class="tag" data-review-kind="${issue.category}">${REVIEW[issue.category]}</span>
                ${pick(issue.id, title(issue))}${projected.watched.has(issue.id) ? '<span class="tag">Sync review</span>' : ''}</article>`).join('') ||
                    '<p class="missing">No issues match these filters.</p>'}</div>`;
    }

    function openProposal(id) {
        const item = projected.profiles.get(id);
        const from = projected.routes.get(id)?.from ?? (item?.role || projected.paths.has(id) ? id : null);
        const parent = form.elements.parent;
        const targets = [...projected.profiles.values()].filter(row => row.role || projected.paths.has(row.id));
        for (const element of [parent, form.elements.target]) {
            element.innerHTML = '<option value="">Choose a profile</option>' + targets.map(row =>
                `<option value="${escape(row.id)}">${escape(row.label)}</option>`).join('');
        }
        form.reset();
        parent.value = from ?? '';
        const route = projected.routes.get(id);
        if (route) {
            form.elements.type.value = 'route';
            form.elements.target.value = route.to;
        }
        form.elements.target.closest('label').hidden = form.elements.type.value !== 'route';
        dialog.showModal();
    }

    form.elements.type.innerHTML = Object.entries(proposalTypes).map(([key, label]) => `<option value="${key}">${label}</option>`).join('');
    form.addEventListener('change', () => {
        form.elements.target.closest('label').hidden = form.elements.type.value !== 'route';
    });
    form.addEventListener('submit', event => {
        event.preventDefault();
        const values = Object.fromEntries(new FormData(form));
        const start = projected.profiles.get(values.parent);
        const end = projected.profiles.get(values.target);
        const compatible = values.type !== 'route' || start?.role && end?.role;
        const proposal = compatible && cultivationProposal(planning.work, layer, values, createLayer);
        if (!proposal) {
            announce('Choose visible endpoints and enter a working name or a short description.');
            return;
        }
        if (!planning.commit(proposal.work)) return;
        dialog.close();
        openWork();
        select(proposal.id, true, true);
        announce('Local cultivation proposal saved.');
    });

    function draw({ filters: nextFilters, selected: nextSelected, focus: nextFocus, layer: nextLayer, sync: nextSync, showLocal: nextLocal }) {
        filters = nextFilters;
        selected = nextSelected;
        focus = nextFocus;
        layer = nextLayer;
        sync = nextSync;
        showLocal = nextLocal;
        projected = fullView();
        if (path !== 'all' && !projected.paths.has(path)) path = 'all';
        drawCanvas();
        drawReviews();
        return drawPanel();
    }

    function reveal(id, locate) {
        if (!locate) return;
        const item = projected?.profiles.get(id);
        if (!item) return;
        const owner = projected.paths.get(item.path ?? item.id);
        if (!owner) return;
        if (showHistory !== (owner.kind !== 'contemporary')) path = 'all';
        showHistory = owner.kind !== 'contemporary';
        if (path !== 'all' && path !== owner.id) path = owner.id;
        for (let parent = item.parent; parent; parent = projected.profiles.get(parent)?.parent) expanded.add(parent);
        drawCanvas();
        surface.reveal(id);
    }

    function onChange(event) {
        const field = event.target;
        if (field.id === 'cultivation-section') {
            showHistory = field.value === 'history';
            path = 'all';
        } else if (field.id === 'cultivation-path') path = field.value;
        else if (field.id === 'cultivation-issue-type') {
            issueType = field.value;
            drawReviews();
            document.getElementById(field.id)?.focus();
            return;
        } else return;
        drawCanvas(true);
    }

    function expand(id) {
        if (projected.routes.has(id)) expandedMilestone = expandedMilestone === id ? undefined : id;
        else if (!expanded.delete(id)) expanded.add(id);
        drawCanvas();
        drawPanel();
        if (expandedMilestone === id) surface.revealMilestone(id);
    }

    function onClick(event) {
        const stage = event.target.closest('[data-stage-toggle]');
        if (stage) return expand(stage.dataset.stageToggle);
        const control = event.target.closest('[data-cultivation]');
        if (!control) return;
        const { cultivation: action, id } = control.dataset;
        if (action === 'select') {
            if (reviewDialog.open) reviewDialog.close();
            if (event.shiftKey) addFocus([id]);
            else select(id, true, false);
        } else if (action === 'canvas') {
            canvas.scrollIntoView({ block: 'start' });
            canvas.focus({ preventScroll: true });
        } else if (action === 'focus') addFocus([id]);
        else if (action === 'brief') openBrief(id);
        else if (action === 'proposal') openProposal(id);
        else if (action === 'facet-idea') editIdea(id, control.dataset.facet);
        else if (action === 'enlarge-art') openIllustration(id);
        else if (action === 'adjacent') {
            const member = projected.profiles.get(id);
            addFocus(projected.paths.get(member.path).members.filter(row =>
                row.role === 'realm' && Math.abs(row.order - member.order) <= 1).map(row => row.id));
        } else if (action === 'expand') {
            expand(id);
            panel.querySelector('[data-cultivation="expand"]')?.focus({ preventScroll: true });
        } else if (action === 'review') {
            reviewDialog.showModal();
            drawReviews();
            document.getElementById('cultivation-issue-type')?.focus();
        } else if (action === 'art') {
            showArt = !showArt;
            drawCanvas();
            drawPanel();
        } else if (action === 'fit-all') {
            path = 'all';
            drawCanvas(true);
        } else if (action === 'fit-path') {
            const item = projected.profiles.get(selected);
            const candidate = projected.paths.get(item?.path ?? item?.id);
            const owner = path === 'all' && candidate && showHistory === (candidate.kind !== 'contemporary') ? candidate.id : path;
            path = owner === 'all' ? toolbar.querySelector('#cultivation-path').options[1]?.value ?? 'all' : owner;
            drawCanvas(true);
        } else if (action === 'reset') surface.reset(path === 'all' ? undefined : path);
        else if (action === 'zoom-in') surface.zoom(1.25);
        else if (action === 'zoom-out') surface.zoom(.8);
    }

    main.addEventListener('change', onChange);
    main.addEventListener('click', onClick);
    panel.addEventListener('click', onClick);
    reviewDialog.addEventListener('change', onChange);
    reviewDialog.addEventListener('click', onClick);
    canvas.addEventListener('keydown', event => {
        const stage = event.target.closest('[data-stage-toggle]');
        if (stage && ['Enter', ' '].includes(event.key)) {
            event.preventDefault();
            expand(stage.dataset.stageToggle);
        }
    });
    return {
        draw, reveal, owns: id => stableIds.has(resolveEntityId(model, id)) || model.cultivationIssues.has(id) || /^local\.cultivation-|^bond\.cultivation-/.test(id),
        label(id) { return projected?.profiles.get(id)?.label ?? (projected?.issues.has(id) ? title(projected.issues.get(id)) : undefined); },
        canShow(id) { return projected?.profiles.has(id) || projected?.issues.has(id); },
        brief(filters, layer, sync, focus, ids, mode, notes) {
            return cultivationBrief(model, cultivationView(model, filters, layer, sync), focus, ids, mode, notes);
        }
    };
}
