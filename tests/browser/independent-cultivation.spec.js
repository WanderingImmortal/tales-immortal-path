const { test, expect } = require('./game-fixture');

async function startCultivator(page, phone = false) {
    await page.goto(phone ? '/?phone=1' : '/');
    await page.locator('#nameInput').fill('Independent Cultivator');
    await page.getByRole('button', { name: 'Begin Cultivation' }).click();
    await page.locator('#tutorialSkipVeteran').click();
}

async function confirmBreakthrough(page, touch = false) {
    await page.evaluate(() => {
        window.originalRandom = Math.random;
        Math.random = () => 0;
    });
    try {
        const balanced = page.locator('#btBalanced');
        if (touch) await balanced.tap();
        else await balanced.click();
    } finally {
        await page.evaluate(() => { Math.random = window.originalRandom; });
    }
}

test('Qi readiness follows the store band with a legacy Body focus', async ({ game: { page } }) => {
    await startCultivator(page);
    await page.evaluate(() => {
        setFocusTrack('vessel');
        G.qcBand.stage = 'mid';
        G.qcBand.gatherProgress = QC_BAND_THRESHOLDS.late - 0.001;
        fullRender();
    });

    await expect(page.locator('#btnBreakthrough')).toBeDisabled();
    await page.locator('#btnCultivate').click();
    await page.locator('#cultivationHubQi').click();
    await expect(page.locator('#chamberExpandDantian')).toBeHidden();
    await expect(page.locator('#qiChamberRealmSteps').getByRole('button', { name: /Break Through/ })).toBeDisabled();

    await page.locator('#chamberGatherQi').click();
    await expect(page.locator('#chamberBandMeterLabel')).toContainText(/Late Qi Condensation .*% toward Peak/);
    await page.locator('#qiChamberRealmSteps').getByRole('button', { name: /Break Through/ }).click();
    await expect(page.locator('#foundationInfo')).toContainText('Late Qi Condensation → Foundation Establishment');
    await expect(page.locator('#btBalanced')).toContainText('Steady Settle');
    expect(await page.evaluate(() => [getFocusTrack(), getReadyBreakthroughTracks()])).toEqual(['vessel', ['dantian']]);
});

test('Body separates the Shell Tempered title, exterior progress, seal and readiness', async ({ game: { page } }) => {
    await startCultivator(page);
    const summary = page.locator('#realmDisplay .cultivation-summary-row').filter({ hasText: 'Body ·' });
    await expect(summary).toContainText('Shell Tempered · Exterior Progress 0%');
    await expect(summary).not.toContainText('Peak');
    await page.evaluate(() => {
        ensureBodyChamberState();
        G.bodyChamber.layerProgress.skin = 100;
        G.bodyChamber.layerProgress.flesh = 70;
        G.realmPeakGrindBoost = 20;
        G.stones = 500;
        fullRender();
    });

    await page.locator('#btnCultivate').click();
    await page.locator('#cultivationHubBody').click();
    const steps = page.locator('#bodyChamberActions .chamber-track-realm-steps');
    const seal = steps.getByRole('button', { name: /^🏛️ Seal the Shell/ });
    const brace = steps.getByRole('button', { name: /Brace the Frame/ });
    await expect(steps).toContainText('Exterior Progress 85%');
    await expect(seal).toBeDisabled();
    await expect(brace).toBeDisabled();
    await page.evaluate(() => {
        G.bodyChamber.layerProgress.flesh = 80;
        renderBodyChamberUI();
    });
    await seal.click();
    await expect(page.locator('#consolidateTitle')).toContainText('External Tempering');
    await page.locator('#consolidateConfirm').click();

    await expect(steps).toContainText('Exterior Progress 90% · Sealed (Settled) · Breakthrough ready');
    await expect(brace).toBeEnabled();
    await expect(summary).toContainText('Exterior Progress 90%');
    await expect(page.locator('#breakthroughNotice')).toHaveText('Body · Ready for Inner Tempering');
    expect(await page.evaluate(() => ({
        focus: getFocusTrack(),
        qiSealed: isTrackRealmConsolidated('dantian', 0),
        qiGrind: G.realmPeakGrindBoost,
        qiBandProgress: G.qcBand.gatherProgress,
        methodLocked: G.cultivationMethod.primaryLocked
    }))).toEqual({ focus: 'dantian', qiSealed: false, qiGrind: 20, qiBandProgress: 0, methodLocked: false });

    await page.locator('#bodyChamberReturn').click();
    await page.locator('#cultivationHubClose').click();
    await page.reload();
    await expect(summary).toContainText('Exterior Progress 90%');
    await page.getByRole('button', { name: '🌀 Break (Body)' }).click();
    await expect(page.locator('#foundationInfo')).toContainText('Body · External Tempering → Inner Tempering');
    await confirmBreakthrough(page);
    await expect(page.locator('#tribulationOverlay')).toBeVisible();
    expect(await page.evaluate(() => ({
        tracks: CULTIVATION_TRACKS.map(getTrackRealmIdx),
        focus: getFocusTrack(),
        tribulationTrack: G.tribulationState?.track
    }))).toEqual({ tracks: [0, 1, 0], focus: 'dantian', tribulationTrack: 'vessel' });
});

test('Soul readiness uses the Spirit Foundation threshold without a Qi or Body seal', async ({ game: { page } }) => {
    await startCultivator(page);
    await page.evaluate(() => {
        ensureSoulChamberState();
        G.soulChamber.preludeProgress = 39;
        fullRender();
    });
    await page.locator('#btnCultivate').click();
    await page.locator('#cultivationHubSoul').click();
    const steps = page.locator('#soulChamberActions .chamber-track-realm-steps');
    const advance = steps.getByRole('button', { name: /🌀 Break Through/ });
    await expect(advance).toBeDisabled();
    await expect(advance).toContainText('39% / 40%');

    await page.evaluate(() => {
        G.soulChamber.preludeProgress = 40;
        renderSoulChamberUI();
        fullRender();
    });
    await expect(steps).toContainText('Spirit Foundation 40% · Breakthrough ready');
    await advance.click();
    await expect(page.locator('#foundationInfo')).toContainText('Soul · Sea Opening → Sea Stilling');
    expect(await page.evaluate(() => [getReadyBreakthroughTracks(), getFocusTrack()])).toEqual([['spirit'], 'dantian']);
});

test.describe('phone cultivation', () => {
    test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

    test('offers every ready path and a Soul breakthrough leaves Qi and Body ready', async ({ game: { page } }) => {
        await startCultivator(page, true);
        await page.evaluate(() => {
            ensureBodyChamberState();
            ensureSoulChamberState();
            G.qcBand.stage = 'late';
            G.qcBand.gatherProgress = QC_BAND_THRESHOLDS.late;
            Object.assign(G.bodyChamber.layerProgress, { skin: 100, flesh: 100 });
            G.cultivation.vessel.consolidation[0] = { done: true, tier: 'peak' };
            G.soulChamber.preludeProgress = 40;
            G.breakAttempts = 2; // Older save format against its saved Qi focus.
            fullRender();
        });
        await page.locator('[data-phone-workspace="cultivation"]').tap();
        await expect(page.locator('#breakthroughNotice')).toHaveText(
            'Qi · Ready for Foundation Establishment / Body · Ready for Inner Tempering / Soul · Ready for Sea Stilling'
        );
        await page.locator('#btnBreakthrough').tap();
        for (const [path, realm] of [['Qi', 'Foundation Establishment'], ['Body', 'Inner Tempering'], ['Soul', 'Sea Stilling']]) {
            await expect(page.locator('#cultivationHub' + path)).toContainText('Ready for ' + realm);
        }
        await page.locator('#cultivationHubSoul').tap();
        const advance = page.locator('#soulChamberActions .chamber-track-realm-steps').getByRole('button', { name: /🌀 Break Through/ });
        await expect(advance).toBeEnabled();
        await advance.tap();
        await expect(page.locator('#foundationInfo')).toContainText('Attempts: 0');
        await confirmBreakthrough(page, true);
        await expect(page.locator('#soulChamberActions .soul-track-realm')).toContainText('Sea Stilling');
        expect(await page.evaluate(() => ({
            realms: CULTIVATION_TRACKS.map(getTrackRealmIdx),
            ready: getReadyBreakthroughTracks(),
            attempts: CULTIVATION_TRACKS.map(getTrackBreakAttempts),
            focus: getFocusTrack(),
            qiBandProgress: G.qcBand.gatherProgress,
            maxQiBonus: G.maxQiBonus,
            tribulation: G.tribulationState
        }))).toEqual({
            realms: [0, 0, 1],
            ready: ['dantian', 'vessel'],
            attempts: [2, 0, 0],
            focus: 'dantian',
            qiBandProgress: 220,
            maxQiBonus: 0,
            tribulation: null
        });
        await page.locator('#soulChamberReturn').tap();
        await expect(page.locator('#cultivationHubSoul')).toContainText('Sea Stilling');
        await expect(page.locator('#cultivationHubBody')).toContainText('Ready for Inner Tempering');
    });
});

test('a non-focused Body tribulation resumes with Body rewards after reload', async ({ game: { page } }) => {
    await startCultivator(page);
    await page.evaluate(() => {
        ensureBodyChamberState();
        Object.assign(G.bodyChamber.layerProgress, { skin: 90, flesh: 90 });
        G.cultivation.vessel.consolidation[0] = { done: true, tier: 'settled' };
        G.qcBand.stage = 'peak';
        G.qcBand.gatherProgress = QC_BAND_THRESHOLDS.peak;
        G.cultivationBase.stability = getCultivationPillarCaps(0).stability;
        fullRender();
    });
    await page.locator('#btnCultivate').click();
    await page.locator('#cultivationHubBody').click();
    await page.getByRole('button', { name: /Brace the Frame/ }).click();
    await confirmBreakthrough(page);

    const tribulation = page.locator('#tribulationOverlay');
    await expect(tribulation).toBeVisible();
    await tribulation.locator('.tribulation-choice').first().click();
    expect(await page.evaluate(() => G.tribulationState.phase)).toBe('trial');
    await page.reload();
    await expect(tribulation).toBeVisible();
    expect(await page.evaluate(() => ({
        phase: G.tribulationState.phase,
        focus: getFocusTrack(),
        track: G.tribulationState.track,
        realm: getTribulationRealmIdx(),
        bonus: getQcFirstWatershedResistBonus()
    }))).toEqual({ phase: 'trial', focus: 'dantian', track: 'vessel', realm: 1, bonus: 16 });

    await tribulation.locator('.tribulation-choice').first().click();
    expect(await page.evaluate(() => G.tribulationState.trialPassed)).toBe(true);
    await tribulation.locator('.tribulation-choice').first().click();
    await expect(tribulation).toBeHidden();
    expect(await page.evaluate(() => ({
        count: G.tribulationCount,
        stability: G.cultivationBase.stability,
        qiRealm: getTrackRealmIdx('dantian'),
        bodyRealm: getTrackRealmIdx('vessel'),
        maxQiBonus: G.maxQiBonus
    }))).toEqual({ count: 1, stability: 18, qiRealm: 0, bodyRealm: 1, maxQiBonus: 0 });
});

test('breakthrough odds use the advancing realm while keeping the shared stats', async ({ game: { page } }) => {
    await startCultivator(page);
    const odds = await page.evaluate(() => {
        setFocusTrack('vessel');
        setTrackRealmIdx('vessel', 1);
        setTrackRealmIdx('dantian', 5);
        G.breakAttempts = 10;
        const focused = getBreakChance('vessel');
        setTrackBreakAttempts('vessel', 10);
        setFocusTrack('dantian');
        return { focused, fromQi: getBreakChance('vessel') };
    });
    expect(odds.focused).toBeGreaterThan(10);
    expect(odds.focused).toBeLessThan(95);
    expect(odds.fromQi).toBe(odds.focused);
});

test('Qi peak retains the world reincarnation shortcut and chamber seal', async ({ game: { page } }) => {
    await startCultivator(page);
    await page.evaluate(() => {
        setTrackRealmIdx('dantian', getMaxCultivationRealmIdx('qi'));
        G.qiDensity = 10;
        G.meridians.fill(true);
        G.qi = getMaxQi();
        G.stones = 500;
        fullRender();
    });

    await page.locator('#btnBreakthrough').click();
    await expect(page.locator('#trueReincarnationModal')).toBeVisible();
    await page.getByRole('button', { name: 'Remain Ascendant' }).click();

    await page.locator('#btnCultivate').click();
    await page.locator('#cultivationHubQi').click();
    const steps = page.locator('#qiChamberRealmSteps');
    await steps.getByRole('button', { name: /^🏛️ Seal/ }).click();
    await expect(page.locator('#consolidateTitle')).toContainText('Immortal Ascension');
    await page.locator('#consolidateConfirm').click();
    await expect(steps).toContainText('Sealed (Peak)');
    await steps.getByRole('button', { name: /True Reincarnation/ }).click();
    await expect(page.locator('#trueReincarnationModal')).toBeVisible();
});

test('a non-focused Qi breakthrough keeps its perk and trial through reload', async ({ game: { page } }) => {
    await startCultivator(page);
    await page.evaluate(() => {
        setFocusTrack('vessel');
        G.qcBand.stage = 'late';
        G.qcBand.gatherProgress = QC_BAND_THRESHOLDS.late;
        G.lightningResist = 40;
        fullRender();
    });
    await page.locator('#btnCultivate').click();
    await page.locator('#cultivationHubQi').click();
    await page.locator('#qiChamberRealmSteps').getByRole('button', { name: /Break Through/ }).click();
    await confirmBreakthrough(page);
    await expect(page.locator('#transcendencePerkIntro')).toContainText('Foundation Establishment');
    await page.reload();
    await expect(page.locator('#transcendencePerkPopup')).toBeVisible();
    await page.locator('.transcendence-perk-choice').first().click();

    const tribulation = page.locator('#tribulationOverlay');
    await expect(tribulation).toBeVisible();
    await page.reload();
    expect(await page.evaluate(() => ({
        state: [G.tribulationState.track, G.tribulationState.transitionId],
        focus: getFocusTrack()
    }))).toEqual({ state: ['dantian', 'qc_to_fe'], focus: 'vessel' });
    for (const phase of ['omen', 'trial', 'aftermath']) {
        expect(await page.evaluate(() => G.tribulationState.phase)).toBe(phase);
        await tribulation.locator('.tribulation-choice').first().click();
    }
    await expect(tribulation).toBeHidden();
    expect(await page.evaluate(() => [getTrackRealmIdx('dantian'), getTrackRealmIdx('vessel'), G.tribulationCount]))
        .toEqual([1, 0, 1]);
});
