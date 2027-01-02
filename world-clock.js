// ============================================
// WORLD-CLOCK.JS — Living soft-real-time calendar
// Design: docs/ideas/world-clock-continuous.md (Phase 1–2)
// ============================================

const WORLD_CLOCK_WEEK_MONTHS = 0.25; // 4 weeks per month
const WORLD_CLOCK_RENT_WARN_MONTHS = 3;
const WORLD_CLOCK_SPEEDS = {
    slow: { id: 'slow', label: 'Slow', msPerWeek: 8000 },
    normal: { id: 'normal', label: 'Normal', msPerWeek: 5000 },
    fast: { id: 'fast', label: 'Fast', msPerWeek: 2500 }
};

let _worldClockTimer = null;
let _worldClockAccumMs = 0;
let _worldClockLastTs = 0;
let _worldClockBlurred = false;

function ensureWorldClockState() {
    if (!G.worldClock) {
        G.worldClock = {
            paused: true,
            speed: 'normal',
            lastDigestMonth: null,
            stance: null,
            project: null,
            rentWarnRunway: null,
            activity: null
        };
    }
    if (G.worldClock.paused == null) G.worldClock.paused = true;
    if (!WORLD_CLOCK_SPEEDS[G.worldClock.speed]) G.worldClock.speed = 'normal';
    if (G.worldClock.lastDigestMonth == null) {
        G.worldClock.lastDigestMonth = Math.floor(G.ageMonths || 0);
    }
    if (G.worldClock.stance === undefined) G.worldClock.stance = null;
    if (G.worldClock.project === undefined) G.worldClock.project = null;
    if (G.worldClock.rentWarnRunway === undefined) G.worldClock.rentWarnRunway = null;
}

function getWorldClockSpeedDef() {
    ensureWorldClockState();
    return WORLD_CLOCK_SPEEDS[G.worldClock.speed] || WORLD_CLOCK_SPEEDS.normal;
}

/** Player wants the calendar running (may still be hard-frozen). */
function isWorldClockPlayRequested() {
    ensureWorldClockState();
    return !G.worldClock.paused;
}

function isWorldClockHardFrozen() {
    if (typeof G === 'undefined' || !G) return true;
    if (getPlayerTimeAttention()) return true;
    if (typeof isTribulationActive === 'function' && isTribulationActive()) return true;
    if (typeof isTimePlaybackActive === 'function' && isTimePlaybackActive()) return true;
    if (typeof isTranscendencePerkPending === 'function' && isTranscendencePerkPending()) return true;

    const game = document.getElementById('game-screen');
    if (!game || game.style.display === 'none') return true;

    const creation = document.getElementById('creation-screen');
    if (creation && creation.style.display !== 'none') return true;

    if (_worldClockBlurred) return true;

    // Practice / workshop chambers are not blocking menus — stances & calendar keep ticking.
    const clockOkOverlays = new Set([
        'timePlaybackOverlay',
        'qiChamberOverlay',
        'bodyChamberOverlay',
        'soulChamberOverlay',
        'cultivationHubOverlay',
        'alchemyChamberOverlay',
        'forgeChamberOverlay'
    ]);
    const overlays = document.querySelectorAll('.popup-overlay.active');
    for (const el of overlays) {
        if (clockOkOverlays.has(el.id)) continue;
        return true;
    }
    return false;
}

/** Clock is actively advancing age. */
function isWorldClockLive() {
    return isWorldClockPlayRequested() && !isWorldClockHardFrozen();
}

function getWorldClockProject() {
    ensureWorldClockState();
    return G.worldClock.project || null;
}

function getWorldClockStance() {
    ensureWorldClockState();
    return G.worldClock.stance || null;
}

/** Lock reason while a timed project (transit / job / seek) is running. */
function getWorldClockBusyReason() {
    const journey = typeof getSuccessorJourneyBlockReason === 'function' ? getSuccessorJourneyBlockReason() : null;
    if (journey) return journey;
    const p = getWorldClockProject();
    if (p) {
        if (p.kind === 'transit') return `You are traveling — ${p.label || 'on the road'}.`;
        if (p.kind === 'job') return `You are working — ${p.label || 'on a job'}.`;
        if (p.kind === 'seek') return `You are seeking a fight.`;
        return `You are busy — ${p.label || 'occupied'}.`;
    }
    const activity = typeof getPlayerActivity === 'function' ? getPlayerActivity() : null;
    if (activity) return `${activity.label} is in progress — cancel it on the calendar bar first.`;
    return null;
}

function getWorldClockActivityLabel() {
    ensureWorldClockState();
    const activity = typeof getPlayerActivity === 'function' ? getPlayerActivity() : null;
    if (activity?.label) return activity.label;
    const p = G.worldClock.project;
    if (p?.label) return p.label;
    const s = G.worldClock.stance;
    if (s === 'explore') return 'Exploring';
    return '';
}

function clearWorldClockStance(silent) {
    ensureWorldClockState();
    if (!G.worldClock.stance) return;
    const was = G.worldClock.stance;
    G.worldClock.stance = null;
    if (!silent && typeof addLog === 'function') {
        if (was === 'explore') addLog('🌿 You stop exploring.');
    }
}

function setWorldClockStance(stanceId) {
    ensureWorldClockState();
    const busy = getWorldClockBusyReason();
    if (busy) {
        if (typeof addLog === 'function') addLog(`🔒 ${busy}`);
        return false;
    }
    if (G.worldClock.stance === stanceId) {
        clearWorldClockStance(false);
        renderWorldClockBar();
        if (typeof saveState === 'function') saveState();
        return true;
    }
    G.worldClock.stance = stanceId;
    if (typeof addLog === 'function') {
        if (stanceId === 'explore') addLog('🌿 You begin foraging the wilds — finds drip each week while the calendar runs.');
    }
    renderWorldClockBar();
    if (typeof saveState === 'function') saveState();
    return true;
}

function startWorldClockProject(spec) {
    ensureWorldClockState();
    if (G.worldClock.project) {
        if (typeof addLog === 'function') addLog(`🔒 ${getWorldClockBusyReason()}`);
        return false;
    }
    if (typeof getPlayerActivity === 'function' && getPlayerActivity()) {
        if (typeof addLog === 'function') addLog(`🔒 ${getWorldClockBusyReason()}`);
        return false;
    }
    if (getPlayerTimeAttention() || isPlayerLifespanExhausted() || (typeof isTimePlaybackActive === 'function' && isTimePlaybackActive())) return false;
    const duration = Math.max(WORLD_CLOCK_WEEK_MONTHS, Number(spec.durationMonths) || WORLD_CLOCK_WEEK_MONTHS);
    clearWorldClockStance(true);
    G.worldClock.project = {
        id: spec.id,
        kind: spec.kind || 'project',
        label: spec.label || 'Busy',
        startedAtMonths: G.ageMonths || 0,
        endsAtMonths: (G.ageMonths || 0) + duration,
        payload: spec.payload || null
    };
    if (typeof addLog === 'function' && spec.startLog) addLog(spec.startLog);
    renderWorldClockBar();
    if (typeof saveState === 'function') saveState();
    return true;
}

function clearWorldClockProject(silent) {
    ensureWorldClockState();
    G.worldClock.project = null;
    if (!silent) renderWorldClockBar();
}

function cancelWorldClockProject(projectId, cancelLog) {
    const project = getWorldClockProject();
    if (!project || (projectId && project.id !== projectId)) return false;
    clearWorldClockProject(true);
    if (cancelLog && typeof addLog === 'function') addLog(cancelLog);
    renderWorldClockBar();
    if (typeof saveState === 'function') saveState();
    return true;
}

function completeWorldClockProject() {
    ensureWorldClockState();
    const p = G.worldClock.project;
    if (!p) return;
    clearWorldClockProject(true);
    if (p.id === 'fight_seek') {
        if (typeof addLog === 'function') addLog('⚔️ A worthy opponent answers your challenge.');
        try {
            if (typeof startCombat === 'function') startCombat();
        } catch (err) {
            console.error('fight_seek complete failed', err);
            if (typeof addLog === 'function') addLog('⚔️ Combat failed to start.');
        }
    } else if (p.id === 'travel' && typeof finishWorldClockTravel === 'function') {
        finishWorldClockTravel(p.payload || {});
    } else if (p.id === 'threshold_job' && typeof finishThresholdJobProject === 'function') {
        finishThresholdJobProject(p.payload?.jobId);
    } else if (p.id === 'focused_cultivate' && typeof finishFocusedCultivateProject === 'function') {
        const support = typeof getRecordedCultivationSupport === 'function'
            ? getRecordedCultivationSupport(p.cultivationSupport) : undefined;
        finishFocusedCultivateProject(support);
    }
    renderWorldClockBar();
    if (typeof fullRender === 'function') fullRender();
    else if (typeof saveState === 'function') saveState();
}

function getWorldClockProjectStopReason() {
    if (getWorldClockProject()?.id !== 'threshold_job') return null;
    if (typeof getThresholdJobFacilityBlock === 'function') return getThresholdJobFacilityBlock();
    return null;
}

function tickWorldClockProjectAfterAdvance() {
    if (getPlayerTimeAttention() || isPlayerLifespanExhausted() || getWorldClockProjectStopReason()) return;
    const p = getWorldClockProject();
    if (!p) return;
    if ((G.ageMonths || 0) + 1e-9 >= p.endsAtMonths) {
        completeWorldClockProject();
    }
}

function tickWorldClockStanceWeek() {
    const stance = getWorldClockStance();
    if (stance === 'explore' && typeof runExploreStanceWeek === 'function') {
        runExploreStanceWeek();
    }
}

function emitWorldClockMonthlyDigest() {
    ensureWorldClockState();
    const monthFloor = Math.floor(G.ageMonths || 0);
    if (monthFloor <= (G.worldClock.lastDigestMonth || 0)) return;
    G.worldClock.lastDigestMonth = monthFloor;
    const age = typeof formatYears === 'function' ? formatYears(getPlayerAgeMonths()) : `${G.ageMonths}m`;
    const busy = getWorldClockActivityLabel();
    const tail = busy ? ` (${busy})` : '';
    if (typeof addLog === 'function') {
        addLog(`⏳ A month passes. Age ${age}.${tail}`);
    }
    if (typeof saveState === 'function') saveState();
}

function maybeWarnDwellingRentRunway() {
    if (typeof G === 'undefined' || !G?.dwelling || G.dwelling.mode !== 'rent') return;
    const cost = (typeof THRESHOLD_RENT !== 'undefined' && THRESHOLD_RENT.cost) || 8;
    const runway = Math.floor((G.stones || 0) / cost);
    ensureWorldClockState();
    if (runway > WORLD_CLOCK_RENT_WARN_MONTHS) {
        G.worldClock.rentWarnRunway = null;
        return;
    }
    if (G.worldClock.rentWarnRunway === runway) return;
    G.worldClock.rentWarnRunway = runway;
    if (typeof addLog === 'function') {
        if (runway <= 0) {
            addLog('🏠 Rent warning — you cannot cover another month.');
        } else {
            addLog(`🏠 Rent warning — stones cover about ${runway} more month${runway === 1 ? '' : 's'} of upkeep.`);
        }
    }
}

function setWorldClockPaused(paused) {
    ensureWorldClockState();
    G.worldClock.paused = !!paused;
    _worldClockAccumMs = 0;
    _worldClockLastTs = 0;
    renderWorldClockBar();
    if (typeof saveState === 'function') saveState();
}

function toggleWorldClockPaused() {
    ensureWorldClockState();
    setWorldClockPaused(!G.worldClock.paused);
}

function setWorldClockSpeed(speedId) {
    ensureWorldClockState();
    if (!WORLD_CLOCK_SPEEDS[speedId]) return;
    G.worldClock.speed = speedId;
    _worldClockAccumMs = 0;
    renderWorldClockBar();
    if (typeof saveState === 'function') saveState();
}

function formatWorldClockAge(months) {
    const m = Math.max(0, Number(months) || 0);
    const years = Math.floor(m / 12);
    const rem = Math.floor(m % 12);
    if (rem === 0) return `${years}y`;
    return `${years}y ${rem}m`;
}

function renderWorldClockBar() {
    ensureWorldClockState();
    const bar = document.getElementById('worldClockBar');
    if (!bar) return;

    const onGame = document.getElementById('game-screen')?.style.display !== 'none';
    bar.hidden = !onGame;
    if (!onGame) return;

    const playBtn = document.getElementById('worldClockPlayPause');
    const ageEl = document.getElementById('worldClockAge');
    const actEl = document.getElementById('worldClockActivity');
    const hard = isWorldClockHardFrozen();
    const play = isWorldClockPlayRequested();

    if (playBtn) {
        if (!play) {
            playBtn.textContent = '▶ Play';
            playBtn.title = 'Resume the living calendar (Space)';
            playBtn.setAttribute('aria-pressed', 'false');
        } else if (hard) {
            playBtn.textContent = '⏸ Held';
            playBtn.title = 'Play is on, but combat/menus freeze the calendar';
            playBtn.setAttribute('aria-pressed', 'true');
        } else {
            playBtn.textContent = '⏸ Pause';
            playBtn.title = 'Pause the living calendar (Space)';
            playBtn.setAttribute('aria-pressed', 'true');
        }
    }

    if (ageEl) ageEl.textContent = formatWorldClockAge(getPlayerAgeMonths());
    if (typeof renderPlayerActivityPanel === 'function') renderPlayerActivityPanel(hard);
    const label = getWorldClockActivityLabel();
    if (actEl) {
        actEl.textContent = label || '';
        actEl.hidden = !label;
        actEl.title = label || '';
    }

    bar.querySelectorAll('[data-clock-speed]').forEach(btn => {
        const active = btn.dataset.clockSpeed === G.worldClock.speed;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-pressed', String(active));
    });

    bar.classList.toggle('world-clock-live', isWorldClockLive());
    bar.classList.toggle('world-clock-paused', !play);
    bar.classList.toggle('world-clock-held', play && hard);
    bar.classList.toggle('world-clock-busy', !!getWorldClockProject());

    const stance = getWorldClockStance();
    const exploring = stance === 'explore';
    const exploreBtn = document.getElementById('btnExplore');
    if (exploreBtn) {
        exploreBtn.classList.toggle('action-stance-on', exploring);
        exploreBtn.textContent = exploring ? '🛑 Stop Exploring' : '🌿 Explore';
        exploreBtn.title = exploring
            ? 'Stop exploring (works while the calendar is paused)'
            : 'Toggle forage stance — weekly finds while calendar runs';
    }

    const project = getWorldClockProject();
    const seekingFight = project?.id === 'fight_seek';
    const fightBtn = document.getElementById('btnCombat');
    if (fightBtn) {
        fightBtn.classList.toggle('action-stance-on', seekingFight);
        fightBtn.textContent = seekingFight ? '🛑 Stop Seeking' : '⚔️ Fight';
        fightBtn.title = seekingFight
            ? 'Stop seeking a fight (works while the calendar is paused)'
            : '1 week seek · then battle';
    }
    if (typeof renderPhoneCalendar === 'function') {
        renderPhoneCalendar({ play, hard, blurred: _worldClockBlurred, label, exploring, seekingFight, project });
    }
}

function flushWorldClockWeek() {
    if (!canMutateGame() || !isWorldClockLive()) return false;
    let keepPlaying = false;
    checkpointCalendarSettlement(() => {
        const from = G.ageMonths;
        const activeWork = getWorldClockProject() || getWorldClockStance()
            || (typeof getPlayerActivity === 'function' && getPlayerActivity());
        keepPlaying = settleWorldClockWeek();
        return !!activeWork && G.ageMonths > from;
    });
    return keepPlaying;
}

function settleWorldClockWeek() {
    const activity = getWorldClockActivityLabel() || 'Living calendar';
    // A legacy save may contain a project already due at the current age.
    tickWorldClockProjectAfterAdvance();
    if (!isWorldClockLive()) return false;
    const project = getWorldClockProject();
    const months = project ? Math.min(WORLD_CLOCK_WEEK_MONTHS, project.endsAtMonths - G.ageMonths) : WORLD_CLOCK_WEEK_MONTHS;
    const dedicated = project || (typeof getPlayerActivity === 'function' && getPlayerActivity());
    const ok = advanceTimeQuiet(months, activity);

    maybeWarnDwellingRentRunway();
    if (ok && !dedicated && isWorldClockLive()) {
        tickWorldClockStanceWeek();
        if (getWorldClockStance() === 'explore' && typeof refreshPhoneInventory === 'function') refreshPhoneInventory();
    }
    emitWorldClockMonthlyDigest();

    if (typeof renderStatus === 'function') renderStatus();
    renderWorldClockBar();

    if (!ok || G.gameOver) {
        setWorldClockPaused(true);
        if (typeof fullRender === 'function') fullRender();
        return false;
    }
    return true;
}

function worldClockFrame(ts) {
    if (!canMutateGame()) return;
    _worldClockTimer = requestAnimationFrame(worldClockFrame);
    const attention = getPlayerTimeAttention();
    if (attention && (getWorldClockBusyReason() || getWorldClockStance())) {
        checkpointCalendarSettlement(() => interruptPlayerTime(attention));
    }
    if (!isWorldClockLive()) {
        _worldClockLastTs = 0;
        _worldClockAccumMs = 0;
        return;
    }
    if (!_worldClockLastTs) {
        _worldClockLastTs = ts;
        return;
    }
    const dt = ts - _worldClockLastTs;
    _worldClockLastTs = ts;
    if (dt < 0 || dt > 5000) return;

    _worldClockAccumMs += dt;
    const msPerWeek = getWorldClockSpeedDef().msPerWeek;
    let safety = 0;
    while (_worldClockAccumMs >= msPerWeek && safety < 4) {
        _worldClockAccumMs -= msPerWeek;
        safety += 1;
        if (!flushWorldClockWeek()) break;
    }
}

function startWorldClockLoop() {
    if (_worldClockTimer != null) return;
    _worldClockTimer = requestAnimationFrame(worldClockFrame);
}

function stopWorldClockLoop() {
    if (_worldClockTimer != null) {
        cancelAnimationFrame(_worldClockTimer);
        _worldClockTimer = null;
    }
    _worldClockLastTs = 0;
    _worldClockAccumMs = 0;
}

function initWorldClockUi() {
    ensureWorldClockState();
    const playBtn = document.getElementById('worldClockPlayPause');
    playBtn?.addEventListener('click', () => toggleWorldClockPaused());

    document.querySelectorAll('[data-clock-speed]').forEach(btn => {
        btn.addEventListener('click', () => setWorldClockSpeed(btn.dataset.clockSpeed));
    });

    document.addEventListener('keydown', (ev) => {
        if (ev.code !== 'Space' && ev.key !== ' ') return;
        const tag = (ev.target && ev.target.tagName) || '';
        if (tag === 'INPUT' || tag === 'TEXTAREA' || ev.target?.isContentEditable) return;
        if (ev.target.closest?.('[role="dialog"] button')) return;
        if (typeof isPhoneWorkspaceMounted === 'function' && isPhoneWorkspaceMounted() &&
            ev.target.closest?.('button, select, summary, [role="button"]')) return;
        const game = document.getElementById('game-screen');
        if (!game || game.style.display === 'none') return;
        ev.preventDefault();
        toggleWorldClockPaused();
    });

    window.addEventListener('blur', () => {
        if (!canMutateGame()) return;
        _worldClockBlurred = true;
        renderWorldClockBar();
    });
    window.addEventListener('focus', () => {
        if (!canMutateGame()) return;
        _worldClockBlurred = false;
        _worldClockLastTs = 0;
        renderWorldClockBar();
    });

    startWorldClockLoop();
    if (typeof initPlayerActivityUi === 'function') initPlayerActivityUi();
    renderWorldClockBar();
}

/** Call when entering the game screen — always start paused. */
function resetWorldClockForGameStart() {
    ensureWorldClockState();
    G.worldClock.paused = true;
    G.worldClock.lastDigestMonth = Math.floor(G.ageMonths || 0);
    // Keep stance/project across reload so mid-job/travel survives — but start paused.
    _worldClockAccumMs = 0;
    _worldClockLastTs = 0;
    renderWorldClockBar();
}

/**
 * Spend action months — or skip for free/instant actions.
 * opts.free: always 0 cost (instant interactions)
 */
function spendActionMonths(months, activity, opts) {
    opts = opts || {};
    return typeof advanceTime === 'function'
        ? advanceTime(months, activity, opts)
        : true;
}
