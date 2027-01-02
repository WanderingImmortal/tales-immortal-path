const assert = require('node:assert/strict');
const test = require('node:test');
const { simulateWorld } = require('./lib/headless-world');

function boot(raw) {
    let evaluate;
    const sim = simulateWorld({ seed: 42, months: 0 }, run => { evaluate = run; });
    assert.equal(sim.status, 'completed');
    assert.deepEqual(sim.diagnostics.errors, []);
    const run = source => JSON.parse(evaluate(`JSON.stringify((() => { ${source} })())`));
    if (raw === undefined) evaluate('G.worldSchedule = [];');
    else assert.equal(run(`localStorage.setItem(RUN_SAVE_KEY, ${JSON.stringify(raw)}); return loadState();`), true);
    return { run, raw: () => evaluate('localStorage.getItem(RUN_SAVE_KEY)') };
}

const rewards = `[G.ageMonths, G.qi, G.qiDensity, G.qiPurity, G.qcBand.gatherProgress,
    G.vitality, G.spirit, G.will, G.stones]`;
const receipts = "G.questJournal.filter(entry => entry.kind === 'seclusion')";

test('a running retreat restores paused across fresh runtimes, then completes and records its receipt once', () => {
    let world = boot();
    const start = world.run(`
        if (!startSeclusionProject(3)) throw Error('Retreat did not start');
        G.seclusionActivity.events = [{ year: 2, text: 'A marked year.', emoji: '✨' }];
        return G.ageMonths;
    `);
    for (let year = 1; year <= 3; year++) {
        const progress = world.run(`
            runPlaybackYearTick();
            return { rewards: ${rewards}, activity: G.seclusionActivity };
        `);
        world = boot(world.raw());
        const restored = world.run(`
            runPlaybackYearTick();
            return { rewards: ${rewards}, activity: G.seclusionActivity };
        `);
        assert.deepEqual(restored.rewards, progress.rewards);
        assert.equal(restored.rewards[0], start + year * 12);
        if (year === 3) {
            assert.equal(restored.activity, null);
            break;
        }
        assert.deepEqual(restored.activity, {
            ...progress.activity, status: 'paused', target: 'dantian', durationMonths: 36,
            elapsedMonths: year * 12, settledMonths: year * 12, yearsDone: year
        });
        assert.equal(world.run("return advanceTimeQuiet(1, 'Unrelated work');"), false);
        world.run('setTimePlaybackPaused(false); return true;');
    }
    assert.deepEqual(world.run(`return ${receipts}.map(entry => [entry.endReason, entry.months, entry.objective]);`),
        [['complete', start + 36, 'Age 16–19. Year 2: A marked year.']]);
    assert.equal(boot(world.raw()).run(`return ${receipts}.length;`), 1);
});

for (const reload of [false, true]) {
    test(`an interruption settles weighted partial-year circulation once ${reload ? 'after reload' : 'before reload'}`, () => {
        let world = boot();
        const setup = world.run(`
            const start = G.ageMonths;
            G.dwelling = { mode: 'rent', rentPaidThroughMonth: start + 2 };
            G.stones = 0;
            const rented = getFocusedGatherUnits();
            startSeclusionProject(10);
            scheduleWorldEvent('phase3_attention', start + 6, {}, { id: 'phase3_attention' });
            advanceSeclusionActivity(G.seclusionActivity, 2);
            const saved = JSON.parse(localStorage.getItem(RUN_SAVE_KEY));
            return { start, rented, homeless: getFocusedGatherUnits(), activity: saved.seclusionActivity,
                band: G.qcBand.gatherProgress };
        `);
        assert.equal(setup.activity.elapsedMonths, 2);
        assert.equal(setup.activity.settledMonths, 0);
        assert.equal(setup.activity.cultivationSupport.months, 2);
        if (reload) {
            world = boot(world.raw());
            assert.deepEqual(world.run('return G.seclusionActivity.cultivationSupport;'), setup.activity.cultivationSupport);
        }
        const result = world.run(`
            registerWorldEventHandler('phase3_attention', () => {
                G.sect.pendingEvent = { eventId: 'beast_tide' };
                saveState();
            });
            const stats = [G.stones, G.vitality, G.spirit, G.will];
            setTimePlaybackPaused(false);
            runPlaybackYearTick();
            return { age: G.ageMonths, band: G.qcBand.gatherProgress, activity: G.seclusionActivity,
                discrete: [G.stones, G.vitality, G.spirit, G.will].join() === stats.join(),
                reason: ${receipts}[0].interruption, pending: G.sect.pendingEvent.eventId };
        `);
        assert.equal(result.age, setup.start + 6);
        assert.ok(Math.abs(result.band - (setup.band + 2 * setup.rented + 4 * setup.homeless)) < 1e-8);
        assert.equal(result.activity, null);
        assert.equal(result.discrete, true);
        assert.equal(result.reason, 'sect_decision');
        assert.equal(result.pending, 'beast_tide');
        assert.deepEqual(boot(world.raw()).run(`return [G.seclusionActivity, G.qcBand.gatherProgress, ${receipts}.length];`),
            [null, result.band, 1]);
    });
}

test('a live job checkpoints age, rent, events, and job settlement together', () => {
    let world = boot();
    const before = world.run(`
        currentZone = G.currentZone = 'dustbone';
        G.currentLocation = 'redwell';
        const start = G.ageMonths;
        G.dwelling = { mode: 'rent', rentPaidThroughMonth: start + 0.25 };
        G.stones = REDWELL_RENT.cost;
        setWorldClockPaused(false);
        actionThresholdWork('short_escort');
        const project = getWorldClockProject();
        registerWorldEventHandler('phase3_delivery', () => {
            saveState();
            G.stones += 3;
        });
        scheduleWorldEvent('phase3_delivery', start + 0.25, {}, { id: 'phase3_delivery' });
        flushWorldClockWeek();
        return { start, project, rent: G.dwelling.rentPaidThroughMonth };
    `);
    assert.equal(before.project.id, 'threshold_job');
    const first = JSON.parse(world.raw());
    assert.equal(first.ageMonths, before.start + 0.25);
    assert.equal(first.stones, 3);
    assert.equal(first.dwelling.rentPaidThroughMonth, before.start + 1.25);
    assert.equal(first.worldSchedule.some(event => event.id === 'phase3_delivery'), false);

    world = boot(world.raw());
    assert.deepEqual(world.run('return getWorldClockProject();'), first.worldClock.project);
    const settled = world.run(`
        setWorldClockPaused(false);
        const due = getWorldClockProject().endsAtMonths;
        while (G.ageMonths < due) if (!flushWorldClockWeek()) throw Error('Live job stopped');
        return { age: G.ageMonths, stones: G.stones, jobs: G.thresholdJobs.dryUntil };
    `);
    assert.equal(settled.age, before.project.endsAtMonths);
    assert.ok(settled.stones > first.stones);
    assert.deepEqual(boot(world.raw()).run(`
        return { age: G.ageMonths, stones: G.stones, jobs: G.thresholdJobs.dryUntil, project: getWorldClockProject() };
    `), { ...settled, project: null });
});

test('a failed live checkpoint leaves the prior date and rewards together, then retries the settled snapshot', () => {
    const world = boot();
    world.run(`
        setWorldClockPaused(false);
        startCultivationRoutine();
        for (let i = 0; i < 3; i++) flushWorldClockWeek();
        return true;
    `);
    const checkpoint = world.raw();
    const actual = world.run(`
        const attempts = [];
        const write = localStorage.setItem;
        localStorage.setItem = function(key, value) {
            const saved = JSON.parse(value);
            attempts.push([saved.ageMonths, saved.playerActivity.sessionsCompleted, saved.passiveCultivation.focusedSessions]);
            throw Object.assign(new Error('Full storage in checkpoint fixture'), { name: 'QuotaExceededError' });
        };
        flushWorldClockWeek();
        localStorage.setItem = write;
        return { attempts, failed: getSaveLoadDiagnostics().saveFailure.name };
    `);
    const previous = JSON.parse(checkpoint);
    assert.equal(previous.playerActivity.sessionsCompleted, 0);
    assert.deepEqual(actual, { attempts: [[previous.ageMonths + 0.25, 1, 1]], failed: 'QuotaExceededError' });
    assert.equal(world.raw(), checkpoint);
    assert.equal(boot(checkpoint).run('return G.playerActivity.sessionsCompleted;'), 0);
    world.run('checkpointCalendarOnExit(); return true;');
    assert.deepEqual(boot(world.raw()).run('return [G.ageMonths, G.playerActivity.sessionsCompleted, G.passiveCultivation.focusedSessions];'),
        [previous.ageMonths + 0.25, 1, 1]);
});

for (const kind of ['seclusion', 'routine']) {
    test(`lifespan death ends active ${kind} before rewards and owns the saved reincarnation intent`, () => {
        const world = boot();
        const ended = world.run(`
            const start = G.ageMonths;
            const runId = G.runId;
            if ('${kind}' === 'seclusion') startSeclusionProject(10);
            else {
                startCultivationRoutine();
                setWorldClockPaused(false);
            }
            G.lifespanMonths = start + 0.125;
            if ('${kind}' === 'seclusion') runPlaybackYearTick();
            else flushWorldClockWeek();
            const saved = JSON.parse(localStorage.getItem(RUN_SAVE_KEY));
            return { alive: !saved.gameOver, elapsed: saved.ageMonths - start, runId: saved.runId === runId,
                intent: saved.reincarnationIntent.endType, retreat: saved.seclusionActivity, work: saved.playerActivity,
                project: saved.worldClock.project, band: G.qcBand.gatherProgress, focused: G.passiveCultivation?.focusedSessions || 0 };
        `);
        assert.deepEqual(ended, {
            alive: false, elapsed: 0.125, runId: true, intent: 'bitter', retreat: null, work: null, project: null,
            band: 0, focused: 0
        });
        const reload = boot(world.raw());
        assert.deepEqual(reload.run(`
            const result = processRunEnd();
            return [result.endType, localStorage.getItem(RUN_SAVE_KEY), isTimePlaybackActive(), getPlayerActivity()];
        `), ['bitter', null, false, null]);
    });
}

test('legacy saves load without a retreat and previous-life records cannot be restored', () => {
    const world = boot();
    const legacy = JSON.parse(world.raw());
    delete legacy.seclusionActivity;
    assert.equal(boot(JSON.stringify(legacy)).run('return isTimePlaybackActive();'), false);

    world.run('startSeclusionProject(10); return true;');
    const save = JSON.parse(world.raw());
    for (const change of [
        state => { state.runId = 'different-run'; },
        state => { state.sect.leaderGeneration++; },
        state => { state.gameOver = true; },
        state => { state.sectSuccessionActive = true; }
    ]) {
        const unrelated = structuredClone(save);
        change(unrelated);
        assert.equal(boot(JSON.stringify(unrelated)).run('return isTimePlaybackActive();'), false);
    }
});
