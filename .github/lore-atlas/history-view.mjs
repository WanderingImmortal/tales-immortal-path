import { AUTHORITY, GAP_LABEL } from './model.mjs';
import { describeRelation, eventMarkers } from './history.mjs';

const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);
const plural = (count, noun) => `${count} ${noun}${count === 1 ? '' : 's'}`;
const badge = (value, kind = '') => `<span class="history-tag ${kind}">${escape(value)}</span>`;

function authority(dispositions) {
    return [...new Set(dispositions)].map(id => badge(AUTHORITY[id], `history-${id}`)).join('');
}

function focusButton(id, added) {
    return `<button class="history-focus" type="button" data-history-focus="${escape(id)}" aria-label="${added ? 'Remove event from focus' : 'Add event to focus'}" aria-pressed="${added}" title="${added ? 'Remove from focus' : 'Add to focus'}">${added ? '✓' : '+'}</button>`;
}

function detailButton(kind, id, label, count) {
    return `<button class="history-detail" type="button" data-history-kind="${kind}" data-history-id="${escape(id)}">
        <span>${escape(label)}</span>${count == null ? '' : `<small>${plural(count, 'event')}</small>`}<span aria-hidden="true">›</span></button>`;
}

function eraOverview(data, gaps) {
    return `<div class="history-overview">
        <section aria-label="World eras" class="history-eras">${data.eras.map(era => `<article class="history-era ${era.accounts.length && era.accounts.every(claim => ['provisional', 'author_direction_in_review'].includes(claim.disposition)) ? 'working-era' : ''}">
            ${detailButton('era', era.id, era.label, era.count)}
            ${era.accounts.length ? era.aliases.filter(alias => alias.type === 'working').map(alias => `<p class="history-epithet">${escape(alias.text)}</p>`).join('') : ''}
            <div class="history-tags">${authority(era.accounts.map(claim => claim.disposition))}${gaps && !era.assigned ? badge('No events assigned to this era', 'history-gap') : ''}
                ${gaps ? era.issues.map(issue => badge(GAP_LABEL[issue.kind], 'history-gap')).join('') : ''}</div>
            ${era.accounts.length ? `<p>${escape(era.accounts[0].object.value)}</p>` : ''}
        </article>`).join('')}</section>
        <aside class="history-shortcuts" aria-label="Historical sequences and placement">
            <section><h2>Historical sequences</h2>${data.sequences.map(sequence =>
                detailButton('sequence', sequence.id, sequence.label, sequence.events.length)).join('') || '<p class="muted">No sequences in this view.</p>'}</section>
            <section><h2>Open placement</h2>${detailButton('unassigned', '', 'Era unassigned', data.unassignedCount)}
                <button class="history-detail" type="button" data-action="history-regionless"><span>Region unassigned</span><small>${plural(data.regionlessCount, 'event')}</small><span aria-hidden="true">›</span></button></section>
        </aside></div>`;
}

function reviewPanel(data, sourceLinks) {
    if (!data.review.length) return '';
    return `<section class="history-review" aria-label="Chronology review" role="status"><h2>Chronology needs review</h2>
        ${data.review.map(conflict => `<details open><summary>${conflict.kind === 'cycle' ? 'Ordering cycle' : 'Overlap and precedence conflict'} · ${escape(conflict.ids.map(data.label).join(', '))}</summary>
            <ul>${conflict.edges.map(edge => `<li>${escape(describeRelation(edge, data.label))}</li>`).join('')}</ul>
            ${sourceLinks(conflict.edges.flatMap(edge => edge.claim.evidence.map(ref => ref.source)))}</details>`).join('')}</section>`;
}

export function renderHistory(data, { selected, focus, gaps, sourceLinks, buttonEntity }) {
    const isOverview = data.scope.kind === 'global' && !data.regional;
    const focused = new Set(focus.ids);
    const era = data.eras.find(item => data.scope.kind === 'era' && item.id === data.scope.id);
    const sequence = data.sequences.find(item => data.scope.kind === 'sequence' && item.id === data.scope.id);
    const detail = (event, compact = false) => {
        const markers = eventMarkers(event).filter(name => name !== 'Source conflict' && name !== 'Intentional mystery');
        const relationLabels = [...new Set(event.relations.filter(edge => edge.claim.disposition !== 'superseded' ||
            event.statuses.includes('superseded')).map(edge => describeRelation(edge, data.label)))];
        return `<article class="time-card ${selected === event.id ? 'current' : ''}" data-history-event="${escape(event.id)}">
            <div class="history-event-title"><h3>${buttonEntity(event.id)}</h3>${focusButton(event.id, focused.has(event.id))}</div>
            <div class="history-tags">${authority(event.statuses)}${event.eras.map(id => badge(data.label(id))).join('')}
                ${markers.map(name => badge(name, name === 'Ordering conflict' ? 'history-conflict' : '')).join('')}</div>
            ${!compact && event.measures.length ? `<p class="history-timing">${escape(event.measures.join(' · '))}</p>` : ''}
            ${compact ? '' : `<p>${escape(event.summary)}</p>`}
            ${event.locations.length > 1 ? `<p class="history-timing">${escape(event.locations.map(data.label).join(' · '))}</p>` : ''}
            ${!compact && relationLabels.length ? `<details class="history-card-links"><summary>Timing links (${relationLabels.length})</summary>
                <ul class="history-relations">${relationLabels.map(label => `<li>${escape(label)}</li>`).join('')}</ul></details>` : ''}
            ${gaps ? `<div class="history-tags">${[...new Set(event.issues.map(issue => issue.kind))].map(kind => badge(GAP_LABEL[kind], 'history-gap')).join('')}
                ${event.hasRestrictedQuestion ? badge('Restricted questions', 'history-gap') : ''}${!event.relations.some(edge => edge.recorded) ? badge('Sequence links open', 'history-gap') : ''}</div>` : ''}
        </article>`;
    };
    const cards = (ids, compact) => ids.map(id => detail(data.events.get(id), compact)).join('');
    const details = data.scope.kind !== 'global' ? `<h2 id="history-heading" tabindex="-1">${escape(data.title)}</h2>` : '';
    const explanation = isOverview ? 'The era spine is qualitative. Select an era or sequence to see its evidence and open questions.' :
        data.regional ? 'Lanes group events by geography. Only recorded overlap indicates concurrency. Cross-region cards share one profile.' :
        'Read the named links for precedence and overlap. Separate sequences and branches have no shared time scale.';
    const detailsLink = era ? buttonEntity(era.id, 'Inspect era evidence') : '';
    const controls = `<nav class="history-controls" aria-label="Historical views">
        <button type="button" class="text-button" data-history-kind="global" ${isOverview ? 'aria-current="page"' : ''}>Global history</button>
        <div role="group" aria-label="Timeline layout"><button type="button" class="quiet compact" data-action="history-relative" aria-pressed="${!data.regional}">${data.scope.kind === 'global' ? 'Era overview' : 'Relative order'}</button>
        <button type="button" class="quiet compact" data-action="history-regional" aria-pressed="${data.regional}">Regional lanes</button></div>
        ${!isOverview && data.entries.length ? '<button type="button" class="quiet compact" data-action="history-add-view">Add events to focus</button>' : ''}</nav>`;
    let contents;
    if (isOverview) contents = eraOverview(data, gaps);
    else if (!data.entries.length) contents = '<p class="empty-state">No events are indexed in this view. Try a different authority, region or knowledge setting.</p>';
    else if (data.regional) contents = `<div class="history-lanes">${data.lanes.map(lane => `<section class="history-lane" aria-label="${escape(lane.label)}">
        <h3>${escape(lane.label)}</h3><small>${plural(lane.ids.length, 'event')}</small>
        ${cards(lane.ids.slice(0, 3), true) || '<p class="missing">No events in this view.</p>'}
        ${lane.ids.length > 3 ? `<details data-lane-details="${escape(lane.id)}"><summary>Show ${plural(lane.ids.length - 3, 'more event')}</summary>${cards(lane.ids.slice(3), true)}</details>` : ''}</section>`).join('')}</div>`;
    else contents = `<div class="history-sequences">${data.groups.chains.map(ids => `<section class="history-chain" aria-label="Relative sequence">
        <h3>Recorded relative links</h3>${cards(ids)}</section>`).join('')}</div>
        ${data.groups.unplaced.length ? `<section class="history-unplaced"><h3>Events outside the displayed chains</h3><div class="history-grid">${cards(data.groups.unplaced)}</div></section>` : ''}`;
    return `${controls}<header class="history-intro">${details}<p>${explanation}</p>${detailsLink}
        ${sequence ? `<button class="text-button" data-inspect="${escape(sequence.id)}">Sequence ideas &amp; notes ›</button><details class="claim-evidence"><summary>Sequence evidence</summary>${sourceLinks(sequence.evidence.map(ref => ref.source))}</details>` : ''}</header>
        ${reviewPanel(data, sourceLinks)}${era && data.sequences.length ? `<div class="history-related">${data.sequences.map(item => detailButton('sequence', item.id, item.label)).join('')}</div>` : ''}${contents}`;
}

function wrap(value, max) {
    const lines = [''];
    for (const word of value.split(/\s+/).filter(Boolean)) {
        const last = lines.length - 1;
        if (lines[last] && lines[last].length + word.length + 1 > max) lines.push(word);
        else lines[last] += (lines[last] ? ' ' : '') + word;
    }
    return lines;
}

export function historySvg(data, filterLabels, focusIds) {
    const focused = focusIds && new Set(focusIds);
    const overview = data.scope.kind === 'global' && !data.regional && !focused;
    const columns = data.regional ? 3 : 1;
    const width = data.regional ? 1140 : 900;
    const columnWidth = (width - 48 - (columns - 1) * 14) / columns;
    const gap = 14;
    const limit = Math.floor((columnWidth - 36) / 7);
    const filtered = ids => focused ? ids.filter(id => focused.has(id)) : ids;
    const cards = ids => filtered(ids).map(id => {
        const event = data.events.get(id);
        return { title: event.label, facts: [...event.statuses.map(id => AUTHORITY[id]), ...eventMarkers(event)],
            details: [...event.timing, ...event.locations.map(data.label),
                ...event.relations.filter(edge => edge.claim.disposition !== 'superseded' || event.statuses.includes('superseded'))
                    .map(edge => describeRelation(edge, data.label))] };
    });
    let sections;
    if (overview) sections = [
        { label: 'World eras · qualitative placement', cards: data.eras.map(era => ({ title: era.label,
            facts: [plural(era.count, 'event'), ...new Set(era.accounts.map(item => AUTHORITY[item.disposition]))],
            details: era.accounts.length ? [era.accounts[0].object.value] : [] })) },
        { label: 'Historical sequences', cards: data.sequences.map(item => ({ title: item.label, facts: [plural(item.events.length, 'event')], details: [] })) },
        { label: 'Open placement', cards: [{ title: 'Era unassigned', facts: [plural(data.unassignedCount, 'event')], details: [] },
            { title: 'Region unassigned', facts: [plural(data.regionlessCount, 'event')], details: [] }] }
    ];
    else if (data.regional) sections = data.lanes.map(lane => ({ label: lane.label, cards: cards(lane.ids) }));
    else sections = [...data.groups.chains.map(ids => ({ label: 'Recorded relative links', cards: cards(ids) })),
        { label: 'Events outside the displayed chains', cards: cards(data.groups.unplaced) }].filter(section => section.cards.length);
    if (!sections.some(section => section.cards.length)) return null;
    let y = 33;
    const elements = [];
    const write = (value, x, line, color, size = 13, weight = '400') => elements.push(
        `<text x="${x}" y="${line}" fill="${color}" font-size="${size}" font-weight="${weight}">${escape(value)}</text>`);
    write('WANDERING IMMORTAL · LORE ATLAS', 24, y, '#d9bb83', 13, '700');
    for (const line of wrap(`${data.title}${focused ? ' · Focus' : ''}`, 54)) { y += 34; write(line, 24, y, '#f1eadb', 28); }
    for (const line of wrap(filterLabels.join(' · '), 110)) { y += 20; write(line, 24, y, '#bfd2ce'); }
    y += 20;
    write('Qualitative chronology · Compare named links for precedence and overlap', 24, y, '#bfd2ce');
    const review = data.review.filter(conflict => !focused || conflict.ids.some(id => focused.has(id)));
    for (const conflict of review) {
        for (const line of wrap(`${conflict.kind === 'cycle' ? 'Ordering cycle' : 'Overlap and precedence conflict'} · ${conflict.ids.map(data.label).join(', ')}`, 110)) {
            y += 18;
            write(line, 24, y, '#efae9c');
        }
    }
    y += 32;
    for (let i = 0; i < sections.length; i += columns) {
        let bottom = y;
        for (const [column, section] of sections.slice(i, i + columns).entries()) {
            const x = 24 + column * (columnWidth + gap);
            let offset = y;
            write(section.label, x, offset, '#d9bb83', 15, '700');
            offset += 14;
            if (!section.cards.length) { offset += 20; write('No events in this view', x, offset, '#bfd2ce'); }
            for (const card of section.cards) {
                const title = wrap(card.title, Math.floor(limit * .8));
                const facts = wrap(card.facts.join(' · '), limit);
                const details = card.details.flatMap(line => wrap(line, limit));
                const height = 20 + (title.length + facts.length + details.length) * 19;
                elements.push(`<rect x="${x}" y="${offset}" width="${columnWidth}" height="${height}" rx="7" fill="#1b272a" stroke="#405252"/>`);
                offset += 23;
                for (const line of title) { write(line, x + 12, offset, '#f1eadb', 16, '600'); offset += 19; }
                for (const line of facts) { write(line, x + 12, offset, '#d9bb83', 12); offset += 19; }
                for (const line of details) { write(line, x + 12, offset, '#bfd2ce', 12); offset += 19; }
                offset += 7;
            }
            bottom = Math.max(bottom, offset);
        }
        y = bottom + 30;
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${y}" viewBox="0 0 ${width} ${y}" role="img" font-family="system-ui,sans-serif"><title>${escape(data.title)} · Wandering Immortal</title><rect width="100%" height="100%" fill="#151f22"/>${elements.join('')}</svg>`;
}
