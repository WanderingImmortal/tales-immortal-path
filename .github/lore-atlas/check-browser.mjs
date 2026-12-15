import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium, expect } from '@playwright/test';
import { createAtlasServer } from './serve.mjs';

const screenshots = process.argv.includes('--screenshots');
const screenshotPath = file => fileURLToPath(new URL(`screenshots/${file}.png`, import.meta.url));
const server = createAtlasServer().listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE });
const errors = [];

async function launchPage(options) {
    const context = await browser.newContext(options);
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    page.on('pageerror', error => errors.push(error.message));
    page.on('response', response => {
        if (!response.ok() && response.url().startsWith(origin)) errors.push(`${response.status()} ${response.url()}`);
    });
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

try {
    // Both route boundaries and the visible UI are verified on an actual HTTP listener.
    for (const path of ['/index.html', '/main.js', '/data.js', '/atlas.json', '/maintenance.json', '/sync.mjs', '/docs/', '/.github/lore-atlas/atlas.json']) {
        assert.equal((await fetch(origin + path)).status, 404, path);
    }
    const document = await (await fetch(origin)).text();
    assert.ok(!/(?:src|href)=["'][^"']*(?:main\.js|data\.js|index\.html)/.test(document));
    const report = await (await fetch(origin + '/api/sync')).json();
    assert.ok(report.checkedAt && report.indexDigest);
    assert.equal(report.coverage, 'Partial by design');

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
    const eventOrder = await page.locator('.time-card h3').allTextContents();
    assert.ok(eventOrder.findIndex(x => x.includes('Garden walk')) < eventOrder.findIndex(x => x.includes('Seven Days')));
    assert.ok(eventOrder.findIndex(x => x.includes('Seven Days')) < eventOrder.findIndex(x => x.includes('Stand at Ember Crown')));
    await expect(page.getByText('~7 days', { exact: true })).toBeVisible();
    await page.locator('.time-card h3').getByRole('button', { name: 'Stand at Ember Crown', exact: true }).click();
    await expect(inspector.getByRole('heading', { name: 'Participants & factions' })).toBeVisible();
    await inspector.getByRole('button', { name: 'Ember Crown Plain', exact: true }).click();
    await expect(inspector.getByRole('heading', { name: 'Ember Crown Plain' })).toBeVisible();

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
    await mobile.context.close();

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
    console.log('Atlas browser checks passed: maps, filters, inspector, timeline, focus, notes, prompt clipboard, SVG, Sync and phone layout.');
} finally {
    await browser.close();
    server.close();
}
