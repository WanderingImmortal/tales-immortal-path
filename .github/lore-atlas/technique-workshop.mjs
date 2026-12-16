import { AUTHORITY, groupOf, isTechnique } from './model.mjs';
import { statuses } from './workshop.mjs';
import { componentTypes, connectionTypes, describeClaim, designStates, newComponent, newDesign, replaceDesign,
    reviewDesign, techniqueBrief, techniqueDesigns, techniqueKind, templates } from './technique-design.mjs';
import { createTechniqueSurface } from './technique-surface.mjs';

const el = id => document.getElementById(id);
const makeId = prefix => prefix + '.' + crypto.randomUUID();
const localKinds = [['technique', 'Technique'], ['canon', 'Canon'], ['scripture', 'Scripture'], ['inheritance', 'Inheritance']];
const asChoices = values => values.map(value => [value, value]);
const isDone = status => ['Resolved', 'Discarded'].includes(status);

export function createTechniqueWorkshop(model, { planning, escape, announce, download, sourceLinks, open, showPanel,
    showProfile, toggleFocus, openBrief }) {
    const pane = el('technique-workshop'), panel = el('technique-panel');
    const form = el('technique-editor-form'), editor = el('technique-editor');
    let layer, focus, filters, visible = new Map();
    let active, selected, draft, refs;
    const design = () => visible.get(active);
    const stored = () => planning.work.designs.find(row => row.entity === active);
    const button = (action, label, cls = 'quiet compact', value = '') =>
        `<button type="button" class="${cls}" data-tech-work="${action}" data-tech-value="${escape(value)}">${escape(label)}</button>`;
    const option = (value, label, current) =>
        `<option value="${escape(value)}"${value === current ? ' selected' : ''}>${escape(label)}</option>`;
    const pick = (name, label, pairs, current, extra = '') => `<label>${label}<select name="${name}" ${extra}>
        ${pairs.map(([id, text]) => option(id, text, current)).join('')}</select></label>`;
    const input = (name, label, value, extra = '') =>
        `<label>${label}<input name="${name}" value="${escape(value)}" maxlength="100" ${extra}></label>`;
    const textarea = (name, label, value, placeholder = '') =>
        `<label>${label}<textarea name="${name}" rows="3" maxlength="20000" placeholder="${escape(placeholder)}">${escape(value)}</textarea></label>`;
    const refFor = id => ({ id, basis: layer.referenceBasis(id) });
    const surface = createTechniqueSurface(el('technique-surface'), {
        select(id) { inspect(id); },
        zoom(value) { el('technique-zoom').textContent = value + '%'; },
        move(id, position) {
            if (!moveNode(id, position)) drawCanvas();
        }
    });

    function inspect(id, reveal = true) {
        selected = id;
        drawCanvas();
        showPanel(reveal);
    }

    function drawCanvas() {
        if (!design()) return;
        surface.update({ ...design(), nodes: design().nodes.map(node => ({
            ...node,
            indexed: node.refs.some(ref => layer.reference(ref.id) && !layer.reference(ref.id).local),
            local: node.refs.some(ref => layer.reference(ref.id)?.local)
        })) }, selected);
        drawPanel();
    }

    function referenceRow(ref, manage = false) {
        const item = layer.reference(ref.id);
        const warnings = layer.referenceWarnings(ref);
        if (!item) return `<div class="tech-reference"><small>${escape(warnings.join(' · '))}</small>
            ${manage ? button('remove-ref', 'Remove reference', 'text-button', ref.id) : ''}</div>`;
        const review = warnings.map(w => `<small class="history-warning">${escape(w)}</small>`).join('');
        const heading = item.local ? 'Local proposal' : 'Indexed evidence';
        const detail = item.object ? `<p>${escape(describeClaim(item, layer))}</p>
            <small>${escape(AUTHORITY[item.disposition])} · ${escape(item.truth)} · ${escape(item.visibility.level)}</small>
            ${sourceLinks(item.evidence.map(pin => pin.source))}
            ${button('profile', 'Inspect source profile', 'text-button', item.subject)}`
            : button('profile', layer.label(item.id) + ' ›', 'entity-link', item.id);
        const linkedDesign = item.object ? '' : buttonsFor(item.id, true);
        const focusId = item.object ? item.subject : item.id;
        return `<div class="tech-reference" data-evidence-kind="${item.local ? 'local' : 'indexed'}"><small>${heading}</small>${detail}${review}
            <div class="tech-actions">${manage ? button('remove-ref', 'Remove reference', 'text-button', ref.id) +
                (warnings.length ? button('recheck-ref', 'Refresh reference pin', 'text-button', ref.id) : '')
                : linkedDesign + button('focus', focus.ids.includes(focusId) ? 'Remove from focus' : '+ Add to focus', 'text-button', focusId)}</div></div>`;
    }

    function drawPanel() {
        if (!design()) { panel.innerHTML = ''; return; }
        const row = design();
        const node = row.nodes.find(item => item.id === selected);
        const edge = row.edges.find(item => item.id === selected);
        if (node) {
            panel.innerHTML = `<div class="profile-header"><span class="tag authority">${escape(node.state)}</span>
                <h2 tabindex="-1">${escape(node.title)}</h2><small>${escape(node.type)}${node.unfinished ? ' · Unfinished' : ''}</small>
                <p class="tech-note">${escape(node.description)}</p>
                <div class="tech-actions">${button('edit-node', 'Edit component')}${button('delete-node', 'Delete', 'text-button')}</div>
            </div><div class="profile-body">
                <h3>Move component</h3>
                <div class="tech-actions" aria-label="Move component">${['Left', 'Up', 'Down', 'Right'].map(direction =>
                    button('nudge', direction, 'quiet compact', direction)).join('')}</div>
                <section class="local-section"><h3>References</h3>
                ${node.refs.map(ref => referenceRow(ref)).join('') || '<small>Add references when editing this component.</small>'}</section>
                ${button('design-panel', 'Back to design', 'text-button')}
            </div>`;
        } else if (edge) {
            const name = id => row.nodes.find(node => node.id === id).title;
            panel.innerHTML = `<div class="profile-header"><span class="tag authority">${escape(edge.state)}</span><h2 tabindex="-1">${escape(edge.label)}</h2>
                <p>${escape(name(edge.from))} → ${escape(name(edge.to))}</p><p class="tech-note">${escape(edge.notes)}</p>
                <div class="tech-actions">${button('edit-edge', 'Edit connection')}${button('delete-edge', 'Delete', 'text-button')}</div></div>
                <div class="profile-body">${button('design-panel', 'Back to design', 'text-button')}</div>`;
        } else {
            const profile = layer.profiles.get(row.entity);
            const attached = layer.attached(row.entity);
            panel.innerHTML = `<div class="profile-header"><span class="tag authority">${escape(row.status)}</span><h2 tabindex="-1">${escape(profile.label)}</h2>
                <small>${escape(techniqueKind(profile))}${row.classification ? ' · ' + escape(row.classification) : ''}</small>
                ${profile.description ? `<p class="tech-note">${escape(profile.description)}</p>` : ''}
                <div class="tech-actions">${button('edit-design', 'Edit design details')}
                ${button('profile', 'Working profile', 'text-button', profile.id)}
                ${button('focus', focus.ids.includes(profile.id) ? 'Remove from focus' : '+ Add to focus', 'text-button', profile.id)}</div></div>
                <div class="profile-body">
                ${row.source ? `<section class="local-section"><h3>Indexed starting point</h3>${referenceRow(row.source)}
                    ${layer.referenceWarnings(row.source).length && layer.reference(row.source.id)
                        ? button('recheck-source', 'Refresh source pin', 'text-button') : ''}</section>` : ''}
                <section class="local-section"><h3>Ideas &amp; relationships</h3>
                ${attached.map(item => `<button type="button" class="entity-link" data-inspect="${escape(item.id)}">${escape(layer.label(item.id))} ›</button>`).join('')}
                <div class="tech-actions"><button type="button" class="quiet compact" data-attach="${escape(profile.id)}">+ New idea</button>
                ${button('attach-idea', 'Attach existing idea')}
                <button type="button" class="text-button" data-connect-editor="${escape(profile.id)}">Connect profile</button></div></section></div>`;
        }
    }

    function designSummary() {
        const list = [...visible.values()].reverse().sort((a, b) => Number(isDone(a.status)) - Number(isDone(b.status)));
        return list.length ? `<div class="tech-design-list">${list.map(row =>
            `<article><span class="micro">${escape(row.status)}</span><h2>${escape(layer.label(row.entity))}</h2>
                <p>${row.nodes.length} components · ${row.edges.length} connections</p>
                ${button('open', 'Resume design', 'quiet compact', row.entity)}</article>`).join('')}</div>`
            : '<p class="muted">Add a working name or a sentence to start a design.</p>';
    }

    function draw(state) {
        ({ layer, focus, filters } = state);
        visible = techniqueDesigns(planning.work, layer);
        const row = design();
        if (state.view !== 'workshop') return;
        el('technique-designer').hidden = !row;
        el('technique-home').innerHTML = row ? '' : `<div class="tech-actions">${button('new', '+ New design', 'primary')}
            <button type="button" class="text-button" data-view="techniques">Browse techniques</button></div>${designSummary()}`;
        el('technique-active').innerHTML = option('', 'All designs', row ? active : '') + [...visible.values()]
            .map(item => option(item.entity, layer.label(item.entity), active)).join('');
        el('projection-count').textContent = row ? layer.label(active) + ' · ' + row.status : 'Local technique designs';
        if (!row) {
            panel.innerHTML = '';
            return;
        }
        if (!row.nodes.concat(row.edges).some(item => item.id === selected)) selected = null;
        const issues = reviewDesign(row, layer);
        const names = new Map(row.nodes.map(node => [node.id, node.title]));
        const review = el('technique-review').open;
        const contents = el('technique-items').open;
        el('technique-review').innerHTML = `<summary>Review${issues.length ? ' · ' + issues.length : ''}</summary>
            ${issues.length ? `<ul>${issues.map(issue => `<li><small>${escape(issue.kind)}</small>
                ${button('select', issue.text, 'entity-link', issue.id)}</li>`).join('')}</ul>`
                : '<p class="muted">No review items under the current filters.</p>'}`;
        el('technique-review').open = review;
        el('technique-items').innerHTML = `<summary>Components &amp; connections · ${row.nodes.length + row.edges.length}</summary>
            <ul>${row.nodes.map(node => `<li><small>${escape(node.type)}</small>
                ${button('select', node.title, 'entity-link', node.id)}</li>`).join('')}
            ${row.edges.map(edge => `<li><small>${escape(edge.label)}</small>
                ${button('select', names.get(edge.from) + ' → ' + names.get(edge.to), 'entity-link', edge.id)}</li>`).join('')}</ul>`;
        el('technique-items').open = contents;
        el('technique-empty').hidden = Boolean(row.nodes.length);
        el('technique-connect').disabled = row.nodes.length < 2;
        drawCanvas();
    }

    function buttonsFor(id, compact = false) {
        const profile = layer.reference(id);
        if (!isTechnique(profile)) return '';
        const klass = compact ? 'text-button' : 'focus-button';
        if (profile.local) return button('open', 'Open in Workshop', klass, profile.id);
        const drafts = [...visible.values()].filter(row => row.source && layer.resolve(row.source.id) === profile.id);
        return drafts.map(row => button('open', 'Workshop · ' + layer.label(row.entity), klass, row.entity)).join('') +
            (compact && drafts.length ? '' : button('from-index', 'Start working proposal', klass, profile.id));
    }

    function saveDesign(next, work = planning.work) {
        return planning.commit(replaceDesign(work, next));
    }
    function moveNode(id, { x, y }) {
        return saveDesign({ ...stored(), nodes: stored().nodes.map(node => node.id === id ? {
            ...node, x: Math.round(x), y: Math.round(y)
        } : node) });
    }
    function launch(id) {
        active = id;
        selected = null;
        open(id);
    }

    function edit(action, row = {}) {
        draft = { action, row };
        refs = [...row.refs ?? []];
        const profile = layer.profiles.get(row.entity ?? (action === 'start' ? row.id : ''));
        const source = action === 'from-index' ? layer.profiles.get(row.id) : null;
        const designEdit = action === 'edit-design';
        const creating = ['new', 'from-index', 'start'].includes(action);
        const titles = { new: 'New technique design', 'from-index': 'New working proposal',
            start: 'Open working technique', 'edit-design': 'Design details',
            'new-node': 'New component', 'edit-node': 'Edit component', 'link-technique': 'Link a technique',
            'new-edge': 'New connection', 'edit-edge': 'Edit connection', 'attach-idea': 'Attach existing idea' };
        el('technique-editor-title').textContent = titles[action];
        let body;
        if (creating || designEdit) {
            const name = profile?.label ?? (source ? source.label.slice(0, 79) + ' · working proposal' : '');
            body = (source ? `<p class="muted">Indexed starting point · ${escape(source.label)}</p>` : '') +
                input('label', 'Working name', name, 'autofocus') +
                textarea('description', 'Author notes', profile?.description, 'Start with a sentence about the art.') +
                `<div class="form-row">${pick('kind', 'Profile type', localKinds, profile?.kind ?? (localKinds.some(([id]) => id === source?.kind) ? source.kind : 'technique'))}
                ${input('classification', 'Classification', row.classification, 'placeholder="e.g. Sect legacy"')}</div>` +
                (designEdit ? pick('status', 'Design status', asChoices(statuses), row.status) :
                    pick('template', 'Starting layout', asChoices([...templates.keys()]), 'Blank canvas'));
        } else if (action === 'link-technique') {
            const options = [...layer.profiles.values()].filter(item => item.id !== active && isTechnique(item))
                .map(item => [item.id, item.label + (item.local ? ' · Local' : ' · Indexed')]).sort((a, b) => a[1].localeCompare(b[1]));
            body = pick('target', 'Technique', [['', 'Choose technique…'], ...options], '', 'required autofocus');
        } else if (action.endsWith('-node')) {
            body = input('title', 'Component title', row.title, 'required autofocus') +
                `<div class="form-row">${pick('type', 'Component type', asChoices([...componentTypes, 'Custom']), !row.type ? 'General note' : componentTypes.includes(row.type) ? row.type : 'Custom')}
                ${pick('state', 'Authoring state', asChoices(designStates), row.state)}</div>` +
                input('custom', 'Custom component type', componentTypes.includes(row.type) ? '' : row.type) +
                textarea('description', 'Component notes', row.description) +
                `<label class="check-label"><input type="checkbox" name="unfinished" ${row.unfinished ? 'checked' : ''}> Mark as unfinished</label>
                <label>Find Atlas evidence<input type="search" id="technique-reference-search" autocomplete="off" placeholder="Profile name, claim text or ID"></label>
                <div id="technique-matches" class="technique-matches" hidden></div><div id="technique-refs"></div>`;
        } else if (action.endsWith('-edge')) {
            const options = [['', 'Choose component…'], ...design().nodes.map(node => [node.id, node.title])];
            body = `<div class="form-row">${pick('from', 'From component', options, row.from ?? selected, 'required autofocus')}
                ${pick('to', 'To component', options, row.to, 'required')}</div>` +
                `<div class="form-row">${pick('relationship', 'Relationship', asChoices([...connectionTypes, 'Custom']),
                    !row.label ? 'Requires' : connectionTypes.includes(row.label) ? row.label : 'Custom')}
                ${pick('state', 'Authoring state', asChoices(designStates), row.state)}</div>` +
                input('custom', 'Custom relationship', connectionTypes.includes(row.label) ? '' : row.label) +
                textarea('notes', 'Connection notes', row.notes);
        } else {
            const ideas = [...layer.records.values()].filter(item => item.text && !item.attachments.includes(active));
            body = pick('idea', 'Idea', [['', 'Choose idea…'], ...ideas.map(item => [item.id, layer.label(item.id)])], '', 'required autofocus');
            if (!ideas.length) body += '<p class="muted">All visible ideas are already attached, or the Inbox is empty.</p>';
        }
        form.innerHTML = body + `<p id="technique-error" class="history-warning" role="alert"></p><div class="dialog-actions">
            <button type="button" class="quiet" data-action="close-dialog">Cancel</button>
            <button type="submit" class="primary">${creating || designEdit ? 'Save design' : action === 'attach-idea' ? 'Attach idea' :
                action === 'link-technique' ? 'Link technique' : action.endsWith('-node') ? 'Save component' : 'Save connection'}</button></div>`;
        drawRefs();
        toggleCustom();
        editor.showModal();
    }

    function toggleCustom() {
        const custom = form.elements.namedItem('custom');
        if (!custom) return;
        const field = form.elements.namedItem('type') ?? form.elements.namedItem('relationship');
        custom.parentElement.hidden = field.value !== 'Custom';
        custom.required = field.value === 'Custom';
    }
    function drawRefs() {
        if (el('technique-refs')) el('technique-refs').innerHTML = refs.map(ref => referenceRow(ref, true)).join('');
    }
    function searchRefs(input) {
        const results = el('technique-matches');
        const terms = input.value.toLowerCase().trim().split(/\s+/);
        results.hidden = !terms[0];
        if (results.hidden) return;
        const known = new Set(refs.map(ref => layer.resolve(ref.id)));
        const choices = [];
        const match = (id, label, type) => {
            if (!known.has(id) && terms.every(term => (id + ' ' + label + ' ' + type).toLowerCase().includes(term))) {
                choices.push(button('add-ref', label + ' · ' + type, 'entity-link', id));
            }
        };
        for (const item of layer.profiles.values()) match(item.id, item.label, item.local ? 'Local profile' : 'Indexed ' + groupOf(item));
        for (const item of layer.links.values()) if (item.local) match(item.id, layer.label(item.id), 'Local connection');
        for (const item of layer.claimRecords.values()) match(item.id, describeClaim(item, layer), 'Indexed claim · ' + AUTHORITY[item.disposition]);
        results.innerHTML = choices.slice(0, 40).join('') || '<p class="muted">No matching references under the current filters.</p>';
    }
    form.addEventListener('input', event => {
        if (event.target.id === 'technique-reference-search') searchRefs(event.target);
    });
    form.addEventListener('change', toggleCustom);
    form.addEventListener('keydown', event => {
        if (event.target.id !== 'technique-reference-search' || event.key !== 'Enter') return;
        event.preventDefault();
        el('technique-matches').querySelector('button')?.click();
    });
    form.addEventListener('submit', event => {
        event.preventDefault();
        const { action, row } = draft;
        const values = Object.fromEntries(new FormData(form));
        const fail = message => { el('technique-error').textContent = message; };
        const work = planning.work;
        let ok = false, reveal = '';
        if (Object.hasOwn(values, 'kind')) {
            const previous = work.entities.find(item => item.id === (row.entity ?? row.id) && action !== 'from-index');
            const id = previous?.id ?? makeId('local');
            const description = values.description.trim();
            const label = values.label.trim() || (description ? 'Untitled technique' : '');
            if (!label) return fail('Enter a working name or write an author note.');
            const profile = { id, label, description, kind: values.kind, region: previous?.region ?? '', era: previous?.era ?? '' };
            profile.basis = previous?.basis ?? layer.basis(profile);
            const next = { ...work, entities: previous ? work.entities.map(item => item.id === id ? profile : item) : [...work.entities, profile] };
            const nextDesign = action === 'edit-design' ? { ...stored(), classification: values.classification.trim(), status: values.status } :
                newDesign(id, values.template, action === 'from-index' ? refFor(row.id) : null, makeId);
            if (values.classification.trim()) nextDesign.classification = values.classification.trim();
            ok = saveDesign(nextDesign, next);
            if (ok) { editor.close(); launch(id); return; }
        } else if (action === 'attach-idea') {
            const ideas = work.ideas.map(item => {
                if (item.id !== values.idea) return item;
                const next = { ...item, attachments: [...new Set([...item.attachments, active])] };
                return { ...next, basis: layer.basis(next) };
            });
            ok = planning.commit({ ...work, ideas });
        } else if (action === 'link-technique' || action.endsWith('-node')) {
            const target = action === 'link-technique' ? layer.profiles.get(values.target) : null;
            const type = target ? 'Linked technique' : values.type === 'Custom' ? values.custom.trim() : values.type;
            const title = target?.label.slice(0, 100) ?? values.title?.trim();
            if (!title || !type) return fail('Enter a component title and type.');
            const current = stored();
            const node = row.id ? { ...row } : newComponent(makeId('node'), type, title, 0);
            if (!row.id) {
                let slot = 0;
                while (current.nodes.some(item => Math.abs(item.x - node.x) < 232 && Math.abs(item.y - node.y) < 95)) {
                    slot++;
                    node.x = 120 + slot % 3 * 315;
                    node.y = 85 + Math.floor(slot / 3) * 150;
                }
            }
            Object.assign(node, { type, title, description: values.description?.trim() ?? '', state: values.state ?? designStates[0],
                unfinished: Boolean(values.unfinished), refs: target ? [refFor(target.id)] : refs });
            ok = saveDesign({ ...current, nodes: row.id ? current.nodes.map(item => item.id === row.id ? node : item) : [...current.nodes, node] });
            reveal = node.id;
        } else {
            if (values.from === values.to) return fail('Choose two different components.');
            const label = values.relationship === 'Custom' ? values.custom.trim() : values.relationship;
            if (!label) return fail('Enter a relationship label.');
            const edge = { id: row.id ?? makeId('edge'), from: values.from, to: values.to, label, state: values.state, notes: values.notes.trim() };
            const current = stored();
            ok = saveDesign({ ...current, edges: row.id ? current.edges.map(item => item.id === row.id ? edge : item) : [...current.edges, edge] });
            reveal = edge.id;
        }
        if (!ok) return fail('Could not save. Check workspace limits and browser storage.');
        editor.close();
        if (reveal) {
            inspect(reveal, Boolean(row.id));
            if (!row.id && !matchMedia('(max-width: 760px)').matches) surface.locate(reveal);
        }
    });

    el('technique-active').addEventListener('change', event => launch(event.target.value));
    document.addEventListener('click', event => {
        const control = event.target.closest('button[data-tech-work]');
        if (!control) return;
        const action = control.dataset.techWork, value = control.dataset.techValue;
        const current = design();
        const node = current?.nodes.find(item => item.id === selected);
        const edge = current?.edges.find(item => item.id === selected);
        if (action === 'open') {
            if (visible.has(value)) return launch(value);
            if (planning.work.designs.some(item => item.entity === value)) return announce('This design is outside the current evidence filters.');
            return edit('start', { id: value });
        }
        if (action === 'new' || action === 'from-index') return edit(action, { id: value });
        if (action === 'profile') return showProfile(value);
        if (action === 'focus') return toggleFocus(value);
        if (action === 'add-ref') {
            if (refs.length >= 100) return announce('Choose up to 100 references.');
            refs.push(refFor(value));
            drawRefs();
            const input = el('technique-reference-search');
            input.value = '';
            searchRefs(input);
            return input.focus();
        }
        if (action === 'remove-ref' || action === 'recheck-ref') {
            refs = action === 'remove-ref' ? refs.filter(ref => ref.id !== value) :
                refs.map(ref => ref.id === value ? refFor(value) : ref);
            drawRefs();
            return el('technique-reference-search').focus();
        }
        if (!current) return;
        if (action === 'new-node' || action === 'link-technique' || action === 'new-edge' || action === 'attach-idea') return edit(action);
        if (action === 'edit-design') return edit(action, current);
        if (action === 'edit-node' && node) return edit(action, node);
        if (action === 'edit-edge' && edge) return edit(action, edge);
        if (action === 'select' || action === 'design-panel') {
            inspect(action === 'select' ? value : null);
            surface.locate(value);
            return panel.querySelector('h2')?.focus({ preventScroll: true });
        }
        if (action === 'nudge' && node) {
            const [dx, dy] = { Left: [-24, 0], Up: [0, -24], Down: [0, 24], Right: [24, 0] }[value];
            if (moveNode(node.id, { x: node.x + dx, y: node.y + dy })) {
                surface.locate(node.id);
                panel.querySelector(`[data-tech-value="${value}"]`)?.focus({ preventScroll: true });
            }
        }
        if (action === 'delete-node' && node && confirm('Delete this component and all of its connections?')) {
            const saved = stored();
            saveDesign({ ...saved, nodes: saved.nodes.filter(item => item.id !== node.id),
                edges: saved.edges.filter(item => item.from !== node.id && item.to !== node.id) });
        }
        if (action === 'delete-edge' && edge && confirm('Delete this connection?')) {
            saveDesign({ ...stored(), edges: stored().edges.filter(item => item.id !== edge.id) });
        }
        if (action === 'recheck-source' && current.source) saveDesign({ ...stored(), source: refFor(current.source.id) });
        if (action === 'fit') surface.fit();
        if (action === 'zoom-in' || action === 'zoom-out') surface.zoom(action === 'zoom-in' ? 1.25 : .8);
        if (action === 'brief') openBrief();
    });

    function forProfiles(ids) {
        const selection = new Set(ids.map(layer.resolve));
        return [...visible.values()].filter(item => selection.has(item.entity) ||
            (item.source && selection.has(layer.resolve(item.source.id))));
    }

    return {
        draw, buttonsFor, get active() { return design()?.entity; },
        fit() { surface.fit(true); },
        reset() { active = selected = null; },
        brief(ids, includeNotes, mode) {
            const designs = ids ? forProfiles(ids) : design() ? [design()] : [];
            return designs.length ? techniqueBrief(designs, layer, model, focus, includeNotes, mode) : '';
        },
        export() {
            if (!design()) return announce('Open a visible design to export.');
            if (!design().nodes.length) return announce('Add a visible component to export.');
            const badges = [filters.authority === 'all' ? 'All authority levels' : AUTHORITY[filters.authority],
                filters.knowledge === 'all' ? 'All recorded knowledge' : 'Public knowledge'];
            download('lore-atlas-technique.svg', 'image/svg+xml', surface.export(layer.label(active), badges));
        },
        inboxRows() { return [...visible.values()]; }
    };
}
