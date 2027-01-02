const { test, expect } = require('./game-fixture');

async function createCharacter(page, phone = false) {
    await page.goto(phone ? '/?phone=1' : '/');
    await page.locator('#nameInput').fill('Calendar Keeper');
    await page.getByRole('button', { name: 'Begin Cultivation' }).click();
    await page.locator('#tutorialSkipVeteran').click();
}

const readRetreat = page => page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem(RUN_SAVE_KEY));
    return {
        activity: saved.seclusionActivity,
        age: saved.ageMonths,
        band: saved.qcBand.gatherProgress,
        journal: saved.questJournal.filter(entry => entry.kind === 'seclusion')
    };
});

for (const phone of [false, true]) {
    test.describe(phone ? 'phone layout' : 'desktop layout', () => {
        if (phone) test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

        test('a reloaded seclusion stays paused and the player can resume and emerge', async ({ game: { page } }) => {
            test.slow();
            await createCharacter(page, phone);
            const activate = locator => phone ? locator.tap() : locator.click();
            if (phone) await activate(page.locator('[data-phone-workspace="cultivation"]'));

            await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
            await page.clock.pauseAt(new Date('2026-01-01T00:00:01Z'));
            await activate(page.locator('#btnLongSeclusion'));
            await activate(page.locator('[data-seclusion-years="10"]'));
            await page.clock.runFor(520);
            const first = await readRetreat(page);
            expect(first.activity).toMatchObject({ status: 'running', yearsDone: 1, elapsedMonths: 12 });

            const overlay = page.locator('#timePlaybackOverlay');
            const pause = page.locator('#playbackPause');
            for (let reload = 0; reload < 2; reload++) {
                await page.reload();
                await expect(overlay).toBeVisible();
                await expect(pause).toHaveText('Resume');
                await expect(page.locator('#playbackProgress')).toContainText('1 / 10 years');
                await page.clock.runFor(2080);
                expect(await readRetreat(page)).toEqual({
                    ...first, activity: { ...first.activity, status: 'paused' }
                });
            }

            await activate(pause);
            await page.clock.runFor(520);
            await expect(page.locator('#playbackProgress')).toContainText('2 / 10 years');
            await activate(page.locator('#playbackStop'));
            await expect(overlay).toBeHidden();
            await expect(page.locator('#highlightReelSub')).toContainText('You emerged early.');
            const emerged = await readRetreat(page);
            expect(emerged).toMatchObject({
                activity: null, age: first.age + 12,
                journal: [{ endReason: 'stopped', status: 'complete' }]
            });
            expect(emerged.band).toBeGreaterThan(first.band);
            await page.reload();
            await expect(page.locator('#game-screen')).toBeVisible();
            await expect(overlay).toBeHidden();
            expect(await readRetreat(page)).toEqual(emerged);
        });
    });
}

test('live work survives a hard reload and a stale tab cannot resurrect the completed session', async ({ game: { page }, context }) => {
    test.slow();
    await createCharacter(page);
    const from = await page.evaluate(() => {
        stopWorldClockLoop();
        setWorldClockPaused(false);
        startCommittedFocusedCultivation();
        const start = G.ageMonths;
        flushWorldClockWeek();
        return start;
    });
    const readActivity = activePage => activePage.evaluate(() => {
        const saved = JSON.parse(localStorage.getItem(RUN_SAVE_KEY));
        return { date: saved.ageMonths, activity: saved.playerActivity, sessions: saved.passiveCultivation?.focusedSessions || 0 };
    });

    // Read the save before pagehide so an exit-only fallback cannot mask a missed week.
    expect(await readActivity(page)).toMatchObject({
        date: from + 0.25, activity: { kind: 'committed', endsAtMonths: from + 1 }, sessions: 0
    });
    await page.reload();
    await expect(page.locator('#playerActivityMeta')).toContainText('Paused');
    expect((await readActivity(page)).date).toBe(from + 0.25);

    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })));
    const newer = await context.newPage();
    await newer.goto('/');
    await expect(newer.locator('#playerActivityMeta')).toContainText('Paused');
    await newer.evaluate(() => {
        stopWorldClockLoop();
        setWorldClockPaused(false);
        for (let week = 0; week < 3; week++) flushWorldClockWeek();
    });
    const finished = { date: from + 1, activity: null, sessions: 1 };
    expect(await readActivity(newer)).toEqual(finished);

    expect(await page.evaluate(() => {
        window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
        return { oldWork: !!G.playerActivity, saved: saveState(), advanced: flushWorldClockWeek() };
    })).toEqual({ oldWork: true, saved: false, advanced: false });
    await newer.reload();
    await expect(newer.locator('#game-screen')).toBeVisible();
    expect(await readActivity(newer)).toEqual(finished);
});

test('ordinary navigation checkpoints idle weeks since the latest monthly save', async ({ game: { page } }) => {
    await createCharacter(page);
    const before = await page.evaluate(() => {
        stopWorldClockLoop();
        setWorldClockPaused(false);
        flushWorldClockWeek();
        const saved = JSON.parse(localStorage.getItem(RUN_SAVE_KEY));
        return { stored: saved.ageMonths, date: G.ageMonths, weeks: G.passiveCultivation.weeksCirculated };
    });
    expect(before.date).toBe(before.stored + 0.25);
    await page.goto('/?afterExit=1');
    await expect(page.locator('#game-screen')).toBeVisible();
    expect(await page.evaluate(() => [G.ageMonths, G.passiveCultivation.weeksCirculated, G.worldClock.paused]))
        .toEqual([before.date, before.weeks, true]);
});
