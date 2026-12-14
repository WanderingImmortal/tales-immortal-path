// ============================================
// FORMATIONS.JS — Residence formations (F1a + F1b)
// F1a: fuel + activation + integrity
// F1b: shelf + decipher + master tier stub 0–2
// Independent personal-dwelling installs (owned courtyard) without founding a sect.
// ============================================

/** Site ids for install permission / slot containers. Extensible — do not hard-code ownership as the only future path. */
const FORMATION_SITE = {
    PERSONAL_DWELLING: 'personal_dwelling',
    SECT_RESIDENCE: 'sect_residence'
};

function getFormationF1aConfig() {
    return typeof FORMATION_F1A !== 'undefined' ? FORMATION_F1A : {
        stonePerFuel: 1,
        defaultFuelCapacity: 24,
        defaultFuelPerMonth: 1,
        defaultLayFuel: 6,
        integrityDecayPerMonth: 1,
        integrityMax: 100,
        bands: { sharp: 70, fading: 35 },
        effectMult: { sharp: 1, fading: 0.55, decayed: 0.2, scattered: 0 },
        maintain: { stones: 4, materials: { spirit_herb: 1 }, months: 1, restore: 35 },
        fuelPresets: [3, 6, 12]
    };
}

function getFormationF1bConfig() {
    return typeof FORMATION_F1B !== 'undefined' ? FORMATION_F1B : {
        decipherMonthsByTier: { 1: 2, 2: 3, 3: 4 },
        decipherStonesByTier: { 1: 6, 2: 14, 3: 28 },
        masterTitles: { 0: 'Uninitiated', 1: 'Pattern Student', 2: 'Inscriber', 3: 'Formation Adept', 4: 'Array Disciple' }
    };
}

function getFormationF2bConfig() {
    return typeof FORMATION_F2B !== 'undefined' ? FORMATION_F2B : {
        decipherMaxPromoteTier: 2,
        fi: { decipher: 5, lay: 8, maintain: 3, activeMonth: 0.5 },
        exams: {}
    };
}

let _ensuringFormationState = false;

function ensureFormationState() {
    if (_ensuringFormationState) return;
    _ensuringFormationState = true;
    try {
        if (!G.knownFormations) G.knownFormations = [];
        if (!G.formationShelf || typeof G.formationShelf !== 'object') G.formationShelf = {};
        if (!G.formationMaster || typeof G.formationMaster !== 'object') {
            G.formationMaster = { tier: 0, insight: 0, lastExamAgeMonths: null };
        }
        if (G.formationMaster.tier == null) G.formationMaster.tier = 0;
        if (G.formationMaster.insight == null) G.formationMaster.insight = 0;
        if (G.formationMaster.lastExamAgeMonths === undefined) G.formationMaster.lastExamAgeMonths = null;
        if (typeof ensureSectState === 'function') ensureSectState();
        if (!G.sect) G.sect = {};
        if (!G.sect.residence) {
            G.sect.residence = { level: 0, stash: [], lastRestMonths: null, formations: { slots: [] } };
        }
        if (!G.sect.residence.formations) G.sect.residence.formations = { slots: [] };
        if (!Array.isArray(G.sect.residence.formations.slots)) {
            G.sect.residence.formations.slots = [];
        }
        migrateKnownFormationsToShelf();
        ensureResidenceFormationSlots();
        ensureAllSectFormationAnchors();
        ensurePersonalDwellingFormationState();
    } finally {
        _ensuringFormationState = false;
    }
}

/**
 * Normalize personal-dwelling formation container and reconcile site validity.
 * Ownership is today's install permission — not an inherent formation rule.
 */
function ensurePersonalDwellingFormationState() {
    if (!G.dwelling || typeof G.dwelling !== 'object') return;
    if (!G.dwelling.formations || typeof G.dwelling.formations !== 'object') {
        G.dwelling.formations = { slots: [], siteSettlementId: null };
    }
    if (!Array.isArray(G.dwelling.formations.slots)) G.dwelling.formations.slots = [];
    if (G.dwelling.formations.siteSettlementId === undefined) {
        G.dwelling.formations.siteSettlementId = null;
    }
    reconcilePersonalDwellingFormationSite();
    ensurePersonalDwellingFormationSlots();
}

/**
 * Clear dwelling installs when ownership/site is invalid so they cannot
 * silently duplicate, teleport, or stay active after loss of placement rights.
 * @returns {{ cleared: boolean, reason: string|null }}
 */
function reconcilePersonalDwellingFormationSite() {
    if (!G.dwelling || typeof G.dwelling !== 'object') {
        return { cleared: false, reason: null };
    }
    if (!G.dwelling.formations || typeof G.dwelling.formations !== 'object') {
        return { cleared: false, reason: null };
    }
    const form = G.dwelling.formations;
    if (!Array.isArray(form.slots)) form.slots = [];
    const hadLaid = form.slots.some(s => !!s);
    const mode = G.dwelling.mode || 'homeless';
    const settlementId = G.dwelling.settlementId || null;

    // Current permission kind: owned dwelling. Future: rental / sect lodging / commission.
    if (mode !== 'owned' || !settlementId) {
        if (hadLaid || form.siteSettlementId) {
            form.slots = [];
            form.siteSettlementId = null;
            return { cleared: true, reason: mode !== 'owned' ? 'ownership_lost' : 'site_missing' };
        }
        form.siteSettlementId = null;
        return { cleared: false, reason: null };
    }

    if (form.siteSettlementId && form.siteSettlementId !== settlementId) {
        form.slots = [];
        form.siteSettlementId = settlementId;
        return { cleared: true, reason: 'site_relocated' };
    }

    if (!form.siteSettlementId) form.siteSettlementId = settlementId;
    return { cleared: false, reason: null };
}

/**
 * Extensible install-permission probe for a formation site.
 * Returns { ok, reason, permissionKind }. Future kinds plug in here
 * (rental, sect accommodation, commissioned install) without rewriting lay APIs.
 */
function getFormationSiteInstallPermission(siteId) {
    if (siteId === FORMATION_SITE.PERSONAL_DWELLING || siteId === 'personal_dwelling') {
        if (typeof ensureQcDepthState === 'function') ensureQcDepthState();
        ensurePersonalDwellingFormationState();
        const mode = G.dwelling?.mode || 'homeless';
        if (mode !== 'owned') {
            return {
                ok: false,
                reason: 'You need a courtyard you may permanently inscribe (owned dwelling today).',
                permissionKind: null
            };
        }
        if (!G.dwelling?.settlementId) {
            return { ok: false, reason: 'No dwelling site to inscribe.', permissionKind: null };
        }
        if (typeof isAtDwellingSettlement === 'function' && !isAtDwellingSettlement()) {
            return {
                ok: false,
                reason: 'Travel to your dwelling settlement before inscribing formations.',
                permissionKind: 'owned_dwelling'
            };
        }
        return { ok: true, reason: null, permissionKind: 'owned_dwelling' };
    }
    if (siteId === FORMATION_SITE.SECT_RESIDENCE || siteId === 'sect_residence' || siteId === 'residence') {
        if (typeof isSectFounded === 'function' && !isSectFounded()) {
            return { ok: false, reason: 'Found a sect first.', permissionKind: null };
        }
        return { ok: true, reason: null, permissionKind: 'sect_leader_residence' };
    }
    return { ok: false, reason: 'Unknown formation site.', permissionKind: null };
}

function getPersonalDwellingFormationSlotCount() {
    if ((G.dwelling?.mode || 'homeless') !== 'owned') return 0;
    return 1;
}

function ensurePersonalDwellingFormationSlots() {
    if (!G.dwelling?.formations) return;
    const max = getPersonalDwellingFormationSlotCount();
    const slots = G.dwelling.formations.slots;
    while (slots.length < max) slots.push(null);
    while (slots.length > max) slots.pop();
    const known = G.knownFormations || [];
    for (let i = 0; i < slots.length; i++) {
        const normalized = normalizeResidenceFormationSlot(slots[i]);
        if (normalized && !known.includes(normalized.id)) slots[i] = null;
        else if (normalized && !formationCanLayAt(getFormationDef(normalized.id), 'residence')) slots[i] = null;
        else slots[i] = normalized;
    }
}

function getPersonalDwellingFormationSlot(slotIndex) {
    ensurePersonalDwellingFormationSlots();
    return G.dwelling?.formations?.slots?.[slotIndex] || null;
}

function getPersonalDwellingFormationEffects(elapsed = false) {
    ensurePersonalDwellingFormationState();
    const fx = { cultivatePct: 0, foundationPerCultivate: 0, labels: [] };
    // Local-hub rule: personal courtyard patterns only bless while you are there.
    if (typeof isAtDwellingSettlement === 'function' && !isAtDwellingSettlement()) return fx;
    if ((G.dwelling?.mode || 'homeless') !== 'owned') return fx;
    (G.dwelling.formations?.slots || []).forEach(slot => {
        if (!slot) return;
        const mult = getFormationEffectMultForSlot(slot, elapsed);
        if (mult <= 0) return;
        const def = getFormationDef(slot.id);
        if (!def?.effects) return;
        if (def.effects.cultivatePct) fx.cultivatePct += def.effects.cultivatePct * mult;
        if (def.effects.foundationPerCultivate) {
            fx.foundationPerCultivate += def.effects.foundationPerCultivate * mult;
        }
        const band = getFormationIntegrityBand(slot.integrity);
        const bandNote = band === 'sharp' ? '' : ` (${getFormationIntegrityLabel(band)})`;
        fx.labels.push(`${def.emoji} ${def.name}${bandNote}`);
    });
    fx.cultivatePct = Math.round(fx.cultivatePct * 10) / 10;
    fx.foundationPerCultivate = Math.round(fx.foundationPerCultivate * 10) / 10;
    return fx;
}

function getLayPersonalDwellingFormationBlockReason(slotIndex, formationId) {
    ensureFormationState();
    if (typeof actionBlocked === 'function' && actionBlocked()) return 'You cannot inscribe a formation right now.';
    const perm = getFormationSiteInstallPermission(FORMATION_SITE.PERSONAL_DWELLING);
    if (!perm.ok) return perm.reason;
    const def = getFormationDef(formationId);
    if (!def) return 'Unknown formation.';
    if (def.implemented === false) return `${def.name} is not yet available.`;
    if (!formationCanLayAt(def, 'residence')) return 'This formation cannot be laid at a personal courtyard.';
    if (!knowsFormation(formationId)) {
        if (!isFormationDeciphered(formationId)) {
            if (getFormationShelfEntry(formationId)) {
                return `Decipher ${def.name} on your formation shelf first.`;
            }
            return `You have no manual for ${def.name}.`;
        }
        const need = def.formationTier || 1;
        return `Requires Formation Master tier ${need} (${getFormationMasterTitle(need)}) to lay.`;
    }
    const maxSlots = getPersonalDwellingFormationSlotCount();
    if (slotIndex < 0 || slotIndex >= maxSlots) return 'Invalid formation slot.';
    const cost = def.layCost;
    if (!cost) return 'Cannot inscribe this formation.';
    if (typeof getConstructionMaterialsBlock === 'function') {
        const matBlock = getConstructionMaterialsBlock(cost);
        if (matBlock) return matBlock;
    }
    return null;
}

function layPersonalDwellingFormation(slotIndex, formationId) {
    const block = getLayPersonalDwellingFormationBlockReason(slotIndex, formationId);
    if (block) return { success: false, message: block };
    const def = getFormationDef(formationId);
    const cost = def.layCost;
    const months = cost.months || 2;
    const label = `Inscribing ${def.name}`;
    if (cost.materials && typeof removeCraftMaterials === 'function' && !removeCraftMaterials(cost.materials)) {
        return { success: false, message: 'Missing materials.' };
    }
    if (!advanceTime(months, label)) {
        if (cost.materials && typeof addCraftMaterial === 'function') {
            for (const [matId, qty] of Object.entries(cost.materials)) {
                addCraftMaterial(matId, qty);
            }
        }
        return { success: false, message: 'Your lifespan ends before the inscription completes.' };
    }
    ensurePersonalDwellingFormationSlots();
    const prev = G.dwelling.formations.slots[slotIndex];
    const prevId = getResidenceFormationSlotId(prev);
    G.dwelling.formations.siteSettlementId = G.dwelling.settlementId;
    G.dwelling.formations.slots[slotIndex] = createResidenceFormationSlotState(formationId, {
        active: true,
        fuel: getFormationLayFuel(def)
    });
    const replaceNote = prevId && prevId !== formationId
        ? ` Replaced ${getFormationDef(prevId)?.name || 'previous pattern'}.`
        : '';
    const fiGain = getFormationF2bConfig().fi?.lay ?? 8;
    grantFormationInsight(fiGain);
    return {
        success: true,
        message: `${def.emoji} ${def.name} inscribed at your courtyard — fueled and active.${replaceNote} (+${fiGain} FI)`
    };
}

function clearPersonalDwellingFormationSlot(slotIndex) {
    ensureFormationState();
    const maxSlots = getPersonalDwellingFormationSlotCount();
    if (slotIndex < 0 || slotIndex >= maxSlots) {
        return { success: false, message: 'Invalid formation slot.' };
    }
    const prev = getPersonalDwellingFormationSlot(slotIndex);
    if (!prev) return { success: false, message: 'Slot is already empty.' };
    const prevId = getResidenceFormationSlotId(prev);
    G.dwelling.formations.slots[slotIndex] = null;
    const def = getFormationDef(prevId);
    return { success: true, message: `${def?.emoji || '☯️'} Formation cleared from courtyard slot ${slotIndex + 1}.` };
}

function setPersonalDwellingFormationActive(slotIndex, active) {
    ensureFormationState();
    const slot = getPersonalDwellingFormationSlot(slotIndex);
    if (!slot) return { success: false, message: 'Empty slot.' };
    if (slot.scattered || slot.integrity <= 0) {
        return { success: false, message: 'Pattern is scattered — clear and reinscribe.' };
    }
    const def = getFormationDef(slot.id);
    if (active) {
        if (slot.fuel <= 0) {
            return { success: false, message: `${def?.name || 'Formation'} has no fuel. Add spirit stones first.` };
        }
        slot.active = true;
        return { success: true, message: `${def?.emoji || '☯️'} ${def?.name || 'Formation'} activated.` };
    }
    slot.active = false;
    return { success: true, message: `${def?.emoji || '☯️'} ${def?.name || 'Formation'} shut down — standing ready.` };
}

function togglePersonalDwellingFormationActive(slotIndex) {
    const slot = getPersonalDwellingFormationSlot(slotIndex);
    if (!slot) return { success: false, message: 'Empty slot.' };
    return setPersonalDwellingFormationActive(slotIndex, !slot.active);
}

function getAddPersonalDwellingFormationFuelBlockReason(slotIndex, fuelUnits) {
    ensureFormationState();
    if (typeof actionBlocked === 'function' && actionBlocked()) return 'You cannot tend formations right now.';
    const perm = getFormationSiteInstallPermission(FORMATION_SITE.PERSONAL_DWELLING);
    if (!perm.ok) return perm.reason;
    const slot = getPersonalDwellingFormationSlot(slotIndex);
    if (!slot) return 'Empty slot.';
    if (slot.scattered || slot.integrity <= 0) return 'Pattern is scattered — clear and reinscribe.';
    const units = Math.max(0, Math.floor(Number(fuelUnits) || 0));
    if (units <= 0) return 'Choose how much fuel to add.';
    const def = getFormationDef(slot.id);
    const capacity = getFormationFuelCapacity(def);
    if (slot.fuel >= capacity) return 'Fuel stock is already full.';
    const cfg = getFormationF1aConfig();
    const room = capacity - slot.fuel;
    const add = Math.min(units, room);
    const cost = add * (cfg.stonePerFuel || 1);
    if ((G.stones || 0) < cost) return `Need ${cost} Spirit Stones (have ${G.stones || 0}).`;
    return null;
}

function addPersonalDwellingFormationFuel(slotIndex, fuelUnits) {
    const block = getAddPersonalDwellingFormationFuelBlockReason(slotIndex, fuelUnits);
    if (block) return { success: false, message: block };
    const slot = getPersonalDwellingFormationSlot(slotIndex);
    const def = getFormationDef(slot.id);
    const cfg = getFormationF1aConfig();
    const capacity = getFormationFuelCapacity(def);
    const room = capacity - slot.fuel;
    const add = Math.min(Math.floor(fuelUnits), room);
    const cost = add * (cfg.stonePerFuel || 1);
    G.stones -= cost;
    slot.fuel += add;
    return {
        success: true,
        message: `Fed ${def.emoji} ${def.name} with ${cost}💎 (+${add} mo fuel). Stock ${slot.fuel}/${capacity}.`
    };
}

function getMaintainPersonalDwellingFormationBlockReason(slotIndex) {
    ensureFormationState();
    if (typeof actionBlocked === 'function' && actionBlocked()) return 'You cannot tend formations right now.';
    const perm = getFormationSiteInstallPermission(FORMATION_SITE.PERSONAL_DWELLING);
    if (!perm.ok) return perm.reason;
    const slot = getPersonalDwellingFormationSlot(slotIndex);
    if (!slot) return 'Empty slot.';
    if (slot.scattered || slot.integrity <= 0) {
        return 'Pattern is scattered — clear and reinscribe.';
    }
    const cfg = getFormationF1aConfig();
    if (slot.integrity >= cfg.integrityMax) return 'Lines are already sharp — no maintain needed.';
    const cost = cfg.maintain || {};
    if ((G.stones || 0) < (cost.stones || 0)) {
        return `Need ${cost.stones} Spirit Stones to touch up the pattern.`;
    }
    if (cost.materials && typeof getConstructionMaterialsBlock === 'function') {
        const matBlock = getConstructionMaterialsBlock({ materials: cost.materials });
        if (matBlock) return matBlock;
    }
    return null;
}

function maintainPersonalDwellingFormation(slotIndex) {
    const block = getMaintainPersonalDwellingFormationBlockReason(slotIndex);
    if (block) return { success: false, message: block };
    const def = getFormationDef(getPersonalDwellingFormationSlot(slotIndex).id);
    const settlementId = G.dwelling.settlementId;
    const cfg = getFormationF1aConfig();
    const cost = cfg.maintain || {};
    const months = cost.months || 1;
    if (cost.materials && typeof removeCraftMaterials === 'function' && !removeCraftMaterials(cost.materials)) {
        return { success: false, message: 'Missing materials.' };
    }
    if ((cost.stones || 0) > 0) G.stones -= cost.stones;
    if (!advanceTime(months, `Touching up ${def.name}`)) {
        if (cost.materials && typeof addCraftMaterial === 'function') {
            for (const [matId, qty] of Object.entries(cost.materials)) {
                addCraftMaterial(matId, qty);
            }
        }
        if ((cost.stones || 0) > 0) G.stones += cost.stones;
        return { success: false, message: 'Your lifespan ends before the touch-up completes.' };
    }
    // Upkeep can normalize slot objects while the maintenance bill elapses.
    const slot = getPersonalDwellingFormationSlot(slotIndex);
    if (slot?.id !== def.id || G.dwelling.settlementId !== settlementId) {
        return { success: false, message: 'The courtyard pattern is gone.' };
    }
    const before = slot.integrity;
    slot.integrity = Math.min(cfg.integrityMax, slot.integrity + (cost.restore || 35));
    slot.scattered = false;
    const band = getFormationIntegrityBand(slot.integrity);
    const fiGain = getFormationF2bConfig().fi?.maintain ?? 3;
    grantFormationInsight(fiGain);
    return {
        success: true,
        message: `${def.emoji} ${def.name} lines refreshed (${before}→${slot.integrity}, ${getFormationIntegrityLabel(band)}). (+${fiGain} FI)`
    };
}

function grantPersonalDwellingStarterFormationManual(options) {
    if (typeof grantStarterFormationManualForResidenceLevel === 'function') {
        grantStarterFormationManualForResidenceLevel(1, options);
        return;
    }
    grantFormationManual('spirit_gathering', {
        silent: !!options?.silent,
        deciphered: false,
        source: 'dwelling_starter'
    });
}

function migrateKnownFormationsToShelf() {
    if (!Array.isArray(G.knownFormations)) G.knownFormations = [];
    G.knownFormations.forEach(id => {
        const def = getFormationDef(id);
        if (!def || def.implemented === false) return;
        if (!G.formationShelf[id]) {
            G.formationShelf[id] = {
                formationId: id,
                source: 'migrated',
                deciphered: true,
                manualCondition: 'intact'
            };
        } else if (!G.formationShelf[id].deciphered) {
            G.formationShelf[id].deciphered = true;
        }
        const need = def.formationTier || 1;
        maybePromoteFormationMasterFromStudy(need);
    });
    syncKnownFormationsFromShelf();
}

function syncKnownFormationsFromShelf() {
    const deciphered = Object.values(G.formationShelf || {})
        .filter(e => e && e.deciphered && getFormationDef(e.formationId))
        .map(e => e.formationId);
    G.knownFormations = [...new Set(deciphered)];
}

function migrateFormationsForExistingSave() {
    // May be invoked from ensureSectState while ensureFormationState is already running.
    if (!_ensuringFormationState) ensureFormationState();
    const residenceLv = typeof getResidenceLevel === 'function' ? getResidenceLevel() : (G.sect?.residence?.level || 0);
    for (let lv = 1; lv <= residenceLv; lv++) {
        grantStarterFormationManualForResidenceLevel(lv, { silent: true });
    }
    if (!_ensuringFormationState) ensureResidenceFormationSlots();
}

function getFormationDef(formationId) {
    return typeof FORMATIONS !== 'undefined' ? FORMATIONS[formationId] : null;
}

function getFormationMasterTier() {
    return G?.formationMaster?.tier || 0;
}

function getFormationMasterInsight() {
    return Math.max(0, Math.floor((Number(G?.formationMaster?.insight) || 0) + 1e-9));
}

function grantFormationInsight(amount, options) {
    if (!G.formationMaster) G.formationMaster = { tier: 0, insight: 0, lastExamAgeMonths: null };
    const n = Math.max(0, Number(amount) || 0);
    if (n <= 0) return 0;
    G.formationMaster.insight = (G.formationMaster.insight || 0) + n;
    if (options?.log && typeof addLog === 'function') {
        addLog(`☯️ Formation Insight +${n}${options.reason ? ` (${options.reason})` : ''}.`);
    }
    return n;
}

/**
 * F2b: study/decipher may raise master tier only up to decipherMaxPromoteTier (default 2).
 * Adept+ requires attemptFormationMasterExam.
 */
function maybePromoteFormationMasterFromStudy(formationTier) {
    if (!G.formationMaster) G.formationMaster = { tier: 0, insight: 0, lastExamAgeMonths: null };
    const need = Math.max(0, formationTier || 0);
    if (need <= 0) return false;
    const cap = getFormationF2bConfig().decipherMaxPromoteTier ?? 2;
    const target = Math.min(need, cap);
    if ((G.formationMaster.tier || 0) >= target) return false;
    G.formationMaster.tier = target;
    return true;
}

function getFormationMasterTitle(tier) {
    const cfg = getFormationF1bConfig();
    const t = tier != null ? tier : getFormationMasterTier();
    return cfg.masterTitles[t] || `Tier ${t}`;
}

function getFormationShelfEntry(formationId) {
    ensureFormationState();
    return G.formationShelf[formationId] || null;
}

function isFormationDeciphered(formationId) {
    return !!getFormationShelfEntry(formationId)?.deciphered;
}

/** True if the blueprint is deciphered and master tier allows its formation tier. */
function knowsFormation(formationId) {
    const def = getFormationDef(formationId);
    if (!def || def.implemented === false) return false;
    if (!isFormationDeciphered(formationId)) return false;
    const need = def.formationTier || 1;
    return getFormationMasterTier() >= need;
}

function learnFormation(formationId, options) {
    // Backward-compatible: treat as granting a deciphered manual (legacy callers / tests).
    return grantFormationManual(formationId, {
        silent: !!options?.silent,
        deciphered: true,
        source: options?.source || 'learn'
    });
}

/**
 * Put a formation manual on the personal shelf (unread or deciphered).
 * Not gated on founding a sect.
 */
function grantFormationManual(formationId, options) {
    ensureFormationState();
    const def = getFormationDef(formationId);
    if (!def || def.implemented === false) return false;
    const deciphered = !!options?.deciphered;
    const existing = G.formationShelf[formationId];
    if (existing) {
        if (deciphered && !existing.deciphered) {
            existing.deciphered = true;
            syncKnownFormationsFromShelf();
            if (!options?.silent) {
                addLog(`📜 ${def.emoji} ${def.name} diagram clarified on your shelf.`);
            }
            return true;
        }
        if (!options?.silent) {
            addLog(`📜 You already keep a copy of ${def.name}.`);
        }
        return false;
    }
    G.formationShelf[formationId] = {
        formationId,
        source: options?.source || 'unknown',
        deciphered,
        manualCondition: options?.manualCondition || 'intact'
    };
    if (deciphered) {
        syncKnownFormationsFromShelf();
        maybePromoteFormationMasterFromStudy(def.formationTier || 1);
    }
    if (!options?.silent) {
        if (deciphered) {
            addLog(`📜 Formation diagram mastered: ${def.emoji} ${def.name}.`);
        } else {
            addLog(`📜 Unread formation manual shelved: ${def.emoji} ${def.name}. Decipher it at your residence.`);
        }
    }
    return true;
}

/** F1b: only the unread starter gather — not a free catalog. */
function grantStarterFormationManualForResidenceLevel(level, options) {
    if (typeof FORMATIONS === 'undefined') return;
    Object.values(FORMATIONS).forEach(def => {
        if (def.implemented === false) return;
        if (def.starterUnreadOnResidenceLevel === level) {
            grantFormationManual(def.id, {
                silent: !!options?.silent,
                deciphered: false,
                source: 'residence_starter'
            });
        }
    });
}

/** @deprecated Use grantStarterFormationManualForResidenceLevel — kept for old call sites. */
function grantFormationsForResidenceLevel(level, options) {
    grantStarterFormationManualForResidenceLevel(level, options);
}

function getDecipherFormationMonths(def) {
    const cfg = getFormationF1bConfig();
    const tier = def?.formationTier || 1;
    return cfg.decipherMonthsByTier[tier] ?? cfg.decipherMonthsByTier[1] ?? 2;
}

function getDecipherFormationStones(def) {
    const cfg = getFormationF1bConfig();
    const tier = def?.formationTier || 1;
    return cfg.decipherStonesByTier[tier] ?? cfg.decipherStonesByTier[1] ?? 6;
}

function getDecipherFormationBlockReason(formationId) {
    ensureFormationState();
    if (typeof actionBlocked === 'function' && actionBlocked()) return 'You cannot study formations right now.';
    if (G.inCombat) return 'Cannot decipher during combat.';
    const def = getFormationDef(formationId);
    if (!def) return 'Unknown formation.';
    if (def.implemented === false) return `${def.name} is not yet available.`;
    const entry = getFormationShelfEntry(formationId);
    if (!entry) return 'No manual of this pattern on your shelf.';
    if (entry.deciphered) return 'Already deciphered.';
    const stones = getDecipherFormationStones(def);
    if ((G.stones || 0) < stones) return `Need ${stones} Spirit Stones to focus the diagram.`;
    return null;
}

/**
 * Study an unread shelf manual at residence (or anywhere personal — not sect-gated).
 * F2b: may raise master tier only up to Inscriber (2); Adept+ needs exam. Grants FI.
 */
function decipherFormation(formationId) {
    const block = getDecipherFormationBlockReason(formationId);
    if (block) return { success: false, message: block };
    const def = getFormationDef(formationId);
    const entry = getFormationShelfEntry(formationId);
    const months = getDecipherFormationMonths(def);
    const stones = getDecipherFormationStones(def);
    G.stones -= stones;
    if (!advanceTime(months, `Deciphering ${def.name}`)) {
        G.stones += stones;
        return { success: false, message: 'Your lifespan ends before the diagram yields.' };
    }
    entry.deciphered = true;
    syncKnownFormationsFromShelf();
    const beforeTier = getFormationMasterTier();
    const promoted = maybePromoteFormationMasterFromStudy(def.formationTier || 1);
    const fiGain = getFormationF2bConfig().fi?.decipher ?? 5;
    grantFormationInsight(fiGain);
    let msg = `${def.emoji} ${def.name} deciphered — the lines are readable. (+${fiGain} FI)`;
    if (promoted) {
        msg += ` Formation Master: ${getFormationMasterTitle()} (tier ${getFormationMasterTier()}).`;
    } else if ((def.formationTier || 1) > (getFormationF2bConfig().decipherMaxPromoteTier ?? 2)
        && beforeTier < (def.formationTier || 1)) {
        msg += ` Master tier ${def.formationTier} needs a proof exam — study alone is not enough.`;
    }
    return { success: true, message: msg };
}

function getResidenceFormationSlotCount() {
    const lv = G.sect?.residence?.level || 0;
    const table = SECT_RESIDENCE?.formationSlotsByLevel;
    if (Array.isArray(table) && table[lv] != null) return table[lv];
    return Math.max(0, lv);
}

function getFormationFuelCapacity(def) {
    const cfg = getFormationF1aConfig();
    return def?.fuelCapacity ?? cfg.defaultFuelCapacity;
}

function getFormationFuelPerMonth(def) {
    const cfg = getFormationF1aConfig();
    return def?.fuelPerMonth ?? cfg.defaultFuelPerMonth;
}

function getFormationOperatingMonths(slot, def, decay) {
    if (slot.scattered || !slot.active || slot.integrity <= 0) return 0;
    const burn = getFormationFuelPerMonth(def);
    const fuelMonths = slot.powerMode === 'ambient' ? Infinity
        : slot.fuel <= 0 ? 0 : burn > 0 ? slot.fuel / burn : Infinity;
    return Math.min(fuelMonths, slot.integrity / decay);
}

function getFormationLayFuel(def) {
    const cfg = getFormationF1aConfig();
    return def?.layFuel ?? cfg.defaultLayFuel;
}

function createResidenceFormationSlotState(formationId, options) {
    const def = getFormationDef(formationId);
    const cfg = getFormationF1aConfig();
    const capacity = getFormationFuelCapacity(def);
    const fuel = Math.min(capacity, options?.fuel ?? getFormationLayFuel(def));
    let active;
    if (options?.active != null) active = !!options.active;
    else if (def?.defaultActiveOnLay === false) active = false;
    else active = fuel > 0;
    return {
        id: formationId,
        active,
        fuel: Math.max(0, fuel),
        integrity: options?.integrity != null ? options.integrity : cfg.integrityMax,
        scattered: !!options?.scattered
    };
}

/** Normalize legacy string slot ids → F1a slot objects. */
function normalizeResidenceFormationSlot(raw) {
    if (!raw) return null;
    if (typeof raw === 'string') {
        const def = getFormationDef(raw);
        if (!def || def.implemented === false) return null;
        // Existing saves: keep running so courtyard buffs are not silently gutted.
        return createResidenceFormationSlotState(raw, {
            active: true,
            fuel: getFormationLayFuel(def),
            integrity: getFormationF1aConfig().integrityMax
        });
    }
    if (typeof raw === 'object' && raw.id) {
        const def = getFormationDef(raw.id);
        if (!def || def.implemented === false) return null;
        const cfg = getFormationF1aConfig();
        const capacity = getFormationFuelCapacity(def);
        const integrity = Math.max(0, Math.min(cfg.integrityMax, Number(raw.integrity) || 0));
        const scattered = !!raw.scattered || integrity <= 0;
        return {
            id: raw.id,
            active: scattered ? false : !!raw.active,
            fuel: Math.max(0, Math.min(capacity, Number(raw.fuel) || 0)),
            integrity: scattered ? 0 : integrity,
            scattered
        };
    }
    return null;
}

function getResidenceFormationSlot(slotIndex) {
    ensureResidenceFormationSlots();
    return G.sect.residence.formations.slots[slotIndex] || null;
}

function getResidenceFormationSlotId(slot) {
    if (!slot) return null;
    if (typeof slot === 'string') return slot;
    return slot.id || null;
}

function ensureResidenceFormationSlots() {
    const max = getResidenceFormationSlotCount();
    const slots = G.sect.residence.formations.slots;
    while (slots.length < max) slots.push(null);
    while (slots.length > max) slots.pop();
    const known = G.knownFormations || [];
    for (let i = 0; i < slots.length; i++) {
        const normalized = normalizeResidenceFormationSlot(slots[i]);
        if (normalized && !known.includes(normalized.id)) {
            slots[i] = null;
        } else {
            slots[i] = normalized;
        }
    }
}

function getLaidResidenceFormations() {
    ensureResidenceFormationSlots();
    return G.sect.residence.formations.slots
        .map(slot => getResidenceFormationSlotId(slot))
        .filter(id => id && getFormationDef(id));
}

function getFormationIntegrityBand(integrity, elapsed = false) {
    const cfg = getFormationF1aConfig();
    if (integrity <= 0) return 'scattered';
    // At an exact threshold the higher band still displays, but any elapsed
    // time runs below it as the inscription continues to decay.
    if (elapsed ? integrity > cfg.bands.sharp + 1e-9 : integrity >= cfg.bands.sharp) return 'sharp';
    if (elapsed ? integrity > cfg.bands.fading + 1e-9 : integrity >= cfg.bands.fading) return 'fading';
    return 'decayed';
}

function getFormationIntegrityLabel(band) {
    if (band === 'sharp') return 'Sharp';
    if (band === 'fading') return 'Fading';
    if (band === 'decayed') return 'Decayed';
    return 'Scattered';
}

function getFormationEffectMultForSlot(slot, elapsed = false) {
    if (!slot || slot.scattered || slot.integrity <= 0) return 0;
    if (!slot.active || slot.fuel <= 0) return 0;
    const cfg = getFormationF1aConfig();
    const band = getFormationIntegrityBand(slot.integrity, elapsed);
    return cfg.effectMult[band] ?? 0;
}

function isResidenceFormationRunning(slot) {
    return getFormationEffectMultForSlot(slot) > 0;
}

function getResidenceFormationEffects(elapsed = false) {
    ensureResidenceFormationSlots();
    const fx = { cultivatePct: 0, foundationPerCultivate: 0, labels: [] };
    // Sect Leader's Quarters: currently global (known locality inconsistency — see docs).
    G.sect.residence.formations.slots.forEach(slot => {
        if (!slot) return;
        const mult = getFormationEffectMultForSlot(slot, elapsed);
        if (mult <= 0) return;
        const def = getFormationDef(slot.id);
        if (!def?.effects) return;
        if (def.effects.cultivatePct) fx.cultivatePct += def.effects.cultivatePct * mult;
        if (def.effects.foundationPerCultivate) {
            fx.foundationPerCultivate += def.effects.foundationPerCultivate * mult;
        }
        const band = getFormationIntegrityBand(slot.integrity, elapsed);
        const bandNote = band === 'sharp' ? '' : ` (${getFormationIntegrityLabel(band)})`;
        fx.labels.push(`${def.emoji} ${def.name}${bandNote}`);
    });
    // Personal dwelling: site-local only (via getPersonalDwellingFormationEffects).
    const dwellFx = getPersonalDwellingFormationEffects(elapsed);
    fx.cultivatePct += dwellFx.cultivatePct || 0;
    fx.foundationPerCultivate += dwellFx.foundationPerCultivate || 0;
    if (dwellFx.labels?.length) fx.labels.push(...dwellFx.labels);
    fx.cultivatePct = Math.round(fx.cultivatePct * 10) / 10;
    fx.foundationPerCultivate = Math.round(fx.foundationPerCultivate * 10) / 10;
    return fx;
}

function getResidenceFormationCultivateMult(elapsed = false) {
    const fx = getResidenceFormationEffects(elapsed);
    return 1 + (fx.cultivatePct || 0) / 100;
}

function getLayFormationBlockReason(slotIndex, formationId) {
    ensureFormationState();
    const perm = getFormationSiteInstallPermission(FORMATION_SITE.SECT_RESIDENCE);
    if (!perm.ok) return perm.reason;
    if (typeof actionBlocked === 'function' && actionBlocked()) return 'You cannot inscribe a formation right now.';
    const residenceLv = typeof getResidenceLevel === 'function' ? getResidenceLevel() : 0;
    if (residenceLv < 1) return 'Upgrade your quarters before laying formations.';
    const def = getFormationDef(formationId);
    if (!def) return 'Unknown formation.';
    if (def.implemented === false) return `${def.name} is not yet available.`;
    if (!formationCanLayAt(def, 'residence')) return 'This formation cannot be laid at your quarters.';
    if (!knowsFormation(formationId)) {
        if (!isFormationDeciphered(formationId)) {
            if (getFormationShelfEntry(formationId)) {
                return `Decipher ${def.name} on your formation shelf first.`;
            }
            return `You have no manual for ${def.name}.`;
        }
        const need = def.formationTier || 1;
        return `Requires Formation Master tier ${need} (${getFormationMasterTitle(need)}) to lay.`;
    }
    if ((def.minResidenceLevel || 1) > residenceLv) {
        return `Requires residence level ${def.minResidenceLevel}.`;
    }
    const maxSlots = getResidenceFormationSlotCount();
    if (slotIndex < 0 || slotIndex >= maxSlots) return 'Invalid formation slot.';
    const cost = def.layCost;
    if (!cost) return 'Cannot inscribe this formation.';
    if (typeof getConstructionMaterialsBlock === 'function') {
        const matBlock = getConstructionMaterialsBlock(cost);
        if (matBlock) return matBlock;
    }
    return null;
}

function layResidenceFormation(slotIndex, formationId) {
    const block = getLayFormationBlockReason(slotIndex, formationId);
    if (block) return { success: false, message: block };
    const def = getFormationDef(formationId);
    const cost = def.layCost;
    const months = cost.months || 2;
    const label = `Inscribing ${def.name}`;
    if (cost.materials && typeof removeCraftMaterials === 'function' && !removeCraftMaterials(cost.materials)) {
        return { success: false, message: 'Missing materials.' };
    }
    if (!advanceTime(months, label)) {
        if (cost.materials && typeof addCraftMaterial === 'function') {
            for (const [matId, qty] of Object.entries(cost.materials)) {
                addCraftMaterial(matId, qty);
            }
        }
        return { success: false, message: 'Your lifespan ends before the inscription completes.' };
    }
    ensureResidenceFormationSlots();
    const prev = G.sect.residence.formations.slots[slotIndex];
    const prevId = getResidenceFormationSlotId(prev);
    // Courtyard convenience: new lays start fueled and on so the first blessing is felt.
    G.sect.residence.formations.slots[slotIndex] = createResidenceFormationSlotState(formationId, {
        active: true,
        fuel: getFormationLayFuel(def)
    });
    const replaceNote = prevId && prevId !== formationId
        ? ` Replaced ${getFormationDef(prevId)?.name || 'previous pattern'}.`
        : '';
    const fiGain = getFormationF2bConfig().fi?.lay ?? 8;
    grantFormationInsight(fiGain);
    return {
        success: true,
        message: `${def.emoji} ${def.name} inscribed around your quarters — fueled and active.${replaceNote} (+${fiGain} FI)`
    };
}

function clearResidenceFormationSlot(slotIndex) {
    ensureFormationState();
    const maxSlots = getResidenceFormationSlotCount();
    if (slotIndex < 0 || slotIndex >= maxSlots) {
        return { success: false, message: 'Invalid formation slot.' };
    }
    const prev = G.sect.residence.formations.slots[slotIndex];
    if (!prev) return { success: false, message: 'Slot is already empty.' };
    const prevId = getResidenceFormationSlotId(prev);
    G.sect.residence.formations.slots[slotIndex] = null;
    const def = getFormationDef(prevId);
    return { success: true, message: `${def?.emoji || '☯️'} Formation cleared from slot ${slotIndex + 1}.` };
}

function setResidenceFormationActive(slotIndex, active) {
    ensureFormationState();
    const slot = getResidenceFormationSlot(slotIndex);
    if (!slot) return { success: false, message: 'Empty slot.' };
    if (slot.scattered || slot.integrity <= 0) {
        return { success: false, message: 'Pattern is scattered — clear and reinscribe.' };
    }
    const def = getFormationDef(slot.id);
    if (active) {
        if (slot.fuel <= 0) {
            return { success: false, message: `${def?.name || 'Formation'} has no fuel. Add spirit stones first.` };
        }
        slot.active = true;
        return { success: true, message: `${def?.emoji || '☯️'} ${def?.name || 'Formation'} activated.` };
    }
    slot.active = false;
    return { success: true, message: `${def?.emoji || '☯️'} ${def?.name || 'Formation'} shut down — standing ready.` };
}

function toggleResidenceFormationActive(slotIndex) {
    const slot = getResidenceFormationSlot(slotIndex);
    if (!slot) return { success: false, message: 'Empty slot.' };
    return setResidenceFormationActive(slotIndex, !slot.active);
}

function getAddFormationFuelBlockReason(slotIndex, fuelUnits) {
    ensureFormationState();
    if (typeof actionBlocked === 'function' && actionBlocked()) return 'You cannot tend formations right now.';
    const slot = getResidenceFormationSlot(slotIndex);
    if (!slot) return 'Empty slot.';
    if (slot.scattered || slot.integrity <= 0) return 'Pattern is scattered — clear and reinscribe.';
    const units = Math.max(0, Math.floor(Number(fuelUnits) || 0));
    if (units <= 0) return 'Choose how much fuel to add.';
    const def = getFormationDef(slot.id);
    const capacity = getFormationFuelCapacity(def);
    if (slot.fuel >= capacity) return 'Fuel stock is already full.';
    const cfg = getFormationF1aConfig();
    const room = capacity - slot.fuel;
    const add = Math.min(units, room);
    const cost = add * (cfg.stonePerFuel || 1);
    if ((G.stones || 0) < cost) return `Need ${cost} Spirit Stones (have ${G.stones || 0}).`;
    return null;
}

function addResidenceFormationFuel(slotIndex, fuelUnits) {
    const block = getAddFormationFuelBlockReason(slotIndex, fuelUnits);
    if (block) return { success: false, message: block };
    const slot = getResidenceFormationSlot(slotIndex);
    const def = getFormationDef(slot.id);
    const cfg = getFormationF1aConfig();
    const capacity = getFormationFuelCapacity(def);
    const room = capacity - slot.fuel;
    const add = Math.min(Math.floor(fuelUnits), room);
    const cost = add * (cfg.stonePerFuel || 1);
    G.stones -= cost;
    slot.fuel += add;
    return {
        success: true,
        message: `Fed ${def.emoji} ${def.name} with ${cost}💎 (+${add} mo fuel). Stock ${slot.fuel}/${capacity}.`
    };
}

function getMaintainFormationBlockReason(slotIndex) {
    ensureFormationState();
    if (typeof actionBlocked === 'function' && actionBlocked()) return 'You cannot tend formations right now.';
    const slot = getResidenceFormationSlot(slotIndex);
    if (!slot) return 'Empty slot.';
    if (slot.scattered || slot.integrity <= 0) {
        return 'Pattern is scattered — clear and reinscribe.';
    }
    const cfg = getFormationF1aConfig();
    if (slot.integrity >= cfg.integrityMax) return 'Lines are already sharp — no maintain needed.';
    const cost = cfg.maintain || {};
    if ((G.stones || 0) < (cost.stones || 0)) {
        return `Need ${cost.stones} Spirit Stones to touch up the pattern.`;
    }
    if (cost.materials && typeof getConstructionMaterialsBlock === 'function') {
        const matBlock = getConstructionMaterialsBlock({ materials: cost.materials });
        if (matBlock) return matBlock;
    }
    return null;
}

function maintainResidenceFormation(slotIndex) {
    const block = getMaintainFormationBlockReason(slotIndex);
    if (block) return { success: false, message: block };
    const def = getFormationDef(getResidenceFormationSlot(slotIndex).id);
    const cfg = getFormationF1aConfig();
    const cost = cfg.maintain || {};
    const months = cost.months || 1;
    if (cost.materials && typeof removeCraftMaterials === 'function' && !removeCraftMaterials(cost.materials)) {
        return { success: false, message: 'Missing materials.' };
    }
    if ((cost.stones || 0) > 0) G.stones -= cost.stones;
    if (!advanceTime(months, `Touching up ${def.name}`)) {
        if (cost.materials && typeof addCraftMaterial === 'function') {
            for (const [matId, qty] of Object.entries(cost.materials)) {
                addCraftMaterial(matId, qty);
            }
        }
        if ((cost.stones || 0) > 0) G.stones += cost.stones;
        return { success: false, message: 'Your lifespan ends before the touch-up completes.' };
    }
    const slot = getResidenceFormationSlot(slotIndex);
    if (slot?.id !== def.id) return { success: false, message: 'The quarters pattern is gone.' };
    const before = slot.integrity;
    slot.integrity = Math.min(cfg.integrityMax, slot.integrity + (cost.restore || 35));
    slot.scattered = false;
    const band = getFormationIntegrityBand(slot.integrity);
    const fiGain = getFormationF2bConfig().fi?.maintain ?? 3;
    grantFormationInsight(fiGain);
    return {
        success: true,
        message: `${def.emoji} ${def.name} lines refreshed (${before}→${slot.integrity}, ${getFormationIntegrityLabel(band)}). (+${fiGain} FI)`
    };
}

function getSectFormationSlotGroups() {
    if (typeof isSectFounded === 'function' && !isSectFounded()) return [];
    const anchors = typeof FORMATION_ANCHORS !== 'undefined' ? Object.keys(FORMATION_ANCHORS) : [];
    return [G.sect?.residence?.formations?.slots,
        ...anchors.filter(id => id !== 'residence').map(id => G.sect?.anchors?.[id]?.slots)];
}

function getNextFormationUpkeepBoundary(now) {
    const cfg = getFormationF1aConfig();
    const decay = cfg.integrityDecayPerMonth || 1;
    let next = Infinity;
    function check(slot, def) {
        if (!slot || !def || slot.scattered || !(slot.integrity > 1e-9)) return;
        next = Math.min(next, slot.integrity / decay);
        const running = getFormationOperatingMonths(slot, def, decay);
        if (running <= 1e-9) return;
        next = Math.min(next, running);
        for (const threshold of [cfg.bands.sharp, cfg.bands.fading]) {
            if (slot.integrity > threshold + 1e-9) next = Math.min(next, (slot.integrity - threshold) / decay);
        }
    }
    for (const slots of [G.dwelling?.formations?.slots, ...getSectFormationSlotGroups()]) {
        for (const raw of slots || []) {
            const slot = typeof raw === 'string' ? normalizeResidenceFormationSlot(raw) : raw;
            check(slot, getFormationDef(slot?.id));
        }
    }
    for (const inst of Object.values(G.worldFormations?.byId || {})) {
        check(inst, getFormationDef(inst?.formationId));
    }
    return now + next;
}

/**
 * Monthly tick for residence + sect anchors: active burn fuel; all laid lose integrity.
 */
function tickAllFormationSlots(monthsPassed) {
    if (!monthsPassed || monthsPassed <= 0) return;
    const slotGroups = [G.dwelling?.formations?.slots, ...getSectFormationSlotGroups()];
    if (!slotGroups.some(slots => slots?.some(Boolean))) return;
    ensureFormationState();
    const cfg = getFormationF1aConfig();
    const decay = cfg.integrityDecayPerMonth || 1;
    let fiAccrued = 0;

    function tickSlots(slots) {
        if (!slots?.length) return;
        for (let i = 0; i < slots.length; i++) {
            const slot = slots[i];
            if (!slot) continue;
            const def = getFormationDef(slot.id);
            if (!def) continue;

            if (slot.scattered || slot.integrity <= 0) {
                slot.scattered = true;
                slot.integrity = 0;
                slot.active = false;
                continue;
            }

            const runningMonths = Math.min(monthsPassed, getFormationOperatingMonths(slot, def, decay));
            const remainingFuel = slot.fuel - getFormationFuelPerMonth(def) * runningMonths;
            slot.integrity = Math.max(0, slot.integrity - decay * monthsPassed);
            if (runningMonths > 0) {
                slot.fuel = remainingFuel > 1e-9 ? remainingFuel : 0;
                if (slot.fuel === 0 && typeof addLog === 'function') {
                    addLog(`☯️ ${def.emoji} ${def.name} ran dry — still switched on, but inert until refueled.`);
                }
                const per = getFormationF2bConfig().fi?.activeMonth ?? 0.5;
                fiAccrued += per * runningMonths;
            }
            if (slot.integrity <= 1e-9) {
                slot.integrity = 0;
                slot.scattered = true;
                slot.active = false;
                if (typeof addLog === 'function') {
                    addLog(`☯️ ${def.emoji} ${def.name} scattered from neglect — the lines are gone.`);
                }
            }
        }
    }

    // Personal courtyard ticks even without a sect.
    tickSlots(G.dwelling?.formations?.slots);

    for (const slots of getSectFormationSlotGroups()) tickSlots(slots);
    if (fiAccrued > 0) {
        // Keep sub-tenth credit across segments and saves at the existing rate.
        const earned = (G.formationMaster.pendingUpkeepInsight || 0) + fiAccrued;
        const credit = Math.floor(earned * 10 + 1e-9) / 10;
        G.formationMaster.pendingUpkeepInsight = Math.max(0, earned - credit);
        grantFormationInsight(credit);
    }
}

if (typeof registerWorldTick === 'function') registerWorldTick('formationUpkeep', tickAllFormationSlots, 51);

function actionResidenceCultivate() {
    if (typeof actionBlocked === 'function' && actionBlocked()) return;
    if (!isSectFounded()) return;
    if (getResidenceLevel() < 1) {
        addLog('🏠 Upgrade your quarters before cultivating there.');
        fullRender();
        return;
    }
    beginActionLog();
    const months = typeof getFocusedCultivateMonths === 'function' ? getFocusedCultivateMonths() : ACTION_MONTHS.cultivate;
    const support = {};
    let cultivatePctMonths = 0;
    let foundationMonths = 0;
    const labels = new Set();
    if (!advanceTime(months, 'Cultivating at your quarters', {
        skipPassiveCirculation: true,
        onInterval: elapsed => {
            if (typeof recordCultivationSupport !== 'function') return;
            const fx = getResidenceFormationEffects(true);
            recordCultivationSupport(support, elapsed);
            cultivatePctMonths += fx.cultivatePct * elapsed;
            foundationMonths += fx.foundationPerCultivate * elapsed;
            for (const label of fx.labels) labels.add(label);
        }
    })) {
        cancelActionLog();
        fullRender();
        return;
    }
    const formFx = support.months > 0 ? {
        cultivatePct: cultivatePctMonths / support.months,
        foundationPerCultivate: foundationMonths / support.months,
        labels: [...labels]
    } : getResidenceFormationEffects();
    // Gather % already enters via getPassiveCultivationSupportMult → getResidenceFormationCultivateMult.
    // Do not pass it again as extraMult (double-count bug).
    const bonusParts = [];
    if (formFx.cultivatePct > 0) bonusParts.push(`formations +${Number(formFx.cultivatePct.toFixed(2))}%`);
    let cultMsg = '';
    if (typeof runFocusedCultivateSession === 'function') {
        cultMsg = runFocusedCultivateSession({
            support: getRecordedCultivationSupport(support),
            extraFoundation: formFx.foundationPerCultivate || 0,
            bonusNoteParts: bonusParts,
            logPrefix: '🏠 At your quarters'
        });
    } else if (typeof runCultivateSession === 'function') {
        cultMsg = runCultivateSession({
            extraFoundation: formFx.foundationPerCultivate || 0,
            bonusNoteParts: bonusParts,
            logPrefix: '🏠 At your quarters'
        });
    }
    if (formFx.labels.length) {
        cultMsg += ` · Running: ${formFx.labels.join(', ')}`;
    } else {
        const laid = getLaidResidenceFormations();
        if (laid.length) {
            cultMsg += ' · Courtyard patterns laid but not running (fuel / switch / integrity).';
        }
    }
    commitActionLog(cultMsg || '🏠 You cultivate at your quarters.');
    if (typeof triggerTutorial === 'function') triggerTutorial('first_cultivate');
    fullRender();
}

function formatFormationSlotStatusHtml(slot) {
    if (!slot) return '';
    const def = getFormationDef(slot.id);
    const capacity = getFormationFuelCapacity(def);
    const band = getFormationIntegrityBand(slot.integrity);
    const bandLabel = getFormationIntegrityLabel(band);
    let switchLabel = 'Off';
    if (slot.scattered) switchLabel = 'Scattered';
    else if (slot.active && slot.fuel <= 0) switchLabel = 'On · Starved';
    else if (slot.active) switchLabel = 'On';
    const running = isResidenceFormationRunning(slot);
    return `<div class="sect-formation-status" data-integrity="${band}">
        <span>${switchLabel}</span>
        <span>Fuel ${Math.floor(slot.fuel)}/${capacity}</span>
        <span title="Inscription integrity — lines fade if neglected">${bandLabel} (${Math.floor(slot.integrity)})</span>
        <span class="sect-formation-running">${running ? 'Running' : 'Not running'}</span>
    </div>`;
}

/** Compact courtyard formation panel for the personal dwelling Lodge popup. */
function renderPersonalDwellingFormationsHtml() {
    ensureFormationState();
    const cfg = getFormationF1aConfig();
    const owned = (G.dwelling?.mode || 'homeless') === 'owned';
    let html = `<div class="sect-section-title" style="margin-top:14px;">☯️ Courtyard Formations</div>`;
    if (!owned) {
        html += `<p class="sect-hint">Own a courtyard to permanently inscribe patterns here. Rent alone does not grant install rights.</p>`;
        return html;
    }
    html += renderFormationShelfHtml();
    const slotCount = getPersonalDwellingFormationSlotCount();
    if (slotCount <= 0) {
        html += `<p class="sect-hint">No formation slots on this dwelling.</p>`;
        return html;
    }

    const layable = Object.keys(G.formationShelf || {})
        .map(id => getFormationDef(id))
        .filter(def => def && def.implemented !== false && knowsFormation(def.id) && formationCanLayAt(def, 'residence'));

    const fx = getPersonalDwellingFormationEffects();
    if (fx.cultivatePct > 0 || fx.foundationPerCultivate > 0) {
        const parts = [];
        if (fx.cultivatePct > 0) parts.push(`+${fx.cultivatePct}% cultivate`);
        if (fx.foundationPerCultivate > 0) parts.push(`+${fx.foundationPerCultivate} Foundation/session`);
        html += `<div class="sect-formation-summary">Running here: <strong>${parts.join(' · ')}</strong></div>`;
    } else if ((G.dwelling.formations?.slots || []).some(Boolean)) {
        html += `<div class="sect-formation-summary sect-formation-summary-idle">Pattern laid — not running here (fuel / switch / integrity), or you are away from this settlement.</div>`;
    } else {
        html += `<p class="sect-hint">Laid patterns need <strong>fuel</strong> and an <strong>on</strong> switch. Blessings only apply while you are at this settlement.</p>`;
    }

    ensurePersonalDwellingFormationSlots();
    const slots = G.dwelling.formations.slots;
    html += `<div class="sect-formation-slots">`;
    for (let i = 0; i < slotCount; i++) {
        const slot = slots[i];
        const laidId = getResidenceFormationSlotId(slot);
        const laidDef = laidId ? getFormationDef(laidId) : null;
        const band = slot ? getFormationIntegrityBand(slot.integrity) : null;
        html += `<div class="sect-formation-slot${band ? ` is-${band}` : ''}">`;
        html += `<div class="sect-formation-slot-head"><span>Slot ${i + 1}</span>`;
        if (laidDef) html += `<span class="sect-formation-active">${laidDef.emoji} ${laidDef.name}</span>`;
        else html += `<span class="sect-formation-empty">Empty</span>`;
        html += `</div>`;
        if (laidDef && slot) {
            html += `<p class="sect-hint">${laidDef.desc}</p>`;
            html += formatFormationSlotStatusHtml(slot);
            html += `<div class="sect-formation-controls">`;
            if (!slot.scattered) {
                html += `<button type="button" class="sect-action-btn dwelling-formation-toggle" data-dwelling-formation-toggle="${i}">
                    ${slot.active ? 'Shut down' : 'Activate'}
                </button>`;
                (cfg.fuelPresets || [3, 6, 12]).forEach(units => {
                    const fuelBlock = getAddPersonalDwellingFormationFuelBlockReason(i, units);
                    html += `<button type="button" class="dwelling-formation-fuel" data-dwelling-formation-fuel="${i}" data-fuel-units="${units}"
                        ${fuelBlock ? `disabled title="${escapeSectAttr(fuelBlock)}"` : ''}>
                        +${units} mo fuel (${units * (cfg.stonePerFuel || 1)}💎)
                    </button>`;
                });
                const maintainBlock = getMaintainPersonalDwellingFormationBlockReason(i);
                html += `<button type="button" class="dwelling-formation-maintain" data-dwelling-formation-maintain="${i}"
                    ${maintainBlock ? `disabled title="${escapeSectAttr(maintainBlock)}"` : ''}>
                    Maintain lines (${cfg.maintain?.stones || 0}💎)
                </button>`;
            } else {
                html += `<p class="sect-hint">Scattered — clear and reinscribe.</p>`;
            }
            html += `<button type="button" class="sect-action-btn dwelling-formation-clear" data-dwelling-formation-clear="${i}">Clear slot</button>`;
            html += `</div>`;
        }
        if (layable.length) {
            html += `<div class="sect-formation-lay-row">`;
            layable.forEach(def => {
                const block = getLayPersonalDwellingFormationBlockReason(i, def.id);
                const cost = def.layCost;
                const matHint = cost?.months ? `${cost.months}mo` : '';
                html += `<button type="button" class="dwelling-formation-lay" data-dwelling-formation-lay="${def.id}" data-dwelling-formation-slot="${i}"
                    ${block ? `disabled title="${escapeSectAttr(block)}"` : ''}>
                    ${def.emoji} Inscribe ${def.name}${matHint ? ` (${matHint})` : ''}
                </button>`;
            });
            html += `</div>`;
        }
        html += `</div>`;
    }
    html += `</div>`;
    return html;
}

function wirePersonalDwellingFormationControls(root) {
    if (!root) return;
    root.querySelectorAll('[data-formation-decipher]').forEach(btn => {
        btn.addEventListener('click', () => {
            const res = decipherFormation(btn.getAttribute('data-formation-decipher'));
            if (typeof addLog === 'function') addLog(res.message);
            if (typeof openDwellingPopup === 'function') openDwellingPopup();
            else if (typeof fullRender === 'function') fullRender();
        });
    });
    root.querySelectorAll('[data-dwelling-formation-lay]').forEach(btn => {
        btn.addEventListener('click', () => {
            const id = btn.getAttribute('data-dwelling-formation-lay');
            const slot = Number(btn.getAttribute('data-dwelling-formation-slot'));
            const res = layPersonalDwellingFormation(slot, id);
            if (typeof addLog === 'function') addLog(res.message);
            if (typeof openDwellingPopup === 'function') openDwellingPopup();
            else if (typeof fullRender === 'function') fullRender();
        });
    });
    root.querySelectorAll('[data-dwelling-formation-toggle]').forEach(btn => {
        btn.addEventListener('click', () => {
            const slot = Number(btn.getAttribute('data-dwelling-formation-toggle'));
            const res = togglePersonalDwellingFormationActive(slot);
            if (typeof addLog === 'function') addLog(res.message);
            if (typeof openDwellingPopup === 'function') openDwellingPopup();
        });
    });
    root.querySelectorAll('[data-dwelling-formation-fuel]').forEach(btn => {
        btn.addEventListener('click', () => {
            const slot = Number(btn.getAttribute('data-dwelling-formation-fuel'));
            const units = Number(btn.getAttribute('data-fuel-units'));
            const res = addPersonalDwellingFormationFuel(slot, units);
            if (typeof addLog === 'function') addLog(res.message);
            if (typeof openDwellingPopup === 'function') openDwellingPopup();
        });
    });
    root.querySelectorAll('[data-dwelling-formation-maintain]').forEach(btn => {
        btn.addEventListener('click', () => {
            const slot = Number(btn.getAttribute('data-dwelling-formation-maintain'));
            const res = maintainPersonalDwellingFormation(slot);
            if (typeof addLog === 'function') addLog(res.message);
            if (typeof openDwellingPopup === 'function') openDwellingPopup();
        });
    });
    root.querySelectorAll('[data-dwelling-formation-clear]').forEach(btn => {
        btn.addEventListener('click', () => {
            const slot = Number(btn.getAttribute('data-dwelling-formation-clear'));
            const res = clearPersonalDwellingFormationSlot(slot);
            if (typeof addLog === 'function') addLog(res.message);
            if (typeof openDwellingPopup === 'function') openDwellingPopup();
        });
    });
}

function renderFormationShelfHtml() {
    ensureFormationState();
    const tier = getFormationMasterTier();
    const title = getFormationMasterTitle(tier);
    const fi = getFormationMasterInsight();
    let html = `<div class="sect-section-title">📜 Formation Shelf</div>`;
    html += `<p class="sect-hint">Master: <strong>${title}</strong> (tier ${tier}) · Insight: <strong>${fi}</strong> FI — caps which formation tiers you may lay. Decipher raises rank only through Inscriber (2); Adept needs a proof exam.</p>`;
    html += renderFormationExamHtml();

    const entries = Object.values(G.formationShelf || {}).sort((a, b) => {
        const na = getFormationDef(a.formationId)?.name || a.formationId;
        const nb = getFormationDef(b.formationId)?.name || b.formationId;
        return na.localeCompare(nb);
    });

    if (!entries.length) {
        html += `<p class="sect-hint">No formation manuals yet. Upgrade quarters for a novice gather diagram, or buy one at a market.</p>`;
        return html;
    }

    html += `<ul class="sect-formation-manual-list">`;
    entries.forEach(entry => {
        const def = getFormationDef(entry.formationId);
        if (!def) return;
        const ft = def.formationTier || 1;
        if (entry.deciphered) {
            const canLay = knowsFormation(def.id);
            const layNote = canLay
                ? 'Ready to lay'
                : `Deciphered — need Master tier ${ft} to lay`;
            html += `<li>${def.emoji} <strong>${def.name}</strong> <span class="sect-formation-shelf-badge is-ready">${layNote}</span>
                <div class="sect-hint">${def.desc} · ${ft}${ft === 1 ? 'st' : ft === 2 ? 'nd' : 'th'}-tier</div>
            </li>`;
        } else {
            const months = getDecipherFormationMonths(def);
            const stones = getDecipherFormationStones(def);
            const block = getDecipherFormationBlockReason(def.id);
            html += `<li>${def.emoji} <strong>${def.name}</strong> <span class="sect-formation-shelf-badge is-unread">Unread</span>
                <div class="sect-hint">${def.desc}</div>
                <button type="button" class="sect-action-btn sect-formation-decipher-btn" data-formation-decipher="${def.id}"
                    ${block ? `disabled title="${escapeSectAttr(block)}"` : ''}>
                    Decipher (${months} mo · ${stones}💎)
                </button>
            </li>`;
        }
    });
    html += `</ul>`;
    return html;
}

function getNextFormationMasterExamTarget() {
    const tier = getFormationMasterTier();
    const exams = getFormationF2bConfig().exams || {};
    const next = tier + 1;
    return exams[next] ? next : null;
}

function getFormationMasterExamDef(toTier) {
    return getFormationF2bConfig().exams?.[toTier] || null;
}

function getFormationExamBlockReason(toTier) {
    ensureFormationState();
    if (typeof actionBlocked === 'function' && actionBlocked()) return 'You cannot attempt an exam right now.';
    if (G.inCombat) return 'Cannot attempt a proof lay during combat.';
    const exam = getFormationMasterExamDef(toTier);
    if (!exam) return 'No exam available for that rank.';
    if (getFormationMasterTier() !== exam.fromTier) {
        return `Requires Formation Master tier ${exam.fromTier} (${getFormationMasterTitle(exam.fromTier)}).`;
    }
    if (getFormationMasterInsight() < exam.fiCost) {
        return `Need ${exam.fiCost} Formation Insight (have ${getFormationMasterInsight()}).`;
    }
    const realmIdx = typeof getEffectiveRealmIdx === 'function'
        ? getEffectiveRealmIdx()
        : (G.realmIdx || 0);
    if (exam.minRealmIdx != null && realmIdx < exam.minRealmIdx) {
        const realmName = typeof PATHS !== 'undefined'
            ? (PATHS[G.path]?.realms?.[exam.minRealmIdx] || `realm ${exam.minRealmIdx + 1}`)
            : `realm ${exam.minRealmIdx + 1}`;
        return `Soft gate: reach ${realmName} before the heavens take your proof seriously.`;
    }
    const last = G.formationMaster.lastExamAgeMonths;
    if (last != null && exam.cooldownMonths) {
        const elapsed = (G.ageMonths || 0) - last;
        if (elapsed < exam.cooldownMonths) {
            return `Exam cooldown — ${exam.cooldownMonths - elapsed} months remain.`;
        }
    }
    if ((G.stones || 0) < (exam.stones || 0)) {
        return `Need ${exam.stones} Spirit Stones for the proof lay.`;
    }
    if (exam.materials && typeof getConstructionMaterialsBlock === 'function') {
        const matBlock = getConstructionMaterialsBlock({ materials: exam.materials });
        if (matBlock) return matBlock;
    }
    // Prefer meditation chamber for Adept proof; residence courtyard as fallback.
    const chamberLv = typeof getBuildingLevel === 'function' ? getBuildingLevel('meditation_chamber') : 0;
    const resLv = typeof getResidenceLevel === 'function' ? getResidenceLevel() : 0;
    if (chamberLv < 1 && resLv < 1) {
        return 'Need a Meditation Chamber or upgraded quarters for the proof inscription.';
    }
    return null;
}

function getFormationExamSuccessChance(toTier) {
    const exam = getFormationMasterExamDef(toTier);
    if (!exam) return 0;
    const extraFi = Math.max(0, getFormationMasterInsight() - (exam.fiCost || 0));
    const bonus = Math.min(
        exam.fiSuccessBonusCap ?? 0.22,
        extraFi * (exam.fiSuccessBonusPerPoint ?? 0.004)
    );
    return Math.min(0.92, (exam.baseSuccess ?? 0.62) + bonus);
}

/**
 * Proof-lay exam to raise master tier (F2b). Currently ships Inscriber → Adept (3).
 */
function attemptFormationMasterExam(toTier) {
    const target = toTier || getNextFormationMasterExamTarget();
    const block = getFormationExamBlockReason(target);
    if (block) return { success: false, message: block };
    const exam = getFormationMasterExamDef(target);
    const months = exam.months || 4;
    const stones = exam.stones || 0;
    const chance = getFormationExamSuccessChance(target);
    if (exam.materials && typeof removeCraftMaterials === 'function' && !removeCraftMaterials(exam.materials)) {
        return { success: false, message: 'Missing materials.' };
    }
    if (stones > 0) G.stones -= stones;
    G.formationMaster.insight = Math.max(0, (G.formationMaster.insight || 0) - (exam.fiCost || 0));
    G.formationMaster.lastExamAgeMonths = G.ageMonths || 0;

    if (!advanceTime(months, exam.proofLabel || 'Formation master proof lay')) {
        if (exam.materials && typeof addCraftMaterial === 'function') {
            for (const [matId, qty] of Object.entries(exam.materials)) addCraftMaterial(matId, qty);
        }
        if (stones > 0) G.stones += stones;
        G.formationMaster.insight += exam.fiCost || 0;
        G.formationMaster.lastExamAgeMonths = null;
        return { success: false, message: 'Your lifespan ends before the proof completes.' };
    }

    const roll = Math.random();
    if (roll > chance) {
        return {
            success: false,
            message: `Proof lay fails (had ~${Math.round(chance * 100)}% chance). Materials and FI spent. Cooldown ${exam.cooldownMonths || 6} months.`
        };
    }

    G.formationMaster.tier = exam.toTier || target;
    const title = getFormationMasterTitle();
    return {
        success: true,
        message: `Proof accepted. You are now ${title} (tier ${G.formationMaster.tier}). 3rd-tier patterns such as Vein Seal Ward are within reach.`
    };
}

function renderFormationExamHtml() {
    const next = getNextFormationMasterExamTarget();
    if (!next) {
        if (getFormationMasterTier() >= 3) {
            return `<p class="sect-hint">Adept proven. Array Disciple exams wait on array-assist content.</p>`;
        }
        return '';
    }
    const exam = getFormationMasterExamDef(next);
    if (!exam) return '';
    const block = getFormationExamBlockReason(next);
    const chance = Math.round(getFormationExamSuccessChance(next) * 100);
    const toTitle = getFormationMasterTitle(next);
    let html = `<div class="sect-formation-exam">`;
    html += `<div class="sect-section-title sect-section-muted">🎓 Master Exam → ${toTitle}</div>`;
    html += `<p class="sect-hint">${exam.proofLabel || 'Proof lay'}: ${exam.fiCost} FI · ${exam.months} mo · ${exam.stones}💎 · ~${chance}% success. Fail keeps cooldown; materials are spent.</p>`;
    html += `<button type="button" class="sect-action-btn sect-formation-exam-btn" data-formation-exam="${next}"
        ${block ? `disabled title="${escapeSectAttr(block)}"` : ''}>
        Attempt ${toTitle} exam
    </button>`;
    if (block) html += `<p class="sect-hint">${block}</p>`;
    html += `</div>`;
    return html;
}

function renderResidenceFormationsHtml() {
    ensureFormationState();
    const cfg = getFormationF1aConfig();
    const slotCount = getResidenceFormationSlotCount();
    const residenceLv = getResidenceLevel();
    let html = renderFormationShelfHtml();
    html += `<div class="sect-section-title">☯️ Courtyard Formations</div>`;

    if (residenceLv < 1) {
        html += `<p class="sect-hint">Upgrade to Inner Court Room for a courtyard slot — and an unread novice gather diagram.</p>`;
        return html;
    }

    if (slotCount <= 0) {
        html += `<p class="sect-hint">No formation slots at this residence level.</p>`;
        return html;
    }

    const layable = Object.keys(G.formationShelf || {})
        .map(id => getFormationDef(id))
        .filter(def => def && def.implemented !== false && knowsFormation(def.id) && formationCanLayAt(def, 'residence'));

    const hasUnread = Object.values(G.formationShelf || {}).some(e => e && !e.deciphered);

    if (!layable.length) {
        html += `<p class="sect-hint">${hasUnread
            ? 'Decipher an unread manual on your shelf before inscribing.'
            : 'No layable patterns yet. Decipher a diagram or buy one at the market.'}</p>`;
    } else {
        html += `<p class="sect-hint">Laid patterns need <strong>fuel</strong> and an <strong>on</strong> switch to run. Neglect fades the lines — maintain to refresh them.</p>`;
    }

    const fx = getResidenceFormationEffects();
    if (fx.cultivatePct > 0 || fx.foundationPerCultivate > 0) {
        const parts = [];
        if (fx.cultivatePct > 0) parts.push(`+${fx.cultivatePct}% cultivate`);
        if (fx.foundationPerCultivate > 0) parts.push(`+${fx.foundationPerCultivate} Foundation/session`);
        html += `<div class="sect-formation-summary">Running bonus: <strong>${parts.join(' · ')}</strong></div>`;
    } else if (getLaidResidenceFormations().length) {
        html += `<div class="sect-formation-summary sect-formation-summary-idle">Patterns laid — none running (check fuel, switch, or integrity).</div>`;
    }

    ensureResidenceFormationSlots();
    const slots = G.sect.residence.formations.slots;
    html += `<div class="sect-formation-slots">`;
    for (let i = 0; i < slotCount; i++) {
        const slot = slots[i];
        const laidId = getResidenceFormationSlotId(slot);
        const laidDef = laidId ? getFormationDef(laidId) : null;
        const band = slot ? getFormationIntegrityBand(slot.integrity) : null;
        html += `<div class="sect-formation-slot${band ? ` is-${band}` : ''}">`;
        html += `<div class="sect-formation-slot-head"><span>Slot ${i + 1}</span>`;
        if (laidDef) {
            html += `<span class="sect-formation-active">${laidDef.emoji} ${laidDef.name}</span>`;
        } else {
            html += `<span class="sect-formation-empty">Empty</span>`;
        }
        html += `</div>`;
        if (laidDef && slot) {
            html += `<p class="sect-hint">${laidDef.desc}</p>`;
            html += formatFormationSlotStatusHtml(slot);
            html += `<div class="sect-formation-controls">`;
            if (!slot.scattered) {
                const canOn = !slot.active && slot.fuel > 0;
                const canOff = !!slot.active;
                html += `<button type="button" class="sect-action-btn sect-formation-toggle-btn" data-formation-toggle="${i}"
                    ${(!canOn && !canOff) ? `disabled title="${escapeSectAttr(slot.fuel <= 0 ? 'Add fuel first.' : '')}"` : ''}>
                    ${slot.active ? 'Shut down' : 'Activate'}
                </button>`;
                (cfg.fuelPresets || [3, 6, 12]).forEach(units => {
                    const fuelBlock = getAddFormationFuelBlockReason(i, units);
                    html += `<button type="button" class="sect-formation-fuel-btn" data-formation-fuel="${i}" data-fuel-units="${units}"
                        ${fuelBlock ? `disabled title="${escapeSectAttr(fuelBlock)}"` : ''}>
                        +${units} mo fuel (${units * (cfg.stonePerFuel || 1)}💎)
                    </button>`;
                });
                const maintainBlock = getMaintainFormationBlockReason(i);
                html += `<button type="button" class="sect-formation-maintain-btn" data-formation-maintain="${i}"
                    ${maintainBlock ? `disabled title="${escapeSectAttr(maintainBlock)}"` : ''}>
                    Maintain lines (${cfg.maintain?.stones || 0}💎)
                </button>`;
            } else {
                html += `<p class="sect-hint sect-formation-scattered-hint">Scattered — clear the slot and reinscribe the pattern.</p>`;
            }
            html += `<button type="button" class="sect-action-btn sect-formation-clear-btn" data-formation-clear="${i}">Clear slot</button>`;
            html += `</div>`;
        }
        if (layable.length) {
            html += `<div class="sect-formation-lay-row">`;
            layable.forEach(def => {
                const block = getLayFormationBlockReason(i, def.id);
                const cost = def.layCost;
                const matHint = cost?.months ? `${cost.months}mo` : '';
                html += `<button type="button" class="sect-formation-lay-btn" data-formation-lay="${def.id}" data-formation-slot="${i}"
                    ${block ? `disabled title="${escapeSectAttr(block)}"` : ''}>
                    ${def.emoji} Inscribe ${def.name}${matHint ? ` (${matHint})` : ''}
                </button>`;
            });
            html += `</div>`;
        }
        html += `</div>`;
    }
    html += `</div>`;

    html += `<button type="button" class="sect-action-btn" id="btnResidenceCultivate">🏠 Cultivate at quarters (${ACTION_MONTHS.cultivate} months)</button>`;
    return html;
}

// ============================================
// F2a — Sect formation anchors
// ============================================

function getFormationAnchorDef(anchorId) {
    return typeof FORMATION_ANCHORS !== 'undefined' ? FORMATION_ANCHORS[anchorId] : null;
}

function formationCanLayAt(def, anchorId) {
    if (!def || def.implemented === false) return false;
    if (Array.isArray(def.anchors) && def.anchors.length) {
        return def.anchors.includes(anchorId);
    }
    return def.deploy === anchorId;
}

function ensureAllSectFormationAnchors() {
    if (!G.sect) return;
    if (!G.sect.anchors || typeof G.sect.anchors !== 'object') G.sect.anchors = {};
    Object.keys(typeof FORMATION_ANCHORS !== 'undefined' ? FORMATION_ANCHORS : {}).forEach(anchorId => {
        if (anchorId === 'residence') return;
        ensureSectFormationAnchor(anchorId);
    });
}

function getSectFormationAnchorSlotCount(anchorId) {
    const aDef = getFormationAnchorDef(anchorId);
    if (!aDef || aDef.kind !== 'building') return 0;
    const buildingId = aDef.buildingId || anchorId;
    const lv = typeof getBuildingLevel === 'function' ? getBuildingLevel(buildingId) : (G.sect?.buildings?.[buildingId] || 0);
    return lv >= 1 ? 1 : 0;
}

function ensureSectFormationAnchor(anchorId) {
    if (!G.sect.anchors) G.sect.anchors = {};
    if (!G.sect.anchors[anchorId]) G.sect.anchors[anchorId] = { slots: [] };
    if (!Array.isArray(G.sect.anchors[anchorId].slots)) G.sect.anchors[anchorId].slots = [];
    const max = getSectFormationAnchorSlotCount(anchorId);
    const slots = G.sect.anchors[anchorId].slots;
    while (slots.length < max) slots.push(null);
    while (slots.length > max) slots.pop();
    const known = G.knownFormations || [];
    for (let i = 0; i < slots.length; i++) {
        const normalized = normalizeResidenceFormationSlot(slots[i]);
        if (normalized && !known.includes(normalized.id)) slots[i] = null;
        else if (normalized && !formationCanLayAt(getFormationDef(normalized.id), anchorId)) slots[i] = null;
        else slots[i] = normalized;
    }
}

function getSectFormationAnchorSlot(anchorId, slotIndex) {
    ensureSectFormationAnchor(anchorId);
    return G.sect.anchors[anchorId]?.slots?.[slotIndex] || null;
}

function getLayAnchorFormationBlockReason(anchorId, slotIndex, formationId) {
    ensureFormationState();
    if (!isSectFounded()) return 'Found a sect first.';
    if (typeof actionBlocked === 'function' && actionBlocked()) return 'You cannot inscribe a formation right now.';
    const aDef = getFormationAnchorDef(anchorId);
    if (!aDef || aDef.kind !== 'building') return 'Invalid anchor.';
    const buildingId = aDef.buildingId || anchorId;
    const bLv = typeof getBuildingLevel === 'function' ? getBuildingLevel(buildingId) : 0;
    if (bLv < 1) return `Construct the ${aDef.label} first.`;
    const def = getFormationDef(formationId);
    if (!def) return 'Unknown formation.';
    if (def.implemented === false) return `${def.name} is not yet available.`;
    if (!formationCanLayAt(def, anchorId)) return `This formation cannot be laid at the ${aDef.label}.`;
    if (!knowsFormation(formationId)) {
        if (!isFormationDeciphered(formationId)) {
            if (getFormationShelfEntry(formationId)) return `Decipher ${def.name} on your formation shelf first.`;
            return `You have no manual for ${def.name}.`;
        }
        const need = def.formationTier || 1;
        return `Requires Formation Master tier ${need} (${getFormationMasterTitle(need)}) to lay.`;
    }
    const minB = def.minBuildingLevelByAnchor?.[anchorId];
    if (minB != null && bLv < minB) return `Requires ${aDef.label} level ${minB}.`;
    const maxSlots = getSectFormationAnchorSlotCount(anchorId);
    if (slotIndex < 0 || slotIndex >= maxSlots) return 'Invalid formation slot.';
    const cost = def.layCost;
    if (!cost) return 'Cannot inscribe this formation.';
    if (typeof getConstructionMaterialsBlock === 'function') {
        const matBlock = getConstructionMaterialsBlock(cost);
        if (matBlock) return matBlock;
    }
    return null;
}

function laySectAnchorFormation(anchorId, slotIndex, formationId) {
    const block = getLayAnchorFormationBlockReason(anchorId, slotIndex, formationId);
    if (block) return { success: false, message: block };
    const def = getFormationDef(formationId);
    const aDef = getFormationAnchorDef(anchorId);
    const cost = def.layCost;
    const months = cost.months || 2;
    if (cost.materials && typeof removeCraftMaterials === 'function' && !removeCraftMaterials(cost.materials)) {
        return { success: false, message: 'Missing materials.' };
    }
    if (!advanceTime(months, `Inscribing ${def.name} at ${aDef.label}`)) {
        if (cost.materials && typeof addCraftMaterial === 'function') {
            for (const [matId, qty] of Object.entries(cost.materials)) addCraftMaterial(matId, qty);
        }
        return { success: false, message: 'Your lifespan ends before the inscription completes.' };
    }
    ensureSectFormationAnchor(anchorId);
    const prev = G.sect.anchors[anchorId].slots[slotIndex];
    const prevId = getResidenceFormationSlotId(prev);
    const activeDefault = def.defaultActiveOnLay === false ? false : true;
    G.sect.anchors[anchorId].slots[slotIndex] = createResidenceFormationSlotState(formationId, {
        active: activeDefault,
        fuel: getFormationLayFuel(def)
    });
    const replaceNote = prevId && prevId !== formationId
        ? ` Replaced ${getFormationDef(prevId)?.name || 'previous pattern'}.`
        : '';
    const runNote = activeDefault
        ? ' — fueled and active.'
        : ' — fueled and standing ready (switch off).';
    const fiGain = getFormationF2bConfig().fi?.lay ?? 8;
    grantFormationInsight(fiGain);
    return {
        success: true,
        message: `${def.emoji} ${def.name} inscribed at the ${aDef.label}${runNote}${replaceNote} (+${fiGain} FI)`
    };
}

function clearSectAnchorFormationSlot(anchorId, slotIndex) {
    ensureFormationState();
    const maxSlots = getSectFormationAnchorSlotCount(anchorId);
    if (slotIndex < 0 || slotIndex >= maxSlots) return { success: false, message: 'Invalid formation slot.' };
    const prev = getSectFormationAnchorSlot(anchorId, slotIndex);
    if (!prev) return { success: false, message: 'Slot is already empty.' };
    const prevId = getResidenceFormationSlotId(prev);
    G.sect.anchors[anchorId].slots[slotIndex] = null;
    const def = getFormationDef(prevId);
    return { success: true, message: `${def?.emoji || '☯️'} Formation cleared from ${getFormationAnchorDef(anchorId)?.label || anchorId}.` };
}

function setSectAnchorFormationActive(anchorId, slotIndex, active) {
    ensureFormationState();
    const slot = getSectFormationAnchorSlot(anchorId, slotIndex);
    if (!slot) return { success: false, message: 'Empty slot.' };
    if (slot.scattered || slot.integrity <= 0) {
        return { success: false, message: 'Pattern is scattered — clear and reinscribe.' };
    }
    const def = getFormationDef(slot.id);
    if (active) {
        if (slot.fuel <= 0) {
            return { success: false, message: `${def?.name || 'Formation'} has no fuel. Add spirit stones first.` };
        }
        slot.active = true;
        return { success: true, message: `${def?.emoji || '☯️'} ${def?.name || 'Formation'} activated at the ${getFormationAnchorDef(anchorId)?.label || anchorId}.` };
    }
    slot.active = false;
    return { success: true, message: `${def?.emoji || '☯️'} ${def?.name || 'Formation'} shut down — standing ready.` };
}

function toggleSectAnchorFormationActive(anchorId, slotIndex) {
    const slot = getSectFormationAnchorSlot(anchorId, slotIndex);
    if (!slot) return { success: false, message: 'Empty slot.' };
    return setSectAnchorFormationActive(anchorId, slotIndex, !slot.active);
}

function getAddAnchorFormationFuelBlockReason(anchorId, slotIndex, fuelUnits) {
    ensureFormationState();
    if (typeof actionBlocked === 'function' && actionBlocked()) return 'You cannot tend formations right now.';
    const slot = getSectFormationAnchorSlot(anchorId, slotIndex);
    if (!slot) return 'Empty slot.';
    if (slot.scattered || slot.integrity <= 0) return 'Pattern is scattered — clear and reinscribe.';
    const units = Math.max(0, Math.floor(Number(fuelUnits) || 0));
    if (units <= 0) return 'Choose how much fuel to add.';
    const def = getFormationDef(slot.id);
    const capacity = getFormationFuelCapacity(def);
    if (slot.fuel >= capacity) return 'Fuel stock is already full.';
    const cfg = getFormationF1aConfig();
    const room = capacity - slot.fuel;
    const add = Math.min(units, room);
    const cost = add * (cfg.stonePerFuel || 1);
    if ((G.stones || 0) < cost) return `Need ${cost} Spirit Stones (have ${G.stones || 0}).`;
    return null;
}

function addSectAnchorFormationFuel(anchorId, slotIndex, fuelUnits) {
    const block = getAddAnchorFormationFuelBlockReason(anchorId, slotIndex, fuelUnits);
    if (block) return { success: false, message: block };
    const slot = getSectFormationAnchorSlot(anchorId, slotIndex);
    const def = getFormationDef(slot.id);
    const cfg = getFormationF1aConfig();
    const capacity = getFormationFuelCapacity(def);
    const room = capacity - slot.fuel;
    const add = Math.min(Math.floor(fuelUnits), room);
    const cost = add * (cfg.stonePerFuel || 1);
    G.stones -= cost;
    slot.fuel += add;
    return {
        success: true,
        message: `Fed ${def.emoji} ${def.name} with ${cost}💎 (+${add} mo fuel). Stock ${slot.fuel}/${capacity}.`
    };
}

function getMaintainAnchorFormationBlockReason(anchorId, slotIndex) {
    ensureFormationState();
    if (typeof actionBlocked === 'function' && actionBlocked()) return 'You cannot tend formations right now.';
    const slot = getSectFormationAnchorSlot(anchorId, slotIndex);
    if (!slot) return 'Empty slot.';
    if (slot.scattered || slot.integrity <= 0) return 'Pattern is scattered — clear and reinscribe.';
    const cfg = getFormationF1aConfig();
    if (slot.integrity >= cfg.integrityMax) return 'Lines are already sharp — no maintain needed.';
    const cost = cfg.maintain || {};
    if ((G.stones || 0) < (cost.stones || 0)) {
        return `Need ${cost.stones} Spirit Stones to touch up the pattern.`;
    }
    if (cost.materials && typeof getConstructionMaterialsBlock === 'function') {
        const matBlock = getConstructionMaterialsBlock({ materials: cost.materials });
        if (matBlock) return matBlock;
    }
    return null;
}

function maintainSectAnchorFormation(anchorId, slotIndex) {
    const block = getMaintainAnchorFormationBlockReason(anchorId, slotIndex);
    if (block) return { success: false, message: block };
    const def = getFormationDef(getSectFormationAnchorSlot(anchorId, slotIndex).id);
    const cfg = getFormationF1aConfig();
    const cost = cfg.maintain || {};
    const months = cost.months || 1;
    if (cost.materials && typeof removeCraftMaterials === 'function' && !removeCraftMaterials(cost.materials)) {
        return { success: false, message: 'Missing materials.' };
    }
    if ((cost.stones || 0) > 0) G.stones -= cost.stones;
    if (!advanceTime(months, `Touching up ${def.name}`)) {
        if (cost.materials && typeof addCraftMaterial === 'function') {
            for (const [matId, qty] of Object.entries(cost.materials)) addCraftMaterial(matId, qty);
        }
        if ((cost.stones || 0) > 0) G.stones += cost.stones;
        return { success: false, message: 'Your lifespan ends before the touch-up completes.' };
    }
    const slot = getSectFormationAnchorSlot(anchorId, slotIndex);
    if (slot?.id !== def.id) return { success: false, message: 'The installed pattern is gone.' };
    const before = slot.integrity;
    slot.integrity = Math.min(cfg.integrityMax, slot.integrity + (cost.restore || 35));
    slot.scattered = false;
    const band = getFormationIntegrityBand(slot.integrity);
    const fiGain = getFormationF2bConfig().fi?.maintain ?? 3;
    grantFormationInsight(fiGain);
    return {
        success: true,
        message: `${def.emoji} ${def.name} lines refreshed (${before}→${slot.integrity}, ${getFormationIntegrityLabel(band)}). (+${fiGain} FI)`
    };
}

function accumulateRunningFormationEffects(slots, fx, elapsed = false) {
    (slots || []).forEach(slot => {
        if (!slot) return;
        const mult = getFormationEffectMultForSlot(slot, elapsed);
        if (mult <= 0) return;
        const def = getFormationDef(slot.id);
        if (!def?.effects) return;
        if (def.effects.cultivatePct) fx.cultivatePct += def.effects.cultivatePct * mult;
        if (def.effects.foundationPerCultivate) {
            fx.foundationPerCultivate += def.effects.foundationPerCultivate * mult;
        }
        if (def.effects.defenseRating) fx.defenseRating += def.effects.defenseRating * mult;
        if (def.effects.meditationStatPct) {
            fx.meditationStatPct += def.effects.meditationStatPct * mult;
        }
        const band = getFormationIntegrityBand(slot.integrity);
        const bandNote = band === 'sharp' ? '' : ` (${getFormationIntegrityLabel(band)})`;
        fx.labels.push(`${def.emoji} ${def.name}${bandNote}`);
    });
}

/** Running meditation-chamber patterns (sect-wide cultivate / foundation while on). */
function getMeditationChamberFormationEffects(elapsed = false) {
    ensureFormationState();
    const fx = { cultivatePct: 0, foundationPerCultivate: 0, defenseRating: 0, meditationStatPct: 0, labels: [] };
    accumulateRunningFormationEffects(G.sect.anchors?.meditation_chamber?.slots, fx, elapsed);
    fx.cultivatePct = Math.round(fx.cultivatePct * 10) / 10;
    fx.foundationPerCultivate = Math.round(fx.foundationPerCultivate * 10) / 10;
    fx.defenseRating = Math.round(fx.defenseRating * 10) / 10;
    return fx;
}

/** Running defense-array ward bonus (added on top of building defenseRating). */
function getDefenseArrayFormationEffects() {
    ensureFormationState();
    const fx = { cultivatePct: 0, foundationPerCultivate: 0, defenseRating: 0, meditationStatPct: 0, labels: [] };
    accumulateRunningFormationEffects(G.sect.anchors?.defense_array?.slots, fx);
    fx.defenseRating = Math.round(fx.defenseRating * 10) / 10;
    return fx;
}

function getSectFormationDefenseRatingBonus() {
    return getDefenseArrayFormationEffects().defenseRating || 0;
}

function renderSectAnchorFormationsHtml(anchorId) {
    ensureFormationState();
    const aDef = getFormationAnchorDef(anchorId);
    if (!aDef || aDef.kind !== 'building') return '';
    const cfg = getFormationF1aConfig();
    const slotCount = getSectFormationAnchorSlotCount(anchorId);
    let html = `<div class="sect-section-title">☯️ Anchor Pattern</div>`;
    if (aDef.hint) html += `<p class="sect-hint">${aDef.hint}</p>`;

    if (slotCount <= 0) {
        html += `<p class="sect-hint">Construct this building to host a formation.</p>`;
        return html;
    }

    const layable = Object.keys(G.formationShelf || {})
        .map(id => getFormationDef(id))
        .filter(def => def && def.implemented !== false && knowsFormation(def.id) && formationCanLayAt(def, anchorId));

    ensureSectFormationAnchor(anchorId);
    const slots = G.sect.anchors[anchorId].slots;

    if (anchorId === 'defense_array') {
        const fx = getDefenseArrayFormationEffects();
        if (fx.defenseRating > 0) {
            html += `<div class="sect-formation-summary">Ward running: <strong>+${fx.defenseRating} defense rating</strong></div>`;
        } else if (slots.some(Boolean)) {
            html += `<div class="sect-formation-summary sect-formation-summary-idle">Ward laid — not running (fuel / switch / integrity).</div>`;
        }
    }
    if (anchorId === 'meditation_chamber') {
        const fx = getMeditationChamberFormationEffects();
        if (fx.cultivatePct > 0 || fx.foundationPerCultivate > 0) {
            const parts = [];
            if (fx.cultivatePct > 0) parts.push(`+${fx.cultivatePct}% cultivate`);
            if (fx.foundationPerCultivate > 0) parts.push(`+${fx.foundationPerCultivate} Foundation/session`);
            html += `<div class="sect-formation-summary">Chamber pattern running: <strong>${parts.join(' · ')}</strong></div>`;
        } else if (slots.some(Boolean)) {
            html += `<div class="sect-formation-summary sect-formation-summary-idle">Pattern laid — not running.</div>`;
        }
    }

    html += `<div class="sect-formation-slots">`;
    for (let i = 0; i < slotCount; i++) {
        const slot = slots[i];
        const laidId = getResidenceFormationSlotId(slot);
        const laidDef = laidId ? getFormationDef(laidId) : null;
        const band = slot ? getFormationIntegrityBand(slot.integrity) : null;
        html += `<div class="sect-formation-slot${band ? ` is-${band}` : ''}">`;
        html += `<div class="sect-formation-slot-head"><span>Anchor slot</span>`;
        if (laidDef) html += `<span class="sect-formation-active">${laidDef.emoji} ${laidDef.name}</span>`;
        else html += `<span class="sect-formation-empty">Empty</span>`;
        html += `</div>`;
        if (laidDef && slot) {
            html += `<p class="sect-hint">${laidDef.desc}</p>`;
            html += formatFormationSlotStatusHtml(slot);
            html += `<div class="sect-formation-controls">`;
            if (!slot.scattered) {
                html += `<button type="button" class="sect-action-btn sect-formation-toggle-btn" data-anchor-id="${anchorId}" data-formation-toggle="${i}">
                    ${slot.active ? 'Shut down' : 'Activate'}
                </button>`;
                (cfg.fuelPresets || [3, 6, 12]).forEach(units => {
                    const fuelBlock = getAddAnchorFormationFuelBlockReason(anchorId, i, units);
                    html += `<button type="button" class="sect-formation-fuel-btn" data-anchor-id="${anchorId}" data-formation-fuel="${i}" data-fuel-units="${units}"
                        ${fuelBlock ? `disabled title="${escapeSectAttr(fuelBlock)}"` : ''}>
                        +${units} mo fuel (${units * (cfg.stonePerFuel || 1)}💎)
                    </button>`;
                });
                const maintainBlock = getMaintainAnchorFormationBlockReason(anchorId, i);
                html += `<button type="button" class="sect-formation-maintain-btn" data-anchor-id="${anchorId}" data-formation-maintain="${i}"
                    ${maintainBlock ? `disabled title="${escapeSectAttr(maintainBlock)}"` : ''}>
                    Maintain lines (${cfg.maintain?.stones || 0}💎)
                </button>`;
            } else {
                html += `<p class="sect-hint sect-formation-scattered-hint">Scattered — clear and reinscribe.</p>`;
            }
            html += `<button type="button" class="sect-action-btn sect-formation-clear-btn" data-anchor-id="${anchorId}" data-formation-clear="${i}">Clear slot</button>`;
            html += `</div>`;
        }
        if (layable.length) {
            html += `<div class="sect-formation-lay-row">`;
            layable.forEach(def => {
                const block = getLayAnchorFormationBlockReason(anchorId, i, def.id);
                const cost = def.layCost;
                const matHint = cost?.months ? `${cost.months}mo` : '';
                html += `<button type="button" class="sect-formation-lay-btn" data-anchor-id="${anchorId}" data-formation-lay="${def.id}" data-formation-slot="${i}"
                    ${block ? `disabled title="${escapeSectAttr(block)}"` : ''}>
                    ${def.emoji} Inscribe ${def.name}${matHint ? ` (${matHint})` : ''}
                </button>`;
            });
            html += `</div>`;
        } else if (!laidDef) {
            html += `<p class="sect-hint">No layable patterns for this anchor. Decipher a matching manual (ward for Defense Array; gather/stabilise for the Chamber).</p>`;
        }
        html += `</div>`;
    }
    html += `</div>`;
    return html;
}
