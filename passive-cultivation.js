// ============================================
// PASSIVE-CULTIVATION.JS — Nightly circulation + focused sessions
// Design: docs/ideas/passive-cultivation-floor.md
// ============================================

const PASSIVE_CULTIVATION_BALANCE = {
    /** QC gather-units per week at inferior root, bare breath, no aids (≈70y to Peak). */
    passiveBaseUnitsPerWeek: 0.09,
    /** QC gather-units for one focused month (chamber / quarters / main action). */
    focusedUnitsPerMonth: 5.5,
    focusedMonths: 1,
    /** runCultivateSession yieldScale per passive week. */
    passiveYieldScale: 0.055,
    /** runCultivateSession yieldScale for a focused month. */
    focusedYieldScale: 0.82,
    /** No formal manual — raw qi breath only. */
    bareBreathMult: 0.32,
    /** Focused session multiplier vs passive week (same support stack). */
    focusedWeeksEquivalent: 6,
    dwellingPassiveMult: { homeless: 0.9, rent: 1.06, owned: 1.14 },
    logPassiveChance: 0.035
};

const BARE_CIRCULATION_METHOD_IDS = new Set(['basic_meditation_breath']);

function ensurePassiveCultivationState() {
    if (!G.passiveCultivation || typeof G.passiveCultivation !== 'object') {
        G.passiveCultivation = { weeksCirculated: 0, focusedSessions: 0 };
    }
}

/** Player holds a real cultivation manual (not bare night breath). */
function hasFormalCultivationMethod() {
    if (typeof ensureCultivationMethodState === 'function') ensureCultivationMethodState();
    const id = G.cultivationMethod?.primaryId;
    if (!id) return false;
    if (BARE_CIRCULATION_METHOD_IDS.has(id)) {
        const shelf = G.methodShelf || {};
        if (shelf[id]?.count > 0) return true;
        const studied = G.cultivationMethod?.studiedScrolls || [];
        return studied.length > 1 || (studied.length === 1 && !BARE_CIRCULATION_METHOD_IDS.has(studied[0]));
    }
    return !!getCultivationMethodDef?.(id);
}

function getBareBreathMult() {
    return hasFormalCultivationMethod() ? 1 : PASSIVE_CULTIVATION_BALANCE.bareBreathMult;
}

function getTalentGatherMult() {
    if (typeof getTalentCultivateMult === 'function') return getTalentCultivateMult();
    const g = String(G.talent?.rootGrade || G.talent?.grade || '').toLowerCase();
    if (g.includes('heaven') || g.includes('immortal')) return 2.2;
    if (g.includes('superior') || g.includes('high')) return 1.6;
    if (g.includes('medium') || g.includes('average') || g.includes('common')) return 1.25;
    return 1.0;
}

function getDwellingPassiveCultivateMult() {
    if (typeof ensureQcDepthState === 'function') ensureQcDepthState();
    const mode = G.dwelling?.mode || 'homeless';
    return PASSIVE_CULTIVATION_BALANCE.dwellingPassiveMult[mode]
        ?? PASSIVE_CULTIVATION_BALANCE.dwellingPassiveMult.homeless;
}

function getPassiveCultivationSupportMult(elapsed = false, sectMult) {
    let mult = 1;
    mult *= getBareBreathMult();
    mult *= getTalentGatherMult();
    mult *= getDwellingPassiveCultivateMult();
    if (typeof getCultivationMethodGatherMult === 'function' && hasFormalCultivationMethod()) {
        mult *= Math.max(0.85, getCultivationMethodGatherMult());
    }
    if (typeof getResidenceFormationCultivateMult === 'function') {
        mult *= getResidenceFormationCultivateMult(elapsed);
    }
    // Well-Ring lodge court — only while member and physically at Redwell.
    if (typeof getPlayerWellRingLodgeFormationCultivateMult === 'function') {
        mult *= getPlayerWellRingLodgeFormationCultivateMult(elapsed);
    }
    if (typeof getSectCultivationMult === 'function') {
        mult *= sectMult ?? getSectCultivationMult(elapsed);
    }
    if (typeof getFactionCultivateMult === 'function') {
        mult *= getFactionCultivateMult();
    }
    return mult;
}

function getFocusedCultivationSupportMult(extraMult, support = getPassiveCultivationSupportMult()) {
    const b = PASSIVE_CULTIVATION_BALANCE;
    return support * (extraMult || 1) * (b.focusedWeeksEquivalent / 4);
}

function getPassiveGatherUnits() {
    const b = PASSIVE_CULTIVATION_BALANCE;
    return Math.max(0, b.passiveBaseUnitsPerWeek * getPassiveCultivationSupportMult());
}

function getFocusedGatherUnits(extraMult, support) {
    const b = PASSIVE_CULTIVATION_BALANCE;
    return Math.max(0, b.focusedUnitsPerMonth * getFocusedCultivationSupportMult(extraMult, support));
}

/** One chamber Gather Qi week ≈ one focused week. */
function getChamberGatherProgressUnits(support) {
    return Math.max(0, getFocusedGatherUnits(1, support) / 4);
}

/** One calendar year of dedicated seclusion — same band credit as 12 focused months. */
function getSeclusionYearGatherUnits(support) {
    return 12 * getFocusedGatherUnits(1, support);
}

function applySeclusionYearBandProgress(yearFraction = 1, support, track) {
    if (typeof isQiCondensationRealm === 'function' && isQiCondensationRealm(track)
        && typeof applyQcGatherBandProgress === 'function') {
        const units = getSeclusionYearGatherUnits(support) * yearFraction;
        if (units > 0) applyQcGatherBandProgress(units);
    }
}

function canRunPassiveCultivation() {
    if (!G || G.gameOver) return false;
    if (typeof isTribulationActive === 'function' && isTribulationActive()) return false;
    if (typeof isTimePlaybackActive === 'function' && isTimePlaybackActive()) return false;
    return true;
}

function applyPassiveCultivationQiGain(yieldScale, logPrefix, track, sectCultivationMult) {
    if (typeof runCultivateSession !== 'function') return;
    const prevDefer = G._deferringLogs;
    const prevQuiet = G._quietTime;
    G._deferringLogs = true;
    G._quietTime = true;
    try {
        runCultivateSession({
            yieldScale,
            track,
            sectCultivationMult,
            logPrefix: logPrefix || '🌙 Night circulation',
            silent: true,
            quiet: true
        });
    } finally {
        G._deferringLogs = prevDefer;
        G._quietTime = prevQuiet;
    }
}

function applyPassiveCultivationBandProgress(units, track) {
    if (typeof isQiCondensationRealm === 'function' && isQiCondensationRealm(track)
        && typeof applyQcGatherBandProgress === 'function') {
        applyQcGatherBandProgress(units);
    }
}

function maybeLogPassiveCirculation() {
    if (typeof addLog !== 'function') return;
    if (Math.random() >= PASSIVE_CULTIVATION_BALANCE.logPassiveChance) return;
    const methodNote = hasFormalCultivationMethod()
        ? (typeof getCultivationMethodPathLabel === 'function' ? getCultivationMethodPathLabel() : 'your method')
        : 'bare breath';
    addLog(`🌙 Night cycles — qi stirs faintly (${methodNote}).`);
}

/** One calendar week of automatic circulation. */
function tickPassiveCultivationWeek(earned = false, track, support, sectMult) {
    if (!earned && !canRunPassiveCultivation()) return;
    ensurePassiveCultivationState();
    const b = PASSIVE_CULTIVATION_BALANCE;
    support ??= getPassiveCultivationSupportMult();
    const yieldScale = b.passiveYieldScale * support;
    applyPassiveCultivationQiGain(yieldScale, undefined, track, sectMult);
    applyPassiveCultivationBandProgress(Math.max(0, b.passiveBaseUnitsPerWeek * support), track);
    G.passiveCultivation.weeksCirculated = (G.passiveCultivation.weeksCirculated || 0) + 1;
    maybeLogPassiveCirculation();
}

/** Batch passive ticks when time jumps in paused / action mode. */
function tickPassiveCultivationForMonths(months, earned = false, track, intervalSupport) {
    const m = Number(months) || 0;
    if (m <= 0 || (!earned && !canRunPassiveCultivation())) return;
    ensurePassiveCultivationState();
    const state = G.passiveCultivation;
    const weekMonths = typeof WORLD_CLOCK_WEEK_MONTHS !== 'undefined' ? WORLD_CLOCK_WEEK_MONTHS : 0.25;
    const { mult, sectMult } = intervalSupport || getCultivationSupportForInterval();
    const pending = state.pendingMonths || 0;
    const pendingSupport = state.pendingSupportMonths ?? pending * mult;
    // Cultivation sessions also use the sect multiplier directly, in addition to the support stack.
    const pendingCombined = state.pendingCombinedSupportMonths ?? pendingSupport * sectMult;
    const accumulated = pending + m;
    const weeks = Math.floor((accumulated + 1e-9) / weekMonths);
    state.pendingMonths = Math.max(0, accumulated - weeks * weekMonths);
    if (!weeks) {
        state.pendingSupportMonths = pendingSupport + m * mult;
        state.pendingCombinedSupportMonths = pendingCombined + m * mult * sectMult;
        return;
    }
    state.pendingSupportMonths = state.pendingMonths * mult;
    state.pendingCombinedSupportMonths = state.pendingSupportMonths * sectMult;
    const firstWeekSupport = pendingSupport + (weekMonths - pending) * mult;
    const firstWeekCombined = pendingCombined + (weekMonths - pending) * mult * sectMult;
    tickPassiveCultivationWeek(earned, track, firstWeekSupport / weekMonths,
        firstWeekSupport > 0 ? firstWeekCombined / firstWeekSupport : sectMult);
    for (let i = 1; i < weeks; i++) tickPassiveCultivationWeek(earned, track, mult, sectMult);
}

function getCultivationSupportForInterval() {
    const sectMult = typeof getSectCultivationMult === 'function' ? getSectCultivationMult(true) : 1;
    return { mult: getPassiveCultivationSupportMult(true, sectMult), sectMult };
}

/** Time-weighted modifier for a reward that still settles once at completion. */
function recordCultivationSupport(sample, months) {
    const { mult, sectMult } = getCultivationSupportForInterval();
    sample.months = (sample.months || 0) + months;
    sample.weighted = (sample.weighted || 0) + mult * months;
    sample.sect = (sample.sect || 0) + sectMult * months;
    sample.combined = (sample.combined || 0) + mult * sectMult * months;
}

function getRecordedCultivationSupport(sample) {
    if (!(sample?.months > 0)) return undefined;
    return {
        mult: sample.weighted / sample.months,
        sectMult: sample.sect / sample.months,
        sectMultWithSupport: sample.weighted > 0 ? sample.combined / sample.weighted : sample.sect / sample.months
    };
}

function getFocusedCultivateMonths() {
    return PASSIVE_CULTIVATION_BALANCE.focusedMonths;
}

function getFocusedCultivateBlockReason() {
    if (typeof getActionBlockReason === 'function') {
        const block = getActionBlockReason();
        if (block) return block;
    }
    if (typeof getWorldClockBusyReason === 'function') {
        const busy = getWorldClockBusyReason();
        if (busy) return busy;
    }
    return null;
}

/** Deliberate closed-door session — much stronger than nightly circulation. */
function runFocusedCultivateSession(options) {
    const opts = options || {};
    const b = PASSIVE_CULTIVATION_BALANCE;
    const extraMult = opts.extraMult || 1;
    const yieldScale = b.focusedYieldScale * getFocusedCultivationSupportMult(extraMult, opts.support?.mult);
    let msg = '';
    if (typeof runCultivateSession === 'function') {
        msg = runCultivateSession({
            yieldScale,
            sectCultivationMult: opts.support?.sectMultWithSupport,
            extraMult: opts.extraMult || 1,
            extraFoundation: opts.extraFoundation || 0,
            bonusNoteParts: opts.bonusNoteParts || [],
            logPrefix: opts.logPrefix || '🧘 Focused cultivation'
        }) || '';
    }
    applyPassiveCultivationBandProgress(getFocusedGatherUnits(extraMult, opts.support?.mult));
    ensurePassiveCultivationState();
    G.passiveCultivation.focusedSessions = (G.passiveCultivation.focusedSessions || 0) + 1;
    return msg;
}

function finishFocusedCultivateProject(support) {
    const msg = runFocusedCultivateSession({ logPrefix: '🧘 Focused cultivation', support });
    if (msg && typeof addLog === 'function') addLog(msg);
    if (typeof triggerTutorial === 'function') triggerTutorial('first_cultivate');
}

function actionFocusedCultivate() {
    const block = getFocusedCultivateBlockReason();
    if (block) {
        if (typeof addLog === 'function') addLog(`🔒 ${block}`);
        if (typeof fullRender === 'function') fullRender();
        return;
    }
    const months = getFocusedCultivateMonths();
    if (typeof isWorldClockLive === 'function' && isWorldClockLive()
        && typeof startCommittedFocusedCultivation === 'function') {
        startCommittedFocusedCultivation();
        if (typeof triggerTutorial === 'function') triggerTutorial('first_cultivate');
        if (typeof fullRender === 'function') fullRender();
        return;
    }
    if (typeof beginActionLog === 'function') beginActionLog();
    const support = {};
    if (typeof advanceTime === 'function' && !advanceTime(months, 'Focused cultivation', {
        skipPassiveCirculation: true, invalidateIfEvicted: G.dwelling?.mode === 'rent',
        onInterval: elapsed => recordCultivationSupport(support, elapsed)
    })) {
        if (typeof cancelActionLog === 'function') cancelActionLog();
        if (typeof fullRender === 'function') fullRender();
        return;
    }
    const msg = runFocusedCultivateSession({
        logPrefix: '🧘 Focused cultivation', support: getRecordedCultivationSupport(support)
    });
    if (typeof commitActionLog === 'function') commitActionLog(msg);
    else if (msg && typeof addLog === 'function') addLog(msg);
    if (typeof triggerTutorial === 'function') triggerTutorial('first_cultivate');
    if (typeof fullRender === 'function') fullRender();
}

function getPassiveCirculationStatusLine() {
    if (!canRunPassiveCultivation()) return '';
    const method = hasFormalCultivationMethod()
        ? 'manual'
        : 'bare breath';
    const units = getPassiveGatherUnits();
    const weeklyPct = Math.max(1, Math.round((units / (PASSIVE_CULTIVATION_BALANCE.passiveBaseUnitsPerWeek || 0.09)) * 100));
    return `🌙 Circulating (${method}) · ~${weeklyPct}% passive pace`;
}
