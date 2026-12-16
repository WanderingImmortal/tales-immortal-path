import { createSurface } from './canvas-surface.mjs';
import { emptyWork, loadWork, maxBytes, portableWork, propose, readWork, saveWork, workingBrief, workingView } from './working.mjs';
import { resolveEntityId } from './model.mjs';
import { describeRelation, eventEvidence, inEra } from './history.mjs';

const el = id => document.getElementById(id);
const choice = (value, label, current) => new Option(label, value, false, current === value);
const allIssues = view => [...view.conflicts, ...view.reviews];

export function createPlanning(model, { select, toggleFocus, refresh, escape, download, announce, sourceLinks, openInspector, currentFilters, afterReplace }) {
    let work, data, fileView, selected, focus, ids, title;
    let scope = 'global', parent = 'global', editing = false, blocked = false;
    const dialog = el('work-dialog');
    const panel = el('plan-panel');
    const resolve = id => resolveEntityId(model,id);
    try {
        work = loadWork(localStorage, model);
    } catch {
        blocked = true;
        work = emptyWork();
    }
    function commit(next, replace = false) {
        if (blocked && !replace) return announce('Unreadable workspace. Reset or import a valid file before editing.');
        try {
            saveWork(localStorage, next, model);
            blocked = false;
        } catch {
            return announce('Could not save changes. Check file limits and browser storage.');
        }
        work = next;
        if (replace) afterReplace();
        dialog.close();
        refresh();
        return true;
    }
    const surface = createSurface(el('plan-surface'), {
        select(id) {
            if (scope === 'global') navigate(id);
            else inspect(id);
        },
        toggleFocus,
        zoom(value) { el('plan-zoom').textContent = value + '%'; },
        drop(event, { x, y }) {
            const layouts = work.layouts.filter(l => resolve(l.scope) !== scope || resolve(l.event) !== event);
            commit({ ...work, layouts: [...layouts, { scope, event, x, y }] });
        }
    });

    function inspect(id) {
        dialog.close();
        select(id);
        el('inspector').scrollTop = 0;
    }
    function navigate(next) {
        if (data.sequences.some(s => s.id === next) && !data.sequences.some(s => s.id === scope)) parent = scope;
        scope = next;
        dialog.close();
        openInspector();
        if (data.eras.some(e => e.id === scope)) select(scope, false);
        else select(data.eras[0].id, false);
        el('inspector').scrollTop = 0;
        el('plan-surface').focus({ preventScroll: true });
        if (matchMedia('(max-width: 760px)').matches) el('workspace').scrollIntoView();
    }
    const button = (action,label,cls = 'text-button') =>
        `<button type="button" class="${cls}" data-plan="${action}">${escape(label)}</button>`;
    const jump = (id,label) => `<button type="button" class="entity-link" data-plan-jump="${escape(id)}">${escape(label)} ›</button>`;
    const remove = row => button('remove-' + work.proposals.indexOf(row), 'Remove');
    const describe = issue => `<article class="plan-warning"><strong>Unresolved · ${escape(issue.message)}</strong>
        ${(issue.detail ?? []).map(d => `<p>${escape(d)}</p>`).join('')}
        ${(issue.claims ?? []).map(c => `<small>${escape(c.id)}</small>`).join(' ')}
        ${sourceLinks(issue.sources ?? [])}
        ${issue.row && work.proposals.includes(issue.row) ? remove(issue.row) : ''}</article>`;
    function proposalList(proposals) {
        return proposals.map(p => `<div class="plan-row"><span>${escape(p.text)}</span> ${remove(p.row)}</div>`).join('');
    }
    function showChanges() {
        const issues = allIssues(data);
        el('work-content').innerHTML = `<p class="muted">Checks use the active knowledge and authority filters across regions. Hidden evidence may add constraints.</p>
            ${issues.map(issue => describe(issue) + issue.ids.filter(id => data.history.events.has(id)).map(id =>
                button('inspect-' + id, data.label(id))).join(' ')).join('')}
            <h3>Local proposals · non-canonical</h3>${proposalList(data.proposals) || '<p>No visible proposals.</p>'}
            ${button('files','Manage JSON or reset workspace')}`;
        dialog.showModal();
    }
    function showFiles() {
        fileView = workingView(model,currentFilters(),work);
        el('work-content').innerHTML = `<p>Layouts, proposals, entities, relationships and ideas stay in this browser on this Atlas origin. Focus notes have their own export.</p>
            <p>${fileView.unrestricted ? 'Full backup includes unavailable IDs.' :
                'Filtered export only. Some local records and references may be omitted. For a full backup and missing IDs, select all regions, all authority and all knowledge.'}</p>
            <div class="dialog-actions">${blocked ? 'Stored workspace unavailable. Export disabled.' : button('export','Export working JSON','primary')}</div>
            <label>Replace the entire local workspace with a workspace file<input id="plan-file" type="file" accept="application/json,.json"></label>
            <p role="alert" id="file-error"></p>
            <div class="dialog-actions">${button('reset-all','Reset entire workspace','quiet')}</div>`;
        if (!dialog.open) dialog.showModal();
    }

    function navigation(sequence, open) {
        const nav = el('plan-nav');
        nav.innerHTML = button('global','Overview','quiet compact') +
            '<select id="plan-scope" aria-label="Open era or sequence"></select>' +
            (sequence ? button('collapse','Collapse sequence') : '') +
            button('open','Open placement · ' + open.length, 'quiet compact') +
            `<div class="plan-mode">${button('arrange','Arrange','quiet compact')}${button('propose','Propose','quiet compact')}</div>`;
        const picker = el('plan-scope');
        picker.add(choice('global','Eras & sequences',scope));
        for (const [label, options] of [['Eras',data.eras],['Expand sequence',data.sequences]]) {
            const group = document.createElement('optgroup');
            group.label = label;
            for (const entry of options) group.append(choice(entry.id,entry.label,scope));
            picker.append(group);
        }
        picker.add(choice('open','Open placement',scope));
        nav.querySelector('[data-plan="arrange"]').setAttribute('aria-pressed',String(!editing));
        nav.querySelector('[data-plan="propose"]').setAttribute('aria-pressed',String(editing));
        const problems = allIssues(data).length;
        el('plan-changes').textContent = problems ? '⚠ ' + problems + ' unresolved' : data.proposals.length + (data.proposals.length === 1 ? ' proposal' : ' proposals') + ' · Review';
        el('plan-changes').classList.toggle('warning', !!problems);
        el('plan-caption').textContent = scope === 'global' ? 'Earlier → Later   ·   Equal spacing has no time scale' :
            '→ Precedence   ·   Dashed gold = working   ·   Dotted = candidate';
        el('plan-help').textContent = blocked ? 'Stored data unreadable. Editing paused.' : editing ?
            'Use the inspector to propose timing. Dragging only moves cards.' : 'Drag to arrange · Scroll to zoom · Shift-select to focus';
        el('projection-count').textContent = title + ' · ' + (scope === 'global' ? data.eras.length + ' eras' : ids.length + ' events') +
            ' · Relative chronology only';
    }

    function inspector(era, sequence) {
        const event = data.events.get(selected);
        const draft = editing && el('plan-event')?.value === selected ?
            { relation: el('plan-relation').value, target: el('plan-target').value } : null;
        const proposals = data.proposals.filter(p => p.event === selected || p.target === selected);
        const issues = allIssues(data).filter(issue => issue.ids.includes(selected));
        const evidence = event && eventEvidence(model, selected, data.filters);
        const controls = `<div class="plan-row"><span class="micro">Local proposal</span>${button('arrange','Done')}</div>
            <label>Event<select id="plan-event"></select></label>
            <label>Propose<select id="plan-relation">
                <option value="in">Placement in era</option><option value="before">Before</option>
                <option value="after">After</option><option value="overlaps">Overlaps</option></select></label>
            <label>Target<select id="plan-target"></select></label>
            ${button('add','Save proposal','primary compact')}`;
        const groups = data.sequences.filter(s => !era || s.events.some(id => ids.includes(id)));
        const intro = `<span class="micro">Planning guide</span><h2>${escape(title)}</h2>
            <p>${scope === 'global' ? 'Open an era on the line or expand a sequence below. Dashed outlines indicate working eras.' :
                scope === 'open' ? 'These events have incomplete era or relative placement. Select a card to inspect its evidence.' :
                'Select an event for its evidence. Arrows carry the order even when you move a card.'}</p>
            <p>Canvas edits stay local. Only explicit proposals change the working chronology.</p>`;
        const sequences = sequence ? `<button class="text-button" data-inspect="${escape(sequence.id)}">Sequence ideas &amp; notes ›</button><details><summary>Sequence evidence</summary><p>Membership can span eras. Claims determine order.</p>
            ${sourceLinks(sequence.evidence.map(r => r.source))}</details>` :
            groups.length ? '<h3>Expand sequence</h3>' + groups.map(s => jump(s.id, s.label + ' · ' + s.events.length)).join('') : '';
        const disputes = (event?.issues ?? []).filter(i => i.kind === 'source_conflict').map(i =>
            `<details><summary>Source dispute</summary><p>${escape(i.question)}</p>${sourceLinks(i.evidence.map(r => r.source))}</details>`).join('');
        const showProfile = Boolean(event || selected === era?.id ||
            (selected && !model.history.eraOrder.includes(selected) && !data.history.events.has(selected)));
        panel.innerHTML = `${event && !editing ? '<h2>' + escape(event.label) + '</h2>' : ''}
            ${editing ? controls : ''}
            ${event ? issues.map(describe).join('') + proposalList(proposals) : ''}
            ${event && !editing ? button('propose','Propose timing','primary compact') : ''}
            ${event ? `<details class="plan-constraints" ${editing ? 'open' : ''}><summary>Timing evidence</summary>
                ${data.history.events.get(selected).timing.map(t => '<p>' + escape(t) + '</p>').join('')}
                ${evidence.links.map(e => '<p>' + escape(describeRelation(e,data.label)) + '</p>').join('')}
                ${sourceLinks(evidence.sourceClaims.flatMap(c => c.evidence.map(r => r.source)))}</details>
                ${data.layouts.some(l => l.scope === scope && l.event === selected) ? button('reset-card','Reset card position') : ''}` :
                !era ? intro : ''}
            ${disputes}
            ${sequences}
            ${scope !== 'global' ? '<label>Inspect a card<select id="plan-locate"></select></label>' : ''}
            <small>Checks reflect visible authority and knowledge. ${button('changes','Review changes')}</small>`;
        if (el('plan-locate')) {
            el('plan-locate').add(choice('', 'Choose event…'));
            for (const id of ids) el('plan-locate').add(choice(id,data.label(id),selected));
        }
        if (editing) {
            const events = [...data.entries].sort((a,b) => a.label.localeCompare(b.label));
            el('plan-event').add(choice('', 'Choose event…'));
            for (const e of events) el('plan-event').add(choice(e.id,e.label,selected));
            if (draft) el('plan-relation').value = draft.relation;
            targets();
            if (draft && [...el('plan-target').options].some(o => o.value === draft.target)) el('plan-target').value = draft.target;
        }
        return showProfile;
    }
    function targets() {
        const target = el('plan-target');
        const era = el('plan-relation').value === 'in';
        const options = era ? data.eras : data.entries.filter(e => e.id !== selected).sort((a,b) => a.label.localeCompare(b.label));
        target.replaceChildren(choice('',era ? 'Choose era…' : 'Choose event…'));
        for (const e of options) target.add(choice(e.id,e.label,era ? scope : null));
    }
    function draw(options) {
        ({ selected, focus } = options);
        data = workingView(model, options.filters, work, options.sync, options.showLocal);
        const sequence = data.sequences.find(s => s.id === scope);
        const era = data.eras.find(e => e.id === scope);
        if (!sequence && !era && scope !== 'open') scope = 'global';
        const open = data.entries.filter(e => !data.recorded.get(e.id).length ||
            !e.relations.some(r => r.recorded && ['before','after'].includes(r.relation)));
        const entries = era ? data.entries.filter(e => inEra(e, scope) || data.placements.get(e.id) === scope) :
            scope === 'open' ? open : [];
        ids = sequence?.events ?? entries.map(e => e.id);
        title = sequence?.label ?? era?.label ?? (scope === 'open' ? 'Open placement' : 'Global overview');
        navigation(sequence,open);
        surface.update(data, scope, ids, selected, focus, options.gaps);
        return inspector(era,sequence);
    }

    document.addEventListener('change', async ({ target }) => {
        if (target.id === 'plan-scope') navigate(target.value);
        if (target.id === 'plan-relation') targets();
        if (['plan-event','plan-locate'].includes(target.id) && target.value) {
            inspect(target.value);
            surface.locate(target.value);
        }
        if (target.id !== 'plan-file' || !target.files.length) return;
        try {
            const file = target.files[0];
            if (file.size > maxBytes) throw new Error();
            const imported = readWork(await file.text(), model);
            if (confirm('Replace all layouts, proposals, entities, relationships and ideas, including filtered items?')) commit(imported,true);
        } catch {
            el('file-error').textContent = 'Invalid, oversized or unsupported workspace. No changes made.';
        }
        target.value = '';
    });
    document.addEventListener('click', event => {
        const b = event.target.closest('[data-plan],[data-plan-jump]');
        if (!b) return;
        if (b.dataset.planJump) return navigate(b.dataset.planJump);
        const action = b.dataset.plan;
        if (action === 'in' || action === 'out') surface.zoom(action === 'in' ? 1.25 : .8);
        if (action === 'fit') surface.fit();
        if (action === 'global' || action === 'open') navigate(action);
        if (action === 'collapse') navigate(parent);
        if (action === 'files') showFiles();
        if (action === 'changes') showChanges();
        if (action === 'export' && !blocked) download('lore-atlas-workspace.json','application/json',JSON.stringify(portableWork(fileView,work)));
        if (action === 'reset-all' && confirm('Clear every layout, proposal, entity, relationship and idea, including filtered items?')) commit(emptyWork(),true);
        if (action === 'reset-card') commit({ ...work, layouts: work.layouts.filter(l => resolve(l.event) !== selected || resolve(l.scope) !== scope) });
        if (action.startsWith('discard-')) commit({ ...work, layouts: work.layouts.filter((_,i) => i !== Number(action.slice(8))) });
        if (action.startsWith('remove-')) commit({ ...work, proposals: work.proposals.filter((_,i) => i !== Number(action.slice(7))) });
        if (action.startsWith('inspect-')) {
            const id = action.slice(8);
            inspect(id);
            surface.locate(id);
        }
        if (action === 'propose' || action === 'arrange') {
            editing = action === 'propose';
            openInspector();
            refresh();
            el('inspector').scrollTop = 0;
            if (editing) el('plan-event').focus();
        }
        if (action === 'add') {
            const event = el('plan-event').value, target = el('plan-target').value;
            if (!event || !target) return announce('Choose an event and a target.');
            const relation = el('plan-relation').value;
            commit(propose(model,work,event,relation,target));
            if (relation === 'in' && data.placements.get(event) === target) {
                scope = target;
                refresh();
                surface.locate(event);
            }
            el('inspector').scrollTop = 0;
        }
    });
    return {
        draw, commit, showFiles, get work() { return work; },
        locate(id) { navigate('open'); inspect(id); surface.locate(id); },
        export(labels) { download('lore-atlas-canvas.svg','image/svg+xml',surface.export(title,labels)); },
        brief(mode, notes) {
            return workingBrief(model,data,focus,scope === 'global' ? [...data.events.keys()] : ids,mode,notes);
        }
    };
}
