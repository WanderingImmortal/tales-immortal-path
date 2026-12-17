import { checkCultivation } from './check-cultivation.mjs';
import { checkTechniqueWorkshop } from './check-technique-workshop.mjs';
import { checkWorkshop } from './check-workshop.mjs';
import { checkCatalogue } from './check-catalogue.mjs';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium, expect } from '@playwright/test';
import { createAtlasServer } from './serve.mjs';

const screenshots = process.argv.includes('--screenshots');
const historyScreenshots = process.argv.includes('--timeline-screenshots');
async function captureHistory(page, name) {
    if (!historyScreenshots) return;
    const viewport = page.viewportSize();
    await page.setViewportSize({ ...viewport, height: 1200 });
    await page.locator('#toast').waitFor({ state: 'hidden' });
    await page.screenshot({ path: screenshotPath(`timeline-${name}`), animations: 'disabled' });
    await page.setViewportSize(viewport);
}
const screenshotPath = file => fileURLToPath(new URL(`screenshots/${file}.png`, import.meta.url));
const server = createAtlasServer().listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE });
const errors = [];

async function launchPage(options, index) {
    const context = await browser.newContext(options);
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    page.on('pageerror', error => errors.push(error.message));
    page.on('response', response => {
        if (!response.ok() && response.url().startsWith(origin)) errors.push(`${response.status()} ${response.url()}`);
    });
    if (index) await page.route('**/api/atlas', route => route.fulfill({ json: index }));
    await page.goto(origin);
    await expect(page.getByRole('heading', { name: 'Relationship map' })).toBeVisible();
    await expect(page.locator('.graph-node').first()).toBeVisible();
    return {context,page};
}

async function getDownload(page, button) {
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: button, exact: true }).click();
    const file = await download;
    return readFile(await file.path(), 'utf8');
}

async function checkPlanning() {
    const canvas = await launchPage({ viewport: { width: 1720, height: 1080 } });
    const plan = canvas.page;
    const enter = () => plan.locator('[data-view="canvas"]').click();
    const card = id => plan.locator(`#plan-surface [data-entity="${id}"]`);
    const control = action => plan.locator(`[data-plan="${action}"]`).first();
    const capture = async name => {
        if (!process.argv.includes('--canvas-screenshots')) return;
        await plan.mouse.move(0,0);
        await plan.locator('#toast').waitFor({state: 'hidden'});
        await plan.screenshot({ path: screenshotPath('canvas-' + name), animations: 'disabled' });
    };
    const propose = async (event, relation, target) => {
        await control('propose').click();
        await plan.selectOption('#plan-event', event);
        await plan.selectOption('#plan-relation', relation);
        await plan.selectOption('#plan-target', target);
        await control('add').click();
    };
    await enter();
    await expect(plan.locator('#plan-surface [data-entity]')).toHaveCount(6);
    await expect(plan.locator('#plan-surface')).toContainText('~3,000 years');
    await capture('global');
    const overview = card('era.primordial');
    const start = await overview.boundingBox();
    await plan.mouse.move(start.x + 20, start.y - 24);
    await plan.mouse.down();
    await plan.mouse.move(start.x + 75, start.y + 26, { steps: 4 });
    await plan.mouse.up();
    const panned = await overview.boundingBox();
    assert.ok(panned.x > start.x + 50 && panned.y > start.y + 45);
    await control('in').click();
    assert.ok((await overview.boundingBox()).width > start.width);
    await control('fit').click();
    await card('era.dao-wars').click();
    await control('fit').click();
    await capture('era');
    await plan.locator('[data-plan-jump="history.capital-turn"]').click();
    await expect(card('event.seven-days')).toBeVisible();
    await control('collapse').click();
    await expect(plan.locator('#plan-scope')).toHaveValue('era.dao-wars');
    await plan.selectOption('#plan-scope', 'history.dustbone-cascades');
    await capture('sequence');
    const first = card('event.first-cascade');
    const original = await first.getAttribute('transform');
    const box = await first.boundingBox();
    await plan.mouse.move(box.x + 50, box.y + 50);
    await plan.mouse.down();
    await plan.mouse.move(box.x + 80, box.y + 150, { steps: 4 });
    await plan.mouse.up();
    const moved = await first.getAttribute('transform');
    assert.notEqual(original,moved);
    await expect(plan.locator('#plan-changes')).toContainText('0 proposals');
    await plan.reload();
    await enter();
    await plan.selectOption('#plan-scope', 'history.dustbone-cascades');
    await expect(first).toHaveAttribute('transform', moved);
    await first.click({ modifiers: ['Shift'] });
    await expect(plan.locator('#focus-count')).toHaveText('1');
    await first.click();
    await control('reset-card').click();
    await expect(first).toHaveAttribute('transform', original);
    await propose('event.first-cascade','in','era.warring-states');
    await expect(first).toContainText('Proposed · Warring States Era');
    await control('fit').click();
    await capture('placement');
    await plan.selectOption('#plan-scope','history.dustbone-cascades');
    await propose('event.first-cascade','after','event.third-cascade');
    await expect(plan.locator('#plan-panel .plan-warning').first()).toContainText('loops back');
    await expect(plan.locator('#plan-panel .plan-warning a').first()).toHaveAttribute('href', /^https:\/\/github.com/);
    await control('fit').click();
    await capture('conflict');
    await plan.locator('[data-action="prompt-dialog"]').click();
    await expect(plan.locator('#prompt-output')).toHaveValue(/Working proposals.*loops back/s);
    await plan.getByRole('button',{ name: 'Close prompts' }).click();
    const svgDownload = plan.waitForEvent('download');
    await plan.locator('#export-button').click();
    const svg = await readFile(await (await svgDownload).path(),'utf8');
    assert.match(svg, /CONFLICT/);
    assert.doesNotMatch(svg, /role="button"|<script|redwell-graft/);
    await control('files').click();
    const json = await getDownload(plan, 'Export working JSON');
    assert.equal(JSON.parse(json).proposals.length, 2);
    const upload = text => plan.locator('#plan-file').setInputFiles({ name: 'work.json', mimeType: 'application/json', buffer: Buffer.from(text) });
    await upload('{"version":99}');
    await expect(plan.locator('#file-error')).toContainText('No changes made');
    plan.once('dialog', d => d.accept());
    await control('reset-all').click();
    await expect(plan.locator('#plan-changes')).toContainText('0 proposals');
    await control('files').click();
    plan.once('dialog', d => d.accept());
    await upload(json);
    await expect(plan.locator('#plan-changes')).toContainText('unresolved');
    await plan.locator('[data-view="timeline"]').click();
    await expect(plan.locator('[data-history-id="history.dustbone-cascades"]')).toBeVisible();
    await plan.locator('[data-view="graph"]').click();
    await expect(plan.locator('.graph-node').first()).toBeVisible();
    await canvas.context.close();
}


try {
    // Both route boundaries and the visible UI are verified on an actual HTTP listener.
    for (const path of ['/index.html', '/main.js', '/data.js', '/atlas.json', '/maintenance.json', '/sync.mjs', '/docs/', '/.github/lore-atlas/atlas.json']) {
        assert.equal((await fetch(origin + path)).status, 404, path);
    }
    const illustration = await fetch(origin + '/cultivation-art/qi-condensation.svg');
    assert.equal(illustration.status, 200);
    assert.match(illustration.headers.get('content-type'), /^image\/svg\+xml/);
    assert.match(illustration.headers.get('content-security-policy'), /sandbox/);
    assert.equal((await fetch(origin + '/cultivation-art/missing.webp')).status, 404);
    assert.equal((await fetch(origin + '/cultivation-art/%2e%2e%2fserve.mjs')).status, 404);
    const document = await (await fetch(origin)).text();
    assert.ok(!/(?:src|href)=["'][^"']*(?:main\.js|data\.js|index\.html)/.test(document));
    const report = await (await fetch(origin + '/api/sync')).json();
    assert.ok(report.checkedAt && report.indexDigest);
    assert.equal(report.coverage, 'Partial by design');

    await checkCultivation(launchPage, getDownload, screenshotPath, process.argv.includes('--cultivation-screenshots'));
    await checkCatalogue(launchPage, screenshotPath, process.argv.includes('--technique-screenshots'));
    await checkWorkshop(launchPage,getDownload,screenshotPath);
    await checkTechniqueWorkshop(launchPage, getDownload, screenshotPath);
    const { context, page } = await launchPage({ viewport: { width: 1512, height: 960 } });
    const node = id => page.locator(`.graph-node[data-entity="${id}"]`);
    const map = page.locator('#graph');
    const count = page.locator('#projection-count');
    await expect(count).toContainText('relationships');
    await expect(page.locator('#inspection h2')).toHaveText('Flame Emperor');
    await page.getByRole('button', { name: 'Sync', exact: true }).click();
    const sync = page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: 'Atlas synchronisation' }) });
    await expect(sync.getByText(/Coverage is partial by design/)).toBeVisible();
    await expect(sync.getByText(/Evidence revisions/)).toBeVisible();
    await page.route('**/api/sync', route => route.fulfill({ json: {
        ...report, counts: { ...report.counts, review: 1, structural: 0 },
        findings: [{
            level: 'review', detail: 'Controlled browser case: the sword passage changed.',
            path: 'docs/ideas/celestial-sword-sect.md', claims: ['claim.sword'], entities: ['person.sword-immortal']
        }]
    }}), { times: 1 });
    await sync.getByRole('button', { name: 'Check again' }).click();
    await expect(sync.getByText('1 finding to review')).toBeVisible();
    await expect(sync.getByText('Claims claim.sword')).toBeVisible();
    await sync.getByRole('button', { name: /Sword Immortal/ }).click();
    await expect(page.locator('#inspection h2')).toHaveText('Sword Immortal');
    const initialZoom = await page.locator('#zoom-value').innerText();
    await page.getByRole('button', { name: 'Zoom in' }).click();
    await expect(page.locator('#zoom-value')).not.toHaveText(initialZoom);
    await page.getByRole('button', { name: 'Fit graph' }).click();
    await expect(page.locator('#zoom-value')).toHaveText(initialZoom);
    const viewport = await map.boundingBox();
    const initialScene = await page.locator('#graph > g').getAttribute('transform');
    await page.mouse.move(viewport.x + 30, viewport.y + 140);
    await page.mouse.down();
    await page.mouse.move(viewport.x + 92, viewport.y + 170, { steps: 6 });
    await page.mouse.up();
    await expect(page.locator('#graph > g')).not.toHaveAttribute('transform', initialScene);
    await page.getByRole('button', { name: 'Fit graph' }).click();
    await expect(page.locator('#graph > g')).toHaveAttribute('transform', initialScene);

    const flame = node('person.flame-emperor');
    const { beforeDrag, flameBox } = await flame.evaluate(element => {
        const { x, y } = element.getBoundingClientRect();
        return { beforeDrag: element.getAttribute('transform'), flameBox: { x, y } };
    });
    await page.mouse.move(flameBox.x + 20, flameBox.y + 16);
    await page.mouse.down();
    await page.mouse.move(flameBox.x + 63, flameBox.y - 14, { steps: 8 });
    await page.mouse.up();
    await expect(flame).not.toHaveAttribute('transform', beforeDrag);
    await page.getByRole('button', { name: 'Reset layout' }).click();
    await expect(flame).toHaveAttribute('transform', beforeDrag);

    await node('person.sword-immortal').click();
    const inspector = page.getByRole('complementary', { name: 'Entity inspector' });
    await expect(inspector.getByRole('heading', { name: 'Sword Immortal' })).toBeVisible();
    await expect(inspector.getByText('Sword Ancestor', { exact: false }).first()).toBeVisible();
    await inspector.getByRole('button', { name: 'Sources', exact: true }).click();
    await expect(inspector.getByRole('link', { name: /Sword Ancestor’s wartime role/ })).toHaveAttribute('href', /41db894.*celestial-sword-sect\.md#L35-L85/);
    await inspector.getByRole('button', { name: /^Gaps/ }).click();
    await expect(inspector.getByText('Source conflict', { exact: true })).toBeVisible();
    await expect(inspector.getByText('Intentional mystery', { exact: true }).first()).toBeVisible();

    await page.getByRole('switch', { name: 'Show worldbuilding gaps' }).click();
    await expect(page.locator('#gap-key')).toBeVisible();
    await expect(node('person.sword-immortal').locator('circle')).toBeVisible();
    await page.locator('#filter-type').selectOption('Character');
    await expect(node('org.tian')).toHaveCount(0);
    await expect(node('person.flame-emperor')).toHaveCount(1);
    await page.locator('#filter-region').selectOption('place.emberwild');
    await expect(page.locator('#empty-graph')).toBeVisible();
    await page.getByRole('button', { name: 'Capital Turn', exact: true }).click();
    await page.locator('#filter-era').selectOption('era.imperial-sky');
    await expect(node('event.garden-walk')).toHaveCount(0);
    await page.locator('#filter-era').selectOption('all');
    await page.locator('#filter-relationship').selectOption('family');
    await expect(count).toHaveText('4 entities · 2 relationships');
    await page.getByRole('button', { name: 'Reset', exact: true }).click();

    await page.getByRole('button', { name: 'War Legends', exact: true }).click();
    await expect(node('person.soul-king')).toBeVisible();
    await expect(inspector.getByRole('heading', { name: 'Soul King', exact: true })).toBeVisible();
    await page.locator('#filter-authority').selectOption('approved');
    await expect(node('person.soul-king')).toHaveCount(0);
    await page.getByRole('button', { name: 'Capital Turn', exact: true }).click();
    const search = page.getByRole('searchbox', { name: 'Find an entity' });
    await search.fill('sleeping dragon');
    await page.getByRole('button', { name: /Tian founding Immortal Character/ }).click();
    await expect(inspector.getByRole('heading', { name: 'Tian founding Immortal' })).toBeVisible();
    await inspector.getByRole('button', { name: 'Add to focus' }).click();
    await flame.click({ modifiers: ['Shift'] });
    await expect(page.locator('#focus-count')).toHaveText('2');
    await expect(node('org.void-temple')).toHaveAttribute('opacity','0.28');

    await page.getByRole('button', { name: /^Focus / }).click();
    const session = page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: 'Current focus' }) });
    await session.getByLabel('Focus name').fill('Ember Crown terms');
    await session.getByLabel('Session objectives').fill('Review surrender terms and keep the private motives open.');
    await session.getByLabel('Include direct neighbours').check();
    await session.getByLabel('Note type').selectOption('Parked idea');
    await session.getByLabel('Note', { exact: true }).fill('Compare the Phoenix and Tian records in a future session.');
    await session.getByRole('button', { name: 'Add note' }).click();
    await expect(session.getByText('Compare the Phoenix and Tian records in a future session.')).toBeVisible();
    const notes = JSON.parse(await getDownload(page, 'Export notes ↓'));
    assert.equal(notes.name, 'Ember Crown terms');
    assert.equal(notes.notes[0].type, 'Parked idea');
    await session.getByRole('button', { name: 'Done', exact: true }).click();
    await page.reload();
    await expect(page.locator('#focus-count')).toHaveText('2');
    await page.getByRole('button', { name: /^Focus / }).click();
    await expect(session.getByLabel('Focus name')).toHaveValue('Ember Crown terms');
    await expect(session.getByLabel('Include direct neighbours')).toBeChecked();
    await expect(session.getByText('Compare the Phoenix and Tian records in a future session.')).toBeVisible();
    await session.getByRole('button', { name: 'Done', exact: true }).click();

    await page.getByRole('button', { name: /Discussion prompts/ }).click();
    const prompt = page.locator('#prompt-output');
    const original = await prompt.inputValue();
    assert.match(original, /Tian founding Immortal/);
    assert.match(original, /Flame Emperor/);
    assert.match(original, /Review surrender terms/);
    assert.match(original, /Parked idea: Compare the Phoenix and Tian records/);
    assert.match(original, /https:\/\/github\.com\/WanderingImmortal/);
    assert.doesNotMatch(original, /true founder survived/);
    await page.getByLabel('Mode', { exact: true }).selectOption('audit');
    await expect(prompt).toHaveValue(/^Audit the following/);
    await page.getByLabel('Mode', { exact: true }).selectOption('handover');
    await expect(prompt).toHaveValue(/^Continue this Wandering Immortal/);
    await page.getByLabel('Mode', { exact: true }).selectOption('discuss');
    assert.equal(await prompt.inputValue(), original);
    await page.getByRole('button', { name: 'Copy brief' }).click();
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), original);
    await page.getByRole('button', { name: 'Close prompts' }).click();

    await page.getByRole('button', { name: 'Export SVG' }).click();
    const svg = await getDownload(page, 'Export focus');
    assert.match(svg, /<svg[^>]+xmlns=/);
    assert.match(svg, /Tian founding Immortal/);
    assert.match(svg, /Public &amp; unspecified/);
    assert.doesNotMatch(svg, /Demon Blood Clone|true founder survived|Ember Crown terms|future session/);
    await page.locator('#filter-knowledge').selectOption('all');
    await expect(node('person.demon-blood-clone')).toHaveCount(1);
    await page.locator('#filter-knowledge').selectOption('public');
    await expect(node('person.demon-blood-clone')).toHaveCount(0);
    await page.getByRole('button', { name: 'Export SVG' }).click();
    const fullSvg = await getDownload(page, 'Export filtered graph');
    assert.match(fullSvg, /Phoenix truce/);
    assert.doesNotMatch(fullSvg, /Demon Blood Clone/);

    await page.getByRole('button', { name: 'Timeline', exact: false }).click();
    await expect(page.getByRole('heading', { name: 'Historical timeline' })).toBeVisible();
    const timeline = page.getByRole('region', { name: 'Historical timeline' });
    const era = id => timeline.locator(`[data-history-kind="era"][data-history-id="era.${id}"]`);
    const sequence = id => timeline.locator(`[data-history-kind="sequence"][data-history-id="history.${id}"]`);
    const eventCard = id => timeline.locator(`[data-history-event="event.${id}"]`);
    await expect(timeline.getByRole('region', { name: 'World eras' }).locator('.history-era')).toHaveCount(6);
    await expect(timeline.getByText(/Era of Ghosts, Demons, Gods and Saints/)).toBeVisible();
    await expect(timeline.locator('.time-card')).toHaveCount(0);
    await captureHistory(page, 'global');
    await page.getByRole('button', { name: 'Export SVG' }).click();
    assert.match(await getDownload(page, 'Export historical view'), /World eras/);
    await era('dao-wars').click();
    await expect(timeline.getByRole('heading', { name: 'Dao Wars', exact: true })).toBeVisible();
    await sequence('capital-turn').click();
    await expect(timeline.getByRole('heading', { name: 'Capital Turn' })).toBeVisible();
    const eventOrder = await page.locator('.time-card h3').allTextContents();
    assert.ok(eventOrder.findIndex(x => x.includes('Garden walk')) < eventOrder.findIndex(x => x.includes('Seven Days')));
    assert.ok(eventOrder.findIndex(x => x.includes('Seven Days')) < eventOrder.findIndex(x => x.includes('Stand at Ember Crown')));
    await expect(eventCard('seven-days').getByText(/~7 days/)).toBeVisible();
    await captureHistory(page, 'capital-turn');
    await page.locator('.time-card h3').getByRole('button', { name: 'Stand at Ember Crown', exact: true }).click();
    await expect(inspector.getByRole('heading', { name: 'Participants & factions' })).toBeVisible();
    await expect(inspector.getByRole('heading', { name: 'Chronology & related events' })).toBeVisible();
    await expect(inspector.getByText(/earlier Immediate Business fork/)).toBeVisible();
    await expect(inspector.getByRole('heading', { name: 'Causes', exact: true })).toBeVisible();
    await eventCard('ember-crown').getByRole('button', { name: 'Add event to focus' }).click();
    await expect(page.locator('#focus-count')).toHaveText('3');
    await inspector.getByRole('button', { name: 'Open in timeline' }).click();
    await expect(timeline.locator('.time-card')).toHaveCount(1);
    await page.getByRole('button', { name: /^Focus / }).click();
    await expect(session.locator('.focus-chip').filter({ hasText: 'Stand at Ember Crown' })).toBeVisible();
    await expect(session.getByText('Compare the Phoenix and Tian records in a future session.')).toBeVisible();
    await session.getByRole('button', { name: 'Done', exact: true }).click();
    await captureHistory(page, 'event-focus');
    await page.getByRole('button', { name: /Discussion prompts/ }).click();
    assert.match(await prompt.inputValue(), /Stand at Ember Crown after Seven Days/);
    assert.match(await prompt.inputValue(), /Phoenix.*Stand at Ember Crown/);
    await page.getByRole('button', { name: 'Close prompts' }).click();
    await page.getByRole('button', { name: 'Export SVG' }).click();
    const historicalSvg = await getDownload(page, 'Export focus');
    assert.match(historicalSvg, /Relative order/);
    assert.match(historicalSvg, /Stand at Ember Crown after Seven Days/);
    assert.doesNotMatch(historicalSvg, /earlier Immediate Business fork|future session/);

    await inspector.getByRole('button', { name: 'Ember Crown Plain', exact: true }).click();
    await expect(inspector.getByRole('heading', { name: 'Ember Crown Plain' })).toBeVisible();
    await eventCard('ember-crown').getByRole('heading').getByRole('button').click();
    await page.locator('#filter-authority').selectOption('approved');
    await inspector.getByRole('button', { name: 'Show relationship graph' }).click();
    await expect(page.getByRole('heading', { name: 'Relationship map' })).toBeVisible();
    await expect(page.locator('#filter-authority')).toHaveValue('approved');
    await expect(node('event.ember-crown')).toBeVisible();
    await inspector.getByRole('button', { name: 'Flame Emperor', exact: true }).first().click();
    await inspector.getByRole('button', { name: 'Historical involvement' }).click();
    await expect(timeline.getByRole('heading', { name: 'History linked to Flame Emperor' })).toBeVisible();
    await expect(eventCard('ember-crown')).toBeVisible();
    await page.reload();
    await expect(page.locator('#focus-count')).toHaveText('3');
    await page.getByRole('button', { name: 'Timeline', exact: true }).click();
    await era('dao-wars').click();
    await timeline.getByRole('button', { name: 'Regional lanes' }).click();
    for (const name of ['Heavenly Heartlands', 'Frostbite Wastes', 'Jade Tide Archipelago', 'Emberwild Jungle', 'Dustbone Desert', 'Region unassigned']) {
        await expect(timeline.getByRole('region', { name, exact: true })).toBeVisible();
    }
    await expect(eventCard('forgers-war')).toHaveCount(2);
    await captureHistory(page, 'regional');
    await page.locator('#filter-region').selectOption('place.jade');
    await expect(timeline.getByRole('region', { name: 'Heavenly Heartlands', exact: true })).toHaveCount(0);
    await expect(eventCard('jade-sea-war')).toBeVisible();
    await page.locator('#filter-region').selectOption('all');
    await timeline.getByRole('button', { name: 'Global history', exact: true }).click();
    await sequence('dustbone-cascades').click();
    await expect(eventCard('second-cascade')).toContainText('Era unassigned');
    await expect(eventCard('third-cascade')).toContainText('Warring States');
    await captureHistory(page, 'unassigned');
    await timeline.getByRole('button', { name: 'Add events to focus' }).click();
    await expect(page.locator('#focus-count')).toHaveText('6');
    await page.locator('#filter-authority').selectOption('approved');
    await expect(eventCard('second-cascade')).toHaveCount(0);
    await page.locator('#filter-authority').selectOption('all');
    await timeline.getByRole('button', { name: 'Global history', exact: true }).click();
    await timeline.getByRole('button', { name: /^Era unassigned/ }).click();
    await expect(eventCard('redwell-graft')).toHaveCount(0);
    await page.locator('#filter-knowledge').selectOption('all');
    await expect(eventCard('redwell-graft')).toHaveCount(1);
    await page.locator('#filter-knowledge').selectOption('public');

    await page.getByRole('button', { name: /^Focus / }).click();
    await session.getByRole('button', { name: 'Clear selection' }).click();
    await expect(session.getByText('Compare the Phoenix and Tian records in a future session.')).toBeVisible();
    await session.getByRole('button', { name: 'Done', exact: true }).click();
    await expect(page.locator('#focus-count')).toBeHidden();
    await page.evaluate(() => {
        const key = 'wandering-immortal-atlas-session-v1';
        const saved = JSON.parse(localStorage.getItem(key));
        saved.ids = ['person.removed'];
        localStorage.setItem(key, JSON.stringify(saved));
    });
    await page.reload();
    await expect(page.locator('#focus-count')).toHaveText('1');
    await page.getByRole('button', { name: /^Focus / }).click();
    await expect(session.getByText(/Unavailable profile · person.removed/)).toBeVisible();
    await session.getByRole('button', { name: 'Remove from focus' }).click();
    await expect(session.getByText('Compare the Phoenix and Tian records in a future session.')).toBeVisible();
    await session.getByRole('button', { name: 'Done', exact: true }).click();

    const collections = page.getByRole('combobox', { name: 'Browse collections' });
    await collections.selectOption('World Index');
    await expect(map.locator('.graph-node')).toHaveCount(32);
    const firstPage = await map.locator('.graph-node').first().getAttribute('data-entity');
    await page.locator('#graph-pages').getByRole('button', { name: 'Next' }).click();
    await expect(map.locator('.graph-node').first()).not.toHaveAttribute('data-entity', firstPage);
    await expect(map.locator('.graph-node')).toHaveCount(32);
    await page.getByRole('button', { name: 'Export SVG' }).click();
    assert.match(await getDownload(page, 'Export filtered graph'), /World Index · Page 2 of /);

    for (const [region, name, id] of [
        ['place.heartlands', 'Yun Jian', 'person.yun-jian'],
        ['place.frostbite', 'Yin Maiden Palace', 'org.yin-maiden'],
        ['place.dustbone', 'Threshold City', 'place.threshold'],
        ['place.jade', 'Storm Dragon Sect', 'org.storm-dragon'],
        ['place.emberwild', 'Emberwild Collective', 'org.emberwild']
    ]) {
        await page.locator('#filter-region').selectOption(region);
        await expect(map.locator('.graph-node').first()).toBeVisible();
        await search.fill(name);
        await page.locator(`[data-search-result][data-entity-link="${id}"]`).click();
        await expect(page.locator('#inspection h2')).toContainText(name);
    }

    await search.fill('Dune Sovereign');
    await page.locator('[data-search-result][data-entity-link="person.dune-sovereign"]').click();
    await expect(inspector.getByText(/sustains a grand array out of responsibility/)).toHaveCount(0);
    await page.locator('#filter-knowledge').selectOption('all');
    await expect(inspector.getByText(/sustains a grand array out of responsibility/)).toBeVisible();
    await page.locator('#filter-knowledge').selectOption('public');

    await search.fill('Da Chi');
    await page.locator('[data-search-result][data-entity-link="person.da-chi"]').click();
    await inspector.getByRole('button', { name: 'Show connections' }).click();
    await expect(page.locator('#collection-name')).toContainText('Connections · Da Chi');
    await expect(node('person.da-chi')).toBeVisible();
    await inspector.getByRole('button', { name: 'Add to focus' }).click();
    await page.getByRole('button', { name: /Discussion prompts/ }).click();
    assert.match(await prompt.inputValue(), /Da Chi/);
    assert.match(await prompt.inputValue(), /https:\/\/github\.com\/WanderingImmortal/);
    await page.getByRole('button', { name: 'Close prompts' }).click();
    await context.close();

    const mobile = await launchPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    assert.ok(await mobile.page.evaluate(() => document.documentElement.scrollWidth === innerWidth));
    await mobile.page.getByRole('button', { name: 'Sync', exact: true }).tap();
    await expect(mobile.page.getByRole('heading', { name: 'Atlas synchronisation' })).toBeVisible();
    await mobile.page.getByRole('button', { name: 'Close synchronisation' }).tap();
    await expect(mobile.page.getByRole('button', { name: 'Open explorer' })).toBeVisible();
    await mobile.page.getByRole('button', { name: 'Open explorer' }).tap();
    await expect(mobile.page.getByRole('searchbox', { name: 'Find an entity' })).toBeVisible();
    await mobile.page.getByRole('button', { name: 'Collapse explorer' }).tap();
    await mobile.page.locator('#inspection').getByRole('button', { name: 'Add to focus' }).tap();
    await expect(mobile.page.locator('#focus-count')).toHaveText('1');
    await mobile.page.getByRole('button', { name: 'Timeline', exact: false }).tap();
    await expect(mobile.page.getByRole('heading', { name: 'Historical timeline' })).toBeVisible();
    await mobile.page.locator('[data-history-kind="era"][data-history-id="era.dao-wars"]').tap();
    await mobile.page.getByRole('button', { name: 'Regional lanes' }).tap();
    await expect(mobile.page.getByRole('region', { name: 'Frostbite Wastes' })).toBeVisible();
    assert.ok(await mobile.page.evaluate(() => document.documentElement.scrollWidth === innerWidth));
    await mobile.page.locator('[data-view="canvas"]').tap();
    await mobile.page.selectOption('#plan-scope', 'history.dustbone-cascades');
    await mobile.page.locator('#plan-surface [data-entity="event.first-cascade"]').tap();
    await expect(mobile.page.locator('#inspection h2')).toContainText('First Cascade');
    assert.ok(await mobile.page.evaluate(() => document.documentElement.scrollWidth === innerWidth));
    await mobile.context.close();

    await checkPlanning();
    const contested = JSON.parse(await readFile(new URL('atlas.json', import.meta.url), 'utf8'));
    contested.claims.find(claim => claim.id === 'claim.garden').time.relative.push({ relation: 'after', target: 'event.seven-days', certainty: 'asserted' });
    const conflict = await launchPage({ viewport: { width: 1400, height: 900 } }, contested);
    await conflict.page.getByRole('button', { name: 'Timeline', exact: true }).click();
    await expect(conflict.page.getByRole('heading', { name: 'Chronology needs review' })).toBeVisible();
    await expect(conflict.page.getByText(/Ordering cycle ·/)).toBeVisible();
    await conflict.page.locator('[data-history-id="history.dustbone-cascades"]').click();
    await expect(conflict.page.getByRole('heading', { name: 'Dustbone dynastic cascades' })).toBeVisible();
    await expect(conflict.page.getByRole('heading', { name: 'Chronology needs review' })).toHaveCount(0);
    await conflict.context.close();

    if (screenshots) {
        const desktop = await launchPage({ viewport: { width: 1512, height: 960 } });
        await desktop.page.getByRole('switch', { name: 'Show worldbuilding gaps' }).click();
        await desktop.page.screenshot({ path: screenshotPath('desktop'), animations: 'disabled' });
        await desktop.context.close();
        const phone = await launchPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
        await phone.page.screenshot({ path: screenshotPath('mobile'), animations: 'disabled' });
        await phone.context.close();
    }
    assert.deepEqual(errors, []);
    console.log('Atlas browser checks passed: maps, cultivation, technique catalogue and workshop, filters, inspector, timeline, canvas, focus, notes, prompt clipboard, SVG, Sync and phone layout.');
} finally {
    await browser.close();
    server.close();
}
