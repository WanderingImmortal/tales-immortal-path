// ============================================
// ADVANCE-TIME-RULES.JS — Time billing and shared calendar advances
// Used by core.advanceTime and scripts/audit-time-billing.js
// ============================================

/**
 * Resolve how many months an advanceTime call should bill.
 * Play/Pause on the living calendar must not change action duration.
 */
function resolveBillableAdvanceMonths(months, opts) {
    opts = opts && typeof opts === 'object' ? opts : {};
    let m = Number(months) || 0;
    if (opts.free) m = 0;
    return m;
}

/**
 * Player-driven advances with positive duration pause the living calendar
 * so automatic week flushes do not stack on top of the same span.
 */
function shouldPauseLivingClockForPlayerAdvance(months, opts) {
    opts = opts && typeof opts === 'object' ? opts : {};
    const m = Number(months) || 0;
    if (m <= 0) return false;
    const source = opts.timeSource || 'player';
    if (source !== 'player') return false;
    return !opts.keepClockPlaying;
}

/**
 * Whole calendar months crossed since lastMark, using floored month indexes.
 * A negative lastMark means "never run" — no historical backfill.
 */
function calendarMonthSteps(lastMarkedMonth, nowMonths) {
    const monthIndex = Math.floor(Number(nowMonths) || 0);
    if (lastMarkedMonth == null || lastMarkedMonth < 0) {
        return { steps: 0, nextMark: monthIndex, uninitialized: true };
    }
    const last = Math.floor(Number(lastMarkedMonth));
    if (last >= monthIndex) return { steps: 0, nextMark: monthIndex, uninitialized: false };
    return { steps: monthIndex - last, nextMark: monthIndex, uninitialized: false };
}

/**
 * How many fixed intervals fit between lastMark and now.
 * nextMark keeps the unused remainder so one large jump matches many short ones.
 */
function catchUpIntervalMarks(lastMark, now, interval, maxSteps) {
    const origin = Number(lastMark) || 0;
    const step = Number(interval) || 0;
    const cap = maxSteps || 800;
    const end = Number(now) || 0;
    if (step <= 0 || end - origin < step) return { steps: 0, nextMark: origin };
    const steps = Math.min(cap, Math.floor((end - origin) / step));
    return { steps, nextMark: origin + steps * step };
}

/** Player decisions require attention. Ordinary news and world events do not. */
function getPlayerTimeAttentionDetails(sectDecision) {
    const reasons = [];
    if (G.gameOver || G.sectSuccessionActive) reasons.push({ code: 'journey_ended', message: 'Your leadership or journey has ended.' });
    if (G.inCombat) reasons.push({ code: 'combat', message: 'Combat interrupts your activity.' });
    if (G.encounterState) reasons.push({ code: 'encounter', message: 'An encounter requires your attention.' });
    if (G._pendingTribulation || (typeof isTribulationActive === 'function' && isTribulationActive())) {
        reasons.push({ code: 'tribulation', message: 'A tribulation interrupts your activity.' });
    }
    if (typeof isTranscendencePerkPending === 'function' && isTranscendencePerkPending()) {
        reasons.push({ code: 'perk', message: 'A perk choice requires your attention.' });
    }
    if (G.sect?.pendingEvent && G.sect.pendingEvent !== sectDecision) {
        reasons.push({ code: 'sect_decision', message: 'A sect decision requires your attention.' });
    }
    if (G.ancients?.pendingBargain) reasons.push({ code: 'bargain', message: 'A bargain requires your attention.' });
    return reasons;
}

function getPlayerTimeAttention(sectDecision) {
    return getPlayerTimeAttentionDetails(sectDecision)[0]?.message ?? null;
}

function isPlayerLifespanExhausted() {
    return Number.isFinite(G.lifespanMonths) && G.ageMonths >= G.lifespanMonths
        && !(typeof isImmortal === 'function' && isImmortal());
}

function handlePlayerLifespanExhaustion() {
    if (!isPlayerLifespanExhausted() || G.gameOver || G.sectSuccessionActive) return;
    if (typeof trySectLeaderSuccessionOnDeath === 'function' && trySectLeaderSuccessionOnDeath()) return;
    G.gameOver = true;
    addLog(`💀 Your lifespan ends at ${formatYears(getPlayerLifespanMonths())}. The Dao remains unclaimed...`);
    if (typeof triggerBitterReincarnation === 'function') triggerBitterReincarnation();
}

function interruptPlayerTime(reason) {
    if (typeof stopPlayerActivity === 'function') stopPlayerActivity('interrupted', reason);
    if (typeof cancelWorldClockProject === 'function') cancelWorldClockProject(null, reason);
    if (typeof clearWorldClockStance === 'function') clearWorldClockStance(true);
    if (typeof setWorldClockPaused === 'function') setWorldClockPaused(true);
}

/** A shared world span. Callers choose whether they own the time for dedicated work. */
function advanceSharedWorldTime(months, activity, options = {}) {
    if (typeof canMutateGame === 'function' && !canMutateGame()) {
        return { elapsed: 0, batch: [], complete: false, reason: { code: 'read_only', message: 'This tab does not own the save.' } };
    }
    if (typeof assertWorldTimeAvailable === 'function') assertWorldTimeAvailable();
    if (G.seclusionActivity && options.seclusionActivity !== G.seclusionActivity) {
        return { elapsed: 0, batch: [], complete: false, reason: { code: 'busy', message: 'Seclusion takes your full attention.' } };
    }
    const initialAge = G.ageMonths;
    const initialAttention = options.allowCurrentAttention ? getPlayerTimeAttentionDetails().map(reason => reason.code) : [];
    const note = () => {
        if (isPlayerLifespanExhausted()) return { code: 'lifespan', message: 'Your lifespan has ended.' };
        if (G.gameOver || G.sectSuccessionActive) return { code: 'journey_ended', message: 'Your leadership or journey has ended.' };
        const attention = getPlayerTimeAttentionDetails(options.sectDecision)
            .find(reason => !initialAttention.includes(reason.code));
        if (attention) return attention;
        const projectBlock = typeof getWorldClockProjectStopReason === 'function' ? getWorldClockProjectStopReason() : null;
        if (projectBlock) return { code: 'project_blocked', message: projectBlock };
        const a = typeof getPlayerActivity === 'function' ? getPlayerActivity() : null;
        return (a?.invalidateIfEvicted || options.invalidateIfEvicted) && G.dwelling?.mode === 'homeless'
            ? { code: 'evicted', message: 'The rented room is gone. This practice stops.' } : null;
    };
    let batch = [];
    let reason = note();
    let cancelled = false;
    let commitCosts = options.commitCosts;
    let startFailure = null;
    const runSlice = step => {
        const existingActivity = typeof getPlayerActivity === 'function' ? getPlayerActivity() : null;
        const project = typeof getWorldClockProject === 'function' ? getWorldClockProject() : null;
        const from = G.ageMonths;
        const end = Math.min(from + step, project?.endsAtMonths ?? Infinity);
        const suppressPassive = options.skipPassiveCirculation || existingActivity || project?.id === 'focused_cultivate'
            || (typeof canRunPassiveCultivation === 'function' && !canRunPassiveCultivation());
        const assignmentEnded = () => (existingActivity && getPlayerActivity() !== existingActivity)
            || (project && getWorldClockProject() !== project);
        let passiveSupport;
        batch = batch.concat(processWorldTime(from, end, {
            activity, quiet: !!options.quiet,
            onStart: commitCosts && (() => {
                const message = commitCosts();
                commitCosts = null;
                if (!message) return true;
                startFailure = { code: 'start_rejected', message };
                return false;
            }),
            onCurrentDate: () => {
                const rent = G.dwelling?.rentPaidThroughMonth;
                if (G.dwelling?.mode === 'rent' && rent > 0 && rent <= G.ageMonths
                    && typeof tickDwellingRent === 'function') tickDwellingRent();
            },
            nextBoundary: now => {
                const lifespan = typeof isImmortal === 'function' && isImmortal() ? Infinity : (G.lifespanMonths ?? Infinity);
                const rent = G.dwelling?.mode === 'rent' ? Number(G.dwelling.rentPaidThroughMonth) : Infinity;
                const board = G.wellRing?.member ? Math.floor(now + 1e-9) + 1 : Infinity;
                const sectEvent = typeof getNextSectEventBoundary === 'function' ? getNextSectEventBoundary(now) : null;
                return Math.min(lifespan, rent > now ? rent : Infinity, board, sectEvent ?? Infinity);
            },
            onInterval: elapsed => {
                if (!suppressPassive && typeof getCultivationSupportForInterval === 'function') {
                    passiveSupport = getCultivationSupportForInterval();
                }
                const focused = existingActivity || (project?.id === 'focused_cultivate' ? project : null);
                if (focused && typeof accrueFocusedActivitySupport === 'function') {
                    accrueFocusedActivitySupport(focused, elapsed);
                }
                options.onInterval?.(elapsed);
            },
            onElapsed: elapsed => {
                if (typeof tickAlchemySupplyDecay === 'function') tickAlchemySupplyDecay(elapsed);
                if (typeof applySharedCalendarObligations === 'function') applySharedCalendarObligations();
                if (!suppressPassive && typeof tickPassiveCultivationForMonths === 'function') {
                    tickPassiveCultivationForMonths(elapsed, true, options.cultivationTrack, passiveSupport);
                }
            },
            shouldStop: () => !!note() || !!assignmentEnded()
        }) || []);
        reason = note();
        cancelled = !!assignmentEnded();
        if (reason || cancelled) return false;
        if (project && typeof tickWorldClockProjectAfterAdvance === 'function') {
            tickWorldClockProjectAfterAdvance();
            reason = note();
        }
        return !reason && G.ageMonths >= from + step - 1e-9;
    };
    if (!reason) {
        if (typeof advanceMonthsInActivitySlices === 'function') advanceMonthsInActivitySlices(months, runSlice);
        else runSlice(months);
    }
    const elapsed = G.ageMonths - initialAge;
    if (reason) {
        const a = typeof getPlayerActivity === 'function' ? getPlayerActivity() : null;
        if (a?.invalidateIfEvicted && G.dwelling?.mode === 'homeless' && !getPlayerTimeAttention()
            && !isPlayerLifespanExhausted()) {
            stopPlayerActivity('blocked', reason.message);
        } else interruptPlayerTime(reason.message);
    }
    handlePlayerLifespanExhaustion();
    if (reason && typeof saveState === 'function') saveState();
    reason = reason || startFailure;
    if (!reason && cancelled) reason = { code: 'cancelled', message: 'The activity was cancelled.' };
    if (!reason && elapsed < months - 1e-9) reason = { code: 'advance_ended', message: 'Time stopped before the activity finished.' };
    return { elapsed, batch, complete: !reason, reason };
}
