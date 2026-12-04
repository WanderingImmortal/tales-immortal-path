const { test, expect } = require('./game-fixture');

for (const phone of [false, true]) {
    test.describe(phone ? 'phone layout' : 'regular layout', () => {
        if (phone) {
            test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
        }

        test('begins cultivation after Bitter Reincarnation without reloading', async ({ game: { page } }) => {
            await page.goto(phone ? '/?phone=1' : '/');
            const activate = locator => phone ? locator.tap() : locator.click();
            const creation = page.locator('#creation-screen');
            const game = page.locator('#game-screen');
            const points = page.locator('#cpTotalDisplay');
            const startingPoints = Number(await points.textContent());
            const beginCultivation = creation.getByRole('button', { name: 'Begin Cultivation' });
            const readSave = () => page.evaluate(() => JSON.parse(localStorage.getItem('xianxia_save')));
            let navigations = 0;
            page.on('framenavigated', frame => {
                if (frame === page.mainFrame()) navigations++;
            });

            await creation.getByLabel('Your Name').fill('Mei First Life');
            await activate(beginCultivation);
            await activate(page.locator('#tutorialSkipVeteran'));
            await expect(page.locator('#phonePlaytestChrome')).toBeVisible({ visible: phone });
            const firstLife = await readSave();
            expect(firstLife.runId).toBeTruthy();

            // Seed an expired lifespan and let the production death handler start the transition.
            await page.evaluate(() => {
                G.ageMonths = G.lifespanMonths;
                handlePlayerLifespanExhaustion();
            });
            const summary = page.locator('#reincarnationModal');
            await expect(summary.getByRole('heading', { name: /Bitter Reincarnation/ })).toBeVisible();
            await expect(summary).toContainText('+1 Creation Points');
            await expect(summary).toContainText('Mei First Life');
            await activate(summary.getByRole('button', { name: 'Begin Anew' }));
            await expect(summary).toBeHidden();
            await expect(creation).toBeVisible();
            await expect(points).toHaveText(String(startingPoints + 1));
            expect(await readSave()).toBeNull();

            await creation.getByLabel('Your Name').fill('Mei Next Life');
            await activate(beginCultivation);
            await expect(creation).toBeHidden();
            await expect(game).toBeVisible();
            await expect(page.locator(phone ? '#phoneHeroRealm' : '#realmDisplay')).toHaveText(/Qi Condensation/);
            const nextLife = await readSave();
            expect(nextLife).toMatchObject({
                name: 'Mei Next Life',
                ageMonths: firstLife.ageMonths,
                qi: firstLife.qi,
                stones: firstLife.stones,
                meridians: Array(13).fill(false),
                cultivation: { focusTrack: 'dantian', dantian: { realmIdx: 0 } }
            });
            expect(nextLife.runId).toBeTruthy();
            expect(nextLife.runId).not.toBe(firstLife.runId);
            expect(nextLife.reincarnationIntent).toBeUndefined();
            expect(nextLife.carryPerkReceipt).toBeUndefined();
            expect(await page.evaluate(() => JSON.parse(localStorage.getItem('xianxia_legacy')))).toMatchObject({
                bonusCP: 1,
                totalRuns: 1,
                successfulReincarnations: 0,
                pendingCarryPerk: null,
                completedRunIds: [firstLife.runId]
            });

            await activate(page.locator('#tutorialSkipVeteran'));
            if (phone) await activate(page.locator('[data-phone-workspace="cultivation"]'));
            await activate(page.locator('#btnCultivate'));
            await activate(page.getByRole('button', { name: /Dantian Chamber/ }));
            await activate(page.locator('#chamberGatherQi'));
            expect(await readSave()).toMatchObject({
                runId: nextLife.runId,
                ageMonths: nextLife.ageMonths + 0.25,
                chamberGatherCount: 1
            });
            expect(navigations).toBe(0);
        });
    });
}
