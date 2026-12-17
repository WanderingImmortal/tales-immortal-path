import { AUTHORITY, resolveEntityId } from './model.mjs';
import {
    cultivationBrief, cultivationProposal, cultivationView, REALM_FACETS, REVIEW, ROLE, ROUTE_FACETS
} from './cultivation.mjs';

const pathTypes = { contemporary: 'Contemporary', historical: 'Historical', theoretical: 'Theoretical', alternative: 'Alternative' };
const routeTypes = { breakthrough: 'Breakthrough', alternative: 'Alternative route', failure: 'Failure route', recovery: 'Recovery route' };
const proposalTypes = { realm: 'New realm', state: 'Transitional state', substage: 'Substage', route: 'Alternative route' };

export function createCultivation(model, options) {
    const { planning, escape, sourceLinks, buttonEntity, select, addFocus, openBrief, openWork, createLayer, announce } = options;
    const main = document.getElementById('cultivation-view');
    const toolbar = document.getElementById('cultivation-tools');
    const scroll = document.getElementById('cultivation-scroll');
    const ladder = document.getElementById('cultivation-ladders');
    const panel = document.getElementById('cultivation-panel');
    const dialog = document.getElementById('cultivation-editor');
    const form = document.getElementById('cultivation-form');
    const reviews = document.getElementById('cultivation-reviews');
    const stableIds = new Set((model.cultivation?.ladders ?? []).flatMap(path =>
        [path.path, ...path.members.map(row => row.entity), ...path.transitions.map(row => row.id)]
            .map(id => resolveEntityId(model, id))));
    let path = 'all', showHistory = false, showReview = false, issueType = '', reviewSubject, zoom = 100;
    let projected, focus, selected, layer, filters, showLocal, sync, comingFromProposal;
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
    const signals = id => {
        const count = issuesFor(id).length;
        return `${count ? button(`${count} ${count === 1 ? 'issue' : 'issues'}`, 'review-item', id, 'cultivation-issue-button') : ''}
            ${projected.watched.has(id) ? '<span class="tag">Sync review</span>' : ''}`;
    };

    function routeRows(path, item) {
        const routes = path.routes.filter(route => (showLocal || !route.local) && anchor(projected.profiles.get(route.from)) === item.id);
        if (!routes.length) return '';
        return `<ul class="cultivation-routes">${routes.map(route => `<li class="${route.local ? 'cultivation-local' : ''}">
            ${pick(route.id, route.label)} <small>→ ${escape(name(route.to))}</small>
            <span class="cultivation-tags"><span class="tag">${routeTypes[route.kind]}</span>${tags(route)}${signals(route.id)}</span>
        </li>`).join('')}</ul>`;
    }

    function memberCard(item, members, depth = 0) {
        const children = members.filter(member => member.parent === item.id);
        const open = expanded.has(item.id);
        return `<li class="cultivation-member${depth ? ' cultivation-child' : ''}${item.local ? ' cultivation-local' : ''}"
            data-cultivation-card="${escape(item.id)}" data-role="${escape(item.role)}" data-selected="${selected === item.id}">
            <div class="cultivation-card">
                ${button(item.label, 'select', item.id, 'cultivation-member-title')}
                <div class="cultivation-tags">${item.role !== 'realm' ? `<span class="tag">${ROLE[item.role]}</span>` : ''}
                    ${tags(item)}${signals(item.id)}
                    ${focus.ids.includes(item.id) ? '<span class="tag">Focused</span>' : ''}</div>
                ${children.length ? `<button type="button" class="text-button cultivation-expand" data-cultivation="expand"
                    data-id="${escape(item.id)}" aria-expanded="${open}">${open ? 'Hide' : 'Show'} ${children.length} details</button>` : ''}
            </div>
            ${open && children.length ? `<ul>${children.map(child => memberCard(child, members, depth + 1)).join('')}</ul>` : ''}
            ${depth ? '' : routeRows(projected.paths.get(item.path), item)}
        </li>`;
    }

    function drawLadders() {
        const paths = [...projected.paths.values()].filter(item =>
            (showHistory ? item.kind !== 'contemporary' : item.kind === 'contemporary') && (path === 'all' || path === item.id));
        const section = showHistory ? 'Historical & alternative' : 'Contemporary';
        const choices = [...projected.paths.values()].filter(item => (item.kind !== 'contemporary') === showHistory);
        toolbar.innerHTML = `<div class="cultivation-controls">
            <label>Collection<select id="cultivation-section">
                <option value="current" ${showHistory ? '' : 'selected'}>Contemporary</option>
                <option value="history" ${showHistory ? 'selected' : ''}>Historical &amp; alternative</option>
            </select></label>
            <label>Path<select id="cultivation-path">
                <option value="all">All paths</option>
                ${choices.map(item => `<option value="${escape(item.id)}" ${item.id === path ? 'selected' : ''}>${escape(item.label)}</option>`).join('')}
            </select></label>
            <div class="cultivation-control-buttons">
                ${button('−', 'zoom-out', '', 'quiet compact cultivation-zoom-out')}${button(zoom + '%', 'zoom-reset')}
                ${button('+', 'zoom-in', '', 'quiet compact cultivation-zoom-in')}
                ${button(showReview ? 'Hide issue review' : 'Review issues', 'review')}
            </div></div>
            <p class="muted cultivation-guide">${showHistory ? 'Historical records and working proposals. Some paths have no documented order.' :
                'Read each ladder from lower to higher. Position belongs to its own path and carries no cross-path power ranking.'}</p>`;
        toolbar.querySelector('.cultivation-zoom-out').setAttribute('aria-label', 'Zoom out');
        toolbar.querySelector('.cultivation-zoom-in').setAttribute('aria-label', 'Zoom in');
        ladder.dataset.zoom = zoom;
        ladder.dataset.single = String(paths.length === 1);
        ladder.dataset.historical = String(showHistory);
        ladder.innerHTML = paths.map(item => {
            const members = item.members.filter(member => !member.local || showLocal);
            const root = members.filter(member => !member.parent || member.parent === item.id).sort((a, b) =>
                (a.order ?? Infinity) - (b.order ?? Infinity) || a.label.localeCompare(b.label));
            return `<article class="cultivation-lane" aria-label="${escape(item.label)}">
                <header class="cultivation-lane-heading">
                    <h2>${pick(item.id, item.label)}</h2>
                    ${showHistory ? `<span class="tag">${pathTypes[item.kind]}</span>` : ''}
                    ${signals(item.id)}
                    ${button('Focus path', 'focus', item.id, 'text-button')}
                </header>
                ${item.coverage === 'unknown' ? '<p class="missing">Progression unspecified.</p>' : ''}
                ${item.coverage === 'excerpt' ? '<p class="muted">Scoped progression record</p>' : ''}
                ${root.length ? `<ol class="cultivation-steps">${root.map(member => memberCard(member, members)).join('')}</ol>` : ''}
                ${item.coverage !== 'unknown' && !root.length ? '<p class="missing">No positions match these filters.</p>' : ''}
            </article>`;
        }).join('') || '<p class="empty-state">No cultivation profiles match these filters.</p>';
        document.getElementById('projection-count').textContent = showHistory ? section :
            `${paths.reduce((total, item) => total + item.members.filter(member => member.runtimeIndex !== undefined).length, 0)} named realm positions visible`;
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

    const backToLadder = () => button('Back to ladder', 'ladder', '', 'text-button cultivation-back');

    function issueDetail(issue) {
        const deps = projected.dependencies(issue);
        return `<header class="profile-header">${backToLadder()}<span class="tag" data-review-kind="${issue.category}">${REVIEW[issue.category]}</span>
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

    function drawPanel() {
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
        const local = layer.attached(item.id).filter(row => row.text || row.target ||
            layer.records.has(item.id));
        panel.innerHTML = `<header class="profile-header">${backToLadder()}<span class="micro">${escape(isPath ? pathTypes[item.kind] :
            isRoute ? routeTypes[item.kind] : ROLE[item.role])}</span>
            <h2 tabindex="-1">${escape(item.label)}</h2>
            ${isRoute ? `<div class="cultivation-route-endpoints">${pick(item.from, name(item.from))} → ${pick(item.to, name(item.to))}</div>` : ''}
            <div class="cultivation-tags">${tags(item)}${projected.watched.has(item.id) ? '<span class="tag">Sync review</span>' : ''}</div>
            <div class="profile-actions">
                ${button('Add to focus', 'focus', item.id)}
                ${adjacent?.length > 1 ? button('Focus adjacent realms', 'adjacent', item.id) : ''}
                ${button('Discussion brief', 'brief', item.id)}
                <button type="button" class="quiet compact" data-attach="${escape(item.id)}">Attach idea or context</button>
                ${button('New proposal', 'proposal', item.id)}
            </div></header>
            ${item.description ? `<p class="cultivation-local cultivation-local-text">${escape(item.description)}</p>` : ''}
            ${isPath && item.coverage === 'unknown' ? '<p class="missing">Progression unspecified.</p>' : ''}
            ${isPath ? item.evidence.filter(claim => !Object.values(facetClaims).flat().some(row => row.id === claim.id)).map(cardClaim).join('') : ''}
            ${Object.entries(groups).map(([key, heading]) => `<details class="cultivation-facet profile-section" ${key === 'nature' || key === 'commitment' || isRoute && key === 'requirements' ? 'open' : ''}>
                <summary>${heading}</summary>${facetClaims[key]?.length ? facetClaims[key].map(cardClaim).join('') :
                    '<p class="missing">Unspecified in the available evidence.</p>'}</details>`).join('')}
            ${connected.length ? `<section class="profile-section"><h3>Breakthroughs</h3>${connected.map(route => pick(route.id, route.label)).join('')}</section>` : ''}
            <section class="profile-section"><h3>Issues</h3>${issueButtons(issuesFor(item.id)) || '<p class="missing">No issues in this view.</p>'}</section>
            ${local.length ? `<section class="profile-section"><h3>Local proposals &amp; ideas</h3>${local.map(row => buttonEntity(row.id, row.text?.slice(0,100) || row.label)).join('')}</section>` : ''}
            ${item.local ? `<section class="profile-section"><button class="text-button" type="button" data-cultivation-record="${escape(item.id)}">Edit local proposal</button></section>` : ''}`;
        return true;
    }

    function drawReviews() {
        reviews.hidden = !showReview;
        if (!showReview) return;
        const issueRows = reviewSubject ? issuesFor(reviewSubject) : [...projected.issues.values()].filter(issue =>
            path === 'all' || issue.subjects.some(id => id === path || projected.profiles.get(id)?.path === path));
        reviews.innerHTML = `<header class="section-title"><h2>Cultivation issue review</h2>
            <label>Issue type<select id="cultivation-issue-type"><option value="">All types</option>
            ${Object.entries(REVIEW).map(([key, label]) => `<option value="${key}" ${key === issueType ? 'selected' : ''}>${label}</option>`).join('')}</select></label></header>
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
        comingFromProposal = true;
        openWork();
        select(proposal.id, true);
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
        drawLadders();
        drawReviews();
        return drawPanel();
    }

    function reveal(id, scrollToCard) {
        const item = projected?.profiles.get(id);
        if (!item || projected.issues.has(id)) return;
        const owner = projected.paths.get(item.path ?? item.id);
        if (!owner) return;
        if (showHistory !== (owner.kind !== 'contemporary')) path = 'all';
        showHistory = owner.kind !== 'contemporary';
        if (path !== 'all' && path !== owner.id) path = owner.id;
        for (let parent = item.parent; parent; parent = projected.profiles.get(parent)?.parent) expanded.add(parent);
        drawLadders();
        drawReviews();
        if (scrollToCard || comingFromProposal) {
            const card = ladder.querySelector(`[data-cultivation-card="${CSS.escape(item.id)}"]`);
            if (card && !matchMedia('(max-width: 760px)').matches) {
                const bounds = card.getBoundingClientRect(), window = scroll.getBoundingClientRect();
                if (bounds.top < window.top || bounds.bottom > window.bottom) scroll.scrollTop += bounds.top - window.top - 10;
            }
        }
        comingFromProposal = false;
    }

    function onChange(event) {
        const field = event.target;
        if (field.id === 'cultivation-section') {
            showHistory = field.value === 'history';
            path = 'all';
        } else if (field.id === 'cultivation-path') { path = field.value; reviewSubject = undefined; }
        else if (field.id === 'cultivation-issue-type') issueType = field.value;
        else return;
        drawLadders();
        drawReviews();
        document.getElementById(field.id)?.focus();
    }

    function onClick(event) {
        const control = event.target.closest('[data-cultivation]');
        if (!control) return;
        const { cultivation: action, id } = control.dataset;
        if (action === 'select') {
            if (event.shiftKey) addFocus([id]);
            else select(id, true);
            return;
        }
        if (action === 'ladder') {
            scroll.scrollIntoView({ block: 'start' });
            scroll.focus({ preventScroll: true });
            return;
        }
        if (action === 'focus') return addFocus([id]);
        if (action === 'brief') return openBrief(id);
        if (action === 'proposal') return openProposal(id);
        if (action === 'adjacent') {
            const member = projected.profiles.get(id);
            return addFocus(projected.paths.get(member.path).members.filter(row =>
                row.role === 'realm' && Math.abs(row.order - member.order) <= 1).map(row => row.id));
        }
        if (action === 'expand') {
            if (!expanded.delete(id)) expanded.add(id);
        } else if (action === 'review' || action === 'review-item') {
            showReview = action === 'review-item' || !showReview;
            reviewSubject = action === 'review-item' ? id : undefined;
            if (action === 'review-item') {
                issueType = '';
                select(id, true);
                return;
            }
        } else if (action === 'zoom-in') zoom = Math.min(120, zoom + 10);
        else if (action === 'zoom-out') zoom = Math.max(60, zoom - 10);
        else if (action === 'zoom-reset') zoom = 100;
        drawLadders();
        drawReviews();
        const root = action === 'expand' ? ladder : toolbar;
        root.querySelector(`[data-cultivation="${action}"][data-id="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
    }

    main.addEventListener('change', onChange);
    main.addEventListener('click', onClick);
    panel.addEventListener('click', onClick);
    scroll.addEventListener('keydown', event => {
        if (event.target !== scroll) return;
        const offsets = { ArrowLeft: [-80, 0], ArrowRight: [80, 0], ArrowUp: [0, -80], ArrowDown: [0, 80] };
        if (offsets[event.key]) {
            event.preventDefault();
            scroll.scrollBy(...offsets[event.key]);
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
