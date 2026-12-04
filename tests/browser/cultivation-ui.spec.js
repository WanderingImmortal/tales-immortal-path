const { test, expect } = require('./game-fixture');

async function startPlaytest(page, phone = false) {
    await page.goto(phone ? '/?phone=1' : '/');
    await page.locator('#nameInput').fill('Mei Playtest');
    await page.getByRole('button', { name: 'Begin Cultivation' }).click();
    await page.locator('#tutorialSkipVeteran').click();
}

test('Latest Event keeps the text of current and legacy log entries', async ({ game: { page } }) => {
    await startPlaytest(page);
    const latest = page.locator('#sceneLastEvent');

    await page.evaluate(() => {
        addLog({ html: '<b>Found jade &amp; silk.</b><span class="log-meta">1 week · Redwell</span>', cls: 'log-action' });
    });
    await expect(latest).toHaveText('Found jade & silk. 1 week · Redwell');
    await expect(page.locator('#log .log-action').first().locator('b')).toHaveText('Found jade & silk.');
    await page.evaluate(() => fullRender());
    await expect(latest).toHaveText('Found jade & silk. 1 week · Redwell');
    expect(await latest.locator('*').count()).toBe(0);

    await page.evaluate(() => {
        G.log.unshift('Old entry: <em>crossed the bridge</em><br>at dawn.');
        fullRender();
    });
    await expect(latest).toHaveText('Old entry: crossed the bridge at dawn.');
    await page.evaluate(() => { G.log = []; renderLog(); });
    await expect(latest).toHaveText('Your journey awaits...');
});

async function studiedPath(page) {
    return page.evaluate(() => {
        const method = CULTIVATION_METHOD_POOL.find(candidate =>
            isQiCultivationMethod(candidate) && candidate.id !== getActiveCultivationMethodId()
        );
        markCultivationMethodStudied(method.id);
        return { id: method.id, name: method.name };
    });
}

async function runSaveBytes(page) {
    return page.evaluate(() => localStorage.getItem('xianxia_save'));
}

test('studied path confirmation supports Tab and Escape and adopts the method once', async ({ game: { page } }) => {
    await startPlaytest(page);
    const method = await studiedPath(page);
    await page.locator('#btnInventory').click();
    const inventory = page.locator('#inventoryPopup');
    const launcher = inventory.locator(`[data-walk-method="${method.id}"]`);
    const dialog = page.getByRole('dialog', { name: /Walk the path of/ });
    const cancel = dialog.getByRole('button', { name: 'Cancel' });
    const accept = dialog.getByRole('button', { name: 'Walk this path' });
    const dialogs = [];
    page.on('dialog', async nativeDialog => {
        dialogs.push(nativeDialog.message());
        await nativeDialog.dismiss();
    });

    const before = await runSaveBytes(page);
    await launcher.click();
    await expect(dialog).toContainText(method.name);
    await expect(dialog).toContainText('Foundation seal locks it');
    await expect(dialog).toContainText('only meridian-washing can cross elements');
    await expect(cancel).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(accept).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(cancel).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(launcher).toBeFocused();
    expect(await runSaveBytes(page)).toBe(before);

    await launcher.click();
    await accept.click();
    await expect(dialog).toBeHidden();
    await expect(inventory).toBeVisible();
    await expect(inventory.locator('.method-shelf-path-card')).toContainText(method.name);
    await expect(page.locator('#log .entry').filter({ hasText: 'You set your cultivation path:' })).toHaveCount(1);
    const after = JSON.parse(await runSaveBytes(page));
    expect(after.cultivationMethod.primaryId).toBe(method.id);
    expect(after.ageMonths).toBe(JSON.parse(before).ageMonths);
    expect(dialogs).toEqual([]);
});

test('reset and clear notes only take effect after explicit confirmation', async ({ game: { page } }) => {
    await startPlaytest(page);
    await page.locator('#playtestToggle').click();
    await page.locator('#playtestInput').fill('Check the Dantian Chamber on desktop.');
    await page.locator('#playtestAdd').click();
    const notes = page.locator('#playtestList');
    const clear = page.locator('#playtestClear');
    const clearDialog = page.getByRole('dialog', { name: 'Clear all 1 playtest note?' });

    await clear.click();
    await clearDialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(notes).toContainText('Check the Dantian Chamber on desktop.');
    await expect(clear).toBeFocused();
    await clear.click();
    await clearDialog.getByRole('button', { name: 'Clear notes' }).click();
    await expect(notes).toContainText('No notes yet.');

    const before = await runSaveBytes(page);
    const reset = page.locator('#btnReset');
    const resetDialog = page.getByRole('dialog', { name: 'Reset your cultivation journey?' });
    await reset.click();
    await resetDialog.getByRole('button', { name: 'Cancel' }).click();
    expect(await runSaveBytes(page)).toBe(before);
    await expect(reset).toBeFocused();
    await reset.click();
    await resetDialog.getByRole('button', { name: 'Reset Journey' }).click();
    await expect(page.getByRole('heading', { name: 'Begin Your Journey' })).toBeVisible();
    expect(await runSaveBytes(page)).toBeNull();
});

test('desktop chambers show cultivation actions without an initial scroll', async ({ game: { page } }) => {
    await page.setViewportSize({ width: 1440, height: 768 });
    await startPlaytest(page);
    const cases = [
        { card: 'Qi', primary: '#chamberGatherQi', back: '#chamberReturn' },
        { card: 'Body', primary: '[data-external-action="apply"]', back: '#bodyChamberReturn' },
        { card: 'Soul', primary: '#soulChamberActions .soul-chamber-action-btn', back: '#soulChamberReturn' }
    ];
    for (const { card, primary, back } of cases) {
        await page.locator('#btnCultivate').click();
        await page.locator('#cultivationHub' + card).click();
        await expect(page.locator(primary).first()).toBeInViewport({ ratio: 1 });
        if (card === 'Qi') {
            await expect(page.locator(back)).toBeInViewport({ ratio: 1 });
            const visual = await page.locator('.chamber-stage').boundingBox();
            const action = await page.locator(primary).boundingBox();
            expect(visual.x + visual.width).toBeLessThan(action.x);
        }
        await page.locator(back).click();
        await page.locator('#cultivationHubClose').click();
    }
});

test.describe('phone workspace', () => {
    test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

    test('phone Back cancels method adoption and restores the Inventory action', async ({ game: { page } }) => {
        await startPlaytest(page, true);
        const method = await studiedPath(page);
        const inventory = page.locator('[data-phone-workspace="inventory"]');
        await inventory.tap();
        const launcher = page.locator(`#phone-inventory [data-walk-method="${method.id}"]`);
        const dialog = page.getByRole('dialog', { name: /Walk the path of/ });
        const before = await runSaveBytes(page);

        await launcher.tap();
        await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeInViewport({ ratio: 1 });
        await page.getByRole('button', { name: 'Back', exact: true }).tap();
        await expect(dialog).toBeHidden();
        await expect(inventory).toHaveAttribute('aria-current', 'page');
        await expect(launcher).toBeFocused();
        expect(await runSaveBytes(page)).toBe(before);

        await launcher.tap();
        await dialog.getByRole('button', { name: 'Walk this path' }).tap();
        await expect(dialog).toBeHidden();
        await expect(page.locator('#phone-inventory .method-shelf-path-card')).toContainText(method.name);
    });
});
