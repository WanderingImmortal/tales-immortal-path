// ============================================
// SECLUSION-PROJECT.JS — Long seclusion + year picker (chronicle P1)
// ============================================

const SECLUSION_EVENT_TEMPLATES = [
    { emoji: '⛈️', text: 'A storm cracks the grotto roof; you reinforce the seal and hold the pattern.' },
    { emoji: '🕯️', text: 'Your breath steadies for the first time in years — denser Qi settles in the dantian.' },
    { emoji: '🦊', text: 'A spirit beast sniffs at the cave mouth and leaves you undisturbed.' },
    { emoji: '📜', text: 'An old insight surfaces mid-trance; you carve it into the stone floor before it fades.' },
    { emoji: '🩸', text: 'Inner demons stir. You sit through the night and do not rise until dawn of the next year.' },
    { emoji: '🌿', text: 'Moss claims the threshold. Outside, seasons turn without you.' },
    { emoji: '🔔', text: 'Distant temple bells reach the cave — a reminder the jianghu still moves.' },
    { emoji: '✨', text: 'For one breath, the meridian map shines complete behind your eyelids.' }
];
const SECLUSION_MONTHS_PER_YEAR = 12;
const SECLUSION_TIME_EPSILON = 1e-8;

function getSeclusionYearPresets() {
    const realm = typeof getEffectiveRealmTier === 'function' ? getEffectiveRealmTier() : (G.realmIdx || 0);
    let presets;
    if (realm <= 1) presets = [10, 20, 30];
    else if (realm <= 3) presets = [20, 50, 100];
    else presets = [50, 100, 200, 500];

    const remain = typeof getYearsRemaining === 'function' ? getYearsRemaining() : Infinity;
    if (remain !== Infinity && remain > 0) {
        presets = presets.filter(y => y < remain);
        // Always offer at least one option that fits lifespan, if any years left
        if (!presets.length && remain >= 5) {
            const clipped = Math.max(5, Math.floor(remain / 2));
            presets = [Math.min(clipped, remain - 1)].filter(y => y >= 1);
        }
    }
    return presets;
}

function getSeclusionBlockReason() {
    if (typeof getActionBlockReason === 'function') {
        const block = getActionBlockReason();
        if (block) return block;
    }
    if (typeof isTimePlaybackActive === 'function' && isTimePlaybackActive()) {
        return 'You are already in long seclusion.';
    }
    const busy = typeof getWorldClockBusyReason === 'function' ? getWorldClockBusyReason() : null;
    if (busy) return busy;
    const attention = getPlayerTimeAttention();
    if (attention) return attention;
    if (typeof getYearsRemaining === 'function' && getYearsRemaining() !== Infinity && getYearsRemaining() < 5) {
        return 'Too little lifespan left for long seclusion.';
    }
    return null;
}

function pickSeclusionEvents(yearsTarget) {
    const count = yearsTarget >= 80 ? 2 : (yearsTarget >= 20 ? (Math.random() < 0.7 ? 2 : 1) : (Math.random() < 0.5 ? 1 : 0));
    if (count <= 0 || yearsTarget < 3) return [];
    const years = new Set();
    const pool = SECLUSION_EVENT_TEMPLATES.slice();
    const events = [];
    let guard = 0;
    while (events.length < count && guard++ < 20) {
        const y = 2 + Math.floor(Math.random() * Math.max(1, yearsTarget - 2));
        if (years.has(y)) continue;
        years.add(y);
        if (!pool.length) break;
        const idx = Math.floor(Math.random() * pool.length);
        const tmpl = pool.splice(idx, 1)[0];
        events.push({ year: y, text: tmpl.text, emoji: tmpl.emoji });
    }
    return events.sort((a, b) => a.year - b.year);
}

function applySeclusionYearGains(yearFraction = 1, partial = false, support, track) {
    if (typeof runCultivateSession !== 'function') return;
    // Quiet growth — a fraction of a normal cultivate, no spam logs
    const prevDefer = G._deferringLogs;
    const prevQuiet = G._quietTime;
    G._deferringLogs = true;
    G._quietTime = true;
    try {
        runCultivateSession({
            extraMult: 0.22,
            yieldScale: yearFraction,
            track,
            sectCultivationMult: support?.sectMult,
            circulationOnly: partial,
            logPrefix: 'Seclusion',
            silent: true
        });
        if (typeof applySeclusionYearBandProgress === 'function') {
            applySeclusionYearBandProgress(yearFraction, support?.mult, track);
        }
    } finally {
        G._deferringLogs = prevDefer;
        G._quietTime = prevQuiet;
    }
}

function openSeclusionPicker() {
    const block = getSeclusionBlockReason();
    if (block) {
        addLog(`🗻 ${block}`);
        fullRender();
        return;
    }
    const popup = document.getElementById('seclusionPickerPopup');
    const list = document.getElementById('seclusionPresetList');
    const hint = document.getElementById('seclusionPickerHint');
    if (!popup || !list) return;
    const presets = getSeclusionYearPresets();
    const remain = typeof getYearsRemaining === 'function' ? getYearsRemaining() : Infinity;
    if (hint) {
        hint.textContent = remain === Infinity
            ? 'Choose how many years to close the grotto.'
            : `About ${remain} years of lifespan remain. Quiet years will not clutter your diary.`;
    }
    if (!presets.length) {
        list.innerHTML = `<p class="sect-hint">No safe seclusion length fits your remaining years.</p>`;
    } else {
        list.innerHTML = presets.map(y =>
            `<button type="button" class="seclusion-preset-btn" data-seclusion-years="${y}">🗻 ${y} years</button>`
        ).join('');
        list.querySelectorAll('[data-seclusion-years]').forEach(btn => {
            btn.addEventListener('click', function() {
                const years = parseInt(this.dataset.seclusionYears, 10);
                popup.classList.remove('active');
                startSeclusionProject(years);
            });
        });
    }
    popup.classList.add('active');
}

function startSeclusionProject(years) {
    if (!canMutateGame()) return false;
    const block = getSeclusionBlockReason();
    if (block) {
        addLog(`🗻 ${block}`);
        fullRender();
        return false;
    }
    years = Math.max(1, Math.floor(years || 10));
    const remain = typeof getYearsRemaining === 'function' ? getYearsRemaining() : Infinity;
    if (remain !== Infinity) years = Math.min(years, Math.max(1, remain - 1));

    const activity = {
        id: 'long_seclusion',
        label: 'Long seclusion',
        target: getFocusTrack(),
        runId: typeof ensureRunId === 'function' ? ensureRunId() : G.runId ?? null,
        leaderGeneration: G.sect?.leaderGeneration || 1,
        status: 'running',
        startedAtMonths: G.ageMonths,
        durationMonths: years * SECLUSION_MONTHS_PER_YEAR,
        elapsedMonths: 0,
        settledMonths: 0,
        yearsDone: 0,
        cultivationSupport: {},
        events: pickSeclusionEvents(years)
    };
    checkpointCalendarSettlement(() => {
        clearWorldClockStance(true);
        setWorldClockPaused(true);
        G.seclusionActivity = activity;
        return true;
    });
    restoreTimePlaybackOverlay();
    scheduleNextPlaybackTick();
    return true;
}

function isSeclusionOwner(activity) {
    return activity.runId === (G.runId ?? null)
        && activity.leaderGeneration === (G.sect?.leaderGeneration || 1);
}

function getSeclusionHighlights(activity) {
    return activity.events.filter(event => event.year <= activity.yearsDone).map(event => ({
        ...event,
        ageMonths: activity.startedAtMonths + event.year * SECLUSION_MONTHS_PER_YEAR
    }));
}

function recoverLoadedSeclusion() {
    const activity = G.seclusionActivity;
    if (!activity) return;
    const { id, target, durationMonths, startedAtMonths, elapsedMonths, settledMonths,
        yearsDone, status, cultivationSupport, events } = activity;
    const unsettled = elapsedMonths - settledMonths;
    const sampled = cultivationSupport?.months ?? 0;
    if (id !== 'long_seclusion' || !isSeclusionOwner(activity)
        || !['dantian', 'vessel', 'spirit'].includes(target) || !['paused', 'running'].includes(status)
        || ![startedAtMonths, elapsedMonths, settledMonths, durationMonths].every(Number.isFinite)
        || !Number.isInteger(yearsDone) || yearsDone < 0 || settledMonths !== yearsDone * SECLUSION_MONTHS_PER_YEAR
        || unsettled < 0 || unsettled >= SECLUSION_MONTHS_PER_YEAR || elapsedMonths >= durationMonths
        || durationMonths % SECLUSION_MONTHS_PER_YEAR !== 0
        || Math.abs(G.ageMonths - startedAtMonths - elapsedMonths) > SECLUSION_TIME_EPSILON
        || !Number.isFinite(sampled) || Math.abs(sampled - unsettled) > SECLUSION_TIME_EPSILON
        || (sampled > 0 && !['weighted', 'sect', 'combined'].every(key => Number.isFinite(cultivationSupport[key])))
        || !Array.isArray(events) || events.some(event => !Number.isInteger(event?.year)
            || typeof event.text !== 'string' || typeof event.emoji !== 'string')
        || G.worldClock?.project || G.playerActivity) {
        G.seclusionActivity = null;
        return;
    }
    activity.status = 'paused';
    G.worldClock.paused = true;
    const interruption = getPlayerTimeAttentionDetails()[0];
    if (interruption) {
        checkpointCalendarSettlement(() => finishSeclusionActivity(activity, 'interrupted', interruption));
    }
}

function advanceSeclusionActivity(activity, budgetMonths = SECLUSION_MONTHS_PER_YEAR) {
    if (!canMutateGame() || G.seclusionActivity !== activity || activity.status !== 'running'
        || !isSeclusionOwner(activity) || !(budgetMonths > 0)) return;
    checkpointCalendarSettlement(() => {
        const toYearEnd = SECLUSION_MONTHS_PER_YEAR - (activity.elapsedMonths - activity.settledMonths);
        const months = Math.min(budgetMonths, toYearEnd);
        const result = advanceSharedWorldTime(months, activity.label, {
            quiet: true,
            skipPassiveCirculation: true,
            seclusionActivity: activity,
            onInterval: elapsed => recordCultivationSupport(activity.cultivationSupport, elapsed)
        });
        activity.elapsedMonths += result.elapsed;
        if (G.gameOver || G.sectSuccessionActive || !isSeclusionOwner(activity)) {
            return finishSeclusionActivity(activity, 'death', result.reason);
        }
        if (!result.complete) return finishSeclusionActivity(activity, 'interrupted', result.reason);
        if (months >= toYearEnd) {
            const support = getRecordedCultivationSupport(activity.cultivationSupport);
            applySeclusionYearGains(1, false, support, activity.target);
            activity.yearsDone++;
            activity.settledMonths = activity.yearsDone * SECLUSION_MONTHS_PER_YEAR;
            activity.elapsedMonths = activity.settledMonths;
            activity.cultivationSupport = {};
            if (activity.settledMonths >= activity.durationMonths) return finishSeclusionActivity(activity, 'complete');
        }
        return result.elapsed > 0;
    });
}

function finishSeclusionActivity(activity, reason, interruption) {
    if (G.seclusionActivity !== activity) return false;
    const unsettled = activity.elapsedMonths - activity.settledMonths;
    if (reason !== 'death' && unsettled > SECLUSION_TIME_EPSILON) {
        const support = getRecordedCultivationSupport(activity.cultivationSupport);
        applySeclusionYearGains(Math.min(1, unsettled / SECLUSION_MONTHS_PER_YEAR), true, support, activity.target);
    }
    G.seclusionActivity = null;
    clearTimePlaybackTimer();
    hideTimePlaybackOverlay();
    if (typeof updatePhoneOverlayBack === 'function') updatePhoneOverlayBack();
    finishSeclusionProject(activity, reason, interruption);
    return true;
}

function finishSeclusionProject(activity, reason, interruption) {
    const duration = formatDuration(activity.elapsedMonths);
    const startY = Math.floor(activity.startedAtMonths / 12);
    const endY = Math.floor((G.ageMonths || 0) / 12);
    const events = getSeclusionHighlights(activity);

    let subtitle = `${duration} in seclusion (Age ${startY}–${endY}).`;
    if (reason === 'stopped') subtitle += ' You emerged early.';
    if (reason === 'death') subtitle += ' Lifespan ended in the grotto.';
    if (reason === 'interrupted') subtitle += ' An interruption ended your retreat.';

    if (typeof appendQuestJournalEntry === 'function') {
        const beats = events.length
            ? events.map(e => `Year ${e.year}: ${e.text}`).join(' ')
            : 'The years passed without a mark worth carving.';
        appendQuestJournalEntry({
            kind: 'seclusion',
            emoji: '🗻',
            title: reason === 'complete' ? `Seclusion — ${duration}` : `Early emergence — ${duration}`,
            objective: `Age ${startY}–${endY}. ${beats}`,
            status: 'complete',
            endReason: reason,
            interruption: interruption?.code ?? null
        });
    }

    const logHtml = reason !== 'complete'
        ? `<u><b>🗻 Seclusion ends after ${duration}</b></u> (Age ${startY}→${endY}).`
        : `<u><b>🗻 Seclusion complete — ${duration}</b></u> (Age ${startY}→${endY}).`;
    addLog({ html: logHtml, cls: 'log-seclusion-done' });

    if ((reason === 'complete' || reason === 'stopped') && typeof showHighlightReelPopup === 'function') {
        showHighlightReelPopup({
            title: reason === 'stopped' ? '🗻 You emerge' : '🗻 Seclusion ends',
            subtitle,
            events,
            onContinue: () => {
                if (typeof triggerTutorial === 'function') triggerTutorial('first_cultivate');
                fullRender();
            }
        });
    }
    fullRender();
}

function actionLongSeclusion() {
    openSeclusionPicker();
}

function bindSeclusionProjectEvents() {
    document.getElementById('btnLongSeclusion')?.addEventListener('click', () => {
        if (typeof actionLongSeclusion === 'function') actionLongSeclusion();
    });
    document.getElementById('seclusionPickerClose')?.addEventListener('click', () => {
        document.getElementById('seclusionPickerPopup')?.classList.remove('active');
    });
}
