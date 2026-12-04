// Shared realm controls for the three cultivation chambers.

function getActiveChamberTrack() {
    if (G.inQiChamber) return 'dantian';
    if (G.inBodyChamber) return 'vessel';
    if (G.inSoulChamber) return 'spirit';
    return null;
}

function refreshActiveCultivationChamber() {
    if (G.inBodyChamber) renderBodyChamberUI();
    else if (G.inQiChamber) renderChamberUI();
    else if (G.inSoulChamber) renderSoulChamberUI();
}

function getTrackSealBreakLabels(track, realmIdx) {
    const bodyActions = track === 'vessel' ? BODY_VESSEL_REALM_CHAMBER_ACTIONS[realmIdx] : null;
    return bodyActions || {
        sealLabel: getPathCapstone(realmIdx, track).settledAction,
        breakLabel: 'Break Through',
        breakEmoji: '🌀'
    };
}

function getTrackBreakthroughBlockReason(track) {
    const idx = getTrackRealmIdx(track);
    if (getNextRealm(track) === 'MAX') return 'This path is already at its final realm.';

    if (track === 'vessel') {
        if (!canVesselTrackBreakthrough()) return getVesselTrackBreakthroughBlockReason();
    } else if (track === 'spirit') {
        if (!canSpiritTrackBreakthrough()) return getSpiritTrackBreakthroughBlockReason();
    } else if (isQiCondensationRealm(track)) {
        if (!hasQcBandBreakthroughReady(track)) return 'Gather Qi until Late Qi Condensation.';
    } else if (!isTrackRealmConsolidated(track, idx)) {
        return getConsolidationBlockReason(track);
    }
    return isRealmBlockedByTalent(idx + 1) ? getTalentRealmCapMessage() : null;
}

function canBreakthroughToNextRealm(track = getFocusTrack()) {
    return !getTrackBreakthroughBlockReason(track);
}

function getReadyBreakthroughTracks() {
    return CULTIVATION_TRACKS.filter(track => canBreakthroughToNextRealm(track));
}

function getChamberActionAllowOpts(track) {
    return {
        allowBodyChamber: track === 'vessel',
        allowSoulChamber: track === 'spirit',
        allowQiChamber: track === 'dantian'
    };
}

function renderChamberTrackRealmSteps(panel, track) {
    if (!panel) return;

    const idx = getTrackRealmIdx(track);
    const progress = getConsolidationProgressSummary(track);
    const labels = getTrackSealBreakLabels(track, idx);
    const actionBlock = getActionBlockReason(getChamberActionAllowOpts(track));
    const breakBlock = getTrackBreakthroughBlockReason(track);
    const wrap = document.createElement('div');
    wrap.className = 'chamber-track-realm-steps body-chamber-realm-steps';

    const status = document.createElement('p');
    status.className = 'body-chamber-sub-hint';
    status.textContent = [
        progress.progressText,
        isQiCondensationRealm(track) ? '' : progress.label,
        breakBlock ? '' : 'Breakthrough ready'
    ].filter(Boolean).join(' · ');
    wrap.appendChild(status);

    function appendAction(label, hint, blocked, onClick) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'body-chamber-action-btn body-chamber-realm-step-btn';
        button.disabled = !!blocked;
        button.innerHTML = `<span class="body-action-label">${label}</span>`
            + `<span class="body-action-meta">${hint}</span>`;
        button.addEventListener('click', onClick);
        wrap.appendChild(button);
    }

    if (!isQiCondensationRealm(track) && !progress.consolidated && (track !== 'spirit' || !canSpiritTrackBreakthrough())) {
        const sealBlock = actionBlock || getSealProgressBlockReason(track);
        appendAction(`🏛️ ${labels.sealLabel}`, sealBlock || 'Seal this realm', sealBlock, () => actionConsolidate(track));
    }
    if (getNextRealm(track) !== 'MAX') {
        appendAction(`${labels.breakEmoji} ${labels.breakLabel}`,
            actionBlock || breakBlock || `Advance to ${getNextRealm(track)}`,
            actionBlock || breakBlock, () => openBreakthrough(track));
    } else if (track === 'dantian' && typeof openTrueReincarnationChoice === 'function') {
        appendAction('☸️ True Reincarnation', actionBlock || 'Begin a new life', actionBlock, openTrueReincarnationChoice);
    }

    panel.appendChild(wrap);
}

function setActionButtonHidden(btn, hide) {
    if (!btn) return;
    btn.hidden = !!hide;
    btn.classList.toggle('action-realm-hidden', !!hide);
    if (hide) {
        btn.setAttribute('aria-hidden', 'true');
        btn.style.setProperty('display', 'none', 'important');
    } else {
        btn.removeAttribute('aria-hidden');
        btn.style.removeProperty('display');
    }
    const wrap = btn.closest('.action-with-help');
    if (wrap) {
        wrap.hidden = !!hide;
        wrap.classList.toggle('action-realm-hidden', !!hide);
        if (hide) wrap.style.setProperty('display', 'none', 'important');
        else wrap.style.removeProperty('display');
    }
}

function applyCultivationActionUi() {
    const inChamber = !!getActiveChamberTrack();
    setActionButtonHidden(document.getElementById('btnMeridian'), isQiCondensationRealm('dantian'));
    const seal = document.getElementById('btnConsolidate');
    const sealTracks = CULTIVATION_TRACKS.filter(track => canSealAtCurrentProgress(track));
    setActionButtonHidden(seal, inChamber || !sealTracks.length);
    if (seal) {
        seal.disabled = !!getActionBlockReason();
        seal.textContent = sealTracks.length === 1
            ? getPathCapstone(undefined, sealTracks[0]).button
            : '🏛️ Seal';
    }
    const sealHelp = document.getElementById('helpConsolidate');
    if (sealHelp) sealHelp.hidden = inChamber || !sealTracks.length;

    const breakthrough = document.getElementById('btnBreakthrough');
    setActionButtonHidden(breakthrough, inChamber);
    if (!breakthrough) return;
    const ready = getReadyBreakthroughTracks();
    const block = getActionBlockReason();
    const reincarnate = !ready.length && getNextRealm('dantian') === 'MAX';
    breakthrough.disabled = !!block || (!ready.length && !reincarnate);
    breakthrough.classList.toggle('action-locked', breakthrough.disabled);
    breakthrough.textContent = reincarnate ? '🌀 True Reincarnation'
        : ready.length === 1 ? `🌀 Break (${CULTIVATION_TRACK_LABELS[ready[0]]})` : '🌀 Break';
    setHoverTooltip(breakthrough, block || (reincarnate ? 'Choose whether to begin a new life.' : ready.length > 1
        ? 'Choose a ready path in Three Refinements.'
        : ready.length === 1 ? `Advance to ${getNextRealm(ready[0])}.` : 'See each path’s next step in Three Refinements.'));
}
