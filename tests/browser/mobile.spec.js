const { test, expect } = require('./game-fixture');

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

async function createCharacter(page, { phone = true } = {}) {
    await page.goto(phone ? '/?phone=1' : '/');
    await page.locator('#nameInput').fill('Mei Mobile');
    await page.getByRole('button', { name: 'Begin Cultivation' }).tap();
    await page.locator('#tutorialSkipVeteran').tap();
    await expect(page.locator('#phonePlaytestChrome')).toBeVisible({ visible: phone });
    await page.evaluate(() => window.scrollTo(0, 0));
}

function workspaceButton(page, name) {
    return page.locator(`[data-phone-workspace="${name}"]`);
}

async function selectWorkspace(page, name) {
    await tapInViewport(page, workspaceButton(page, name));
    await expect(workspaceButton(page, name)).toHaveAttribute('aria-current', 'page');
    await expect(page.locator(`#phone-${name}`)).toBeVisible();
}

async function openPhoneAction(page, workspace, button) {
    await selectWorkspace(page, workspace);
    await page.locator(button).tap();
}

async function tapInViewport(page, locator) {
    // A locator tap can scroll away an obstruction. Check the current hit region.
    await expect(locator).toBeInViewport({ ratio: 0.95 });
    const box = await locator.boundingBox();
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
}

async function readProgress(page) {
    return page.evaluate(() => {
        const { ageMonths, chamberGatherCount = 0, stones, sect } = JSON.parse(localStorage.getItem('xianxia_save'));
        return { ageMonths, chamberGatherCount, stones, sectName: sect?.name };
    });
}

test('active seclusion keeps Pause and Emerge available through dismissal attempts', async ({ game: { page } }) => {
    await createCharacter(page);
    const before = await readProgress(page);
    await openPhoneAction(page, 'cultivation', '#btnLongSeclusion');
    const back = page.getByRole('button', { name: 'Back', exact: true });
    await expect(back).toBeVisible();
    const backBox = await back.boundingBox();
    const clockStart = new Date('2026-01-01T00:00:00Z');
    await page.clock.install({ time: clockStart });
    await page.clock.pauseAt(new Date(clockStart.getTime() + 1000));
    await page.locator('[data-seclusion-years="10"]').tap();
    const overlay = page.locator('#timePlaybackOverlay');

    await page.touchscreen.tap(backBox.x + backBox.width / 2, backBox.y + backBox.height / 2);
    await expect(overlay).toBeVisible();
    await expect(back).toBeHidden();
    expect(await page.evaluate(() => selectPhoneWorkspace('inventory'))).toBe(false);
    await expect(workspaceButton(page, 'cultivation')).toHaveAttribute('aria-current', 'page');
    await page.keyboard.press('Escape');
    await expect(overlay).toBeVisible();
    expect(await page.evaluate(() => dismissTopOverlay())).toBe(false);
    await page.evaluate(() => hideTimePlaybackOverlay());
    await expect(overlay).toBeVisible();

    await page.clock.runFor(520);
    await expect(page.locator('#playbackProgress')).toContainText(/^1 \/ 10 years/);
    await page.locator('#playbackPause').tap();
    await expect(page.locator('#playbackPause')).toHaveText('Resume');
    const pausedAge = await page.evaluate(() => G.ageMonths);
    expect(pausedAge).toBe(before.ageMonths + 12);
    await page.keyboard.press('Escape');
    await page.clock.runFor(1040);
    expect(await page.evaluate(() => G.ageMonths)).toBe(pausedAge);
    await expect(overlay).toBeVisible();

    await page.locator('#playbackPause').tap();
    await page.clock.runFor(520);
    await expect(page.locator('#playbackProgress')).toContainText(/^2 \/ 10 years/);
    await page.locator('#playbackStop').tap();
    await expect(overlay).toBeHidden();
    await expect(page.locator('#highlightReelSub')).toContainText('You emerged early.');
    await page.locator('#highlightReelClose').tap();
    await expect(page.locator('.log-seclusion-done')).toHaveCount(1);
    expect((await readProgress(page)).ageMonths).toBe(pausedAge + 12);
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('xianxia_save'))
        .questJournal.filter(entry => entry.kind === 'seclusion'))).toMatchObject([
        { title: expect.stringMatching(/^Early emergence/), status: 'complete', months: pausedAge + 12 }
    ]);
    expect(await page.evaluate(() => isTimePlaybackActive())).toBe(false);
});

for (const phone of [true, false]) {
    test(`Three Refinements scrolls and opens Dantian at 320 px in ${phone ? 'phone mode' : 'the default layout'}`, async ({ game: { page } }) => {
        await page.setViewportSize({ width: 320, height: 568 });
        await createCharacter(page, { phone });
        if (phone) await selectWorkspace(page, 'cultivation');
        const cultivate = page.locator('#btnCultivate');
        await cultivate.tap();
        const shell = page.locator('.cultivation-hub-shell');
        await expect(shell.getByRole('heading', { name: /Three Refinements/ })).toBeInViewport({ ratio: 1 });
        const description = await page.locator('#cultivationHubSoul .cultivation-hub-desc').boundingBox();
        const card = await page.locator('#cultivationHubSoul').boundingBox();
        expect(description.width).toBeGreaterThan(card.width / 2);

        const pageScroll = await page.evaluate(() => window.scrollY);
        const cancel = page.locator('#cultivationHubClose');
        await cancel.scrollIntoViewIfNeeded();
        expect(await shell.evaluate(element => element.scrollTop)).toBeGreaterThan(0);
        expect(await page.evaluate(() => window.scrollY)).toBe(pageScroll);
        await tapInViewport(page, cancel);
        await expect(shell).toBeHidden();

        await cultivate.tap();
        await tapInViewport(page, page.locator('#cultivationHubQi'));
        await expect(page.locator('#qiChamberOverlay')).toBeVisible();
        const before = await readProgress(page);
        await page.locator('#chamberGatherQi').tap();
        expect(await readProgress(page)).toMatchObject({
            ageMonths: before.ageMonths + 0.25,
            chamberGatherCount: before.chamberGatherCount + 1
        });
    });
}

async function tapMapTab(page, name, panel) {
    const tab = page.getByRole('tab', { name });
    await tapInViewport(page, tab);
    await expect(tab).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator(panel)).toBeVisible();
}

test('map tabs accept direct taps while map content exceeds the portrait viewport', async ({ game: { page } }) => {
    await createCharacter(page);
    await openPhoneAction(page, 'world', '#btnMap');
    await expect(page.locator('.map-tabs').getByRole('tab', { name: /World/ })).toHaveAttribute('aria-selected', 'true');
    await tapMapTab(page, /Region/, '#mapContinentPanel');
    await tapMapTab(page, /Local/, '#mapLocalPanel');
    await tapMapTab(page, /World/, '#mapWorldPanel');
});

test('founding a sect and reopening a closed map show usable Sect grounds', async ({ game: { page } }) => {
    await createCharacter(page);
    // Set up the founding prerequisites through the game's QA controls.
    const more = page.getByRole('button', { name: 'More', exact: true });
    await more.tap();
    await page.locator('#playtestToggle').tap();
    await page.locator('#playtestDevToggle').tap();
    await page.locator('[data-playtest-opt="freeActionGates"]').tap();
    await page.locator('#playtestGrantRealm').tap();
    await openPhoneAction(page, 'more', '#playtestGrantRealm');
    await openPhoneAction(page, 'more', '#playtestGrant500');
    await openPhoneAction(page, 'world', '#btnSect');

    await page.locator('#sectFoundNameInput').fill('Cloud Gate Sect');
    const before = await readProgress(page);
    const requirements = await page.evaluate(() => ({ stones: SECT_FOUNDING.stones, months: SECT_FOUNDING.months }));
    await page.locator('#btnFoundSect').tap();
    const grounds = page.locator('#mapSectInfo');
    const courtyard = grounds.locator('button[data-sect-view="courtyard"]');
    await expect(page.locator('#mapTabSect')).toHaveAttribute('aria-selected', 'true');
    await expect(courtyard).toBeVisible();
    expect(await readProgress(page)).toMatchObject({
        sectName: 'Cloud Gate Sect',
        ageMonths: before.ageMonths + requirements.months,
        stones: before.stones - requirements.stones
    });

    await page.locator('#mapClose').tap();
    await page.reload();
    await openPhoneAction(page, 'world', '#btnSect');
    await expect(page.locator('#mapTabSect')).toHaveAttribute('aria-selected', 'true');
    await expect(courtyard).toBeVisible();

    await tapMapTab(page, /World/, '#mapWorldPanel');
    await tapMapTab(page, /Sect/, '#mapSectPanel');
    await courtyard.tap();
    await expect(grounds).toContainText('The heart of Cloud Gate Sect');
});

test('Cultivate is touch-operable at first paint in short landscape with either log height', async ({ game: { page } }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    await createCharacter(page);
    await selectWorkspace(page, 'cultivation');
    const cultivate = page.locator('#btnCultivate');
    await tapInViewport(page, cultivate);
    await expect(page.locator('#cultivationHubOverlay')).toBeVisible();
    await page.getByRole('button', { name: 'Back', exact: true }).tap();
    await expect(page.locator('#cultivationHubOverlay')).toBeHidden();

    await selectWorkspace(page, 'world');
    await selectWorkspace(page, 'cultivation');
    await tapInViewport(page, page.locator('#btnLogExpand'));
    await expect(page.locator('#logPanel')).toHaveClass(/expanded/);
    await page.evaluate(() => window.scrollTo(0, 0));
    await tapInViewport(page, cultivate);
    await expect(page.locator('#cultivationHubOverlay')).toBeVisible();
    await page.locator('#cultivationHubQi').tap();
    await expect(page.locator('#qiChamberOverlay')).toBeVisible();
});

test('phone Back retraces map layers and restores the workspace clock and launcher focus', async ({ game: { page } }) => {
    await createCharacter(page);
    const clockStart = new Date('2026-01-01T00:00:00Z');
    await page.clock.install({ time: clockStart });
    await page.clock.pauseAt(new Date(clockStart.getTime() + 1000));
    const play = page.locator('#worldClockPlayPause');
    await play.tap();
    await expect(play).toContainText('Pause');
    const before = await page.evaluate(() => ({ age: G.ageMonths, save: localStorage.getItem('xianxia_save') }));

    await selectWorkspace(page, 'world');
    const mapButton = page.locator('#btnMap');
    await mapButton.tap();
    await expect(page.getByRole('dialog', { name: /World Map/ })).toBeVisible();
    await expect(page.locator('#mapTitle')).toBeFocused();
    await expect(play).toContainText('Held');
    await expect(page.locator('#phoneCalendarState')).toHaveText('Held by interface');
    await expect(page.locator('body')).toHaveClass(/overlay-scroll-locked/);
    const content = page.locator('#mapPopup .overlay-scroll');
    const scrollY = await page.evaluate(() => window.scrollY);
    const scrollTop = await content.evaluate(element => {
        element.scrollTop = 80;
        return element.scrollTop;
    });
    expect(scrollTop).toBeGreaterThan(0);
    expect(await page.evaluate(() => window.scrollY)).toBe(scrollY);
    await tapMapTab(page, /Region/, '#mapContinentPanel');
    await tapMapTab(page, /Local/, '#mapLocalPanel');
    const place = page.getByRole('button', { name: /Brine-Well Hamlet/ });
    await place.tap();
    await expect(page.locator('#localMapDetail')).toContainText('Brine-Well Hamlet');
    await page.clock.runFor(5200);
    expect(await page.evaluate(() => G.ageMonths)).toBe(before.age);

    const back = page.getByRole('button', { name: 'Back', exact: true });
    await back.tap();
    await expect(page.locator('#localMapDetail')).toContainText('Redwell');
    await back.tap();
    await expect(page.locator('#mapTabContinent')).toBeFocused();
    await expect(page.locator('#mapContinentPanel')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#mapTabWorld')).toBeFocused();
    await expect(page.locator('#mapWorldPanel')).toBeVisible();
    expect(await content.evaluate(element => element.scrollTop)).toBe(scrollTop);
    await back.tap();
    await expect(mapButton).toBeFocused();
    await expect(play).toContainText('Pause');
    await expect(back).toBeHidden();
    await expect(workspaceButton(page, 'world')).toHaveAttribute('aria-current', 'page');
    await expect(page.locator('body')).not.toHaveClass(/overlay-scroll-locked/);
    expect(await page.evaluate(() => ({ age: G.ageMonths, save: localStorage.getItem('xianxia_save') }))).toEqual(before);
});

test('a nested stats guide keeps keyboard focus within the dialog and returns to Character', async ({ game: { page } }) => {
    await createCharacter(page);
    await selectWorkspace(page, 'character');
    const guideButton = page.locator('#btnStatGuide');
    await guideButton.tap();
    const guide = page.getByRole('dialog', { name: /Cultivation Stats/ });
    await expect(guide.getByRole('heading')).toBeFocused();
    const close = guide.getByRole('button', { name: 'Close' });
    await page.keyboard.press('Shift+Tab');
    await expect(close).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(close).toBeFocused();
    await close.tap();
    await expect(guideButton).toBeFocused();
    await expect(page.getByRole('button', { name: 'Back', exact: true })).toBeHidden();
    await expect(workspaceButton(page, 'character')).toHaveAttribute('aria-current', 'page');
});

test('the other cultivation chambers return to their cards', async ({ game: { page } }) => {
    await createCharacter(page);
    const back = page.getByRole('button', { name: 'Back', exact: true });
    await openPhoneAction(page, 'cultivation', '#btnCultivate');
    for (const { card, chamber, flag, close } of [
        { card: '#cultivationHubBody', chamber: '#bodyChamberOverlay', flag: 'inBodyChamber', close: '#bodyChamberReturn' },
        { card: '#cultivationHubSoul', chamber: '#soulChamberOverlay', flag: 'inSoulChamber', close: null }
    ]) {
        const launcher = page.locator(card);
        await launcher.tap();
        await expect(page.locator(chamber)).toBeVisible();
        const exit = close ? page.locator(close) : back;
        await exit.tap();
        await expect(launcher).toBeFocused();
        expect(await page.evaluate(key => G[key], flag)).toBe(false);
    }
    await back.tap();
    await expect(page.locator('#btnCultivate')).toBeFocused();
});

test('combat techniques dismiss by Escape and phone Back while combat stays committed', async ({ game: { page } }) => {
    await createCharacter(page);
    await openPhoneAction(page, 'world', '#btnCombat');
    const combat = page.locator('#combatOverlay');
    await expect(combat).toBeVisible();
    const techButton = combat.locator('#cbSkill');
    const back = page.getByRole('button', { name: 'Back', exact: true });
    const state = () => page.evaluate(() => ({
        age: G.ageMonths, enemyHp: G.enemy.hp, phase: G.combatPhase, save: localStorage.getItem('xianxia_save')
    }));
    await expect(techButton).toBeEnabled();
    const before = await state();
    await techButton.tap();
    const technique = page.getByRole('dialog', { name: /Combat Arts/ });
    await expect(technique.getByRole('heading')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(technique).toBeHidden();
    await expect(techButton).toBeFocused();
    await expect(back).toBeHidden();
    await page.keyboard.press('Escape');
    await expect(combat).toBeVisible();

    await techButton.tap();
    await back.tap();
    await expect(technique).toBeHidden();
    await expect(techButton).toBeFocused();
    await expect(combat).toBeVisible();
    expect(await state()).toEqual(before);
});

for (const viewport of [
    { width: 320, height: 568 },
    { width: 390, height: 844 },
    { width: 844, height: 390 }
]) {
    test(`the five labelled workspaces fit and accept taps at ${viewport.width} × ${viewport.height}`, async ({ game: { page } }) => {
        await page.setViewportSize(viewport);
        await createCharacter(page);
        const nav = page.getByRole('navigation', { name: 'Primary workspaces' });
        const calendar = page.locator('#worldClockBar');
        const date = page.locator('#phoneCalendarDate');
        const log = page.locator('#logPanel');
        await expect(workspaceButton(page, 'world')).toHaveAttribute('aria-current', 'page');
        await expect(page.locator('#sceneZoneName')).toContainText('Redwell');
        await expect(page.locator('#phonePlaytestChrome')).toContainText('Mei Mobile');
        await expect(date).toHaveText(/^Year \d+ · Month \d+ · Week [1-4]$/);
        const before = await page.evaluate(() => ({ age: G.ageMonths, save: localStorage.getItem('xianxia_save') }));
        const shared = await page.evaluateHandle(() => [document.getElementById('worldClockBar'), document.getElementById('logPanel')]);

        for (const [label, content] of [
            ['Cultivation', '#btnCultivate'],
            ['Character', '#btnStatGuide'],
            ['Inventory', '#gearSlotsGrid .gear-slot-card'],
            ['More', '#btnSettingsToggle'],
            ['World', '#btnMap']
        ]) {
            const button = nav.getByRole('button', { name: label, exact: true });
            const box = await button.boundingBox();
            expect(box.width).toBeGreaterThanOrEqual(44);
            expect(box.height).toBeGreaterThanOrEqual(44);
            await selectWorkspace(page, label.toLowerCase());
            await expect(page.locator(content).first()).toBeVisible();
            await expect(nav.locator('[aria-current="page"]')).toHaveCount(1);
            await expect(calendar).toBeInViewport({ ratio: 1 });
            await expect(log).toBeInViewport({ ratio: 1 });
        }
        await nav.getByRole('button', { name: 'Character', exact: true }).focus();
        await page.keyboard.press('Space');
        await expect(workspaceButton(page, 'character')).toHaveAttribute('aria-current', 'page');
        await expect(page.locator('#phoneCalendarState')).toHaveText('Paused');
        const characterScroll = await page.locator('#phone-character').evaluate(element => {
            element.scrollTop = 130;
            return element.scrollTop;
        });
        expect(characterScroll).toBeGreaterThan(0);
        await selectWorkspace(page, 'world');
        await selectWorkspace(page, 'character');
        expect(await page.locator('#phone-character').evaluate(element => element.scrollTop)).toBe(characterScroll);
        expect(await shared.evaluate(([clock, logPanel]) =>
            clock === document.getElementById('worldClockBar') && logPanel === document.getElementById('logPanel')
        )).toBe(true);
        expect(await page.evaluate(() => ({
            width: document.documentElement.scrollWidth,
            height: document.documentElement.scrollHeight
        }))).toEqual(viewport);
        expect(await page.evaluate(() => ({ age: G.ageMonths, save: localStorage.getItem('xianxia_save') }))).toEqual(before);
    });
}

test('calendar speed, playback and a committed session survive switching workspaces', async ({ game: { page } }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await createCharacter(page);
    const clockStart = new Date('2026-01-01T00:00:00Z');
    await page.clock.install({ time: clockStart });
    await page.clock.pauseAt(new Date(clockStart.getTime() + 1000));
    const play = page.locator('#worldClockPlayPause');
    const fast = page.getByRole('button', { name: 'Fast', exact: true });
    const state = page.locator('#phoneCalendarState');
    const date = page.locator('#phoneCalendarDate');
    await expect(state).toHaveText('Paused');
    await tapInViewport(page, fast);
    await expect(fast).toHaveAttribute('aria-pressed', 'true');
    expect(await fast.evaluate(button => button.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);

    await openPhoneAction(page, 'cultivation', '#btnCultivate');
    await page.locator('#cultivationHubFocus').tap();
    await expect(page.locator('#cultivationHubOverlay')).toBeHidden();
    const activity = page.locator('#playerActivityPanel');
    const activityText = page.locator('#phoneCalendarActivityText');
    const stopExploring = page.locator('#phoneCalendarActivityStop');
    const initialDate = await date.textContent();
    await expect(activity).toContainText('Focused cultivation');
    await expect(state).toHaveText('Paused');
    await tapInViewport(page, play);
    await expect(state).toHaveText('Running');
    await selectWorkspace(page, 'character');
    await tapInViewport(page, play);
    await expect(state).toHaveText('Paused');
    await expect(activity).toContainText('Paused');
    const pausedAge = await page.evaluate(() => G.ageMonths);
    await page.clock.runFor(2700);
    expect(await page.evaluate(() => G.ageMonths)).toBe(pausedAge);
    await selectWorkspace(page, 'inventory');
    await expect(fast).toHaveAttribute('aria-pressed', 'true');
    await tapInViewport(page, play);
    await page.clock.runFor(2700);
    expect(await page.evaluate(() => G.ageMonths)).toBe(pausedAge + 0.25);
    await expect(date).not.toHaveText(initialDate);
    await expect(activity).toContainText('left');
    await tapInViewport(page, activity.getByRole('button', { name: 'Cancel', exact: true }));
    await expect(activity).toBeHidden();
    await expect(state).toHaveText('Paused');
    await expect(activityText).toHaveText('No active activity');
    await expect(stopExploring).toBeHidden();
    expect(await page.evaluate(() => ({
        age: G.ageMonths, activity: getPlayerActivity(), requested: isWorldClockPlayRequested()
    }))).toEqual({ age: pausedAge + 0.25, activity: null, requested: false });

    await openPhoneAction(page, 'world', '#btnExplore');
    await selectWorkspace(page, 'more');
    await expect(activityText).toHaveText('Exploring');
    await expect(stopExploring).toHaveAccessibleName('Stop exploring');
    await tapInViewport(page, stopExploring);
    await expect(activityText).toHaveText('No active activity');
    await expect(stopExploring).toBeHidden();
    expect(await page.evaluate(() => getWorldClockStance())).toBe(null);
    await expect(page.locator('#log .entry').first()).toContainText('You stop exploring.');
});

test('log modes preserve history and anchor across navigation and new events', async ({ game: { page } }) => {
    await createCharacter(page);
    const panel = page.locator('#logPanel');
    const log = page.locator('#log');
    const workspace = page.locator('#phone-world');
    const addEntries = (count, prefix) => page.evaluate(({ count, prefix }) => {
        for (let index = 1; index <= count; index++) addLog(`${prefix} ${index}`);
    }, { count, prefix });
    const firstVisibleEvent = () => log.evaluate(element => {
        const top = element.getBoundingClientRect().top;
        const row = [...element.children].find(entry => entry.getBoundingClientRect().bottom > top);
        return { text: row.textContent, offset: row.getBoundingClientRect().top - top };
    });
    const expectReadingPosition = async anchor => {
        const current = await firstVisibleEvent();
        expect(current.text).toBe(anchor.text);
        expect(Math.abs(current.offset - anchor.offset)).toBeLessThanOrEqual(1);
    };

    await expect(panel).toHaveAttribute('data-phone-log-mode', 'compact');
    await addEntries(30, 'Chronicle entry');
    const compact = await log.boundingBox();
    await tapInViewport(page, panel.getByRole('button', { name: 'Expand', exact: true }));
    await expect(panel).toHaveAttribute('data-phone-log-mode', 'expanded');
    expect((await log.boundingBox()).height).toBeGreaterThan(compact.height * 2);
    await log.evaluate(element => { element.scrollTop = 180; });
    const anchor = await firstVisibleEvent();
    await selectWorkspace(page, 'more');
    await expect(panel).toHaveAttribute('data-phone-log-mode', 'expanded');
    await addEntries(4, 'New event');
    await expectReadingPosition(anchor);

    await tapInViewport(page, panel.getByRole('button', { name: 'Minimise' }));
    await expect(log).toBeHidden();
    await expect(panel.getByRole('status')).toHaveText('0 unread');
    await selectWorkspace(page, 'world');
    await addEntries(2, 'While minimised');
    await expect(panel.getByRole('status')).toHaveText('2 unread');
    await expect(panel).toHaveAttribute('data-phone-log-mode', 'minimised');
    await tapInViewport(page, panel.getByRole('button', { name: 'Show log' }));
    await expect(panel).toHaveAttribute('data-phone-log-mode', 'expanded');
    await expectReadingPosition(anchor);
    await expect(log.locator('.entry').first()).toHaveText('While minimised 2');
    await tapInViewport(page, panel.getByRole('button', { name: 'Compact', exact: true }));
    await expect(panel).toHaveAttribute('data-phone-log-mode', 'compact');
    await expect(log).toBeVisible();
    await expect(workspace).toBeInViewport({ ratio: 1 });
});

test('the phone preference restores the existing desktop controls and inventory', async ({ game: { page } }) => {
    await createCharacter(page, { phone: false });
    const checkbox = page.getByRole('checkbox', { name: 'Phone playtest layout' });
    await expect(page.locator('#phoneNavigation')).toBeHidden();
    await page.locator('#btnSettingsToggle').tap();
    await expect(checkbox).not.toBeChecked();
    await checkbox.tap();
    await expect(workspaceButton(page, 'world')).toBeFocused();

    await selectWorkspace(page, 'inventory');
    await expect(page.locator('#phone-inventory #inventoryList')).toBeVisible();
    await expect(page.locator('#inventoryPopup')).toBeHidden();
    await page.locator('#inventoryHeaderForge').tap();
    await expect(page.locator('#forgeChamberOverlay')).toBeVisible();
    await page.getByRole('button', { name: 'Back', exact: true }).tap();
    await expect(page.locator('#forgeChamberOverlay')).toBeHidden();
    await expect(workspaceButton(page, 'inventory')).toHaveAttribute('aria-current', 'page');

    await selectWorkspace(page, 'more');
    await checkbox.tap();
    await expect(page.locator('#phoneNavigation')).toBeHidden();
    await expect(page.locator('.sidebar #btnSettingsToggle')).toBeVisible();
    await expect(checkbox).toBeFocused();
    await page.locator('#btnInventory').tap();
    await expect(page.locator('#inventoryPopup #inventoryList')).toBeVisible();
});
