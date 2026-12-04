// ============================================
// PHONE-PLAYTEST.JS — Opt-in mobile workspaces
// ============================================

const phoneDesktopHomes = new Map();
let phoneWorkspace = 'world';
let phoneLogMode = 'compact';
let phoneLogModeBeforeMinimising = 'compact';
let phoneLogUnread = 0;
let phoneLogEntries = [];
let phoneLogReadingPosition = null;
let desktopLogWasExpanded = false;

function isPhonePlaytestLayoutEnabled() {
    return !!getUiSetting('phonePlaytestLayout');
}

function isPhoneWorkspaceMounted() {
    return phoneDesktopHomes.size > 0;
}

function moveToPhoneWorkspace(element, host, before = null) {
    // Mark the original DOM position so toggling the setting restores the exact desktop order.
    const home = document.createComment('phone workspace home');
    element.before(home);
    phoneDesktopHomes.set(element, home);
    host.insertBefore(element, before);
}

function selectPhoneWorkspace(key) {
    const nav = document.getElementById('phoneNavigation');
    const destination = nav.querySelector(`[data-phone-workspace="${key}"]`);
    if (!destination || !isPhoneWorkspaceMounted() || hasActiveOverlaySurface()) return false;

    const focusWasInWorkspace = !!document.activeElement.closest('.phone-workspace');
    phoneWorkspace = key;
    nav.querySelectorAll('[data-phone-workspace]').forEach(button => {
        const active = button === destination;
        document.getElementById(button.getAttribute('aria-controls')).hidden = !active;
        if (active) button.setAttribute('aria-current', 'page');
        else button.removeAttribute('aria-current');
    });
    refreshPhoneInventory();
    if (focusWasInWorkspace) destination.focus({ preventScroll: true });
    return true;
}

function refreshPhoneInventory() {
    if (!isPhoneWorkspaceMounted() || phoneWorkspace !== 'inventory') return;
    renderInventoryPopup();
}

function updatePhoneOverlayBack() {
    const btn = document.getElementById('phoneOverlayBack');
    if (btn) btn.hidden = !isPhoneWorkspaceMounted() || !canDismissTopOverlay();
}

function syncPhonePlaytestHeader() {
    if (!isPhoneWorkspaceMounted()) return;
    document.getElementById('phoneHeroName').textContent = G.name || '—';
    const ready = getReadyBreakthroughTracks();
    const advanced = CULTIVATION_TRACKS.filter(track => getTrackRealmIdx(track) > 0);
    document.getElementById('phoneHeroRealm').textContent = ready.length
        ? `${ready.map(track => CULTIVATION_TRACK_LABELS[track]).join(' / ')} breakthrough ready`
        : advanced.length === 1 ? getRealm(advanced[0])
            : advanced.length > 1 ? 'Three Refinements' : 'Qi Condensation · External Tempering · Sea Opening';
    document.getElementById('phoneHeroAge').textContent = document.getElementById('ageDisplay').textContent.trim();
}

function renderPhoneCalendar({ play, hard, blurred, label, exploring, seekingFight, project }) {
    if (!isPhoneWorkspaceMounted()) return;
    const month = Math.floor(G.ageMonths);
    const week = Math.floor((G.ageMonths - month) / WORLD_CLOCK_WEEK_MONTHS) + 1;
    document.getElementById('phoneCalendarDate').textContent =
        `Year ${Math.floor(month / 12) + 1} · Month ${month % 12 + 1} · Week ${week}`;
    const state = document.getElementById('phoneCalendarState');
    state.textContent = 'Paused';
    if (play) state.textContent = hard ? (blurred ? 'Held while away' : 'Held by interface') : 'Running';

    const activity = document.getElementById('phoneCalendarActivity');
    activity.hidden = !!getPlayerActivity();
    const remaining = project ? ` · ${formatDuration(Math.max(0, project.endsAtMonths - G.ageMonths))} left` : '';
    document.getElementById('phoneCalendarActivityText').textContent = label
        ? label + remaining
        : 'No active activity';

    const stop = document.getElementById('phoneCalendarActivityStop');
    stop.hidden = !seekingFight && !exploring;
    stop.dataset.action = seekingFight ? 'btnCombat' : 'btnExplore';
    stop.textContent = seekingFight ? 'Stop seeking' : 'Stop exploring';
}

function readPhoneLogPosition(log) {
    if (log.scrollTop < 2) return null;
    const edge = log.getBoundingClientRect().top;
    const index = [...log.children].findIndex(row => row.getBoundingClientRect().bottom > edge);
    if (index < 0) return null;
    return { entry: phoneLogEntries[index], offset: log.children[index].getBoundingClientRect().top - edge };
}

function restorePhoneLogPosition(log, position) {
    if (!position) {
        log.scrollTop = 0;
        return;
    }
    const index = phoneLogEntries.indexOf(position.entry);
    const row = log.children[index < 0 ? log.children.length - 1 : index];
    if (row) log.scrollTop += row.getBoundingClientRect().top - log.getBoundingClientRect().top - position.offset;
}

function renderPhoneEventLog(log, entries, renderEntry) {
    if (phoneLogEntries.length === entries.length && entries.every((entry, index) => entry === phoneLogEntries[index])) return;
    const position = log.hidden ? null : readPhoneLogPosition(log);
    const prependCount = entries.indexOf(phoneLogEntries[0]);
    const retained = prependCount >= 0 && entries.slice(prependCount)
        .every((entry, index) => entry === phoneLogEntries[index]);
    if (retained) {
        log.insertAdjacentHTML('afterbegin', entries.slice(0, prependCount).map(renderEntry).join(''));
        while (log.children.length > entries.length) log.lastElementChild.remove();
    } else {
        log.innerHTML = entries.map(renderEntry).join('');
    }
    phoneLogEntries = entries.slice();
    if (!log.hidden) restorePhoneLogPosition(log, position);
}

function renderPhoneLogUnread() {
    const unread = document.getElementById('phoneLogUnread');
    unread.hidden = phoneLogMode !== 'minimised';
    unread.textContent = `${phoneLogUnread} unread`;
}

function notePhoneLogEntry() {
    if (!isPhoneWorkspaceMounted() || phoneLogMode !== 'minimised') return;
    phoneLogUnread += 1;
    renderPhoneLogUnread();
}

function setPhoneLogMode(mode) {
    const panel = document.getElementById('logPanel');
    const log = document.getElementById('log');
    const expand = document.getElementById('btnLogExpand');
    const minimise = document.getElementById('btnPhoneLogMinimise');
    const position = log.hidden ? phoneLogReadingPosition : readPhoneLogPosition(log);
    if (mode === 'minimised') {
        phoneLogModeBeforeMinimising = phoneLogMode;
        phoneLogReadingPosition = position;
    } else {
        phoneLogUnread = 0;
    }
    phoneLogMode = mode;
    panel.dataset.phoneLogMode = mode;
    panel.classList.toggle('expanded', mode === 'expanded');
    expand.hidden = mode === 'minimised';
    expand.textContent = mode === 'expanded' ? 'Compact' : 'Expand';
    expand.title = mode === 'expanded' ? 'Show compact log' : 'Expand log';
    expand.setAttribute('aria-expanded', String(mode === 'expanded'));
    minimise.hidden = false;
    minimise.textContent = mode === 'minimised' ? 'Show log' : 'Minimise';
    minimise.setAttribute('aria-expanded', String(mode !== 'minimised'));
    log.hidden = mode === 'minimised';
    renderPhoneLogUnread();
    if (!log.hidden) restorePhoneLogPosition(log, position);
}

function togglePhoneLogExpand() {
    setPhoneLogMode(phoneLogMode === 'expanded' ? 'compact' : 'expanded');
}

function phonePlaytestMoveChrome() {
    const enabled = isPhonePlaytestLayoutEnabled();
    const app = document.getElementById('app');
    const header = document.getElementById('phonePlaytestChrome');
    const nav = document.getElementById('phoneNavigation');
    const workspaces = document.getElementById('phoneWorkspaces');
    const logPanel = document.getElementById('logPanel');
    const log = document.getElementById('log');
    if (enabled === isPhoneWorkspaceMounted()) return;

    app.classList.toggle('layout-phone-playtest', enabled);
    document.body.classList.toggle('phone-playtest-active', enabled);
    document.querySelector('meta[name="viewport"]').content =
        `width=device-width, initial-scale=1.0${enabled ? ', viewport-fit=cover' : ''}`;
    header.hidden = nav.hidden = workspaces.hidden = !enabled;

    if (!enabled) {
        phoneDesktopHomes.forEach((home, element) => home.replaceWith(element));
        phoneDesktopHomes.clear();
        document.getElementById('btnPhoneLogMinimise').hidden = true;
        document.getElementById('phoneLogUnread').hidden = true;
        const expand = document.getElementById('btnLogExpand');
        expand.hidden = log.hidden = false;
        logPanel.classList.toggle('expanded', desktopLogWasExpanded);
        delete logPanel.dataset.phoneLogMode;
        expand.textContent = desktopLogWasExpanded ? '⬇ Collapse' : '⬆ Expand';
        expand.title = desktopLogWasExpanded ? 'Collapse log' : 'Expand log';
        expand.setAttribute('aria-expanded', String(desktopLogWasExpanded));
        phoneLogEntries = [];
        renderLog();
    } else {
        const move = (selector, id, before = null) => moveToPhoneWorkspace(
            document.querySelector(selector), document.getElementById(id), before
        );
        move('#worldClockBar', 'phoneClockHost');
        move('.scene-panel', 'phone-world');
        move('[data-phone-group="world"]', 'phone-world');
        move('[data-phone-group="sect"]', 'phone-world');
        move('[data-phone-group="cultivation"]', 'phone-cultivation', document.getElementById('phoneCultivationArts'));
        move('#sceneBreakthroughCard', 'phone-cultivation', document.querySelector('#phone-cultivation .action-group'));
        ['#btnTech', '#btnTutorialLog'].forEach(selector => move(selector, 'phoneCultivationArts'));
        ['character', 'people', 'quests'].forEach(group => move(`[data-phone-group="${group}"]`, 'phone-character'));
        ['#stonesResource', '#pillsResource'].forEach(selector => move(selector, 'phoneInventoryResources'));
        ['#btnPill', '#btnAlchemy', '#inventoryHeaderForge'].forEach(selector => move(selector, 'phoneInventoryActions'));
        ['#travelKitPanel', '#inventorySummary', '#gearBonusPanel', '#gearSlotsGrid', '#inventoryList']
            .forEach(selector => move(selector, 'phone-inventory'));
        ['#btnSettingsToggle', '#settingsPanel', '#playtestPanel', '#phoneSidebarExtras']
            .forEach(selector => move(selector, 'phone-more'));
        desktopLogWasExpanded = logPanel.classList.contains('expanded');
        move('#logPanel', 'game-screen', nav);
        renderLog();
        selectPhoneWorkspace(phoneWorkspace);
        syncPhonePlaytestHeader();
        setPhoneLogMode('compact');
    }
    renderWorldClockBar();
    updatePhoneOverlayBack();
}

function initPhonePlaytestLayout() {
    const check = document.getElementById('settingPhonePlaytestLayout');
    if (new URLSearchParams(window.location.search).get('phone') === '1') {
        setUiSetting('phonePlaytestLayout', true);
    }
    check.checked = isPhonePlaytestLayoutEnabled();
    check.addEventListener('change', () => {
        setUiSetting('phonePlaytestLayout', check.checked);
        if (check.checked) document.querySelector('#phoneNavigation [aria-current="page"]').focus();
        else check.focus();
    });
    document.querySelectorAll('[data-phone-workspace]').forEach(button => {
        button.addEventListener('click', () => selectPhoneWorkspace(button.dataset.phoneWorkspace));
    });
    document.getElementById('phoneOverlayBack').addEventListener('click', dismissTopOverlay);
    document.getElementById('phoneCalendarActivityStop').addEventListener('click', event => {
        document.getElementById(event.currentTarget.dataset.action)?.click();
    });
    document.getElementById('btnPhoneLogMinimise').addEventListener('click', () => {
        setPhoneLogMode(phoneLogMode === 'minimised' ? phoneLogModeBeforeMinimising : 'minimised');
    });
    phonePlaytestMoveChrome();
}
