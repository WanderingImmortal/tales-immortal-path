import { edgeLabel, focusMembers, groupOf, PREDICATE, RELATIONSHIP_GROUPS } from './model.mjs';

const NS = 'http://www.w3.org/2000/svg';
const CARD_WIDTH = 174;
const CARD_HEIGHT = 54;
const COLORS = { local: '#f3c56b', political: '#66b1a0', conflict: '#d98878', event: '#cba96d', family: '#aaa5cf', mentorship: '#c693b6', geography: '#81a9d1', technique: '#b8a4da' };
const GROUP_STYLE = {
    Faction: ['#70bead','#182c2a','M2 4L9 1 16 4V10C16 13 12 16 9 17 6 16 2 13 2 10Z M6 8H12 M9 5V12'],
    Character: ['#a9bde2','#202b3a','M9 9A3 3 0 1 0 9 3 3 3 0 1 0 9 9 M3 15C3 10 15 10 15 15'],
    Event: ['#d7b87e','#342b21','M9 1L17 9 9 17 1 9Z M6 9H12 M9 6V12'],
    Technique: ['#b8a4da','#2a2439','M3 3H7L9 5 11 3H15V14H11L9 16 7 14H3Z M9 5V16'],
    other: ['#a7afbf','#242b34','M3 4H15V14H3Z M6 7H12 M6 10H12']
};
const labelMeasure = document.createElement('canvas').getContext('2d');
labelMeasure.font = '630 12px system-ui';

export function svg(tag, attrs = {}, value = '') {
    const node = document.createElementNS(NS, tag);
    for (const [key, val] of Object.entries(attrs)) node.setAttribute(key, val);
    if (value) node.textContent = value;
    return node;
}

function bounds(nodes, positions) {
    const xs = nodes.map(node => positions.get(node.id).x);
    const ys = nodes.map(node => positions.get(node.id).y);
    const x = Math.min(...xs) - CARD_WIDTH / 2 - 48;
    const y = Math.min(...ys) - CARD_HEIGHT / 2 - 38;
    return {
        x, y, width: Math.max(...xs) + CARD_WIDTH / 2 + 48 - x,
        height: Math.max(...ys) + CARD_HEIGHT / 2 + 38 - y
    };
}

export function layout(nodes, edges) {
    const groups = ['Faction', 'Character', 'Event', 'Technique', 'Other'];
    const lanes = groups.map(group => nodes.filter(node => {
        const kind = groupOf(node);
        return kind === group || (group === 'Other' && !groups.includes(kind));
    })).flatMap(lane => Array.from({ length: Math.ceil(lane.length / 9) }, (_, index) =>
        lane.slice(index * 9, (index + 1) * 9)));
    if (nodes.length === 2 && lanes.length === 1 && edges.some(e => e.local)) {
        lanes.splice(0,1,[nodes[0]],[nodes[1]]);
    }
    const positions = new Map();
    const spacing = lanes.length > 3 ? 260 : 345;

    const arrange = () => {
        lanes.forEach((lane, column) => lane.forEach((node, row) => positions.set(node.id, {
            x: column * spacing + 125,
            y: row * 77 - (lane.length - 1) * 38.5 + 320
        })));
    };
    arrange();

    // Keep event order readable and give people positions near their linked events.
    const people = lanes.find(lane => groupOf(lane[0]) === 'Character');
    if (people && lanes.length > 1) {
        const meanNeighbor = node => {
            const neighbors = edges.filter(edge => edge.subject === node.id || edge.object.entity === node.id)
                .map(edge => positions.get(edge.subject === node.id ? edge.object.entity : edge.subject))
                .filter(position => position && position.x !== positions.get(node.id).x);
            return neighbors.length
                ? neighbors.reduce((sum, neighbor) => sum + neighbor.y, 0) / neighbors.length
                : positions.get(node.id).y;
        };
        people.sort((first, second) => meanNeighbor(first) - meanNeighbor(second));
        arrange();
    }
    return positions;
}

function nodeShape(entity, position, state = {}) {
    const group = groupOf(entity);
    const [accent, tint, icon] = GROUP_STYLE[group] ?? GROUP_STYLE.other;
    const { selected, focused, dim, gap, interactive } = state;
    const groupAttrs = {
        transform: `translate(${position.x - CARD_WIDTH / 2},${position.y - CARD_HEIGHT / 2})`,
        class: `graph-node${selected ? ' selected' : ''}${focused ? ' focused' : ''}`,
        opacity: dim ? '0.28' : '1'
    };
    if (interactive) Object.assign(groupAttrs, {
        'data-entity': entity.id, tabindex: '0', role: 'button', 'aria-label': entity.label,
        'aria-pressed': selected ? 'true' : 'false'
    });
    const item = svg('g', groupAttrs);
    if (interactive) item.append(svg('title', {}, `${entity.label} · ${group}${focused ? ' · In focus' : ''}`));
    const body = group === 'Event'
        ? svg('path', { d: `M8 0H${CARD_WIDTH - 8}L${CARD_WIDTH} 8V46L${CARD_WIDTH - 8} 54H8L0 46V8Z` })
        : svg('rect', { width: CARD_WIDTH, height: CARD_HEIGHT, rx: group === 'Character' ? '11' : '4' });
    body.setAttribute('fill', selected || focused ? tint : '#171f27');
    body.setAttribute('stroke', selected || focused || gap ? accent : '#394550');
    body.setAttribute('stroke-width', selected ? '2' : '1');
    if (entity.local) {
        body.setAttribute('stroke', COLORS.local);
        body.setAttribute('stroke-dasharray','6 3');
    }
    item.append(body);
    item.append(svg('rect', { x: 11, y: 12, width: 30, height: 30, rx: group === 'Character' ? 15 : 6, fill: tint }));
    item.append(svg('path', {
        d: icon, transform: 'translate(17,18)', stroke: accent, 'stroke-width': '1.4', fill: 'none',
        'stroke-linecap': 'round', 'stroke-linejoin': 'round'
    }));
    const words = entity.label.split(' ');
    const lines = [''];
    for (const word of words) {
        const line = lines.at(-1);
        if (line && labelMeasure.measureText(`${line} ${word}`).width > CARD_WIDTH - 58) lines.push(word);
        else lines[lines.length - 1] = line ? `${line} ${word}` : word;
    }
    const shown = lines.length > 2 ? [lines[0], fitLabel(lines.slice(1).join(' '))] : lines.map(fitLabel);
    for (const [index, label] of shown.entries()) {
        item.append(svg('text', {
            x: 49, y: (shown.length === 1 ? 23 : 17) + index * 13,
            fill: '#e8edf1', 'font-size': '12', 'font-weight': 630
        }, label));
    }
    item.append(svg('text', { x: 49, y: shown.length === 1 ? 39 : 44,
        fill: entity.local ? COLORS.local : accent, 'font-size': '9.5', 'letter-spacing': '.55' }, (entity.local ? 'LOCAL · ' : '') + group.toUpperCase()));
    if (!interactive) item.prepend(svg('title', {}, entity.label));
    if (gap) item.append(svg('circle', { cx: CARD_WIDTH - 11, cy: 11, r: 3.4, fill: gap }));
    if (focused) item.append(svg('path', {
        d: `M${CARD_WIDTH - 17} 42l3 3 5 -6`, stroke: accent, fill: 'none', 'stroke-width': 1.6
    }));
    return item;
}

function fitLabel(label) {
    if (labelMeasure.measureText(label).width <= CARD_WIDTH - 58) return label;
    let trimmed = label;
    while (labelMeasure.measureText(trimmed + '…').width > CARD_WIDTH - 58) trimmed = trimmed.slice(0, -1);
    return trimmed.trimEnd() + '…';
}

function markers(prefix) {
    const defs = svg('defs');
    for (const [group, color] of Object.entries(COLORS)) {
        const marker = svg('marker', {
            id: `${prefix}-${group}`, markerWidth: 8, markerHeight: 8, refX: 8, refY: 4, orient: 'auto',
            viewBox: '0 0 8 8'
        });
        marker.append(svg('path', { d: 'M1 1L7 4 1 7Z', fill: color }));
        defs.append(marker);
    }
    return defs;
}

function edgeGeometry(start, end, reach = 0) {
    if (Math.abs(start.x - end.x) < CARD_WIDTH * 1.15) {
        const side = start.x < 220 ? 1 : reach % 2 ? -1 : 1;
        const x1 = start.x + side * CARD_WIDTH / 2;
        const x2 = end.x + side * CARD_WIDTH / 2;
        const swing = side * (42 + Math.min(Math.abs(end.y - start.y) * .15, 42));
        return { path: `M${x1},${start.y}C${x1 + swing},${start.y} ${x2 + swing},${end.y} ${x2},${end.y}`,
            labelX: (x1 + x2) / 2 + swing * .72, labelY: (start.y + end.y) / 2 };
    }
    const side = Math.sign(end.x - start.x);
    const x1 = start.x + side * CARD_WIDTH / 2;
    const x2 = end.x - side * CARD_WIDTH / 2;
    const slide = (x2 - x1) * .46;
    return { path: `M${x1},${start.y}C${x1 + slide},${start.y} ${x2 - slide},${end.y} ${x2},${end.y}`,
        labelX: (x1 + x2) / 2, labelY: (start.y + end.y) / 2 };
}

function drawEdges(layer, labelsLayer, edges, positions, { members, selected, labels, prefix, exportMode = false }) {
    const used = [];
    const sorted = [...edges].sort((a, b) => Number(b.subject === selected || b.object.entity === selected)
        - Number(a.subject === selected || a.object.entity === selected));
    sorted.forEach((edge, index) => {
        const kind = edge.local ? 'local' : PREDICATE[edge.predicate][0];
        const active = edge.id === selected || edge.subject === selected || edge.object.entity === selected;
        const dim = members.size && (!members.has(edge.subject) || !members.has(edge.object.entity));
        const geometry = edgeGeometry(positions.get(edge.subject), positions.get(edge.object.entity), index);
        const color = COLORS[kind];
        const path = svg('path', {
            d: geometry.path, fill: 'none', stroke: color, 'stroke-width': active ? 1.7 : 1.25,
            opacity: dim ? .23 : active ? .95 : .65,
            ...(edge.qualifiers?.symmetric ? {} : { 'marker-end': `url(#${prefix}-${kind})` }),
            ...(edge.local ? { 'stroke-dasharray': '9 4', 'stroke-width': 2.3 } : edge.disposition !== 'approved' ? { 'stroke-dasharray': '4 4' } : {})
        });
        path.append(svg('title', {}, `${edgeLabel(edge)} · ${RELATIONSHIP_GROUPS[kind] ?? 'Local proposal'}`));
        if (!exportMode) path.setAttribute('data-edge',edge.id);
        if (edge.local) layer.append(path);
        else layer.prepend(path);

        if (!labels && !active && !exportMode) return;
        const caption = edge.local ? '◇ ' + fitLabel(edgeLabel(edge)) : edgeLabel(edge);
        const width = caption.length * 5.45 + 16;
        const x = geometry.labelX - width / 2;
        let y = geometry.labelY - 8;
        // Stack colliding labels in short steps near their edge instead of overlapping text.
        const collision = offset => used.some(rect => x < rect.x + rect.width + 5 &&
            x + width + 5 > rect.x && y + offset < rect.y + 20 && y + offset + 20 > rect.y);
        const shift = [0, -16, 16, -32, 32, -48, 48].find(offset => !collision(offset));
        if (shift === undefined && !active && !edge.local && !exportMode) return;
        y += shift ?? 54;
        used.push({ x, y, width });
        const label = svg('g', { opacity: dim ? .27 : 1, ...(exportMode ? {} :
            { 'data-edge':edge.id, tabindex:0, role:'button', 'aria-label':'Inspect ' + edgeLabel(edge) }) });
        label.append(svg('rect', {
            x, y, width, height: 16, rx: 4, fill: '#172028', stroke: active || edge.local ? color : '#27343d', 'stroke-width': '.7'
        }), svg('text', {
            x: x + width / 2, y: y + 11.4, 'text-anchor': 'middle', 'font-size': '10', fill: active ? '#fff6df' : color
        }, caption));
        labelsLayer.append(label);
    });
}

export function createGraph(surface, handlers) {
    const scene = svg('g', { 'font-family': 'system-ui, sans-serif' });
    const edgesLayer = svg('g');
    const labelsLayer = svg('g');
    const nodesLayer = svg('g');
    scene.append(edgesLayer, labelsLayer, nodesLayer);
    surface.append(markers('atlas-arrow'), scene);
    let projection = { nodes: [], edges: [] };
    let view = { scale: 1, x: 0, y: 0 };
    let options = {};
    let manualPositions = new Map();
    let positions = new Map();
    let size = { width: 0, height: 0 };
    let frame = null;
    let autoFit = true;

    function paint() {
        frame = null;
        scene.setAttribute('transform', `translate(${view.x},${view.y}) scale(${view.scale})`);
        edgesLayer.replaceChildren();
        labelsLayer.replaceChildren();
        const members = focusMembers({ ...options.focus,
            ids: options.focus.ids.filter(id => positions.has(id)) }, projection.edges);
        drawEdges(edgesLayer, labelsLayer, projection.edges, positions, {
            prefix: 'atlas-arrow', labels: options.labels, members, selected: options.selected
        });
        const previousFocus = surface.contains(document.activeElement) ? document.activeElement.dataset.entity : null;
        nodesLayer.replaceChildren(...projection.nodes.map(node => nodeShape(node, positions.get(node.id), {
            interactive: true, selected: node.id === options.selected, focused: options.focus.ids.includes(node.id),
            dim: members.size && !members.has(node.id), gap: options.gaps?.get(node.id)
        })));
        if (previousFocus) [...nodesLayer.children].find(node => node.dataset.entity === previousFocus)?.focus({ preventScroll: true });
        handlers.zoom?.(view.scale);
    }

    function schedulePaint() {
        if (frame === null) frame = requestAnimationFrame(paint);
    }

    function fit(initial = false) {
        if (!size.width || !size.height || !projection.nodes.length) return;
        autoFit = true;
        const box = bounds(projection.nodes, positions);
        const availableHeight = size.height - Math.min(70, size.height * .13);
        const scale = Math.min(size.width / box.width, availableHeight / box.height, 1.12);
        if (initial && size.width < 510 && scale < .72) {
            const center = positions.get(options.selected) ?? positions.get(projection.nodes[0].id);
            view = { scale: .78, x: size.width / 2 - center.x * .78, y: size.height / 2 - center.y * .78 };
            schedulePaint();
            return;
        }
        view = { scale, x: (size.width - box.width * scale) / 2 - box.x * scale,
            y: (availableHeight - box.height * scale) / 2 - box.y * scale + 12 };
        schedulePaint();
    }

    function zoom(factor, x = size.width / 2, y = size.height / 2) {
        const scale = Math.max(.18, Math.min(3.2, view.scale * factor));
        const ratio = scale / view.scale;
        view = { x: x - (x - view.x) * ratio, y: y - (y - view.y) * ratio, scale };
        autoFit = false;
        schedulePaint();
    }

    const resize = new ResizeObserver(([entry]) => {
        size = entry.contentRect;
        if (!size.width || !size.height) return;
        surface.setAttribute('viewBox', `0 0 ${size.width} ${size.height}`);
        if (autoFit) fit(true);
    });
    resize.observe(surface);

    bindSurface(surface, {
        camera: () => view, positionOf: id => positions.get(id), zoom, schedulePaint, handlers,
        manual: () => { autoFit = false; },
        move(id, position) {
            positions.set(id, position);
            manualPositions.set(id, position);
        }
    });

    return {
        update(next, nextOptions, relayout = false) {
            projection = next;
            options = nextOptions;
            if (relayout || !positions.size) {
                positions = layout(projection.nodes, projection.edges);
                for (const [id, position] of manualPositions) if (positions.has(id)) positions.set(id, position);
                fit(true);
            }
            schedulePaint();
        },
        fit, zoom,
        centerOn(id) {
            const position = positions.get(id);
            if (!position || !size.width || !size.height) return;
            const x = view.x + position.x * view.scale;
            const y = view.y + position.y * view.scale;
            if (x > 85 && x < size.width - 85 && y > 55 && y < size.height - 70) return;
            view.x = size.width / 2 - position.x * view.scale;
            view.y = size.height / 2 - position.y * view.scale;
            schedulePaint();
        },
        reset() {
            manualPositions = new Map();
            positions = layout(projection.nodes, projection.edges);
            fit(true);
        },
        export(scope, filters) {
            const members = focusMembers(options.focus, projection.edges);
            const nodes = projection.nodes.filter(node => scope !== 'focus' || members.has(node.id));
            if (!nodes.length) return null;
            const ids = new Set(nodes.map(node => node.id));
            const edges = projection.edges.filter(edge => ids.has(edge.subject) && ids.has(edge.object.entity));
            const box = bounds(nodes, positions);
            const width = Math.max(Object.keys(COLORS).length * 131 + 24, box.width + 44);
            const height = box.height + 132;
            const output = svg('svg', { viewBox: `0 0 ${width} ${height}`, width, height, 'font-family': 'system-ui, sans-serif' });
            const title = scope === 'focus' ? 'Lore Atlas · Focus selection' : 'Lore Atlas · Filtered relationships';
            output.append(svg('title', {}, title), svg('desc', {}, filters.join(' · ')),
                svg('rect', { width, height, fill: '#141b22' }), markers('export-arrow'));
            output.append(svg('text', { x: 24, y: 32, fill: '#efe8d6', 'font-size': 23 }, title));
            filters.forEach((line, index) => output.append(svg('text', {
                x: 24, y: 54 + index * 17, fill: '#b3bec8', 'font-size': 12
            }, line)));
            const graphGroup = svg('g', { transform: `translate(${(width - box.width) / 2 - box.x},${84 - box.y})` });
            const pathLayer = svg('g');
            const textLayer = svg('g');
            graphGroup.append(pathLayer, textLayer);
            drawEdges(pathLayer, textLayer, edges, positions, {
                prefix: 'export-arrow', members: new Set(), labels: true, exportMode: true
            });
            for (const node of nodes) graphGroup.append(nodeShape(node, positions.get(node.id)));
            output.append(graphGroup);
            let offset = 24;
            for (const [key, color] of Object.entries(COLORS)) {
                output.append(svg('line', { x1: offset, y1: height - 25, x2: offset + 19, y2: height - 25, stroke: color, 'stroke-width': 2 }),
                    svg('text', { x: offset + 25, y: height - 21, fill: '#d2dce4', 'font-size': 11 }, RELATIONSHIP_GROUPS[key] ?? 'Local proposal'));
                offset += 131;
            }
            return new XMLSerializer().serializeToString(output);
        }
    };
}

// Atlas canvases use the same pointer capture, drag threshold and keyboard gestures.
export function bindSurface(surface, { camera, positionOf, zoom, schedulePaint, handlers, manual, move,
    pinch = false, ignores = () => false }) {
    let gesture = null;
    const touches = new Map();
    const pinchPosition = () => {
        const [a, b] = touches.values();
        return { x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2,
            span: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) };
    };
    surface.addEventListener('wheel', event => {
        event.preventDefault();
        const box = surface.getBoundingClientRect();
        zoom(Math.exp(-event.deltaY * .0015), event.clientX - box.left, event.clientY - box.top);
    }, { passive: false });

    surface.addEventListener('pointerdown', event => {
        if (event.button !== 0 || ignores(event.target)) return;
        if (pinch && event.pointerType === 'touch') {
            if (touches.size === 2) return;
            touches.set(event.pointerId, event);
            surface.setPointerCapture(event.pointerId);
            if (touches.size === 2) {
                const interrupted = gesture;
                gesture = null;
                if (interrupted?.moved && interrupted.position) handlers.cancel?.(interrupted.id, interrupted.position);
                return;
            }
        }
        if (gesture || !event.isPrimary) return;
        const node = event.target.closest('[data-entity]');
        const id = node?.dataset.entity;
        gesture = {
            edge: event.target.closest('[data-edge]')?.dataset.edge, pointer: event.pointerId, x: event.clientX, y: event.clientY, id, moved: false,
            view: { ...camera() }, position: id ? positionOf(id) : null
        };
        surface.setPointerCapture(event.pointerId);
    });
    surface.addEventListener('pointermove', event => {
        if (touches.has(event.pointerId)) {
            const before = touches.size === 2 ? pinchPosition() : null;
            touches.set(event.pointerId, event);
            if (before) {
                const after = pinchPosition();
                const box = surface.getBoundingClientRect();
                camera().x += after.x - before.x;
                camera().y += after.y - before.y;
                manual();
                zoom(after.span / Math.max(before.span, 1), after.x - box.left, after.y - box.top);
                return;
            }
        }
        if (gesture?.pointer !== event.pointerId) return;
        const dx = event.clientX - gesture.x;
        const dy = event.clientY - gesture.y;
        if (!gesture.moved && Math.hypot(dx, dy) < 5) return;
        gesture.moved = true;
        manual();
        if (gesture.id && gesture.position) {
            const {x,y} = gesture.position;
            const position = { x: x + dx / camera().scale, y: y + dy / camera().scale };
            move(gesture.id, position);
        } else {
            camera().x = gesture.view.x + dx;
            camera().y = gesture.view.y + dy;
        }
        schedulePaint();
    });
    surface.addEventListener('pointerup', event => {
        touches.delete(event.pointerId);
        if (gesture?.pointer !== event.pointerId) return;
        const {id,moved,edge} = gesture;
        gesture = null;
        if (id && moved) handlers.drop?.(id);
        if (edge && !moved) handlers.edge?.(edge);
        if (id && !moved) {
            if (event.shiftKey || event.metaKey || event.ctrlKey) handlers.toggleFocus(id);
            else handlers.select(id);
        }
    });
    for (const type of ['pointercancel', 'lostpointercapture']) surface.addEventListener(type, event => {
        touches.delete(event.pointerId);
        if (gesture?.pointer !== event.pointerId) return;
        const { id, position, moved } = gesture;
        gesture = null;
        if (moved) handlers.cancel?.(id, position);
    });

    surface.addEventListener('keydown', event => {
        if (ignores(event.target)) return;
        const id = event.target.closest('[data-entity]')?.dataset.entity;
        if (event.target.dataset.edge && ['Enter',' '].includes(event.key)) {
            event.preventDefault();
            handlers.edge(event.target.dataset.edge);
        } else if (id && ['Enter', ' '].includes(event.key)) {
            event.preventDefault();
            if (event.shiftKey) handlers.toggleFocus(id);
            else handlers.select(id);
        } else if (['+', '=', '-'].includes(event.key)) {
            event.preventDefault();
            zoom(event.key === '-' ? .8 : 1.25);
        } else if (event.key.startsWith('Arrow')) {
            event.preventDefault();
            camera().x += event.key === 'ArrowLeft' ? 45 : event.key === 'ArrowRight' ? -45 : 0;
            camera().y += event.key === 'ArrowUp' ? 45 : event.key === 'ArrowDown' ? -45 : 0;
            manual();
            schedulePaint();
        }
    });
}
