# Reproduce the calendar and action settlement audit

Run from the repository root at baseline
`4a4cf7fcb951208305188b76f7413f2df4826b7f` with Node.js 24. The
[report](calendar-time-settlement.md) explains the player impact and the limits
of each check.

## Existing suites and production time callers

```sh
npm run verify
PLAYWRIGHT_CHROMIUM_EXECUTABLE=/usr/bin/chromium npm run test:browser
npm run --silent simulate:world -- --seed 42 --years 10
npm run --silent simulate:world -- --seed 123 --years 10
npm run --silent simulate:world -- --seed 42 --years 100
```

Use the browser executable installed in your environment or the Playwright
browser from the [README](../../README.md#browser-smoke-tests). The third seeded
run should stop at lifespan. Inspect `status`, `interruption`,
`final.elapsedMonths` and `diagnostics`.

To rebuild the production caller inventory, search tracked JavaScript and
follow each call through the referenced duration expression. This includes
definitions and wrappers, so check where the page loads and calls them.
The second search checks for other direct writes to the shared timestamp.

```sh
git grep -nE '(advanceTime|advanceTimeQuiet|advanceSharedWorldTime|processWorldTime|spendActionMonths|advanceChamberWeeks|startWorldClockProject|runTimedAction|tribulationAdvanceTime)\(' -- '*.js' ':!scripts/**' ':!tests/**' ':!prototype/**' ':!sandbox/**'
git grep -nP '\bG\.ageMonths\s*(\+\+|--|[+*/-]?=(?!=))' -- '*.js' ':!scripts/**' ':!tests/**' ':!prototype/**' ':!sandbox/**'
```

## Expected observations

Each fixture starts from the same normal creation/load flow with seed 42. The
world, action and save logic are production code. The harness holds wall-clock
timers and uses in-memory storage. The cultivation fixture omits chamber
presentation and explicitly steps game time, while the job fixture calls a
regular live week flush. Fixture state sets up affordability, injuries,
support, event dates or the saved path. An injected event flag supplies the
mandatory interrupt for the sect fixture.

| Output | Reproduction and result |
| --- | --- |
| `repair` (D1) | Damage one point on a starter item, leave exactly the 8-stone rent bill in the purse, and align its due date with the one-month repair. Rent is paid and repair succeeds. Stones are −2 and durability is restored. |
| `encounter` (D2) | Set the earned 1.08 time multiplier and resolve an encounter with an eight-month effect. Calendar advances six months. One application of the central formula would take seven. |
| `sect choice overlap` (D3) | Set Beast Tide pending, choose Stand and fight, and have a scheduled combat attention state arise one week into its two-month response. Only 0.25 months elapse. The choice is recorded and the pending event is null. |
| `fresh runtime seclusion` (D4) | Start a ten-year seclusion, settle one year and copy its stored save to a fresh VM. Load succeeds at month 204 with 17.1072 band units. Playback is inactive and no seclusion receipt exists. |
| `rent interval` (D5) | Rent expires in one month with zero stones. One monthly advance yields 0.062208 band units and four weekly advances yield 0.0705024. Both end homeless and accrue four passive weeks. |
| `journey` (D6) | Send Wei Shun walking to Dewcatch Scrub. Arrival is due two months from now and death is due four months from now. One six-month advance shows an aborted trip and zero arrivals. Six monthly advances show one arrival at month 194 and death at month 196. |
| `scar` (D7) | Seed two eligible scars and remove queued events for this isolated check. One annual advance leaves `qi_backlash`. Monthly and weekly advances heal both. All end at month 204. |
| `active formation` (D8) | Install an enabled Spirit Gathering Formation in the owned Redwell courtyard before founding a sect. A month in one call or four weekly calls leaves 10 fuel and 100 integrity. |
| `live week checkpoint` (D9) | Start a two-month job and flush one live week. Live age is 192.25, saved age is 192 and the saved deadline is 194. |
| Cultivation and focus outputs | Compare `passiveYear`, `passiveMonths` and `passiveWeeks` for elapsed time, band credit and varying purity. The dedicated paths all reach 17.1072 band units, while only Gather materially refills Qi on this fixture. `focus routing` shows 2.985984 band units with Qi focus and zero with Body or Soul after 192 passive weeks. |

## Seeded production probes

Copy the block as a shell command. It uses the existing production VM harness
and does not write to the game repository.

```sh
node <<'JS'
const assert = require('node:assert/strict');
const { simulateWorld } = require(process.cwd() + '/scripts/lib/headless-world');
function run(source, seed = 42) {
    let evaluate;
    const sim = simulateWorld({ seed, months: 0 }, fn => { evaluate = fn; });
    assert.equal(sim.status, 'completed');
    const result = JSON.parse(evaluate('JSON.stringify((() => {' + source + '})())'));
    assert.deepEqual(sim.diagnostics.errors, []);
    return result;
}
const cultivation = step => run(`
    const before = { age: G.ageMonths, qi: G.qi, density: G.qiDensity || 0, purity: G.qiPurity || 0 };
    renderChamberUI = () => {};
    triggerChamberAnim = () => {};
    ${step}
    const round = n => +n.toFixed(6);
    return {
        elapsed: G.ageMonths - before.age, we: G.passiveCultivation?.weeksCirculated ?? 0,
        fill: [before.qi, G.qi], density: round((G.qiDensity || 0) - before.density),
        purity: round((G.qiPurity || 0) - before.purity), units: round(G.qcBand?.gatherProgress || 0),
        focused: G.passiveCultivation?.focusedSessions ?? 0,
        gather: G.chamberGatherCount, vit: G.vitality, spirit: G.spirit, will: G.will
    };
`);
for (const [k, source] of Object.entries({
    passiveYear: "advanceTimeQuiet(12, 'Idle');",
    passiveMonths: "for(let i=0;i<12;i++) advanceTimeQuiet(1, 'Idle');",
    passiveWeeks: "for(let i=0;i<48;i++) advanceTimeQuiet(.25, 'Idle');",
    focused: 'for(let i=0;i<12;i++) actionFocusedCultivate();',
    routine: "startCultivationRoutine(); advanceTimeQuiet(12, 'Routine');",
    gather: 'G.inQiChamber = true; for(let i=0;i<48;i++) chamberGatherQi();',
    seclusion: 'startSeclusionProject(10); runPlaybackYearTick();'
})) console.log(k, cultivation(source));

console.log('repair', run(`
    grantStarterGear(); const item = Object.values(G.gearInstances)[0];
    item.durability = item.maxDurability - 1;
    const cost = getRepairCost(item);
    const start = G.ageMonths;
    G.dwelling = { mode: 'rent', rentPaidThroughMonth: start + cost.months };
    G.stones = REDWELL_RENT.cost;
    const before = G.stones;
    const repaired = repairGear(item.uid);
    return { before, cost, paidThrough: G.dwelling.rentPaidThroughMonth, elapsed: G.ageMonths - start,
        stones: G.stones, repaired, durability: item.durability };
`));
console.log('encounter', run(`
    const start = G.ageMonths;
    G.forbiddenLifespanMult = 1.08;
    G.encounterState = { encounter: { title: 'Audit encounter' } };
    encounterApplyEffects({ months: 8 }, false);
    return { elapsed: G.ageMonths - start };
`));
console.log('sect choice overlap', run(`
    const start = G.ageMonths;
    const row = Object.values(SECT_EVENTS).flatMap(event => Object.entries(event.choices).map(
        ([key, choice]) => ({ id: event.id, key, months: choice.effects?.months }))).find(x => x.months);
    ensureSectState();
    G.sect.stage = 'founding';
    G.sect.lastEventMonths = start;
    G.sect.pendingEvent = { eventId: row.id };
    G.sect.chronicle = [];
    registerWorldEventHandler('audit_attention', () => { G.inCombat = true; });
    scheduleWorldEvent('audit_attention', start + 0.25, {}, { id: 'audit_attention' });
    applySectEventChoice(row.id, row.key);
    return { row, pending: G.sect.pendingEvent, elapsed: G.ageMonths - start, combat: G.inCombat, chronicle: G.sect.chronicle };
`));
console.log('focus routing', ['dantian','vessel','spirit'].map(track => run(`
    setFocusTrack('${track}');
    const before = [G.vitality, G.spirit, G.will];
    advanceTimeQuiet(48, 'Idle');
    return { track: getFocusTrack(), qc: G.qcBand?.gatherProgress, before, after: [G.vitality, G.spirit, G.will], passive: G.passiveCultivation };
`)));
for (const step of [12, 1, 0.25]) console.log('scar ' + step, run(`
    G.tribulationMarks = Object.keys(TRIBULATION_SCARS).slice(0, 2).map(id => ({
        id, kind: 'scar', gainedAtMonths: G.ageMonths - TRIBULATION_BALANCE.scarTimeHealYears * 12
    }));
    G.worldSchedule = [];
    for (let i = 0; i < 12 / ${step}; i++) advanceTimeQuiet(${step}, 'Idle');
    return { scars: getActiveScars().map(scar => scar.id), age: G.ageMonths };
`));
for (const step of [6, 1]) console.log('journey ' + step, run(`
    const npc = G.worldNpcs.find(actor => (actor.label || actor.name) === 'Wei Shun');
    const route = beginNpcJourney(npc, { destinationId: 'dewcatch_scrub', method: 'walk' });
    if (!route.ok) throw Error(JSON.stringify(route));
    npc.lifespanMonths = npc.ageMonths + 4;
    const from = G.ageMonths;
    const observations = [];
    registerWorldTick('audit_read_arrival', () => {
        observations.push([G.ageMonths - from, npc.alive, npc.travel.status, npc.travel.completionCount || 0]);
    }, 44.5);
    for (let i = 0; i < 6 / ${step}; i++) advanceTimeQuiet(${step}, 'Idle');
    return { due: route.arrivesAtMonths - from, observations, arrival: npc.travel.lastArrival?.atMonths ?? null };
`));
console.log('rent interval', [1, 0.25].map(step => run(`
    const from = G.ageMonths;
    G.dwelling = { mode: 'rent', rentPaidThroughMonth: from + 1 };
    G.stones = 0;
    G.worldSchedule = [];
    for (let i = 0; i < 1 / ${step}; i++) advanceTimeQuiet(${step}, 'Idle');
    return { dwelling: G.dwelling.mode, units: G.qcBand.gatherProgress, weeks: G.passiveCultivation.weeksCirculated };
`)));
console.log('live week checkpoint', run(`
    const ok = startWorldClockProject({
        id: 'threshold_job', kind: 'job', durationMonths: 2, payload: { jobId: 'short_escort' }
    });
    setWorldClockPaused(false);
    const flush = flushWorldClockWeek();
    const stored = JSON.parse(localStorage.getItem(RUN_SAVE_KEY));
    return { ok, flush, actual: G.ageMonths, saved: stored.ageMonths, due: stored.worldClock.project?.endsAtMonths };
`));
const retreatSave = run(`
    startSeclusionProject(10);
    runPlaybackYearTick();
    return localStorage.getItem(RUN_SAVE_KEY);
`);
console.log('fresh runtime seclusion', run(`
    localStorage.setItem(RUN_SAVE_KEY, ${JSON.stringify(retreatSave)});
    const loaded = loadState();
    return { loaded, age: G.ageMonths, units: G.qcBand.gatherProgress, active: isTimePlaybackActive(),
        receipt: !!G.questJournal?.some?.(row => row.kind === 'seclusion') };
`));
for (const step of [1, 0.25]) console.log('active formation ' + step, run(`
    const def = FORMATIONS.spirit_gathering;
    G.knownFormations = [def.id];
    G.dwelling = { mode: 'owned', settlementId: 'redwell', formations: { siteSettlementId: 'redwell', slots: [{
        id: def.id, active: true, fuel: 10, integrity: 100, scattered: false
    }] } };
    for (let i = 0; i < 1 / ${step}; i++) advanceTimeQuiet(${step}, 'Idle');
    const slot = G.dwelling.formations.slots[0];
    return { id: def.id, sect: isSectFounded(), fuel: slot.fuel, integrity: slot.integrity };
`));
JS
```
