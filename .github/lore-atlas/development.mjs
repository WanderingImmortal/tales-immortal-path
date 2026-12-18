import { CHALLENGE, ROUTE_FACETS } from './cultivation.mjs';
import { AUTHORITY, KIND_LABEL, groupOf, isTechnique } from './model.mjs';
import { bucket, buckets, references, statuses } from './workshop.mjs';
import { isHistorical } from './chronology.mjs';

const el = id => document.getElementById(id);
const names = { local:'entity', bond:'connection', idea:'idea' };
const prefix = row => row.id.split('.')[0];
const summary = value => value.length > 90 ? value.slice(0,87) + '…' : value;
const byLabel = (a,b) => a[1].localeCompare(b[1]);

export function createDevelopment({ planning, escape, sourceLinks, select, remove, map, connect, prompt, locate, announce, techniqueWorkshop }) {
    let layer, selected, focus, view, draft, attachments;
    let tab = 'idea', query = {};
    const editor = el('editor'), form = el('edit-record');
    const options = (pairs, current, placeholder) =>
        (placeholder ? `<option value="">${escape(placeholder)}</option>` : '') +
        pairs.map(([id,label]) => `<option value="${escape(id)}" ${id === current ? 'selected' : ''}>${escape(label)}</option>`).join('');
    const statusChoices = statuses.map(s => [s,s]);
    const profiles = kind => [...(kind ? layer.geography : layer.profiles).values()].filter(e => !kind || e.kind === kind)
        .map(e => [e.id,e.label + (e.local ? ' · Local' : '')]).sort(byLabel);
    const pick = (key, label, pairs, current, placeholder, required = false) => {
        if (current && !pairs.some(([id]) => current === id)) pairs.push([current,layer.label(current)]);
        return `<label>${label}<select name="${key}" ${required ? 'required' : ''}>${options(pairs,current,placeholder)}</select></label>`;
    };
    const inspect = (id, name = layer.label(id)) => layer.lookup(id)
        ? `<button class="entity-link" data-inspect="${escape(layer.resolve(id))}">${escape(summary(name))} ›</button>`
        : `<small>${escape(name)}</small>`;
    const attach = id => `<button class="focus-button" data-attach="${escape(id)}">+ Attach idea</button>`;
    const start = id => view === 'graph'
        ? `<button class="focus-button" data-connect="${escape(id)}">Connect from here</button>`
        : `<button class="focus-button" data-connect-editor="${escape(id)}">+ Connect profile</button>`;
    function related(id) {
        const rows = layer.attached(id).filter(row => row.text || row.target);
        if (!rows.length) return '';
        return `<section class="local-section"><h3>Local work · ${rows.length}</h3>${rows.map(row =>
            `<div><small>${row.status ?? 'Working connection'}</small>${inspect(row.id)}</div>`).join('')}</section>`;
    }
    function inspector(id) {
        const row = layer.lookup(id);
        if (!row) return '<p class="empty-state">Unavailable in this view. Check authority and knowledge filters.</p>';
        const local = layer.records.has(id);
        const active = focus.ids.includes(id);
        const title = row.text ? 'Author idea' : row.kind ? 'Local ' + groupOf(row) : row.events ? 'Indexed sequence' :
            local ? 'Local connection' : 'Indexed relationship';
        const refs = row.events ?? references(row);
        const warnings = layer.warnings.get(id) ?? [];
        const direction = row.target && !(row.directed === false || row.qualifiers?.symmetric);
        return `<div class="profile-header work-profile">
            <span class="tag authority">${escape(title)}</span>
            <h2 tabindex="-1">${escape(row.label ?? row.status)}</h2>
            ${local ? '<small>Local only · No lore approval</small>' : `<small>${escape(AUTHORITY[row.disposition] ?? 'Sourced membership')}</small>`}
            ${row.breakthrough ? `<p class="muted">${escape(ROUTE_FACETS[row.breakthrough.facet])}${row.breakthrough.challenge ?
                ' · Proposed ' + escape(CHALLENGE[row.breakthrough.challenge]) : ''}</p>` : ''}
            <p>${escape(row.text ?? row.description ?? row.qualifiers?.note)}</p>
            ${warnings.map(w => `<p class="history-warning">${escape(w)}</p>`).join('')}
            <button class="focus-button" data-action="toggle-selected-focus" aria-pressed="${active}">${active ? '✓ In focus' : '+ Add to focus'}</button>
            ${row.text ? '' : attach(id)}
            <button class="focus-button" data-brief>Discussion brief</button>
            ${row.kind ? start(id) : ''}
            ${isTechnique(layer.profiles.get(id)) ? techniqueWorkshop.buttonsFor(id) : ''}
            ${row.events ? `<button class="focus-button" data-history-kind="sequence" data-history-id="${escape(id)}">Open timeline</button>` :
                row.target || row.kind ? '<button class="focus-button" data-map>Show on graph</button>' : ''}
            ${isHistorical(row) ? '<button class="focus-button" data-locate>Open on canvas</button>' : ''}
            </div>
            <div class="profile-body">
            ${refs.length ? `<section class="local-section"><h3>${row.target ? direction ? 'From → To' : 'Undirected' : row.events ? 'Events' : 'Attachments'}</h3>
                ${refs.map(ref => inspect(ref)).join('')}</section>` : row.text ? '<small>General workspace</small>' : ''}
            ${!local ? sourceLinks(row.evidence.map(e => e.source)) : ''}
            ${related(id)}
            ${local ? `<div class="record-actions"><button class="quiet compact" data-edit>Edit ${names[prefix(row)]}</button>
                <button class="text-button" data-delete>Delete</button></div>` : ''}</div>`;
    }

    function inbox() {
        if (query.entity && !layer.profiles.has(query.entity)) query.entity = '';
        const counts = [...layer.records.values()];
        const designs = techniqueWorkshop.inboxRows();
        const tabs = Object.entries({ idea:'Ideas', local:'Entities', bond:'Connections', design:'Designs' }).map(([key,label]) =>
            `<button data-tab="${key}" aria-pressed="${tab === key}">${label} <small>${key === 'design' ? designs.length :
                counts.filter(row => prefix(row) === key).length}</small></button>`).join('');
        const nav = `<nav class="inbox-tabs" aria-label="Local material">${tabs}</nav>`;
        if (tab === 'design') {
            const matches = designs.filter(row => (!query.status || row.status === query.status) &&
                (!query.focus || focus.ids.includes(row.entity) || (row.source && focus.ids.includes(layer.resolve(row.source.id)))));
            el('projection-count').textContent = matches.length + ' technique designs shown';
            el('inbox').innerHTML = nav + `<div class="inbox-filters">
                ${pick('status','Status',statusChoices,query.status,'All statuses')}
                <label class="check-label"><input type="checkbox" name="focus" ${query.focus ? 'checked' : ''}> Related to current focus</label>
                </div><div class="inbox-list">${matches.map(row => `<button type="button" class="inbox-row" data-tech-work="open" data-tech-value="${escape(row.entity)}">
                    <span class="tag" data-status="${statuses.indexOf(row.status)}">${escape(row.status)}</span>
                    <span><strong>${escape(layer.label(row.entity))}</strong><small>${row.nodes.length} components · ${row.edges.length} connections</small></span>
                    <span aria-hidden="true">›</span></button>`).join('') || '<div class="inbox-empty"><h2>No matching designs</h2></div>'}</div>
                <button type="button" class="primary compact" data-tech-work="new">+ New design</button>`;
            return;
        }
        const rows = [...counts].reverse().filter(row => prefix(row) === tab && layer.matches(row,query,focus.ids));
        el('projection-count').textContent = rows.length + ' shown · ' + (layer.unrestricted ? 'All knowledge and authority' : 'Limited by knowledge and authority');
        el('inbox').innerHTML = nav + `<div class="inbox-filters">
            ${tab === 'idea' ? pick('status','Status',statusChoices,query.status,'All statuses') : ''}
            ${tab === 'local' ? pick('kind','Entity type',[['technique','Techniques & inheritances']],query.kind,'All types') : ''}
            ${pick('entity','Entity',profiles(),query.entity,'All entities')}
            ${pick('region','Region',profiles('region'),query.region,'All regions')}
            ${pick('era','Era',profiles('era'),query.era,'All eras')}
            </div>
            <div class="section-title"><label class="check-label"><input type="checkbox" name="focus" ${query.focus ? 'checked' : ''}> Related to current focus</label>
                <button class="text-button" data-clear>Clear filters</button></div>
            <div class="inbox-list">${rows.map(row => {
                const refs = references(row).map(layer.label);
                const type = row.status ?? (row.kind ? groupOf(row) : row.directed ? 'Directed' : 'Undirected');
                return `<button class="inbox-row" aria-pressed="${selected === row.id}" data-inspect="${row.id}">
                    <span class="tag" data-status="${statuses.indexOf(type)}">${escape(type)}</span>
                    <span><strong>${escape(summary(row.text ?? row.label))}</strong>
                    <small>${escape(summary(refs.join(row.directed ? ' → ' : ' · ') || 'General workspace'))}</small></span>
                    ${layer.warnings.has(row.id) ? '<span class="history-warning">Review</span>' : '<span aria-hidden="true">›</span>'}</button>`;
            }).join('') || `<div class="inbox-empty"><h2>No matching ${tab === 'local' ? 'entities' : names[tab] + 's'}</h2>
                <p>Start a local ${names[tab]} or check the filters. All authority and all knowledge reveal missing references.</p>
                <button class="primary compact" data-new="${tab}">Create ${names[tab]}</button></div>`}</div>`;
    }

    function drawAttachments() {
        el('attachments').innerHTML = attachments.map((id,i) =>
            `<span class="focus-chip">${escape(layer.label(id))}${draft.breakthrough?.route === id ? '' :
                `<button type="button" data-detach="${i}" aria-label="Remove attachment">×</button>`}</span>`).join('')
            || '<small>General workspace · No attachments</small>';
    }
    function suggestions() {
        const input = el('attach-search');
        const terms = input.value.trim().toLowerCase().split(/\s+/);
        const choices = [];
        if (input.value.trim()) {
            for (const map of [layer.profiles,layer.sequences,layer.links]) {
                for (const [id,row] of map) {
                    const label = layer.label(id);
                    const type = (row.local ? 'Local ' : '') + (row.kind ? groupOf(row) : row.target ? 'Relationship' : 'Sequence');
                    const text = (label + ' ' + type).toLowerCase();
                    if (terms.every(term => text.includes(term)) && !attachments.some(ref => layer.resolve(ref) === id)) {
                        choices.push(`<button type="button" data-add="${escape(id)}">${escape(label)} <small>${escape(type)}</small></button>`);
                    }
                }
            }
        }
        el('suggestions').innerHTML = choices.slice(0,40).join('') || (input.value.trim() ? '<p class="muted">No matching attachments.</p>' : '');
        el('suggestions').hidden = !input.value.trim();
    }
    function edit(type, row = {}) {
        draft = { type, id:row.id, breakthrough:row.breakthrough };
        attachments = [...row.attachments ?? []];
        el('editor-title').textContent = (row.id ? 'Edit ' : 'New ') + names[type];
        const title = `<label>Working ${type === 'bond' ? 'label' : 'name'}<input name="label" maxlength="100" required value="${escape(row.label)}" autofocus></label>`;
        const description = `<label>${type === 'bond' ? 'Explanation & notes' : 'Description'} · optional<textarea name="description" rows="4" maxlength="20000">${escape(row.description)}</textarea></label>`;
        const types = Object.entries(KIND_LABEL).map(([kind,label]) => [kind, label.toLowerCase() === kind ? label : label + ' · ' + kind]);
        const scope = row.breakthrough;
        const breakthrough = scope ? `<p class="muted">${escape(layer.label(scope.route))} · ${escape(ROUTE_FACETS[scope.facet])}</p>
            ${scope.facet === 'trial' ? pick('challenge','Proposed challenge type',Object.entries(CHALLENGE),scope.challenge,'Unspecified') : ''}` : '';
        const body = type === 'idea' ?
            `${breakthrough}<label>Idea or question<textarea name="text" rows="5" maxlength="20000" required autofocus placeholder="What would you like to explore?">${escape(row.text)}</textarea></label>
            ${pick('status','Status',statusChoices,row.status)}
            <label>Attach to…<input type="search" id="attach-search" placeholder="Search entities, sequences or relationships" autocomplete="off"></label>
            <div id="suggestions" class="search-results" hidden></div><div id="attachments" class="session-members"></div>
            ${focus.ids.some(id => layer.lookup(id) && !layer.records.get(id)?.text) ?
                '<button type="button" class="text-button" data-add-focus>Attach visible focus items</button>' : ''}` :
            type === 'local' ? `${title}${pick('kind','Entity type',types,row.kind ?? 'person')}
            <div class="form-row">${pick('region','Region',profiles('region'),row.region,'Unassigned')}${pick('era','Era',profiles('era'),row.era,'Unassigned')}</div>${description}` :
            `${title}<div class="form-row">${pick('subject','From',profiles(),row.subject,'Choose profile…',true)}${pick('target','To',profiles(),row.target,'Choose profile…',true)}</div>
            <label class="check-label"><input type="checkbox" name="directed" ${row.directed ? 'checked' : ''}> Show direction from first to second</label>${description}`;
        form.innerHTML = body + `<p class="history-warning" role="alert" id="editor-error"></p><div class="dialog-actions">
            <button type="button" class="quiet" data-action="close-dialog">Cancel</button>
            <button class="primary" type="submit">Save ${names[type]}</button></div>`;
        if (type === 'idea') drawAttachments();
        editor.showModal();
    }
    form.addEventListener('input', e => { if (e.target.id === 'attach-search') suggestions(); });
    form.addEventListener('keydown', e => {
        if (e.target.id === 'attach-search' && e.key === 'Enter') {
            e.preventDefault();
            el('suggestions').querySelector('button')?.click();
        }
    });
    form.addEventListener('submit', e => {
        e.preventDefault();
        const { type, id, breakthrough } = draft;
        const row = { ...Object.fromEntries(new FormData(form)), id:id ?? type + '.' + crypto.randomUUID() };
        const error = message => { el('editor-error').textContent = message; };
        if (!(row.text ?? row.label).trim()) return error('Enter some text before saving.');
        if (type === 'idea') {
            if (attachments.length > 100) return error('Choose up to 100 attachments.');
            row.attachments = attachments;
            if (breakthrough) row.breakthrough = {
                route: breakthrough.route, facet: breakthrough.facet, ...(row.challenge && { challenge: row.challenge })
            };
            delete row.challenge;
        }
        if (type === 'bond') {
            if (layer.resolve(row.subject) === layer.resolve(row.target)) return error('Choose two different profiles.');
            row.directed = !!row.directed;
        }
        const work = planning.work;
        if (type === 'local' && !isTechnique({ ...row, local:true }) && work.designs.some(item => item.entity === row.id)) {
            return error('Choose a technique, Canon, Scripture or inheritance for a workshop design.');
        }
        if (type === 'local' && !isHistorical(row) && [...work.layouts,...work.proposals].some(p => p.event === row.id || p.target === row.id)) {
            return error('This event has canvas work. Remove its layouts and proposals before changing its type.');
        }
        row.basis = layer.basis(row);
        const key = buckets[type];
        const rows = id ? work[key].map(r => r.id === id ? row : r) : [...work[key], row];
        if (!planning.commit({ ...work, [key]:rows })) return error('Save failed. Check workspace limits and browser storage.');
        editor.close();
        if (type === 'idea' && view !== 'inbox') announce(id ? 'Idea updated' : 'Idea saved in Inbox');
        if (view === 'inbox') { tab = type; if (!id) query = {}; }
        if (view === 'graph' && type !== 'idea' && !id) map(row.id, type === 'local');
        else if (view === 'inbox' || id) select(row.id,true);
        else if (type === 'local' && isHistorical(row)) locate(row.id);
        else if (type !== 'idea') select(row.id,true);
    });

    el('inbox').addEventListener('change', ({ target }) => {
        query[target.name] = target.type === 'checkbox' ? target.checked : target.value;
        inbox();
        el('inbox').querySelector('[name="' + target.name + '"]').focus();
    });
    document.addEventListener('click', event => {
        const b = event.target.closest('button');
        if (!b) return;
        const d = b.dataset;
        if (d.new) edit(d.new, { kind: d.newKind || undefined });
        if (d.attach) edit('idea',{ attachments:[d.attach] });
        if (d.connect) connect(d.connect);
        if (d.connectEditor) edit('bond', { subject: d.connectEditor });
        if ('addFocus' in d) {
            const visible = focus.ids.filter(id => layer.lookup(id) && !layer.records.get(id)?.text);
            attachments = [...new Set([...attachments,...visible])];
            drawAttachments();
            suggestions();
        }
        if (d.add) {
            attachments.push(d.add);
            el('attach-search').value = '';
            suggestions();
            drawAttachments();
            el('attach-search').focus();
        }
        if ('detach' in d) { attachments.splice(Number(d.detach),1); drawAttachments(); suggestions(); }
        if (d.tab || 'clear' in d) { tab = d.tab ?? tab; query = {}; inbox(); }
        if (d.inspect) select(d.inspect,true);
        if ('edit' in d) edit(selected.split('.')[0],layer.records.get(selected));
        if ('brief' in d) prompt();
        if ('locate' in d) locate(selected);
        if ('map' in d) map(selected);
        if ('delete' in d) {
            const key = bucket(selected), work = planning.work;
            const hasDesign = work.designs.some(row => row.entity === selected);
            const message = hasDesign ? 'Delete this profile and its workshop design? Links from other designs will remain for review.' :
                'Delete this local record? References will remain for review under All recorded knowledge and All authority levels.';
            if (confirm(message) && planning.commit({ ...work, [key]:work[key].filter(r => r.id !== selected),
                designs: work.designs.filter(row => row.entity !== selected) })) remove(selected);
        }
    });
    return {
        draw(state) {
            ({layer, selected, focus, view} = state);
            if (view === 'inbox') inbox();
        },
        edit, inspector, related, attach, start
    };
}
