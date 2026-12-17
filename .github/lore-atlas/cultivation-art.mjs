import { resolveEntityId, visibleTo } from './model.mjs';

const illustrations = [
    {
        profile: 'realm.qi-condensation', file: 'qi-condensation.svg',
        requires: ['claim.cult-qi-condensation-nature'],
        status: 'Conceptual placeholder', caption: 'Qi gathering',
        alt: 'Abstract arcs converge towards a small circle.'
    },
    {
        profile: 'realm.body-pearl', file: 'body-essence-pearl.svg',
        requires: ['claim.cult-body-pearl-nature'],
        status: 'Conceptual placeholder', caption: 'Essence Pearl',
        alt: 'A luminous circle in a network of intersecting curves.'
    },
    {
        profile: 'transition.qi-chamber-core', file: 'qi-condense-core.svg',
        requires: ['claim.cult-transition.qi-chamber-core-commit'],
        status: 'Conceptual placeholder', caption: 'Condensing a core',
        alt: 'Separated points gather into a single circle.'
    }
];

const mime = { svg: 'image/svg+xml', png: 'image/png', webp: 'image/webp' };
const url = file => '/cultivation-art/' + file;

export const cultivationArtAssets = new Map(illustrations.map(({ file }) => {
    const extension = /^[a-z0-9-]+\.(svg|png|webp)$/.exec(file)?.[1];
    if (!extension) throw new Error('Invalid cultivation artwork filename: ' + file);
    return [url(file), ['cultivation-art/' + file, mime[extension]]];
}));

export function visibleCultivationArt(model, view, enabled) {
    const visible = new Map();
    if (!enabled) return visible;
    const { authority, knowledge } = view.filters;
    for (const illustration of illustrations) {
        const id = resolveEntityId(model, illustration.profile);
        if (!view.profiles.has(id) || !illustration.requires.every(key => {
            const claim = model.claimsById.get(key);
            return claim && visibleTo(claim, knowledge) && (authority === 'all' || authority === claim.disposition);
        })) continue;
        visible.set(id, { ...illustration, url: url(illustration.file) });
    }
    return visible;
}
