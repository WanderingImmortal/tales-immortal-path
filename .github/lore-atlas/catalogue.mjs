import { AUTHORITY, KIND_LABEL, PRACTITIONER_RELATIONSHIPS, entityClaims, groupOf, isTechnique } from './model.mjs';

const facetLabels = {
    path: 'Cultivation path', principle: 'Dao or principle', classification: 'Classification',
    faction: 'Sect or faction', practitioner: 'Practitioner', era: 'Era', region: 'Region',
    status: 'Availability', visibility: 'Recorded visibility'
};
const searchable = value => value.toLowerCase().replaceAll(/[’']/g, '').replaceAll(/[-–—]/g, ' ');

export function techniqueCatalogue(model, layer, filters, query, showLocal) {
    const name = id => model.entities.get(id)?.label ?? id;
    const rows = [];
    for (const id of model.techniques) {
        const entity = model.entities.get(id);
        const claims = entityClaims(model, id, filters.knowledge);
        const fields = predicate => claims.filter(c => c.subject === id && c.predicate === predicate).map(c => c.object.value);
        const classification = fields('technique_classification');
        if (!classification.length) continue;
        const connections = claims.filter(c => c.object.entity);
        const other = c => model.entities.get(c.subject === id ? c.object.entity : c.subject);
        const profiles = (group, keep = () => true) => connections.filter(c => groupOf(other(c)) === group && keep(c))
            .map(c => other(c).id);
        const context = [...claims, ...profiles('Event').flatMap(event => entityClaims(model, event, filters.knowledge)
            .filter(c => c.subject === event && ['overview', 'chronology'].includes(c.predicate) &&
                c.disposition !== 'superseded'))];
        const scoped = claims.filter(c => filters.authority === 'all' || c.disposition === filters.authority);
        if (!scoped.length) continue;
        const facets = {
            classification, path: fields('cultivation_path'), principle: fields('cultivation_principle'),
            faction: profiles('Faction'),
            practitioner: profiles('Character', c => PRACTITIONER_RELATIONSHIPS.has(c.predicate)),
            era: context.flatMap(c => [c.time?.era, ...c.time?.eraPlacement?.eras ?? []].filter(Boolean)),
            region: context.flatMap(c => c.places?.filter(p => p.precision === 'region').map(p => p.entity) ?? []),
            status: fields('technique_status'), visibility: scoped.map(c => c.visibility.level)
        };
        const displayed = scoped.filter(c => !query.visibility || c.visibility.level === query.visibility);
        const summary = displayed.find(c => c.predicate === 'overview' && c.subject === id) ??
            displayed.find(c => c.predicate === 'technique_capability');
        const keywords = searchable([entity.label, ...entity.aliases?.map(a => a.text) ?? [], ...scoped.map(c => c.object.value),
            ...Object.values(facets).flat().map(name)].join(' '));
        rows.push({ entity, facets, summary: summary?.object.value, keywords,
            authority: [...new Set(displayed.map(c => c.disposition))] });
    }
    if (showLocal && filters.authority === 'all') {
        for (const entity of layer.profiles.values()) {
            if (!entity.local || !isTechnique(entity)) continue;
            rows.push({ entity, summary: entity.description,
                keywords: searchable([entity.label, entity.description, KIND_LABEL[entity.kind]].join(' ')),
                authority: [], facets: { classification: [KIND_LABEL[entity.kind]], era: [entity.era].filter(Boolean),
                    region: [entity.region].filter(Boolean) } });
        }
    }
    rows.sort((a, b) => a.entity.label.localeCompare(b.entity.label));
    const choices = Object.entries(facetLabels).map(([key, label]) => {
        const values = [...new Set([...rows.flatMap(row => row.facets[key] ?? []), query[key]].filter(Boolean))];
        return [key, label, values.map(value => [value, name(value)]).sort((a, b) => a[1].localeCompare(b[1]))];
    });
    const terms = searchable(query.text ?? '').trim().split(/\s+/).filter(Boolean);
    return {
        choices,
        rows: rows.filter(row => terms.every(term => row.keywords.includes(term)) &&
            Object.keys(facetLabels).every(key => !query[key] || row.facets[key]?.includes(query[key])))
    };
}

export function renderCatalogue(catalogue, query, filters, controls, selected, escape) {
    const active = catalogue.choices.flatMap(([key, , options]) => options.filter(([value]) => value === query[key]));
    const activeLabel = active.length === 1 ? active[0][1] : active.length > 1 ? `${active.length} selected` : '';
    return `<div class="catalogue-heading">
        <label>Search techniques<input id="technique-search" type="search" value="${escape(query.text)}" placeholder="Name, alias or cultivation principle"></label>
        <details class="catalogue-filters" id="technique-facets">
            <summary>Catalogue filters${activeLabel ? ' · ' + escape(activeLabel) : ''}</summary>
            <div class="catalogue-fields">
                ${Object.entries(controls).map(([key, [label, options]]) => `<label>${label}<select id="catalogue-${key}" data-filter="${key}">
                    ${options.map(([value, text]) => `<option value="${escape(value)}" ${filters[key] === value ? 'selected' : ''}>${escape(text)}</option>`).join('')}
                </select></label>`).join('')}
                ${catalogue.choices.map(([key, label, options]) => `<label>${label}<select id="technique-${key}" data-technique-filter="${key}">
                    <option value="">Any</option>${options.map(([value, text]) =>
                        `<option value="${escape(value)}" ${query[key] === value ? 'selected' : ''}>${escape(text)}</option>`).join('')}
                </select></label>`).join('')}
            </div>
        </details>
        <button type="button" class="text-button" id="clear-technique-filters" data-action="clear-technique-filters" ${Object.values(query).some(Boolean) ? '' : 'hidden'}>Clear catalogue search & facets</button>
    </div>
    <div class="catalogue-grid" id="technique-results">${renderTechniqueRows(catalogue.rows, selected, escape)}</div>`;
}

export function renderTechniqueRows(rows, selected, escape) {
    return rows.map(({ entity, facets, authority, summary }) =>
        `<article class="technique-card ${entity.id === selected ? 'selected' : ''}">
            <div class="technique-tags">${[...(facets.classification ?? []), ...(facets.path ?? [])].map(text =>
                `<span class="tag">${escape(text)}</span>`).join('')}</div>
            <h2><button type="button" data-entity-link="${escape(entity.id)}" class="entity-link"${entity.id === selected ? ' aria-current="true"' : ''}>${escape(entity.label)} <span aria-hidden="true">›</span></button></h2>
            ${summary ? `<p>${escape(summary)}</p>` : ''}
            <small>${escape(entity.local ? 'Local proposal · Non-canonical' :
                [...facets.status, ...authority.map(value => AUTHORITY[value])].join(' · '))}</small>
        </article>`).join('') || '<p class="missing">No techniques match this search and the active filters.</p>';
}
