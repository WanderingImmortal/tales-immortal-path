// ============================================
// TIME-PLAYBACK.JS — Watch-mode age ticker (chronicle P1)
// Quiet years tick on screen; only events are listed.
// ============================================

const TIME_PLAYBACK_SPEEDS = [1, 3, 10];

let _playbackTimer = null;
let _playbackSpeed = 1;

function isTimePlaybackActive() {
    return !!G.seclusionActivity;
}

function clearTimePlaybackTimer() {
    if (_playbackTimer != null) {
        clearTimeout(_playbackTimer);
        _playbackTimer = null;
    }
}

/**
 * Advance months without spamming the event log (for watch-mode ticks).
 * Still runs world schedule / lifespan / gameOver.
 */
function advanceTimeQuiet(months, activity, options = {}) {
    if (months <= 0) return true;
    return advanceSharedWorldTime(months, activity, { ...options, quiet: true }).complete;
}

function msPerPlaybackYear(speed) {
    if (speed >= 10) return 90;
    if (speed >= 3) return 220;
    return 520;
}

function restoreTimePlaybackOverlay() {
    _playbackSpeed = 1;
    if (!isTimePlaybackActive()) {
        hideTimePlaybackOverlay();
        return;
    }
    showTimePlaybackOverlay();
    renderTimePlaybackOverlay();
}

function scheduleNextPlaybackTick() {
    clearTimePlaybackTimer();
    if (G.seclusionActivity?.status !== 'running') return;
    _playbackTimer = setTimeout(runPlaybackYearTick, msPerPlaybackYear(_playbackSpeed));
}

function runPlaybackYearTick() {
    const activity = G.seclusionActivity;
    if (!canMutateGame() || activity?.status !== 'running' || isCalendarSettling()) return;
    advanceSeclusionActivity(activity);
    renderTimePlaybackOverlay();
    if (typeof renderStats === 'function') renderStats();
    scheduleNextPlaybackTick();
}

function setTimePlaybackPaused(paused) {
    const activity = G.seclusionActivity;
    if (!canMutateGame() || !activity) return;
    activity.status = paused ? 'paused' : 'running';
    saveState();
    renderTimePlaybackOverlay();
    scheduleNextPlaybackTick();
}

function cycleTimePlaybackSpeed() {
    if (!canMutateGame() || !isTimePlaybackActive()) return;
    const idx = TIME_PLAYBACK_SPEEDS.indexOf(_playbackSpeed);
    _playbackSpeed = TIME_PLAYBACK_SPEEDS[(idx + 1) % TIME_PLAYBACK_SPEEDS.length];
    renderTimePlaybackOverlay();
    scheduleNextPlaybackTick();
}

function stopTimePlaybackEarly() {
    const activity = G.seclusionActivity;
    if (!canMutateGame() || !activity) return;
    checkpointCalendarSettlement(() => finishSeclusionActivity(activity, 'stopped'));
}

function showTimePlaybackOverlay() {
    const el = document.getElementById('timePlaybackOverlay');
    if (el) el.classList.add('active');
    if (typeof updatePhoneOverlayBack === 'function') updatePhoneOverlayBack();
}

function hideTimePlaybackOverlay() {
    // Pause keeps the session active. Only settlement may remove its controls.
    if (isTimePlaybackActive()) return;
    const el = document.getElementById('timePlaybackOverlay');
    if (el) el.classList.remove('active');
}

function renderTimePlaybackOverlay() {
    const st = G.seclusionActivity;
    const ageEl = document.getElementById('playbackAge');
    const progEl = document.getElementById('playbackProgress');
    const eventEl = document.getElementById('playbackEventList');
    const pauseBtn = document.getElementById('playbackPause');
    const speedBtn = document.getElementById('playbackSpeed');
    if (!st) return;

    const ageYears = Math.floor((G.ageMonths || 0) / 12);
    if (ageEl) ageEl.textContent = `Age ${ageYears}`;
    if (progEl) {
        progEl.textContent = `${st.yearsDone} / ${st.durationMonths / 12} years · ${st.label}`;
    }
    if (speedBtn) speedBtn.textContent = `${_playbackSpeed}×`;
    if (pauseBtn) pauseBtn.textContent = st.status === 'paused' ? 'Resume' : 'Pause';

    if (eventEl) {
        const events = getSeclusionHighlights(st);
        if (!events.length) {
            eventEl.innerHTML = `<p class="playback-quiet">Quiet years pass…</p>`;
        } else {
            eventEl.innerHTML = events.map(ev => {
                const age = Math.floor((ev.ageMonths || 0) / 12);
                return `<div class="playback-event">${escapePlaybackHtml(ev.emoji || '✨')} Year ${ev.year} (Age ${age}) — ${escapePlaybackHtml(ev.text)}</div>`;
            }).join('');
            eventEl.scrollTop = eventEl.scrollHeight;
        }
    }
}

function escapePlaybackHtml(text) {
    return String(text || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function showHighlightReelPopup(opts) {
    opts = opts || {};
    const popup = document.getElementById('highlightReelPopup');
    if (!popup) return;
    const title = document.getElementById('highlightReelTitle');
    const sub = document.getElementById('highlightReelSub');
    const list = document.getElementById('highlightReelList');
    if (title) title.textContent = opts.title || 'Seclusion ends';
    if (sub) sub.textContent = opts.subtitle || '';
    if (list) {
        const events = opts.events || [];
        if (!events.length) {
            list.innerHTML = `<li class="muted">Quiet years — nothing marked the calendar.</li>`;
        } else {
            list.innerHTML = events.map(ev =>
                `<li>${escapePlaybackHtml(ev.emoji || '·')} Year ${ev.year} — ${escapePlaybackHtml(ev.text)}</li>`
            ).join('');
        }
    }
    popup.dataset.reelPayload = '';
    popup._reelOnContinue = typeof opts.onContinue === 'function' ? opts.onContinue : null;
    popup.classList.add('active');
}

function closeHighlightReelPopup() {
    const popup = document.getElementById('highlightReelPopup');
    if (!popup) return;
    popup.classList.remove('active');
    const cb = popup._reelOnContinue;
    popup._reelOnContinue = null;
    if (cb) cb();
}

function bindTimePlaybackEvents() {
    document.getElementById('playbackPause')?.addEventListener('click', () => {
        const st = G.seclusionActivity;
        if (!st) return;
        setTimePlaybackPaused(st.status !== 'paused');
    });
    document.getElementById('playbackSpeed')?.addEventListener('click', () => cycleTimePlaybackSpeed());
    document.getElementById('playbackStop')?.addEventListener('click', () => stopTimePlaybackEarly());
    document.getElementById('highlightReelClose')?.addEventListener('click', () => closeHighlightReelPopup());
}
