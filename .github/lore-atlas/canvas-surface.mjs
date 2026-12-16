import { bindSurface, svg } from './graph.mjs';
import { before, established, relativeGroups } from './chronology.mjs';
import { AUTHORITY } from './model.mjs';

const gold = '#edcc90', teal = '#90d4bf', coral = '#ffac96', blue = '#abc7ed', muted = '#afc0c1';
const ink = '#121d20';
const text = (x, y, value, size = 14, fill = muted, extra = {}) =>
    svg('text', { x, y, fill, 'font-size': size, ...extra }, value);
const line = (d, stroke, extra = {}) => svg('path', { d, fill: 'none', stroke, 'stroke-width': 1.6, ...extra });
const serif = { 'font-family': 'Georgia,serif' };
const caps = { 'font-weight': 650, 'letter-spacing': 1.5 };
const glyphs = [
    'M3 23 12 8 19 18 23 13 30 23ZM9 13l3 2 3-2M4 6h4M22 6h6',
    'M2 21H30M8 25H24M8 18a8 8 0 1 1 16 0M16 3V7M5 8l3 3M27 8l-3 3',
    'M16 2 20 12 30 16 20 20 16 30 12 20 2 16 12 12ZM16 12l4 4-4 4-4-4Z',
    'M6 29V4M6 6Q12 2 18 6T29 6L25 12 29 18Q23 22 17 18T6 18',
    'M18 2 5 19H15L12 30 27 12H17ZM3 9h5M23 23h6',
    'M2 13Q12 12 16 4Q20 12 30 13L26 16H6ZM8 16V26M13 16V26M19 16V26M24 16V26M4 26H28M2 29H30'
];

function group(id, x, y, label) {
    return svg('g', { transform: `translate(${x} ${y})`, 'data-entity': id, role: 'button', tabindex: 0, 'aria-label': label });
}

function overview(layer, view) {
    layer.append(line('M-150 0H1030l-10 -6m10 6-10 6', '#b79b69'));
    view.eras.forEach((era, i) => {
        const x = i * 176, side = i % 2 ? 1 : -1;
        const recorded = era.accounts.some(established);
        const color = recorded ? teal : gold;
        const count = view.entries.filter(e => view.placements.get(e.id) === era.id).length;
        const measure = era.accounts.map(c => c.object.value.match(/Approximately ([\d,]+ years)/i)?.[1]).find(Boolean);
        const status = recorded ? 'DOCUMENTED' : era.accounts.length ? 'WORKING OUTLINE' : 'OUTLINE ONLY';
        const g = group(era.id, x, side * 146, 'Open ' + era.label);
        layer.append(line(`M${x} 0v${side * 56}`, color),
            line(`M${x} -10l10 10-10 10-10-10Z`, color, { fill: ink }),
            svg('circle', { cx: x, cy: 0, r: 3, fill: color }), g);
        g.append(svg('rect', { x: -142, y: -90, width: 284, height: 180, rx: 12, fill: recorded ? '#1b302f' : '#282b29',
            stroke: color, 'stroke-opacity': .7, 'stroke-dasharray': recorded ? 'none' : '6 5' }),
            line(glyphs[i] ?? glyphs[2], color, { transform: 'translate(-125 -73)', 'stroke-linejoin': 'round' }),
            text(-82,-51,status,13,color,caps), text(-122,-9,era.label,25,'#fff2d9',serif),
            text(-122,18,measure ? '~' + measure + ' · working anchor' : 'Duration open',16),
            line('M-122 38H122','#405051'), text(-122,68,era.count + (era.count === 1 ? ' event' : ' events') + (count ? ' · ' + count + ' working' : ''),16,color),
            line('M99 71l14 -14m-12 0h12v12',color,{ 'stroke-width': 2 }));
    });
}

const width = 232, height = 118;
function layout(view, ids, scope) {
    const pos = new Map();
    const contested = new Set(view.conflicts.flatMap(issue => issue.ids));
    const edges = view.edges.filter(e => !e.working || (!contested.has(e.subject) && !contested.has(e.target)))
        .map(edge => edge.working ? { ...edge, recorded: true } : edge);
    const { chains, unplaced } = relativeGroups(ids, edges, view.history.review, view.label);
    const columns = new Map();
    const rows = [];
    for (const id of chains.flat()) {
        const parents = edges.filter(e => e.recorded && before(e)[1] === id).map(e => before(e)[0]);
        const col = Math.max(0, ...parents.map(parent => (columns.get(parent) ?? -1) + 1));
        columns.set(id, col);
        const row = rows[col] ?? 0;
        pos.set(id, { x: col * 314, y: row * 167 });
        rows[col] = row + 1;
    }
    const across = Math.max(rows.length, Math.ceil(Math.sqrt(ids.length)));
    while (rows.length < across) rows.push(0);
    for (const id of unplaced) {
        const row = Math.min(...rows);
        const col = rows.indexOf(row);
        pos.set(id, { x: col * 314, y: row * 167 });
        rows[col] = row + 1;
    }
    // A new or re-filtered card must not cover a hand-placed card.
    const manual = view.layouts.filter(item => scope === item.scope && pos.has(item.event));
    const occupied = [...manual];
    for (const item of manual) pos.set(item.event, item);
    for (const point of pos.values()) {
        if (manual.includes(point)) continue;
        while (occupied.some(p => Math.abs(p.x - point.x) < width && Math.abs(p.y - point.y) < height)) point.y += 167;
        occupied.push(point);
    }
    return pos;
}

function connect(layer, edge, positions) {
    const [from, to] = before(edge);
    const a = positions.get(from ?? edge.subject), b = positions.get(to ?? edge.target);
    if (!a || !b) return;
    const color = edge.working ? gold : edge.recorded ? teal : blue;
    const dx = b.x - a.x, dy = b.y - a.y;
    const vertical = Math.abs(dx) < width || Math.abs(dx) > 350;
    const side = Math.sign(dx) || 1;
    const up = dy > 0 ? 1 : -1;
    const offset = edge.working && !vertical ? 17 : 0;
    const x = a.x + (vertical ? 0 : side * width / 2), x2 = b.x - (vertical ? 0 : side * width / 2);
    const y = a.y + (vertical ? up * height / 2 : offset);
    const y2 = b.y - (vertical ? (Math.abs(dy) < height ? -up : up) * height / 2 : -offset);
    const mid = (x + x2) / 2;
    const path = vertical ? `M${x} ${y}V${y + up * 21}H${x2}V${y2}` :
        `M${x} ${y}C${mid} ${y} ${mid} ${y2} ${x2} ${y2}`;
    const link = line(path, color, { 'stroke-width': 2, ...(from ? { 'marker-end': 'url(#time-' + color.slice(1) + ')' } : {}),
        'stroke-dasharray': edge.working ? '7 4' : !edge.recorded ? '2 5' : 'none' });
    layer.append(link);
    if (!from) layer.append(text(mid, vertical ? y + up * 21 + 4 : (y + y2) / 2 + 4, edge.relation, 13, color,
        { 'text-anchor': 'middle', stroke: ink, 'stroke-width': 6, 'paint-order': 'stroke' }));
}

function card(view, id, pos, selected, focus, gaps) {
    const event = view.events.get(id);
    const conflict = view.conflicts.some(c => c.ids.includes(id));
    const disputed = event.issues.some(i => i.kind === 'source_conflict');
    const review = view.reviews.some(c => c.ids.includes(id));
    const proposed = event.local || view.proposals.some(p => p.event === id || p.target === id);
    const recorded = view.recorded.get(id);
    const color = conflict ? coral : proposed || review ? gold : recorded.length ? teal : blue;
    const state = event.local ? (conflict ? 'LOCAL · CONFLICT' : 'LOCAL EVENT') : conflict ? 'CONFLICT' : review ? 'REVIEW' : proposed ? 'WORKING' : disputed ? 'SOURCE DISPUTE' :
        recorded.length ? 'RECORDED ERA' : event.eras.length ? 'CANDIDATE ERA' : event.context.length ? 'QUALIFIED' : 'UNPLACED';
    const placement = view.placements.get(id);
    const context = recorded.length ? recorded.map(view.label).join(' / ') : event.eras.length ? 'Tentative · ' + view.label(event.eras[0]) :
        event.context.length ? event.context[0].relation + ' · ' + view.label(event.context[0].eras[0]) : 'Era open';
    const caption = placement ? 'Proposed · ' + view.label(placement) : context;
    const g = group(id, pos.x, pos.y, event.label + ' · ' + state + ' · ' + caption);
    g.append(svg('title', {}, event.label + ' · ' + (event.local ? 'Local proposal' : event.statuses.map(s => AUTHORITY[s]).join(', ')) + ' · ' + caption),
        svg('rect', { x: -116, y: -59, width, height, rx: 9, fill: conflict ? '#392727' : proposed ? '#312e26' : '#1c2b30',
            stroke: color, 'stroke-opacity': selected === id || conflict ? 1 : .62, 'stroke-width': selected === id ? 3 : 1.3 }),
        text(-101,-36,state,12,color,caps), text(88,-35,focus.ids.includes(id) ? '◎' : gaps && event.issues.length ? '?' : '',17,gold));
    const lines = [''];
    for (const word of event.label.match(/[^ ]{1,23}/gu) ?? []) {
        if ((lines.at(-1) + word).length > 24) lines.push('');
        lines[lines.length - 1] += word + ' ';
    }
    lines.slice(0,3).forEach((value,i) => g.append(text(-101,-12 + i * 17,
        i === 2 && lines.length > 3 ? value.trimEnd() + '…' : value, 15, '#f3efdf', { 'font-weight': 600 })));
    g.append(text(-101,44,caption,13,color));
    return g;
}

export function createSurface(surface, handlers) {
    const scene = svg('g');
    const defs = svg('defs');
    for (const color of [teal, gold, blue]) {
        const marker = svg('marker', { id: 'time-' + color.slice(1), markerWidth: 6, markerHeight: 6, refX: 6, refY: 3, orient: 'auto' });
        marker.append(svg('path', { d: 'M0 0L6 3 0 6Z', fill: color }));
        defs.append(marker);
    }
    surface.append(defs, scene);
    let view, scope, selected, focus, gaps, signature;
    let positions = new Map(), camera = { x: 0, y: 0, scale: 1 }, auto = true;
    function transform() {
        scene.setAttribute('transform', `translate(${camera.x} ${camera.y}) scale(${camera.scale})`);
        handlers.zoom(Math.round(camera.scale * 100));
    }
    function paint() {
        const previous = surface.contains(document.activeElement) && document.activeElement.dataset.entity;
        scene.replaceChildren();
        if (scope === 'global') overview(scene, view);
        else {
            for (const edge of view.edges) if (['before','after','overlaps','during'].includes(edge.relation)) connect(scene, edge, positions);
            for (const [id,pos] of positions) scene.append(card(view,id,pos,selected,focus,gaps));
            if (!positions.size) scene.append(text(0,0,'No events under these filters.',16));
        }
        if (previous) scene.querySelector(`[data-entity="${CSS.escape(previous)}"]`)?.focus({ preventScroll: true });
        transform();
    }
    function fit(initial = false) {
        const w = surface.clientWidth, h = surface.clientHeight;
        if (!w || !h || !view) return;
        auto = true;
        const box = scene.getBBox();
        const scale = Math.min(1.25, (w - 28) / (box.width + 12), Math.max(60,h - 100) / (box.height + 12));
        camera = { scale, x: w / 2 - (box.x + box.width / 2) * scale, y: h / 2 - (box.y + box.height / 2) * scale };
        if (initial && scale < .54) {
            camera.scale = .78;
            camera.x = 20 - box.x * camera.scale;
            camera.y = Math.max(52 - box.y * camera.scale, h / 2 - (box.y + box.height / 2) * camera.scale);
        }
        transform();
    }
    function zoom(factor, x = surface.clientWidth / 2, y = surface.clientHeight / 2) {
        const scale = Math.max(.01, Math.min(3.2, camera.scale * factor));
        const ratio = scale / camera.scale;
        camera = { scale, x: x - (x - camera.x) * ratio, y: y - (y - camera.y) * ratio };
        auto = false;
        transform();
    }
    new ResizeObserver(() => { if (auto) fit(true); }).observe(surface);
    bindSurface(surface, {
        camera: () => camera, positionOf: id => positions.get(id), zoom, manual: () => { auto = false; },
        move: (id, position) => { positions.set(id, position); paint(); },
        schedulePaint: transform,
        handlers: { ...handlers, drop(id) { if (positions.has(id)) handlers.drop(id, positions.get(id)); } }
    });
    return {
        fit, zoom,
        locate(id) {
            const pos = positions.get(id);
            if (!pos) return;
            auto = false;
            const scale = Math.max(.9, camera.scale);
            camera = { scale, x: surface.clientWidth / 2 - pos.x * scale, y: surface.clientHeight / 2 - pos.y * scale };
            transform();
        },
        update(data, key, ids, selection, session, showGaps) {
            const next = [key, ...ids].join('/');
            view = data;
            scope = key;
            selected = selection;
            focus = session;
            gaps = showGaps;
            positions = layout(view, ids, scope);
            paint();
            if (signature !== next || auto) fit(true);
            signature = next;
        },
        export(title, filters) {
            const box = scene.getBBox();
            const w = Math.max(850, Math.ceil(box.width + 80)), h = Math.ceil(box.height + 165);
            const root = svg('svg', { width: w, height: h, viewBox: `0 0 ${w} ${h}`, 'font-family': 'system-ui,sans-serif' });
            const copy = scene.cloneNode(true);
            copy.setAttribute('transform', `translate(${(w - box.width) / 2 - box.x} ${104 - box.y})`);
            for (const node of copy.querySelectorAll('[data-entity]')) for (const key of ['role','tabindex','data-entity']) node.removeAttribute(key);
            root.append(svg('rect', { width: w, height: h, fill: ink }), defs.cloneNode(true),
                text(28,38,'Chronology canvas · ' + title,26,gold,serif), text(28,66,filters.join(' · ')),
                copy, text(28,h-20,'Non-canonical · Relative order only · Arrows show precedence · Dashed gold = working · Dotted = candidate'));
            return new XMLSerializer().serializeToString(root);
        }
    };
}
