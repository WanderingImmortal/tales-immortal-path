import { bindSurface, svg } from './graph.mjs';

const width = 218, height = 80;
const colors = {
    'Working proposal': '#edcc90', 'Alternative idea': '#bba8e7',
    'Open question': '#a9c9ee', 'Needs reconciliation': '#f1ab9b'
};
const ink = '#131d20', paper = '#f0eada', muted = '#b7c5c5', evidence = '#8bd0bc';
const text = (x, y, value, size, fill = paper, extra = {}) =>
    svg('text', { x, y, 'font-size': size, fill, ...extra }, value);
const measure = document.createElement('canvas').getContext('2d');
function shorten(value, size, max, weight = 400) {
    measure.font = weight + ' ' + size + 'px system-ui';
    const clean = value.trim().replace(/\s+/g, ' ');
    if (measure.measureText(clean).width <= max) return clean;
    let length = clean.length;
    while (measure.measureText(clean.slice(0, length) + '…').width > max) length--;
    return clean.slice(0, length).trimEnd() + '…';
}

function card(node, position, active, interactive) {
    const color = colors[node.state];
    const group = svg('g', { transform: `translate(${position.x - width / 2} ${position.y - height / 2})` });
    if (interactive) {
        for (const [key, value] of Object.entries({
            'data-entity': node.id, 'aria-label': node.title + ' · ' + node.type, 'aria-pressed': active,
            tabindex: '0', role: 'button', class: 'graph-node'
        })) group.setAttribute(key, value);
    }
    const refs = [node.indexed && 'Indexed evidence', node.local && 'Local references'].filter(Boolean);
    const subtitle = [node.state, ...refs].join(' · ');
    group.append(svg('title', {}, [node.title, node.type, subtitle, node.description].filter(Boolean).join('\n')),
        svg('rect', { width, height, rx: 7, fill: active ? '#2b3230' : '#1a2629',
            stroke: color, 'stroke-width': active ? 2.4 : 1.2, 'stroke-dasharray': active ? 'none' : '6 4' }),
        text(12, 18, shorten(node.type, 10, width - 24, 650), 10, color, { 'font-weight': 650 }),
        text(12, 39, shorten(node.title, 15, width - 24, 650), 15, paper, { 'font-weight': 650 }),
        text(12, 56, shorten(node.description, 11, width - 24), 11, muted),
        text(12, 71, shorten(subtitle, 10, width - 24), 10, refs.length ? evidence : color));
    return group;
}

function markers(prefix) {
    const defs = svg('defs');
    Object.values(colors).forEach((color, index) => {
        const marker = svg('marker', { id: prefix + index, markerWidth: 7, markerHeight: 7, refX: 6, refY: 3.5, orient: 'auto' });
        marker.append(svg('path', { d: 'M0 0L7 3.5 0 7Z', fill: color }));
        defs.append(marker);
    });
    return defs;
}

function geometry(a, b, lane) {
    if (Math.abs(b.y - a.y) >= height + 20) {
        const side = Math.sign(b.y - a.y);
        const y1 = a.y + side * height / 2, y2 = b.y - side * height / 2;
        const mid = (y1 + y2) / 2;
        const shift = Math.min(lane * 31, width / 2 - 12);
        const x1 = a.x + shift, x2 = b.x + shift;
        return { path: `M${x1} ${y1}C${x1} ${mid} ${x2} ${mid} ${x2} ${y2}`,
            x: (x1 + x2) / 2, y: mid };
    }
    if (Math.abs(b.x - a.x) <= width + 12) {
        const x1 = a.x + width / 2, x2 = b.x + width / 2;
        const bend = 70 + lane * 35;
        return { path: `M${x1} ${a.y}C${x1 + bend} ${a.y} ${x2 + bend} ${b.y} ${x2} ${b.y}`,
            x: (x1 + x2) / 2 + bend * .75, y: (a.y + b.y) / 2 };
    }
    const side = Math.sign(b.x - a.x);
    const x1 = a.x + side * width / 2, x2 = b.x - side * width / 2;
    const mid = (x1 + x2) / 2;
    const bend = lane * 35 + (Math.abs(b.x - a.x) > width * 2.4 ? 104 : 0);
    return { path: `M${x1} ${a.y}C${mid} ${a.y + bend} ${mid} ${b.y + bend} ${x2} ${b.y}`,
        x: mid, y: (a.y + b.y) / 2 + bend * .75 };
}

function paintDesign(scene, design, positions, selected, prefix, interactive) {
    const links = svg('g'), labels = svg('g');
    const lanes = new Map();
    for (const edge of design.edges) {
        const key = [edge.from, edge.to].sort().join('/');
        const lane = lanes.get(key) ?? 0;
        lanes.set(key, lane + 1);
        const { path, x, y } = geometry(positions.get(edge.from), positions.get(edge.to), lane);
        const color = colors[edge.state];
        const attrs = interactive ? { 'data-edge': edge.id } : {};
        links.append(svg('path', { ...attrs, d: path, fill: 'none', stroke: color, 'stroke-width': 1.7,
            'stroke-dasharray': '5 3', 'marker-end': `url(#${prefix}${Object.keys(colors).indexOf(edge.state)})` }));
        const group = svg('g', { ...attrs, transform: `translate(${x} ${y})` });
        if (interactive) {
            group.setAttribute('tabindex', '0');
            group.setAttribute('role', 'button');
            group.setAttribute('aria-label', edge.label + ' · ' + edge.state);
            group.setAttribute('class', 'tech-link');
        }
        const title = shorten(edge.label, 11, 126);
        const labelWidth = measure.measureText(title).width + 16;
        group.append(svg('title', {}, [edge.label, edge.state, edge.notes].filter(Boolean).join(' · ')),
            svg('rect', { x: -labelWidth / 2, y: -10, width: labelWidth, height: 20, rx: 6, fill: ink,
                stroke: color, 'stroke-width': selected === edge.id ? 2 : 1 }),
            text(0, 4, title, 11, color, { 'text-anchor': 'middle' }));
        labels.append(group);
    }
    scene.replaceChildren(links, ...design.nodes.map(node => card(node, positions.get(node.id), node.id === selected, interactive)), labels);
}

export function createTechniqueSurface(surface, handlers) {
    const prefix = 'technique-arrow-';
    const scene = svg('g', { 'font-family': 'system-ui, sans-serif' });
    surface.append(markers(prefix), scene);
    let design, selected, positions = new Map(), camera = { x: 0, y: 0, scale: 1 }, auto = true;
    function transform() {
        scene.setAttribute('transform', `translate(${camera.x} ${camera.y}) scale(${camera.scale})`);
        handlers.zoom(Math.round(camera.scale * 100));
    }
    function paint() {
        if (!design) return;
        const active = document.activeElement;
        const id = surface.contains(active) && (active.dataset.entity || active.dataset.edge);
        paintDesign(scene, design, positions, selected, prefix, true);
        if (id) scene.querySelector(`[data-entity="${CSS.escape(id)}"], [data-edge="${CSS.escape(id)}"][tabindex]`)?.focus({ preventScroll: true });
        transform();
    }
    function center(id, scale) {
        const p = positions.get(id);
        if (!p) return;
        camera = { scale, x: surface.clientWidth / 2 - p.x * scale, y: surface.clientHeight / 2 - p.y * scale };
        transform();
    }
    function fit(initial = false) {
        const w = surface.clientWidth, h = surface.clientHeight;
        if (!w || !h || !design?.nodes.length) return;
        auto = true;
        const b = scene.getBBox();
        const scale = Math.min(1.25, (w - 28) / (b.width + 12), (h - 110) / (b.height + 12));
        if (initial && w < 510 && scale < .68) return center(positions.has(selected) ? selected : design.nodes[0].id, .88);
        camera = { scale, x: w / 2 - (b.x + b.width / 2) * scale, y: h / 2 - (b.y + b.height / 2) * scale };
        transform();
    }
    function zoom(factor, x = surface.clientWidth / 2, y = surface.clientHeight / 2) {
        const scale = Math.max(.025, Math.min(3.2, camera.scale * factor));
        const ratio = scale / camera.scale;
        camera = { scale, x: x - (x - camera.x) * ratio, y: y - (y - camera.y) * ratio };
        auto = false;
        transform();
    }
    new ResizeObserver(() => { if (auto) fit(true); }).observe(surface);
    bindSurface(surface, {
        camera: () => camera, positionOf: id => positions.get(id), zoom, schedulePaint: paint,
        manual: () => { auto = false; }, move: (id, p) => positions.set(id, p),
        handlers: {
            select: handlers.select, toggleFocus: handlers.select, edge: handlers.select,
            drop: id => handlers.move(id, positions.get(id)),
            cancel(id, p) { if (p && positions.has(id)) { positions.set(id, p); paint(); } }
        }
    });
    return {
        zoom, fit,
        locate(id) {
            auto = false;
            center(id, Math.max(.88, camera.scale));
        },
        update(next, id) {
            const changed = next.entity !== design?.entity;
            design = next;
            selected = id;
            positions = new Map(next.nodes.map(node => [node.id, { x: node.x, y: node.y }]));
            paint();
            if (changed || auto) fit(true);
        },
        export(title, filters) {
            const b = scene.getBBox();
            const w = Math.max(640, Math.ceil(b.width + 80)), h = Math.ceil(b.height + 155);
            const root = svg('svg', { width: w, height: h, viewBox: `0 0 ${w} ${h}`, 'font-family': 'system-ui, sans-serif' });
            const copy = svg('g', { transform: `translate(${(w - b.width) / 2 - b.x} ${100 - b.y})` });
            const exportPrefix = 'arrow-';
            paintDesign(copy, design, positions, '', exportPrefix, false);
            root.append(svg('title', {}, title + ' · Technique Workshop'), svg('rect', { width: w, height: h, fill: ink }),
                markers(exportPrefix), text(25, 40, shorten(title, 27, w - 50), 27, paper),
                text(25, 68, filters.join(' · '), 12, muted), copy,
                text(25, h - 22, 'Local proposals · Arrows show conceptual relationships · Card positions are visual', 12, muted));
            return new XMLSerializer().serializeToString(root);
        }
    };
}
