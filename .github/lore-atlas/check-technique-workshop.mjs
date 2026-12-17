import assert from 'node:assert/strict';
import { expect } from '@playwright/test';

const key = 'wandering-immortal-atlas-workspace';
const canon = 'power.sword-canon';
const claim = 'claim.tech-sword-canon-cultivation-philosophy';
const secret = 'claim.demon-secret';

function controls(page) {
    const $ = selector => page.locator(selector);
    const work = (action, scope = page) => scope.locator(`button[data-tech-work="${action}"]`);
    const field = name => $(`#technique-editor-form [name="${name}"]`);
    const save = () => $('#technique-editor-form [type="submit"]').click();
    const stored = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)), key);
    return { $, work, field, save, stored,
        view: name => $(`.view-switch [data-view="${name}"]`),
        card: title => $('#technique-surface').getByRole('button', { name: title + ' ·', exact: false }),
        async create(label, notes, template = 'Blank canvas', kind = 'technique') {
            await work('new', $('#technique-workshop').locator('#technique-designer:visible, #technique-home:visible')).click();
            await field('label').fill(label);
            await field('description').fill(notes);
            await field('kind').selectOption(kind);
            await field('template').selectOption(template);
            await save();
            await expect($('#technique-editor')).not.toBeVisible();
        },
        async enterRef(id) {
            await $('#technique-reference-search').fill(id);
            await $(`#technique-matches [data-tech-value="${id}"]`).click();
        }
    };
}

async function capture(page, screenshotPath, name) {
    if (!process.argv.includes('--technique-workshop-screenshots')) return;
    await page.locator('#toast').waitFor({ state: 'hidden' });
    if (!/mobile/.test(name)) await page.mouse.move(1, 1);
    await page.screenshot({ path: screenshotPath('technique-workshop-' + name), animations: 'disabled', fullPage: name === 'mobile' });
}

export async function checkTechniqueWorkshop(launchPage, getDownload, screenshotPath) {
    const { page, context } = await launchPage({ viewport: { width: 1550, height: 1050 } });
    try {
        const c = controls(page);
        const { $, work, field, save, stored, view, card } = c;
        const toolbar = $('#technique-designer'), panel = $('#technique-panel');
        const prompt = $('#prompt-output');
        await view('techniques').click();
        await $('#open-workshop').click();
        await c.create('', 'Can a bell hold the pause between two breaths?');
        await expect($('#projection-count')).toContainText('Untitled technique');
        await expect($('#technique-empty')).toBeVisible();
        await expect(panel).toContainText('Can a bell hold the pause between two breaths?');
        await capture(page, screenshotPath, 'blank');
        await work('edit-design', panel).click();
        await field('label').fill('Rainbell Sketch');
        await save();
        await expect($('#projection-count')).toContainText('Rainbell Sketch');

        await view('techniques').click();
        await $('.work-tools [data-new="local"]').click();
        await $('#edit-record [name="label"]').fill('Rainbell Scripture');
        await $('#edit-record [name="kind"]').selectOption('scripture');
        await $('#edit-record [name="description"]').fill('A fictional practice that begins by listening for a pause in falling rain.');
        await $('#edit-record [type=submit]').click();
        await work('open', $('#inspection')).click();
        await field('template').selectOption('Cultivation method, Canon or Scripture');
        await save();
        await expect($('#technique-surface [data-entity]')).toHaveCount(6);

        async function component(title, notes, state, refs = []) {
            await work('new-node', toolbar).click();
            await field('title').fill(title);
            await field('description').fill(notes);
            if (state) await field('state').selectOption(state);
            for (const ref of refs) await c.enterRef(ref);
            await save();
            await expect($('#technique-editor')).not.toBeVisible();
        }
        async function editCard(title, notes, state, refs = []) {
            const current = card(title);
            await current.focus();
            await current.press('Enter');
            await work('edit-node', panel).click();
            await field('description').fill(notes);
            if (state) await field('state').selectOption(state);
            for (const ref of refs) await c.enterRef(ref);
            await save();
            await expect($('#technique-editor')).not.toBeVisible();
        }
        async function connect(from, to, label, notes = '', state) {
            await work('new-edge', toolbar).click();
            await field('from').selectOption({ label: from });
            await field('to').selectOption({ label: to });
            await field('relationship').selectOption(label);
            if (notes) await field('notes').fill(notes);
            if (state) await field('state').selectOption(state);
            await save();
            await expect($('#technique-editor')).not.toBeVisible();
        }
        await editCard('Philosophy', 'A pause is something to hear, not something to hold.');
        await editCard('Foundational principle', 'Three quiet breaths set the pace.');
        await editCard('Cultivation process', 'Alternate listening and breathing under a low chime.');
        await editCard('Realm progression', 'Sketch a seated volume before trying a walking practice.', null, [claim]);
        await editCard('Adaptations', 'Try a soft hum outdoors.');
        await editCard('Limitations', 'A noisy room can drown out the cue.');
        await connect('Philosophy', 'Foundational principle', 'Enables');
        await connect('Foundational principle', 'Cultivation process', 'Enables');
        await connect('Cultivation process', 'Realm progression', 'Develops into');
        await connect('Adaptations', 'Limitations', 'Requires', 'Check the setting before teaching the outdoor form.');
        await work('fit', toolbar).click();
        await work('design-panel', toolbar).click();
        await capture(page, screenshotPath, 'cultivation');
        const first = card('Philosophy');
        const before = await first.getAttribute('transform');
        const box = await first.boundingBox();
        await page.mouse.move(box.x + 40, box.y + 33);
        await page.mouse.down();
        await page.mouse.move(box.x + 65, box.y + 54, { steps: 5 });
        await page.mouse.up();
        const moved = await first.getAttribute('transform');
        assert.notEqual(moved, before);
        const zoom = await $('#technique-zoom').textContent();
        await work('zoom-in', toolbar).click();
        assert.notEqual(await $('#technique-zoom').textContent(), zoom);
        const scene = $('#technique-surface > g');
        const beforePan = await scene.getAttribute('transform');
        await $('#technique-surface').press('ArrowRight');
        assert.notEqual(await scene.getAttribute('transform'), beforePan);
        assert.equal((await stored()).designs.find(row => row.nodes.length === 6).edges.length, 4);
        const svg = await getDownload(page, 'Export SVG');
        assert.match(svg, /Rainbell Scripture/);
        assert.match(svg, /Enables/);
        assert.match(svg, /Indexed evidence/);

        await c.create('Mist Ribbon Step', 'A fictional evasion art built around a brief ribbon of mist.', 'Combat technique');
        await editCard('Power source', 'Draw on a thread of gathered mist.');
        await editCard('Activation', 'Begin with a wide turning step.');
        await editCard('Manifestation', 'The trailing ribbon follows the turn.');
        await editCard('Effect', 'Break an observer’s line of sight for one step.');
        await editCard('Cost', 'Uses the entire gathered thread.');
        await editCard('Limitations', 'A dry current disperses the ribbon early.');
        await editCard('Potential counters', 'A still observer may follow the footfall.', 'Needs reconciliation');
        await connect('Activation', 'Power source', 'Requires');
        await connect('Manifestation', 'Effect', 'Produces');
        await connect('Effect', 'Cost', 'Consumes');
        await connect('Limitations', 'Effect', 'Restricts');
        await work('fit', toolbar).click();
        await work('design-panel', toolbar).click();
        await capture(page, screenshotPath, 'combat');

        await c.create('Rainbell School Legacy', 'Explore how three independent arts could circulate through the school.', 'Blank canvas', 'inheritance');
        await work('edit-design', panel).click();
        await field('classification').fill('Sect cultivation legacy');
        await save();
        const initial = await stored();
        const entityId = label => initial.entities.find(row => row.label === label).id;
        for (const id of [entityId('Rainbell Scripture'), entityId('Mist Ribbon Step'), canon]) {
            await work('link-technique', toolbar).click();
            await field('target').selectOption(id);
            await save();
        }
        await connect('Mist Ribbon Step', 'Rainbell Scripture', 'Derives from', 'Try connecting the turn to the seated lesson.');
        await connect('Rainbell Scripture', 'Celestial Sword Canon (天体剑典)', 'Alternative to', 'Compare teaching arrangements only.', 'Alternative idea');
        await work('fit', toolbar).click();
        await work('design-panel', toolbar).click();
        await capture(page, screenshotPath, 'legacy');
        await card('Mist Ribbon Step').press('Enter');
        await work('open', panel).click();
        await expect($('#projection-count')).toContainText('Mist Ribbon Step');
        await $('#technique-active').selectOption(entityId('Rainbell School Legacy'));
        await work('focus', panel).click();
        await $('#technique-active').selectOption(entityId('Rainbell Scripture'));
        await work('focus', panel).click();
        await $('#technique-active').selectOption(entityId('Rainbell School Legacy'));

        await component('Should the chime be portable?', 'Decide who can hear it and when.', 'Open question');
        await component('Silent hand signal', 'Try a visual cue when the group needs to move.', 'Alternative idea');
        await connect('Should the chime be portable?', 'Silent hand signal', 'Alternative to', 'Keep both versions open.', 'Alternative idea');
        await work('fit', toolbar).click();
        await work('design-panel', toolbar).click();
        await $('#technique-review summary').click();
        await expect($('#technique-review')).toContainText('Open question');
        await expect($('#technique-review')).toContainText('Alternative idea');
        await capture(page, screenshotPath, 'alternatives');
        await $('#technique-review summary').click();

        await $('.work-tools [data-new="idea"]').click();
        await $('#edit-record [name="text"]').fill('Compare practice in rain and in dry weather.');
        await $('#edit-record [type="submit"]').click();
        await work('attach-idea', panel).click();
        await field('idea').selectOption({ label: 'Compare practice in rain and in dry weather.' });
        await save();
        await panel.locator('[data-attach]').click();
        await $('#edit-record [name="text"]').fill('Would it help to put the chime outside the hall?');
        await $('#edit-record [type="submit"]').click();
        await work('brief', toolbar).click();
        await expect(prompt).toHaveValue(/Rainbell School Legacy.*Author notes.*Conceptual components.*Derives from.*Silent hand signal.*Compare practice in rain.*Indexed evidence.*https:\/\/github\.com/s);
        await capture(page, screenshotPath, 'brief');
        await $('[data-action="copy-prompt"]').click();
        assert.equal(await page.evaluate(() => navigator.clipboard.readText()), await prompt.inputValue());
        await $('#prompt-scope').selectOption('focus');
        await expect(prompt).toHaveValue(/Working design · Rainbell Scripture.*Working design · Rainbell School Legacy/s);
        await $('[aria-label="Close prompts"]').click();

        // Restricted references must remove the dependent component from the canvas and both export formats.
        if (await $('#open-explorer').isVisible()) await $('#open-explorer').click();
        await $('#filter-knowledge').selectOption('all');
        await component('Test-only withheld reference', 'Withheld component notes.', null, [secret]);
        await expect($('#technique-surface')).toContainText('Test-only withheld');
        await $('#filter-knowledge').selectOption('public');
        await expect($('#technique-surface')).not.toContainText('Test-only withheld');
        assert.doesNotMatch(await getDownload(page, 'Export SVG'), /Test-only withheld|claim\.demon-secret/);
        await work('brief', toolbar).click();
        assert.doesNotMatch(await prompt.inputValue(), /Test-only withheld|claim\.demon-secret/);
        await $('[aria-label="Close prompts"]').click();
        await $('#inbox-files').click();
        const restrictedBackup = await getDownload(page, 'Export working JSON');
        assert.doesNotMatch(restrictedBackup, /Test-only withheld|claim\.demon-secret/);
        await $('#work-dialog [data-action="close-dialog"]').click();
        await $('#filter-knowledge').selectOption('all');
        await $('#inbox-files').click();
        const fullBackup = await getDownload(page, 'Export working JSON');
        assert.deepEqual(JSON.parse(fullBackup), await stored());
        page.once('dialog', confirm => confirm.accept());
        await $('#plan-file').setInputFiles({ name:'workshop-backup.json', mimeType:'application/json',
            buffer:Buffer.from(fullBackup) });
        await expect($('#work-dialog')).not.toBeVisible();
        assert.deepEqual(await stored(), JSON.parse(fullBackup));
        await expect($('#focus-count')).toHaveText('2');

        await view('techniques').click();
        await $('#technique-results [data-entity-link="' + canon + '"]').click();
        await work('from-index', $('#inspection')).click();
        await field('description').fill('A disposable question about how the volumes are taught.');
        await save();
        await expect(panel).toContainText('Indexed starting point');
        await work('profile', panel.locator('.tech-reference')).click();
        await expect($('#inspection h2')).toContainText('Celestial Sword Canon');
        await expect(work('open', $('#inspection'))).toContainText('working proposal');
        await work('open', $('#inspection')).click();
        await expect(panel).toContainText('A disposable question');

        await page.reload();
        await view('inbox').click();
        await $('[data-tab="design"]').click();
        await $('#inbox .inbox-row').filter({ hasText: 'Rainbell Scripture' }).click();
        await expect(first).toHaveAttribute('transform', moved);
        await work('design-panel', toolbar).click();
        await expect(panel).toContainText('In development');
    } finally {
        await context.close();
    }

    for (const width of [360, 390]) {
        const { page: phone, context: mobile } = await launchPage({ viewport: { width, height: 844 }, isMobile: true, hasTouch: true });
        try {
            const c = controls(phone);
            const { $, view, work, field, save, card, stored } = c;
            const panel = $('#technique-panel');
            const fits = () => phone.evaluate(() => document.documentElement.scrollWidth === innerWidth &&
                [...document.querySelectorAll('.view-switch button')].every(button => {
                    const rect = button.getBoundingClientRect();
                    return rect.left >= 0 && rect.right <= innerWidth && rect.width > 0;
                }));
            await view('workshop').tap();
            assert.ok(await fits(), 'Workshop navigation fits at ' + width);
            await c.create('Pocket Chime Art', 'A fictional technique sketched on a phone.');
            await work('new-node', $('#technique-designer')).tap();
            await field('title').fill('Quiet cue');
            await field('description').fill('Use a short chime before the next step.');
            await save();
            await card('Quiet cue').tap();
            await expect(panel.getByRole('heading', { name: 'Quiet cue' })).toBeVisible();
            await work('edit-node', panel).tap();
            await field('state').selectOption('Open question');
            assert.ok(await fits(), 'Workshop dialog fits at ' + width);
            await save();
            await expect(panel).toContainText('Open question');
            const start = (await stored()).designs[0].nodes[0].x;
            await panel.getByRole('button', { name: 'Right', exact: true }).tap();
            assert.equal((await stored()).designs[0].nodes[0].x, start + 24);
            assert.ok(await fits(), 'Workshop editor fits at ' + width);
            if (width === 390) {
                await phone.evaluate(() => scrollTo(0, 0));
                await capture(phone, screenshotPath, 'mobile');
            }
        } finally {
            await mobile.close();
        }
    }
}
