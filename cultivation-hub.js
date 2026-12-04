// ============================================
// CULTIVATION-HUB.JS — Path chooser for cultivation chambers
// ============================================

function cultivationHubBlocked() {
    return G.gameOver || G.inCombat || G.inQiChamber || G.inBodyChamber || G.inSoulChamber
        || G.inAlchemyChamber || G.inForgeChamber
        || (typeof isTribulationActive === 'function' && isTribulationActive())
        || (typeof isTranscendencePerkPending === 'function' && isTranscendencePerkPending());
}

function hasBodyPhysiqueActivity() {
    if (typeof isPhysiqueCultivationActive === 'function' && isPhysiqueCultivationActive()) return true;
    return !!G.physique;
}

function renderCultivationHub() {
    const notes = {
        dantian: 'cultivationHubQiNote',
        vessel: 'cultivationHubBodyNote',
        spirit: 'cultivationHubSoulNote'
    };
    for (const track of CULTIVATION_TRACKS) {
        const note = document.getElementById(notes[track]);
        const progress = getConsolidationProgressSummary(track);
        const parts = [getRealm(track), progress.progressText];
        if (!canBreakthroughToNextRealm(track)) {
            if (!isQiCondensationRealm(track) && progress.label) parts.push(progress.label);
        } else {
            parts.push(`Ready for ${getNextRealm(track)}`);
        }
        if (track === 'vessel' && hasBodyPhysiqueActivity()) {
            parts.push(isPhysiqueCultivationActive() ? getPhysiqueCultivationStatusText() : G.physique.name);
        }
        if (track === 'spirit' && hasSoulEmbryo()) {
            parts.push(getSoulMaturityLabel() || 'Soul born');
        }
        note.textContent = parts.join(' · ');
    }
}

function openCultivationHub(opener) {
    if (cultivationHubBlocked()) return;
    G.inCultivationHub = true;
    renderCultivationHub();
    const overlay = openOverlaySurface('cultivationHubOverlay', {
        opener,
        onSuspend: () => { G.inCultivationHub = false; },
        onResume: () => {
            G.inCultivationHub = true;
            renderCultivationHub();
        },
        onClose: () => { G.inCultivationHub = false; }
    });
    const shell = overlay?.querySelector('.overlay-scroll');
    if (shell) shell.scrollTop = 0;
}

function closeCultivationHub() {
    closeOverlaySurface('cultivationHubOverlay');
}

function initCultivationHubEvents() {
    document.getElementById('cultivationHubQi')?.addEventListener('click', event => openQiChamber(event.currentTarget));
    document.getElementById('cultivationHubBody')?.addEventListener('click', event => openBodyChamber(event.currentTarget));
    document.getElementById('cultivationHubSoul')?.addEventListener('click', event => openSoulChamber(event.currentTarget));
    document.getElementById('cultivationHubClose')?.addEventListener('click', closeCultivationHub);
}
