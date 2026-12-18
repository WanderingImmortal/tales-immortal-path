import { bindSurface, svg } from './graph.mjs';
import { CHALLENGE, ROLE, STAGE_PRESENTATION } from './cultivation.mjs';

const laneWidth = 392, detailSpace = 316;
const cardWidth = 202, cardHeight = 52, stageWidth = 170, stageHeight = 48;
const milestonePreviewWidth = 236;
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

function layout(paths, expanded, expandedMilestone, showLocal) {
    const lanes = [], cards = new Map(), anchors = new Map(), roots = new Map();
    let nextLane = 0;
    paths.forEach((path, index) => {
        const historical = path.kind !== 'contemporary';
        if (historical && index % 3 === 0) nextLane = 0;
        const x = nextLane;
        const base = historical ? 0 : ({ 'path.qi': 16, 'path.body': -21, 'path.soul': 43 }[path.id] ?? 0);
        const step = ({ 'path.qi': 101, 'path.body': 103, 'path.soul': 96 }[path.id] ?? 90);
        const members = path.members.filter(member => !member.local || showLocal);
        const openStages = members.some(member => member.parent && member.parent !== path.id &&
            (expanded.has(member.parent) || member.local));
        const showMilestone = path.routes.some(route => route.id === expandedMilestone && (!route.local || showLocal));
        const extra = (openStages ? detailSpace : 0) + (showMilestone ? milestonePreviewWidth + 30 : 0);
        nextLane += laneWidth + extra + 14;
        const children = new Map();
        for (const member of members) {
            const parent = member.parent ?? path.id;
            if (!children.has(parent)) children.set(parent, []);
            children.get(parent).push(member);
        }
        let y = base;
        const lane = { path, x, top: base - 145, bottom: base + cardHeight + 47, w: laneWidth + extra,
            cards: [], details: [], groups: [] };
        const put = (item, left, top, w, h, level, count = 0) => {
            const card = { item, x: left, y: top, w, h, level, count };
            cards.set(item.id, card);
            lane.cards.push(card);
            return card;
        };
        const presentation = member => member.presentation?.kind ??
            (member.role === 'threshold' ? 'threshold' : member.role === 'transitional_state' ? 'transition' : 'alternative');

        function placeChildren(parent, nearest, top, depth = 0, open = true) {
            const items = children.get(parent) ?? [];
            const visible = items.filter(item => open || item.local && cards.has(parent));
            for (const item of items) anchors.set(item.id, visible.includes(item) ? item.id : nearest);
            const byPosition = new Map();
            const sequenced = visible.filter(item => presentation(item) === 'sequence')
                .sort((a, b) => (a.presentation.group ?? '').localeCompare(b.presentation.group ?? '') ||
                    a.presentation.position - b.presentation.position);
            const associated = visible.filter(item => presentation(item) !== 'sequence');
            const stepY = stageHeight + 13;
            let sequenceTop = top, associatedTop = top, exceptionalTop = top;
            for (const [index, item] of sequenced.entries()) {
                const { group = '', position } = item.presentation;
                const left = x + 186 + Math.min(depth, 3) * 7;
                put(item, left, sequenceTop, stageWidth, stageHeight, depth + 1, children.get(item.id)?.length ?? 0);
                const previous = byPosition.get(JSON.stringify([group, position - 1]));
                lane.details.push({ from: previous ?? nearest, to: item.id, kind: previous ? 'sequence' : 'component' });
                byPosition.set(JSON.stringify([group, position]), item.id);
                sequenceTop -= stepY;
                // Print the account once, above its highest shown step.
                const next = sequenced[index + 1];
                if (group && next?.presentation.group !== group) {
                    lane.groups.push({ x: left, y: sequenceTop + 3, text: group });
                    sequenceTop -= 12;
                }
            }
            for (const item of associated) {
                const kind = presentation(item);
                const split = !sequenced.length && ['failure','recovery'].includes(kind);
                const sequencePosition = item.presentation?.position;
                const predecessor = sequencePosition && byPosition.get(JSON.stringify([item.presentation?.group ?? '', sequencePosition - 1]));
                if (predecessor) associatedTop = Math.min(associatedTop, cards.get(predecessor).y - stepY);
                const left = x + (sequenced.length || split ? 12 : 186) + Math.min(depth, 3) * 7;
                put(item, left, split ? exceptionalTop : associatedTop, stageWidth, stageHeight,
                    depth + 1, children.get(item.id)?.length ?? 0);
                lane.details.push({ from: predecessor || nearest, to: item.id, kind });
                if (split) exceptionalTop -= stepY;
                else associatedTop -= stepY;
            }
            let next = Math.min(sequenceTop, associatedTop, exceptionalTop);
            for (const item of items) {
                const shown = visible.includes(item);
                next = placeChildren(item.id, shown ? item.id : nearest, next, depth + 1, shown && expanded.has(item.id));
            }
            return next;
        }

        const ordered = [...children.get(path.id) ?? []].sort((a, b) =>
            (a.order ?? Infinity) - (b.order ?? Infinity) || a.label.localeCompare(b.label));
        for (const item of ordered) {
            const descendants = children.get(item.id) ?? [];
            put(item, x + 63 + (openStages ? detailSpace : 0), y, cardWidth, cardHeight, 0, descendants.length);
            if (!roots.has(path.id)) roots.set(path.id, item.id);
            anchors.set(item.id, item.id);
            const top = placeChildren(item.id, item.id, y - stageHeight - 10, 0, expanded.has(item.id));
            y = Math.min(y - step, top - 24);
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
                for (const group of lane.groups) group.y += offset;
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
            const previewX = Math.max(from.x + from.w, to.x + to.w, geometry.x) + 57;
            edges.push({ ...geometry, route, kind, previewX });
            lane.w = Math.max(lane.w, geometry.x - lane.x + 20,
                route.id === expandedMilestone ? previewX + milestonePreviewWidth - lane.x + 12 : 0);
        }
    }
    return { lanes, cards, edges, roots };
}

function stageConnection(from, to, kind) {
    if (kind === 'sequence') {
        const x = to.x + to.w / 2;
        return `M${x} ${from.y}V${to.y + to.h + 1}`;
    }
    const x = to.x + to.w * (kind === 'failure' ? .25 : .72), y = to.y + to.h;
    return `M${from.x} ${from.y + from.h / 2}H${x}V${y}`;
}

function routeGeometry(from, to, straight, slot) {
    if (straight) {
        const x = from.x + from.w / 2, y = (from.y + to.y + to.h) / 2;
        return { d: `M${x} ${from.y}V${to.y + to.h + 1}`, x, y };
    }
    if (from.item.path !== to.item.path) {
        const left = from.x < to.x;
        const start = left ? from.x + from.w : from.x;
        const end = left ? to.x : to.x + to.w;
        const x = (start + end) / 2;
        const y1 = from.y + from.h / 2, y2 = to.y + to.h / 2;
        return { d: `M${start} ${y1}C${x} ${y1} ${x} ${y2} ${end} ${y2}`, x, y: (y1 + y2) / 2 };
    }
    const a = from.x + from.w, b = to.x + to.w;
    const y1 = from.y + from.h / 2, y2 = to.y + to.h / 2;
    const bend = Math.max(a, b) + 24 + slot * 28;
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
    const presentation = item.presentation?.kind;
    const role = STAGE_PRESENTATION[presentation] ?? ROLE[item.role];
    const group = svg('g', { transform: `translate(${x} ${y})`, 'data-entity': item.id,
        'data-cultivation-card': item.id, 'data-role': item.role, 'data-local': Boolean(item.local),
        ...(presentation && { 'data-presentation': presentation }),
        'aria-label': label, 'aria-pressed': item.id === selected, tabindex: 0, role: 'button', class: 'cult-node' });
    group.append(svg('title', {}, [label, role, ...marks.values()].join(' · ')),
        svg('rect', { width: w, height: h, rx: level ? 6 : 9, class: 'cult-node-box' }),
        svg('path', { d: `M3 9V${h - 9}`, stroke: pathColors[lane.path.id] ?? '#adbdc3', class: 'cult-node-accent' }));
    const image = art.get(item.id);
    const availableWidth = w - (image ? 64 : count ? 43 : 26);
    const words = lines(item.label, availableWidth, level ? '610 13px system-ui' : '650 17px system-ui');
    const start = level ? (words.length === 1 ? 21 : 14) : words.length === 1 ? h / 2 + 3 : h / 2 - 4;
    const captions = svg('g');
    words.forEach((value, i) => captions.append(text(13, start + i * (level ? 13 : 16), value,
        level ? 'cult-stage-label' : 'cult-node-label')));
    group.append(captions);
    if (presentation) group.append(text(13, h - 6, role, 'cult-stage-detail'));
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


const challengeSymbols = { heavenly: 'ϟ', transformation: '◈', mental: '◉', dao: '✦', other: '•', none: '−' };

function drawEdge(edge, options) {
    const { route, kind, d, x, y } = edge;
    const marks = indicators(route, options.view);
    const types = route.challenges.map(row => CHALLENGE[row.kind]);
    const challengeLabel = types.length ? types.join(' · ') : 'Challenge unspecified';
    const label = `${route.label} · ${routeNames[kind]}`;
    const group = svg('g', { 'data-edge': route.id, 'data-kind': kind, 'aria-pressed': route.id === options.selected,
        'aria-label': label, 'aria-description': challengeLabel, class: 'cult-route', tabindex: 0, role: 'button' });
    group.append(svg('title', {}, [label, challengeLabel, ...marks.values()].join(' · ')),
        svg('path', { d, class: 'cult-route-hit' }),
        svg('path', { d, class: 'cult-route-line', stroke: routeColors[kind], 'marker-end': `url(#cultivation-arrow-${kind})` }),
        svg('circle', { cx: x, cy: y, r: 13, class: 'cult-route-port-hit' }),
        svg('path', { d: `M${x} ${y - 11}l12 11-12 11-12-11Z`, class: 'cult-milestone',
            stroke: routeColors[kind] }));
    const symbol = types.length > 1 ? '⁺' : challengeSymbols[route.challenges[0]?.kind];
    if (symbol) group.append(text(x, y + 3.5, symbol, 'cult-milestone-symbol', { 'text-anchor': 'middle' }));
    drawMarks(group, marks, x + 15, y - 10, -8);
    if (route.id !== options.expandedMilestone) {
        const [short] = lines(route.label, 138, '650 11px system-ui', 1);
        const w = Math.ceil(m.measureText(short).width) + 13;
        const caption = svg('g', { class: 'cult-route-caption', transform: `translate(${x} ${y})` });
        caption.append(svg('rect', { x: 13, y: -9, width: w, height: 18, rx: 4 }),
            text(19, 4, short, 'cult-route-label'));
        group.append(caption);
    }
    return group;
}

function drawMilestoneToggle(edge, options) {
    if (edge.route.id !== options.selected && edge.route.id !== options.expandedMilestone) return null;
    const { x, y, route } = edge;
    const expanded = route.id === options.expandedMilestone;
    const toggle = svg('g', { 'data-stage-toggle': route.id, tabindex: 0, role: 'button', 'aria-expanded': expanded,
        'aria-label': `${expanded ? 'Collapse' : 'Expand'} milestone ${route.label}`, class: 'cult-node-toggle cult-milestone-toggle' });
    toggle.append(svg('rect', { x: x - 11, y: y + 13, width: 22, height: 18, rx: 4 }),
        text(x, y + 27, expanded ? '−' : '+', 'cult-toggle-label', { 'text-anchor': 'middle' }));
    return toggle;
}

function drawMilestonePreview(edge, options) {
    const { route, x, y, previewX } = edge;
    const group = svg('g', { 'data-milestone-preview': route.id, class: 'cult-milestone-preview' });
    const categories = route.challenges.length ? route.challenges.map(row => CHALLENGE[row.kind]) : ['Challenge unspecified'];
    const commitment = options.view.facets(route.id).commitment?.[0]?.object.value;
    const body = commitment ? lines(commitment, milestonePreviewWidth - 28, '12px system-ui', 3) : [];
    const height = 41 + categories.length * 19 + body.length * 15 + (body.length ? 12 : 0);
    const top = y - height / 2;
    group.append(svg('path', { d: `M${x + 14} ${y}H${previewX}`, class: 'cult-detail-line' }),
        svg('rect', { x: previewX, y: top, width: milestonePreviewWidth, height, rx: 8 }));
    group.append(text(previewX + 13, top + 22, lines(route.label, milestonePreviewWidth - 27, '650 14px system-ui', 1)[0],
        'cult-preview-title'));
    categories.forEach((category, index) => group.append(text(previewX + 13, top + 44 + index * 19,
        category, 'cult-preview-detail')));
    body.forEach((line, index) => group.append(text(previewX + 13, top + 48 + categories.length * 19 + index * 15,
        line, 'cult-preview-detail')));
    return group;
}

export function createCultivationSurface(surface, handlers) {
    const scene = svg('g', { class: 'cult-scene' });
    const backdrop = svg('g'), connectors = svg('g'), cards = svg('g'), overlays = svg('g');
    scene.append(backdrop, connectors, cards, overlays);
    surface.append(markerDefs(), scene);
    let drawing, options, camera = { x: 0, y: 0, scale: 1 };
    let size = { w: 0, h: 0 }, frame, pendingView = 'initial';
    let things = new Map(), milestones = new Map();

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
        drawing = layout(next.paths, next.expanded, next.expandedMilestone, next.showLocal);
        things = new Map();
        milestones = new Map();
        backdrop.replaceChildren();
        connectors.replaceChildren();
        cards.replaceChildren();
        overlays.replaceChildren();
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
            for (const detail of lane.details) {
                const from = drawing.cards.get(detail.from), to = drawing.cards.get(detail.to);
                backdrop.append(svg('path', { d: stageConnection(from, to, detail.kind),
                    'data-stage-from': detail.from, 'data-stage-to': detail.to, 'data-stage-connection': detail.kind,
                    class: 'cult-detail-line', ...(detail.kind === 'sequence' && { 'marker-end': 'url(#cultivation-arrow-ordinary)' }) }));
            }
            for (const group of lane.groups) cards.append(text(group.x, group.y, group.text, 'cult-stage-group'));
            for (const card of lane.cards) {
                cards.append(drawCard(card, lane, options));
                things.set(card.item.id, { x: card.x + card.w / 2, y: card.y + card.h / 2 });
            }
        }
        for (const edge of drawing.edges) {
            connectors.append(drawEdge(edge, options));
            things.set(edge.route.id, edge);
            const toggle = drawMilestoneToggle(edge, options);
            if (edge.route.id === options.expandedMilestone) {
                const preview = drawMilestonePreview(edge, options);
                overlays.append(preview);
                milestones.set(edge.route.id, preview);
            }
            if (toggle) overlays.append(toggle);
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
    function revealMilestone(id) {
        const preview = milestones.get(id);
        if (!preview || !size.w || !size.h) return;
        const box = preview.getBBox();
        const right = camera.x + (box.x + box.width) * camera.scale;
        if (right > size.w - 24) {
            camera.x -= right - size.w + 24;
            schedulePaint();
        }
    }
    return { update, zoom, fit, reset, reveal, revealMilestone };
}
