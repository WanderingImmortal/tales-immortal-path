const assert = require('node:assert/strict');
const test = require('node:test');
const { simulateWorld } = require('./lib/headless-world');

function exercise(source) {
    let evaluate;
    const sim = simulateWorld({ seed: 42, months: 0 }, run => { evaluate = run; });
    assert.equal(sim.status, 'completed');
    const result = JSON.parse(evaluate(`JSON.stringify((() => {
        const start = G.ageMonths;
        G.worldSchedule = [];
        const advance = (months, step) => {
            const end = G.ageMonths + months;
            while (G.ageMonths < end - 1e-9) {
                if (!advanceTimeQuiet(Math.min(step, end - G.ageMonths), 'Calendar check')) {
                    throw Error('Unexpected interruption at ' + G.ageMonths);
                }
            }
        };
        const rounded = value => Number(value.toFixed(9));
        ${source}
    })())`));
    assert.deepEqual(sim.diagnostics.errors, []);
    return result;
}

const partitions = [0.25, 1, 12];

test('rent renewal and eviction retain support for all paid weeks', () => {
    for (const step of partitions) {
        const result = exercise(`
            G.dwelling = { mode: 'rent', rentPaidThroughMonth: start + 1 };
            G.stones = REDWELL_RENT.cost;
            const rented = getPassiveGatherUnits();
            advance(3, ${step});
            const homeless = getPassiveGatherUnits();
            return { mode: G.dwelling.mode, paidThrough: G.dwelling.rentPaidThroughMonth - start,
                stones: G.stones, weeks: G.passiveCultivation.weeksCirculated,
                actual: rounded(G.qcBand.gatherProgress), expected: rounded(rented * 8 + homeless * 4) };
        `);
        assert.deepEqual(result, {
            mode: 'homeless', paidThrough: 2, stones: 0, weeks: 12,
            actual: result.expected, expected: result.expected
        });
    }
});

test('a passive week uses both sides of fractional rent expiry across reload', () => {
    for (const reload of [false, true]) {
        assert.deepEqual(exercise(`
            G.dwelling = { mode: 'rent', rentPaidThroughMonth: start + 0.125 };
            G.stones = 0;
            const rented = getPassiveGatherUnits();
            advance(0.125, 0.125);
            if (${reload}) {
                saveState();
                if (!loadState()) throw Error('Reload failed');
            }
            advance(0.125, 0.125);
            return [G.dwelling.mode, G.passiveCultivation.weeksCirculated,
                rounded(G.qcBand.gatherProgress - (rented + getPassiveGatherUnits()) / 2)];
        `), ['homeless', 1, 0]);
    }
});

const personalFormation = (fuel, integrity) => `
    const def = FORMATIONS.spirit_gathering;
    G.currentLocation = 'redwell';
    G.knownFormations = [def.id];
    G.dwelling = { mode: 'owned', settlementId: 'redwell',
        formations: { siteSettlementId: 'redwell', slots: [
            createResidenceFormationSlotState(def.id, { fuel: ${fuel}, integrity: ${integrity} })
        ] }
    };
    ensureFormationState();
    const readSlot = () => G.dwelling.formations.slots[0];
`;

test('courtyard fuel, fading support, and insight agree across time requests', () => {
    for (const step of partitions) {
        assert.deepEqual(exercise(`
            ${personalFormation(1.125, 70.375)}
            const sharp = getPassiveGatherUnits();
            readSlot().integrity = 69;
            const fading = getPassiveGatherUnits();
            readSlot().integrity = 70.375;
            let drainedAt = null;
            registerWorldTick('observe_fuel', () => {
                if (drainedAt === null && readSlot().fuel === 0) drainedAt = G.ageMonths - start;
            }, 52);
            advance(2, ${step});
            const dry = getPassiveGatherUnits();
            const { active, fuel, integrity, scattered } = readSlot();
            return [isSectFounded(), active, fuel, integrity, scattered, drainedAt,
                rounded(G.formationMaster.insight), rounded(G.formationMaster.pendingUpkeepInsight ?? 0),
                G.passiveCultivation.weeksCirculated,
                rounded(G.qcBand.gatherProgress - (sharp * 1.5 + fading * 3 + dry * 3.5))];
        `), [false, true, 0, 68.375, false, 1.125, 0.5, 0.0625, 8, 0]);
    }
});

test('personal patterns scatter at zero integrity and only burn fuel while operating', () => {
    for (const step of partitions) {
        assert.deepEqual(exercise(`
            ${personalFormation(10, 0.375)}
            const operating = getPassiveGatherUnits();
            advance(2, ${step});
            const off = getPassiveGatherUnits();
            const { active, fuel, integrity, scattered } = readSlot();
            return [active, fuel, integrity, scattered, rounded(G.formationMaster.insight),
                rounded(G.formationMaster.pendingUpkeepInsight ?? 0),
                rounded(G.qcBand.gatherProgress - (operating * 1.5 + off * 6.5))];
        `), [false, 9.625, 0, true, 0.1, 0.0875, 0]);
    }
});

test('the ambient lodge court supports player and NPC growth until its exact collapse date', () => {
    for (const step of partitions) {
        assert.deepEqual(exercise(`
            G.wellRing.member = true;
            G.currentLocation = 'redwell';
            const inst = getWellRingLodgeFormationInstallation();
            inst.integrity = 0.375;
            const npc = getWellRingCastNpc('rival');
            const track = ensureNpcCultivation(npc).dantian;
            track.growthProgress = 0;
            if (!canWorldNpcGrow(npc)) throw Error('Fixture cannot grow');
            const running = getPassiveGatherUnits();
            const npcMult = getNpcLocalFormationCultivateMult(npc);
            const rate = npc.growthRate || NPC_ROLES[npc.role].growthRate || 1;
            advance(2, ${step});
            const off = getPassiveGatherUnits();
            return [inst.scattered, npcMult > 1, running > off,
                rounded(track.growthProgress - rate * (0.375 * npcMult + 1.625)),
                rounded(G.qcBand.gatherProgress - (running * 1.5 + off * 6.5))];
        `), [true, true, true, 0, 0]);
    }
});

test('courtyard upkeep runs once during and after founding and maintenance restores current integrity', () => {
    assert.deepEqual(exercise(`
        ${personalFormation(24, 60)}
        G.stones = SECT_FOUNDING.stones + 20;
        G.fame = SECT_FOUNDING.fameMin;
        const founded = foundSect('Test Sect', 'righteous');
        if (!founded.success) throw Error(founded.message);
        G.sect.lastEventMonths = G.ageMonths;
        const elapsed = G.ageMonths - start;
        advance(1, 1);
        const oneUpkeep = readSlot().integrity === 60 - elapsed - 1 && readSlot().fuel === 24 - elapsed - 1;
        addCraftMaterial('spirit_herb', 1);
        const before = readSlot().integrity;
        const repaired = maintainPersonalDwellingFormation(0);
        return [oneUpkeep, repaired.success, readSlot().integrity - before, isSectFounded()];
    `), [true, true, 34, true]);
});

test('focused cultivation preserves formation support through its completion boundary', () => {
    for (const [mode, step] of [['paid', 1], ['live', 0.25], ['reload', 0.25]]) {
        assert.deepEqual(exercise(`
            ${personalFormation(0.375, 100)}
            const running = getFocusedGatherUnits();
            readSlot().fuel = 0;
            const dry = getFocusedGatherUnits();
            readSlot().fuel = 0.375;
            if ('${mode}' === 'paid') {
                actionFocusedCultivate();
            } else {
                if (!startCommittedFocusedCultivation()) throw Error('Focused session blocked');
                advance(0.5, ${step});
                if ('${mode}' === 'reload') {
                    saveState();
                    if (!loadState()) throw Error('Reload failed');
                }
                advance(0.5, ${step});
            }
            return [G.ageMonths - start, G.passiveCultivation.focusedSessions,
                rounded(G.qcBand.gatherProgress - (running * 0.375 + dry * 0.625))];
        `), [1, 1, 0]);
    }
});

test('Gather Qi and long seclusion retain the band credit earned before an aid is lost', () => {
    assert.deepEqual(exercise(`
        ${personalFormation(0.125, 100)}
        const running = getChamberGatherProgressUnits();
        readSlot().fuel = 0;
        const dry = getChamberGatherProgressUnits();
        readSlot().fuel = 0.125;
        renderChamberUI = () => {};
        triggerChamberAnim = () => {};
        G.inQiChamber = true;
        chamberGatherQi();
        return [G.chamberGatherCount, G.ageMonths - start,
            rounded(G.qcBand.gatherProgress - (running + dry) / 2)];
    `), [1, 0.25, 0]);
    assert.deepEqual(exercise(`
        G.dwelling = { mode: 'rent', rentPaidThroughMonth: start + 1 };
        G.stones = 0;
        const rented = getFocusedGatherUnits();
        startSeclusionProject(10);
        runPlaybackYearTick();
        return [G.dwelling.mode, G.ageMonths - start,
            rounded(G.qcBand.gatherProgress - rented - 11 * getFocusedGatherUnits())];
    `), ['homeless', 12, 0]);
});

for (const [name, lifespan, didArrive] of [
    ['arrival before death', 4, true], ['death before arrival', 1.375, false],
    ['exact arrival and death tie', 2, false]
]) {
    test(`ordinary NPC journey orders ${name} under weekly, monthly and large requests`, () => {
        for (const step of partitions) {
            const result = exercise(`
                const npc = G.worldNpcs.find(actor => (actor.label || actor.name) === 'Wei Shun');
                const journey = beginNpcJourney(npc, { destinationId: 'dewcatch_scrub', method: 'walk' });
                if (!journey.ok) throw Error(JSON.stringify(journey));
                npc.lifespanMonths = npc.ageMonths + ${lifespan};
                let death = null;
                let arrival = null;
                let abortedAt = null;
                registerWorldTick('observe_journey', () => {
                    if (arrival === null && npc.travel.lastArrival) {
                        arrival = [G.ageMonths - start, npc.alive, getNpcSettledLocationId(npc)];
                    }
                    if (death === null && !npc.alive) death = G.ageMonths - start;
                    if (abortedAt === null && npc.travel.status === 'aborted') abortedAt = G.ageMonths - start;
                }, 44.5);
                advance(6, ${step});
                return {
                    death, arrival, dueAt: journey.arrivesAtMonths - start,
                    canonical: findWorldNpcRecordByUid(npc.uid) === npc,
                    body: npc.travel.locationId ?? null,
                    receipt: npc.travel.lastArrival?.atMonths - start || null,
                    abortedAt,
                    count: npc.travel.completionCount
                };
            `);
            assert.deepEqual(result, {
                death: lifespan, arrival: didArrive ? [2, true, 'dewcatch_scrub'] : null,
                dueAt: 2, canonical: true, body: didArrive ? 'dewcatch_scrub' : null,
                receipt: didArrive ? 2 : null, abortedAt: didArrive ? null : lifespan,
                count: didArrive ? 1 : 0
            });
        }
    });
}

test('an ordinary journey and its single receipt survive reload before and after arrival', () => {
    assert.deepEqual(exercise(`
        const npc = G.worldNpcs.find(actor => (actor.label || actor.name) === 'Wei Shun');
        const uid = npc.uid;
        const route = beginNpcJourney(npc, { destinationId: 'dewcatch_scrub', method: 'walk' });
        if (!route.ok) throw Error(JSON.stringify(route));
        npc.lifespanMonths = npc.ageMonths + 4;
        const reload = () => {
            saveState();
            if (!loadState()) throw Error('Reload failed');
            return findWorldNpcRecordByUid(uid);
        };
        advance(1, 1);
        const travelling = reload().travel.status;
        advance(2, 2);
        const arrival = reload().travel.lastArrival;
        advance(3, 3);
        const dead = reload();
        return [travelling, arrival.atMonths - start, dead.alive, dead.travel.locationId,
            dead.travel.lastArrival.atMonths - start, dead.travel.completionCount];
    `), ['travelling', 2, false, 'dewcatch_scrub', 2, 1]);
});

test('all due scars recover with authored ages and no scheduler-segment spacing', () => {
    for (const step of partitions) {
        assert.deepEqual(exercise(`
            const [first, second, later, remaining] = Object.keys(TRIBULATION_SCARS);
            const tenYears = TRIBULATION_BALANCE.scarTimeHealYears * 12;
            G.tribulationMarks = [0, 0, 1.375, 13].map((due, i) => ({
                id: [first, second, later, remaining][i], kind: 'scar', gainedAtMonths: start - tenYears + due
            }));
            let firstAt = null;
            let laterAt = null;
            registerWorldTick('observe_scars', (_elapsed, from) => {
                const active = getActiveScars().map(mark => mark.id);
                if (firstAt === null && !active.includes(first) && !active.includes(second)) firstAt = from - start;
                if (laterAt === null && !active.includes(later)) laterAt = G.ageMonths - start;
            }, 6);
            advance(12, ${step});
            return [firstAt, laterAt, getActiveScars().length, getActiveScars()[0]?.id === remaining];
        `), [0, 1.375, 1, true]);
    }
});
