import { bindSurface, svg } from './graph.mjs';
import { ROLE } from './cultivation.mjs';

const laneWidth = 366, lanePitch = 380;
const cardWidth = 202, cardHeight = 52, stageHeight = 38;
const pathColors = { 'path.qi': '#e1bd7d', 'path.body': '#83c6ae', 'path.soul': '#beb0e4' };
const routeColors = { ordinary: '#a3c8b9', alternative: '#e2bc79', provisional: '#bfb0e8',
    recovery: '#8cbbd6', local: '#87d8b2' };
const routeNames = { ordinary: 'Advancement', alternative: 'Alternative route', provisional: 'Provisional route',
    recovery: 'Recovery or failure', local: 'Local route' };
const provisional = item => item.evidence.length > 0 && item.evidence.every(claim =>
    ['provisional', 'author_direction_in_review', 'unresolved', 'superseded'].includes(claim.disposition));
const m = document.createElement('canvas').getContext('2d');
const text = (x, y, value, className, attrs = {}) => svg('text', { x, y, class: className, ...attrs }, value);

function lines(value, width, font = '650 17px system-ui', max = 2) {
    m.font = font;
    const result = [''];
    for (const word of value.trim().split(/\s+/)) {
        const last = result.at(-1);
        const next = last ? last + ' ' + word : word;
        if (last && m.measureText(next).width > width) result.push(word);
        else result[result.length - 1] = next;
    }
    const shown = result.slice(0, max);
    if (result.length > max) shown[max - 1] += '…';
    return shown.map(line => {
        if (m.measureText(line).width <= width) return line;
        let short = line;
        while (short && m.measureText(short + '…').width > width) short = short.slice(0, -1);
        return short.trimEnd() + '…';
    });
}

function bounds(lanes) {
    if (!lanes.length) return null;
    const x = Math.min(...lanes.map(lane => lane.x));
    const y = Math.min(...lanes.map(lane => lane.top));
    return { x, y, w: Math.max(...lanes.map(lane => lane.x + lane.w)) - x,
        h: Math.max(...lanes.map(lane => lane.bottom)) - y };
}

function layout(paths, expanded, showLocal) {
    const lanes = [], cards = new Map(), anchors = new Map(), roots = new Map();
    paths.forEach((path, index) => {
        const x = path.kind === 'contemporary' && paths.length > 1
            ? (['path.qi', 'path.body', 'path.soul'].indexOf(path.id) + 1 || index + 1) * lanePitch
            : index % 3 * lanePitch;
        const historical = path.kind !== 'contemporary';
        const base = historical ? 0 : ({ 'path.qi': 16, 'path.body': -21, 'path.soul': 43 }[path.id] ?? 0);
        const step = ({ 'path.qi': 97, 'path.body': 99, 'path.soul': 92 }[path.id] ?? 86);
        const members = path.members.filter(member => !member.local || showLocal);
        const children = new Map();
        for (const member of members) {
            const parent = member.parent ?? path.id;
            if (!children.has(parent)) children.set(parent, []);
            children.get(parent).push(member);
        }
        let y = base;
        const lane = { path, x, top: base - 145, bottom: base + cardHeight + 47, w: laneWidth, cards: [] };
        const put = (item, left, top, w, h, parent, level, count = 0) => {
            const card = { item, x: left, y: top, w, h, parent, level, count };
            cards.set(item.id, card);
            lane.cards.push(card);
            return card;
        };
        function placeChildren(parent, nearest, top, depth = 0, open = true) {
            for (const member of children.get(parent) ?? []) {
                const visible = open || member.local && cards.has(parent);
                anchors.set(member.id, visible ? member.id : nearest);
                if (visible) {
                    put(member, x + 12 + Math.min(depth, 4) * 8, top, 144 - Math.min(depth, 4) * 8, stageHeight,
                        nearest, depth + 1, children.get(member.id)?.length ?? 0);
                    top -= stageHeight + 7;
                }
                top = placeChildren(member.id, visible ? member.id : nearest, top, depth + 1,
                    visible && expanded.has(member.id));
            }
            return top;
        }
        const ordered = [...children.get(path.id) ?? []].sort((a, b) =>
            (a.order ?? Infinity) - (b.order ?? Infinity) || a.label.localeCompare(b.label));
        for (const item of ordered) {
            const descendants = children.get(item.id) ?? [];
            put(item, x + 63, y, cardWidth, cardHeight, undefined, 0, descendants.length);
            if (!roots.has(path.id)) roots.set(path.id, item.id);
            anchors.set(item.id, item.id);
            const top = placeChildren(item.id, item.id, y - stageHeight - 9, 0, expanded.has(item.id));
            y = Math.min(y - step, top - 21);
        }
        lane.top = Math.min(lane.top, y - 13);
        lanes.push(lane);
    });

    if (paths[0]?.kind !== 'contemporary') {
        let bottom;
        for (let first = 0; first < lanes.length; first += 3) {
            const row = lanes.slice(first, first + 3);
            const offset = bottom === undefined ? 0 : bottom + 20 - Math.min(...row.map(lane => lane.top));
            for (const lane of row) {
                lane.top += offset;
                lane.bottom += offset;
                for (const card of lane.cards) card.y += offset;
            }
            bottom = Math.max(...row.map(lane => lane.bottom));
        }
    }

    const edges = [], slots = new Map();
    for (const lane of lanes) {
        for (const route of lane.path.routes) {
            if (route.local && !showLocal) continue;
            const from = cards.get(anchors.get(route.from)), to = cards.get(anchors.get(route.to));
            if (!from || !to || from === to) continue;
            const kind = route.local ? 'local' : route.kind === 'recovery' || route.kind === 'failure' ? 'recovery'
                : provisional(route) ? 'provisional' : route.kind === 'alternative' ? 'alternative' : 'ordinary';
            const key = [from.item.id, to.item.id].sort().join('/');
            const straight = kind === 'ordinary' && Math.abs(from.x - to.x) < 10 && to.y < from.y;
            const slot = slots.get(key) ?? 0;
            if (!straight) slots.set(key, slot + 1);
            const geometry = routeGeometry(from, to, straight, slot);
            edges.push({ ...geometry, route, kind });
            lane.w = Math.max(lane.w, geometry.x - lane.x + 18);
        }
    }
    return { lanes, cards, edges, roots };
}

function routeGeometry(from, to, straight, slot) {
    if (straight) {
        const x = from.x + from.w / 2, y = (from.y + to.y + to.h) / 2;
        return { d: `M${x} ${from.y}V${to.y + to.h + 1}`, x, y };
    }
    if (Math.abs(from.x - to.x) > laneWidth / 2) {
        const left = from.x < to.x;
        const start = left ? from.x + from.w : from.x;
        const end = left ? to.x : to.x + to.w;
        const x = (start + end) / 2;
        const y1 = from.y + from.h / 2, y2 = to.y + to.h / 2;
        return { d: `M${start} ${y1}C${x} ${y1} ${x} ${y2} ${end} ${y2}`, x, y: (y1 + y2) / 2 };
    }
    const a = from.x + from.w, b = to.x + to.w;
    const y1 = from.y + from.h / 2, y2 = to.y + to.h / 2;
    const bend = Math.max(a, b) + 24 + slot * 22;
    const y = (y1 + y2) / 2 + (slot % 2 ? 7 : -7);
    return { d: `M${a} ${y1}C${bend} ${y1} ${bend} ${y1} ${bend} ${y1 + (y2 - y1) / 3}
        V${y2 - (y2 - y1) / 3}C${bend} ${y2} ${bend} ${y2} ${b + 1} ${y2}`, x: bend, y };
}

function markerDefs() {
    const defs = svg('defs');
    for (const [key, color] of Object.entries(routeColors)) {
        const marker = svg('marker', { id: 'cultivation-arrow-' + key, markerWidth: 7, markerHeight: 7,
            refX: 6, refY: 3.5, orient: 'auto', viewBox: '0 0 7 7' });
        marker.append(svg('path', { d: 'M1 1L6 3.5 1 6Z', fill: color }));
        defs.append(marker);
    }
    return defs;
}

const reviewGroups = {
    runtime_defect: 'conflict', implementation_inconsistency: 'conflict', source_contradiction: 'conflict'
};
function indicators(item, view) {
    const issues = view.bySubject.get(item.id) ?? [];
    const marks = new Map();
    for (const issue of issues) {
        const name = reviewGroups[issue.category] ?? 'question';
        marks.set(name, name === 'conflict' ? 'Contradiction or inconsistency' : 'Development or review question');
    }
    if (provisional(item)) marks.set('proposed', 'Provisional or retired evidence');
    if (view.watched.has(item.id)) marks.set('sync', 'Source review needed');
    return marks;
}

function drawMarks(group, marks, x, y, step = 11) {
    for (const [kind, label] of marks) {
        const dot = svg('circle', { cx: x, cy: y, r: 3.3, class: 'cult-mark cult-mark-' + kind });
        dot.append(svg('title', {}, label));
        group.append(dot);
        x -= step;
    }
}

function drawCard(card, lane, options) {
    const { item, x, y, w, h, level, count } = card;
    const { selected, focused, expanded, art, view } = options;
    const marks = indicators(item, view);
    const label = (item.local ? 'Local proposal · ' : '') + item.label;
    const role = ROLE[item.role];
    const group = svg('g', { transform: `translate(${x} ${y})`, 'data-entity': item.id,
        'data-cultivation-card': item.id, 'data-role': item.role, 'data-local': Boolean(item.local),
        'aria-label': label, 'aria-pressed': item.id === selected, tabindex: 0, role: 'button', class: 'cult-node' });
    group.append(svg('title', {}, [label, role, ...marks.values()].join(' · ')),
        svg('rect', { width: w, height: h, rx: level ? 6 : 9, class: 'cult-node-box' }),
        svg('path', { d: `M3 9V${h - 9}`, stroke: pathColors[lane.path.id] ?? '#adbdc3', class: 'cult-node-accent' }));
    const image = art.get(item.id);
    const availableWidth = w - (image ? 64 : count ? 43 : 26);
    const words = lines(item.label, availableWidth, level ? '610 13px system-ui' : '650 17px system-ui');
    const start = words.length === 1 ? h / 2 + (level ? 4 : 3) : h / 2 - 4;
    const captions = svg('g');
    words.forEach((value, i) => captions.append(text(13, start + i * (level ? 13 : 16), value,
        level ? 'cult-stage-label' : 'cult-node-label')));
    group.append(captions);
    if (!level && words.length === 1 && (item.role !== 'realm' || item.local)) {
        group.append(text(13, h - 7, item.local ? 'Local proposal' : role, 'cult-node-detail'));
    }
    if (image) {
        const thumb = svg('image', { href: image.url, x: w - (count ? 72 : 49), y: 3, width: 47, height: h - 7,
            class: 'cult-node-art', 'aria-hidden': 'true' });
        thumb.addEventListener('error', () => {
            thumb.remove();
            captions.replaceChildren(...lines(item.label, w - (count ? 43 : 26)).map((value, i, list) =>
                text(13, (list.length === 1 ? h / 2 + 3 : h / 2 - 4) + i * 16, value, 'cult-node-label')));
        }, { once: true });
        group.append(thumb);
    }
    drawMarks(group, marks, w - (count ? 37 : 11), 8);
    if (focused.has(item.id)) group.append(text(w - 13, h - 7, '✓', 'cult-focus-mark', { 'text-anchor': 'middle' }));
    if (count) {
        const open = expanded.has(item.id);
        const toggle = svg('g', { 'data-stage-toggle': item.id, tabindex: 0, role: 'button', 'aria-expanded': open,
            'aria-label': `${open ? 'Hide' : 'Show'} ${count} details for ${item.label}`, class: 'cult-node-toggle' });
        toggle.append(svg('rect', { x: w - 33, y: h / 2 - 17, width: 29, height: 34, rx: 6 }),
            text(w - 18, h / 2 + 5, open ? '−' : '+', 'cult-toggle-label', { 'text-anchor': 'middle' }));
        // SVG controls share a visual card but have independent keyboard stops.
        const container = svg('g');
        container.append(group, svg('g', { transform: `translate(${x} ${y})` }));
        container.lastChild.append(toggle);
        return container;
    }
    return group;
}

function drawEdge(edge, options) {
    const { route, kind, d, x, y } = edge;
    const marks = indicators(route, options.view);
    const label = `${route.label} · ${routeNames[kind]}`;
    const group = svg('g', { 'data-edge': route.id, 'data-kind': kind, 'aria-pressed': route.id === options.selected,
        'aria-label': label, class: 'cult-route', tabindex: 0, role: 'button' });
    group.append(svg('title', {}, [label, ...marks.values()].join(' · ')),
        svg('path', { d, class: 'cult-route-hit' }),
        svg('path', { d, class: 'cult-route-line', stroke: routeColors[kind], 'marker-end': `url(#cultivation-arrow-${kind})` }),
        svg('circle', { cx: x, cy: y, r: 11, class: 'cult-route-port-hit' }),
        svg('circle', { cx: x, cy: y, r: 3.9, class: 'cult-route-port', stroke: routeColors[kind] }));
    drawMarks(group, marks, x + 13, y - 7, -8);
    const [short] = lines(route.label, 136, '600 10px system-ui', 1);
    const w = Math.ceil(m.measureText(short).width) + 12;
    const caption = svg('g', { class: 'cult-route-caption', transform: `translate(${x} ${y})` });
    caption.append(svg('rect', { x: 9, y: -8, width: w, height: 16, rx: 4 }), text(15, 3.7, short, 'cult-route-label'));
    group.append(caption);
    return group;
}

export function createCultivationSurface(surface, handlers) {
    const scene = svg('g', { class: 'cult-scene' });
    const backdrop = svg('g'), connectors = svg('g'), cards = svg('g');
    scene.append(backdrop, connectors, cards);
    surface.append(markerDefs(), scene);
    let drawing, options, camera = { x: 0, y: 0, scale: 1 };
    let size = { w: 0, h: 0 }, frame, pendingView = 'initial';
    let things = new Map();

    function transform() {
        frame = undefined;
        scene.setAttribute('transform', `translate(${camera.x} ${camera.y}) scale(${camera.scale})`);
        surface.dataset.detail = camera.scale >= .78 ? 'full' : 'overview';
        handlers.zoom(Math.round(camera.scale * 100));
    }

    function schedulePaint() {
        if (frame === undefined) frame = requestAnimationFrame(transform);
    }

    function center(x, y, scale) {
        camera = { x: size.w / 2 - x * scale, y: size.h / 2 - y * scale, scale };
        transform();
    }

    function reset(path = options?.paths[0]?.id) {
        const lane = drawing?.lanes.find(row => row.path.id === path);
        if (!lane || !size.w || !size.h) return;
        pendingView = undefined;
        const root = drawing.cards.get(drawing.roots.get(path));
        const scale = size.w < 560 ? .93 : 1;
        const x = root ? root.x + root.w / 2 : lane.x + lane.w / 2;
        center(x, lane.bottom - Math.min(235, size.h * .38), scale);
    }

    function fit(path) {
        const lanes = drawing?.lanes.filter(row => !path || row.path.id === path) ?? [];
        const box = bounds(lanes);
        if (!box || size.w < 50 || size.h < 50) return;
        pendingView = undefined;
        const scale = Math.min(1.25, (size.w - 32) / box.w, (size.h - 54) / box.h);
        center(box.x + box.w / 2, box.y + box.h / 2, scale);
    }

    function resize() {
        const w = surface.clientWidth, h = surface.clientHeight;
        if (!w || !h) return;
        surface.setAttribute('viewBox', `0 0 ${w} ${h}`);
        if (size.w && size.h) {
            camera.x += (w - size.w) / 2;
            camera.y += (h - size.h) / 2;
        }
        size = { w, h };
        if (pendingView && drawing?.lanes.length) {
            if (pendingView === 'initial' && w < 560) reset();
            else fit();
        } else transform();
    }

    function zoom(factor, x = size.w / 2, y = size.h / 2) {
        const scale = Math.max(.08, Math.min(2.8, camera.scale * factor));
        const ratio = scale / camera.scale;
        camera = { x: x - (x - camera.x) * ratio, y: y - (y - camera.y) * ratio, scale };
        schedulePaint();
    }

    function update(next) {
        const active = surface.contains(document.activeElement) ? document.activeElement : null;
        options = next;
        drawing = layout(next.paths, next.expanded, next.showLocal);
        things = new Map();
        backdrop.replaceChildren();
        connectors.replaceChildren();
        cards.replaceChildren();
        for (const lane of drawing.lanes) {
            const { path, x, top, bottom, w } = lane;
            const color = pathColors[path.id] ?? '#adbdc3';
            backdrop.append(svg('rect', { x, y: top, width: w, height: bottom - top, rx: 13,
                class: 'cult-lane-bg' }));
            const heading = svg('g', { class: 'cultivation-lane', 'data-entity': path.id, 'aria-label': path.label,
                'aria-pressed': path.id === options.selected, tabindex: 0, role: 'button' });
            heading.append(svg('rect', { x: x + 8, y: top + 8, width: w - 16, height: 53, rx: 7, class: 'cult-lane-heading' }),
                svg('path', { d: `M${x + 18} ${top + 17}h22`, stroke: color, 'stroke-width': 2 }),
                text(x + 18, top + 43, path.label, 'cult-lane-title', { fill: color }));
            if (path.coverage === 'unknown') heading.append(text(x + 18, top + 74, 'Progression unspecified', 'cult-lane-note'));
            else if (path.kind === 'contemporary') heading.append(text(x + w - 22, bottom - 15, '↑ ASCENSION', 'cult-lane-note', { 'text-anchor': 'end' }));
            things.set(path.id, { x: x + w / 2, y: top + 36 });
            cards.append(heading);
            for (const card of lane.cards) {
                const parent = drawing.cards.get(card.parent);
                if (parent) {
                    const sx = parent.x + 8, sy = parent.y + parent.h / 2;
                    const tx = card.x + card.w / 2, ty = card.y + card.h;
                    backdrop.append(svg('path', { d: `M${sx} ${sy}H${tx}V${ty}`, class: 'cult-detail-line' }));
                }
                cards.append(drawCard(card, lane, options));
                things.set(card.item.id, { x: card.x + card.w / 2, y: card.y + card.h / 2 });
            }
        }
        for (const edge of drawing.edges) {
            connectors.append(drawEdge(edge, options));
            things.set(edge.route.id, edge);
        }
        if (active) {
            const key = ['stageToggle', 'entity', 'edge'].find(key => active.dataset[key]);
            if (key) [...surface.querySelectorAll('[tabindex="0"]')].find(node => node.dataset[key] === active.dataset[key])
                ?.focus({ preventScroll: true });
        }
        if (next.fit) pendingView = 'fit';
        resize();
    }

    function reveal(id) {
        const p = things.get(id);
        if (!p || !size.w || !size.h) return;
        const x = camera.x + p.x * camera.scale, y = camera.y + p.y * camera.scale;
        if (x > 75 && x < size.w - 75 && y > 45 && y < size.h - 45) return;
        center(p.x, p.y, Math.max(.73, camera.scale));
    }

    new ResizeObserver(resize).observe(surface);
    surface.addEventListener('focusin', event => {
        if (event.target.matches(':focus-visible')) reveal(event.target.dataset.entity ?? event.target.dataset.edge ??
            event.target.dataset.stageToggle);
    });
    bindSurface(surface, {
        camera: () => camera, positionOf: () => null, zoom, schedulePaint, manual() {}, pinch: true,
        ignores: target => Boolean(target.closest('[data-stage-toggle]')),
        handlers: { select: handlers.select, toggleFocus: handlers.toggleFocus, edge: handlers.select }
    });
    return { update, zoom, fit, reset, reveal };
}
