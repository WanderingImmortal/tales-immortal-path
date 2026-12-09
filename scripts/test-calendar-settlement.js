const assert = require('node:assert/strict');
const test = require('node:test');
const { simulateWorld } = require('./lib/headless-world');

function exercise(source) {
    let evaluate;
    const sim = simulateWorld({ seed: 42, months: 0 }, run => { evaluate = run; });
    assert.equal(sim.status, 'completed');
    const result = JSON.parse(evaluate('JSON.stringify((() => {' + source + '})())'));
    assert.deepEqual(sim.diagnostics.errors, []);
    return result;
}

const damagedGear = `
    grantStarterGear();
    const item = Object.values(G.gearInstances)[0];
    item.durability = item.maxDurability - 1;
    const cost = getRepairCost(item);
    const start = G.ageMonths;
    G.stones = cost.stones;
    G.materials = { iron_ore: cost.iron };
`;

for (const [label, stones, iron] of [['exact costs', 2, 1], ['short on stones', 1, 1], ['short on ore', 2, 0]]) {
    test(`repair with ${label}`, () => {
        const canPay = stones >= 2 && iron >= 1;
        assert.deepEqual(exercise(`
            ${damagedGear}
            G.stones = ${stones};
            G.materials.iron_ore = ${iron};
            const result = repairGear(item.uid);
            return [result.success, G.ageMonths - start, G.stones, getMaterialCount('iron_ore'),
                item.maxDurability - item.durability];
        `), [canPay, canPay ? 1 : 0, canPay ? 0 : stones, canPay ? 0 : iron, canPay ? 0 : 1]);
    });
}

test('repair inputs are protected from rent and both outcomes survive reload', () => {
    assert.deepEqual(exercise(`
        ${damagedGear}
        G.stones = REDWELL_RENT.cost;
        G.dwelling = { mode: 'rent', rentPaidThroughMonth: start + cost.months };
        const result = repairGear(item.uid);
        saveState();
        const loaded = loadState();
        const restored = getGearInstance(item.uid);
        return [result.success, loaded, G.ageMonths - start, G.stones, G.dwelling.mode,
            getMaterialCount('iron_ore'), restored.maxDurability - restored.durability];
    `), [true, true, 1, 6, 'homeless', 0, 0]);
});

test('current-date attention can reject work before charging, including from the forge chamber', () => {
    assert.deepEqual(exercise(`
        ${damagedGear}
        G.inForgeChamber = true;
        registerWorldEventHandler('attention', () => { G.inCombat = true; });
        scheduleWorldEvent('attention', start);
        const result = repairGear(item.uid, { fromForgeChamber: true });
        return [result.success, result.message, G.ageMonths - start, G.stones, getMaterialCount('iron_ore'),
            item.maxDurability - item.durability, G.inCombat];
    `), [false, 'Combat interrupts your activity.', 0, 2, 1, 1, true]);
});

test('affordability is checked again after current-date obligations', () => {
    assert.deepEqual(exercise(`
        ${damagedGear}
        registerWorldEventHandler('spend_stone', () => { G.stones--; });
        scheduleWorldEvent('spend_stone', start);
        const result = repairGear(item.uid);
        return [result.success, G.ageMonths - start, G.stones, getMaterialCount('iron_ore'),
            item.maxDurability - item.durability];
    `), [false, 0, 1, 1, 1]);
});

for (const at of [0.25, 1]) {
    test(`repair interrupted at month ${at} keeps its charge and grants no durability`, () => {
        assert.deepEqual(exercise(`
            ${damagedGear}
            registerWorldEventHandler('attention', () => { G.inCombat = true; });
            scheduleWorldEvent('attention', start + ${at});
            const result = repairGear(item.uid);
            const loaded = loadState();
            return [result.success, result.message, loaded, G.ageMonths - start, G.stones,
                getMaterialCount('iron_ore'), getRepairCost(getGearInstance(item.uid))?.restore];
        `), [false, 'Combat interrupts your activity.', true, at, 0, 0, 1]);
    });
}

test('paid time exposes the stop reason and elapsed months while the old API returns a Boolean', () => {
    assert.deepEqual(exercise(`
        const start = G.ageMonths;
        registerWorldEventHandler('attention', () => { G.inCombat = true; });
        scheduleWorldEvent('attention', start + 0.25);
        const stopped = advanceTimeResult(2, 'Work');
        const blocked = advanceTime(1, 'Other work');
        return [stopped.complete, stopped.reason.code, stopped.elapsed, blocked, G.ageMonths - start];
    `), [false, 'combat', 0.25, false, 0.25]);
});

const mundaneForge = `
    ensureForgeComposeState();
    const start = G.ageMonths;
    G.stones = FORGE_COMPOSE_BALANCE.mundaneStones;
    G.materials = { iron_ore: FORGE_COMPOSE_BALANCE.coreMaterialQty };
`;

test('mundane forging commits exact inputs ahead of rent and pays out one finished item', () => {
    assert.deepEqual(exercise(`
        ${mundaneForge}
        G.dwelling = { mode: 'rent', rentPaidThroughMonth: start + 1 };
        const result = craftMundaneCompose();
        const loaded = loadState();
        return [result.ok, loaded, G.ageMonths - start, G.stones, G.dwelling.mode,
            getMaterialCount('iron_ore'), getGearInstance(result.uid)?.compose?.patternId,
            G.forge.successfulForges];
    `), [true, true, 2, 0, 'homeless', 0, 'sword', 1]);
});

test('a full pack prevents forging from starting if the spent materials would not make room', () => {
    assert.deepEqual(exercise(`
        ${mundaneForge}
        G.inventory = Array.from({ length: 40 }, () => ({ name: 'Curio' }));
        const result = craftMundaneCompose();
        return [result.ok, G.ageMonths - start, G.stones, getMaterialCount('iron_ore'), G.forge.totalForges];
    `), [false, 0, 8, 2, 0]);
});

test('if delivery becomes blocked after forging starts, no item or forge experience is awarded', () => {
    assert.deepEqual(exercise(`
        ${mundaneForge}
        registerWorldEventHandler('fill_pack', () => {
            G.inventory = Array.from({ length: 40 }, () => ({ name: 'Curio' }));
        });
        scheduleWorldEvent('fill_pack', start + 1);
        const result = craftMundaneCompose();
        return [result.ok, G.ageMonths - start, G.stones, getMaterialCount('iron_ore'),
            G.forge.skillXp, G.forge.successfulForges];
    `), [false, 2, 0, 0, 0, 0]);
});

const recipeForge = `
    const id = 'phoenix_plume_cloak';
    const recipe = LEGENDARY_GEAR_RECIPES[id];
    ensureForgeState();
    G.forge.knownLegendaryRecipes.push(id);
    G.forge.skillXp = getForgeSkillDef(recipe.minSkill).xpRequired;
    setTrackRealmIdx('dantian', getForgeRecipeMinRealm(recipe));
    G.stones = recipe.stones;
    G.materials = { ...recipe.materials };
    G.legendaryMaterials = [recipe.consumesLegendary];
    const start = G.ageMonths;
`;

test('a finished legendary forge failure still consumes only its customary share of materials', () => {
    assert.deepEqual(exercise(`
        ${recipeForge}
        G.legendaryMaterials.push('Glacial Heart');
        Math.random = () => 0.99;
        const result = craftLegendaryGear(id);
        return [result.failed, G.stones, G.materials, G.legendaryMaterials, G.forge.successfulForges, G.forge.failedLegendary];
    `), [true, 0, { phoenix_ash: 1, silk_thread: 1 }, ['Phoenix Feather', 'Glacial Heart'], 0, 1]);
});

test('an interrupted recipe forge never rolls or grants the completion reward', () => {
    assert.deepEqual(exercise(`
        ${recipeForge}
        registerWorldEventHandler('attention', () => { G.inCombat = true; });
        scheduleWorldEvent('attention', start + 0.25);
        const beforeXp = G.forge.skillXp;
        const result = craftLegendaryGear(id);
        return [result.ok, G.ageMonths - start, G.stones, G.materials, G.legendaryMaterials,
            G.forge.skillXp - beforeXp, G.forge.totalForges];
    `), [false, 0.25, 0, {}, [], 0, 0]);
});

const seal = `
    setTrackRealmIdx('dantian', 5);
    G.realmPeakGrindBoost = 100;
    const def = getConsolidationDef(5);
    G.stones = def.stones;
    G.legendaryMaterials = ['Phoenix Feather'];
    const start = G.ageMonths;
    renderConsolidatePopup = () => {};
`;

test('seal stones and offering are committed before rent and the seal reward survives reload', () => {
    assert.deepEqual(exercise(`
        ${seal}
        G.dwelling = { mode: 'rent', rentPaidThroughMonth: start + 1 };
        const result = executeConsolidation({ track: 'dantian' });
        const loaded = loadState();
        return [result.success, loaded, G.ageMonths - start, G.stones, G.dwelling.mode,
            G.legendaryMaterials.length, isTrackRealmConsolidated('dantian', 5)];
    `), [true, true, 12, 0, 'homeless', 0, true]);
});

test('a rejected seal consumes neither stones nor its offering', () => {
    assert.deepEqual(exercise(`
        ${seal}
        registerWorldEventHandler('attention', () => { G.inCombat = true; });
        scheduleWorldEvent('attention', start);
        const result = executeConsolidation({ track: 'dantian' });
        return [result.success, G.ageMonths - start, G.stones, G.legendaryMaterials.length,
            isTrackRealmConsolidated('dantian', 5)];
    `), [false, 0, 50, 1, false]);
});

test('an interrupted seal keeps its charge but grants no seal', () => {
    assert.deepEqual(exercise(`
        ${seal}
        registerWorldEventHandler('attention', () => { G.inCombat = true; });
        scheduleWorldEvent('attention', start + 0.25);
        const result = executeConsolidation({ track: 'dantian' });
        return [result.success, G.ageMonths - start, G.stones, G.legendaryMaterials.length,
            isTrackRealmConsolidated('dantian', 5)];
    `), [false, 0.25, 0, 0, false]);
});

const billedPaths = [
    ['encounter', "G.encounterState = { encounter: { title: 'Calendar test' } }; encounterApplyEffects({ months: 8 });", 7],
    ['Ashen Garden', 'G.forbidden.trialState.decay = FORBIDDEN_BALANCE.gardenDecayHigh; renderGardenTrial = () => {}; gardenApplyEffects({ months: 8 });', 10],
    ['Silent Mountain', 'G.forbidden.trialState.noise = 0; renderSilenceTrial = () => {}; silenceApplyEffects({ months: 8 });', 7],
    ['Whispering Maw', 'G.forbidden.trialState.doubt = 0; renderMawTrial = () => {}; mawApplyEffects({ months: 8 });', 7],
    ['Sunken Temple', 'G.forbidden.trialState.loops = 1; renderTempleTrial = () => {}; templeApplyEffects({ months: 8 });', 9],
    ['Celestial Observatory', 'G.forbidden.trialState.scrutiny = 0; renderObservatoryTrial = () => {}; observatoryApplyEffects({ months: 8 });', 7]
];

for (const [label, action, elapsed] of billedPaths) {
    test(`${label} applies the forbidden multiplier once to the action bill`, () => {
        assert.equal(exercise(`
            const start = G.ageMonths;
            G.forbiddenLifespanMult = 1.08;
            G.forbidden.trialState = { step: 0, nodes: [{}, {}] };
            ${action}
            return G.ageMonths - start;
        `), elapsed);
    });
}

test('quiet time, live project deadlines and fractional paid weeks keep their existing duration', () => {
    assert.deepEqual(exercise(`
        G.forbiddenLifespanMult = 1.08;
        const start = G.ageMonths;
        advanceTime(0.25, 'One paid week');
        advanceTimeQuiet(8, 'Quiet span');
        const projectStarted = startWorldClockProject({ id: 'threshold_job', kind: 'job',
            durationMonths: 8, payload: { jobId: 'short_escort' } });
        return [G.ageMonths - start, projectStarted, getWorldClockProject()?.endsAtMonths - G.ageMonths];
    `), [8.25, true, 8]);
});

test('a rival challenge preserves the original rival and choice until the duel actually begins', () => {
    assert.deepEqual(exercise(`
        ensureSectState();
        const start = G.ageMonths;
        Object.assign(G.sect, { name: 'Hall', stage: 'established', lastEventMonths: start, renown: 20 });
        const rival = getWorldSects()[0];
        rival.relationship = 'neutral';
        G.sect.pendingEvent = { eventId: 'rival_challenge', atMonths: start, rivalId: rival.id };
        registerWorldEventHandler('attention', () => { G.inCombat = true; });
        scheduleWorldEvent('attention', start + 0.25);
        const interrupted = applySectEventChoice('rival_challenge', 'accept');
        const preserved = [
            interrupted, G.ageMonths - start, G.sect.pendingEvent?.rivalId === rival.id,
            rival.relationship, G.sect.renown,
            G.sect.chronicle.filter(entry => entry.text.startsWith('Rival Challenge')).length
        ];
        clearOrphanedCombatState();
        updateCombatUI = () => {};
        const settled = applySectEventChoice('rival_challenge', 'accept');
        return [preserved, settled, G.ageMonths - start, G.sect.pendingEvent,
            G.npcCombat?.rivalId === rival.id, rival.relationship, G.sect.renown,
            G.sect.chronicle.filter(entry => entry.text.startsWith('Rival Challenge')).length];
    `), [[false, 0.25, true, 'neutral', 20, 0], true, 2.25, null, true, 'hostile', 22, 1]);
});
