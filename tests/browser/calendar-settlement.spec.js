const { test, expect } = require('./game-fixture');

for (const phone of [false, true]) {
    test.describe(phone ? 'phone layout' : 'regular layout', () => {
        if (phone) test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

        test('an interrupted Beast Tide response remains available and settles once', async ({ game: { page } }) => {
            await page.goto(phone ? '/?phone=1' : '/');
            const activate = locator => phone ? locator.tap() : locator.click();
            await page.locator('#nameInput').fill('Beast Tide Defender');
            await activate(page.getByRole('button', { name: 'Begin Cultivation' }));
            await activate(page.locator('#tutorialSkipVeteran'));

            const start = await page.evaluate(() => {
                ensureSectState();
                G.stones = 20;
                Object.assign(G.sect, {
                    name: 'Defenders Hall', stage: 'established', renown: 20, chronicle: [],
                    lastEventMonths: G.ageMonths, pendingEvent: { eventId: 'beast_tide', atMonths: G.ageMonths }
                });
                registerWorldEventHandler('sect_test_ambush', () => startCombat());
                scheduleWorldEvent('sect_test_ambush', G.ageMonths + 0.25);
                fullRender();
                return G.ageMonths;
            });

            const popup = page.locator('#sectEventPopup');
            const fight = popup.getByRole('button', { name: 'Stand and fight' });
            const snapshot = () => page.evaluate(() => {
                const saved = JSON.parse(localStorage.getItem(RUN_SAVE_KEY));
                return {
                    age: saved.ageMonths, pending: saved.sect.pendingEvent?.eventId ?? null,
                    stones: saved.stones, renown: saved.sect.renown,
                    choices: saved.sect.chronicle.filter(entry => entry.text.startsWith('Beast Tide')).map(entry => entry.text)
                };
            });

            await expect(popup).toBeVisible();
            await activate(fight);
            await expect(page.locator('#combatOverlay')).toBeVisible();
            await expect(popup).toBeHidden();
            expect(await snapshot()).toEqual({
                age: start + 0.25, pending: 'beast_tide', stones: 20, renown: 20, choices: []
            });

            // Desktop resolves the competing attention in the current session. Phone reloads its checkpoint.
            if (phone) await page.reload();
            else await page.evaluate(() => endCombat());
            await expect(popup).toBeVisible();
            await activate(fight);
            await expect(popup).toBeHidden();
            const resolved = {
                age: start + 2.25, pending: null, stones: 10, renown: 25, choices: ['Beast Tide: Stand and fight']
            };
            expect(await snapshot()).toEqual(resolved);

            await page.reload();
            await expect(page.locator('#game-screen')).toBeVisible();
            await expect(popup).toBeHidden();
            expect(await snapshot()).toEqual(resolved);
        });
    });
}
