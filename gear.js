// ============================================
// GEAR.JS — Equipment instances, affixes, sets
// ============================================

const GEAR_STAT_LABELS = {
    flatDmg: 'Weapon damage',
    dmgPct: 'Damage',
    defenseBonus: 'Defense',
    maxQiBonus: 'Max Qi',
    qiDensityBonus: 'Qi Density',
    maxHpBonus: 'Max HP',
    hpRegenBonus: 'HP regen',
    staminaRegenBonus: 'Stamina regen',
    focusRegenBonus: 'Focus regen',
    spirit: 'Spirit',
    will: 'Will',
    daoSpeedPct: 'Dao speed'
};

function ensureGearState() {
    if (!G.equipment) {
        G.equipment = { weapon: null, chestplate: null, helm: null, amulet: null, ring: null, boots: null };
    }
    if (!G.materials) G.materials = {};
    GEAR_SLOT_IDS.forEach(slot => {
        if (G.equipment[slot] === undefined) G.equipment[slot] = null;
    });
    if (!G.gearInstances) {
        G.gearInstances = {};
        G.gearBag = [];
        migrateLegacyGearInventory();
    }
    if (!G.gearBag) G.gearBag = [];
    migrateGearGradesForExistingSave();
}

function getGearGradeDef(gradeId) {
    const table = typeof GEAR_GRADES !== 'undefined' ? GEAR_GRADES : null;
    if (table && gradeId && table[gradeId]) return table[gradeId];
    return table?.common || { id: 'common', name: 'Common', hanzi: '中品', statMult: 1, durMult: 1, sellMult: 1, color: '#9a9a8a' };
}

/** Phase B: merchant / starter / migrate → common. Forge grade rolls in crafting / compose. */
function getDefaultGearGrade(source) {
    return 'common';
}

function getGearGradeMult(inst) {
    return getGearGradeDef(inst?.grade).statMult ?? 1;
}

function getGearGradeDurMult(inst) {
    return getGearGradeDef(inst?.grade).durMult ?? 1;
}

function formatGearGradeLabel(instOrGradeId, style) {
    const gradeId = typeof instOrGradeId === 'string'
        ? instOrGradeId
        : (instOrGradeId?.grade || 'common');
    const def = getGearGradeDef(gradeId);
    if (style === 'full') return `${def.name} (${def.hanzi})`;
    return def.name;
}

function formatGearGradeChipHtml(instOrGradeId) {
    const gradeId = typeof instOrGradeId === 'string'
        ? instOrGradeId
        : (instOrGradeId?.grade || 'common');
    const def = getGearGradeDef(gradeId);
    const full = formatGearGradeLabel(gradeId, 'full');
    return `<span class="gear-grade-chip grade-${def.id}" title="${full}" style="--gear-grade-color:${def.color}">${def.name}</span>`;
}

function nextGearUid() {
    G._gearUidCounter = (G._gearUidCounter || 0) + 1;
    return `gi_${G._gearUidCounter}_${Date.now().toString(36).slice(-4)}`;
}

function getGearMaxDurability(def) {
    const tier = def?.tier || 1;
    return (GEAR_DURABILITY.base || 80) + tier * (GEAR_DURABILITY.perTier || 20);
}

function rollGearAffixes(tier, noAffix) {
    if (noAffix) return [];
    const roll = GEAR_AFFIX_ROLL[tier] || GEAR_AFFIX_ROLL[1];
    let count = roll.min;
    if (Math.random() < (roll.chance2 || 0)) count = Math.min(roll.max, roll.min + 1);
    else if (roll.max > roll.min && Math.random() < 0.5) count = roll.min + 1;
    count = Math.min(roll.max, Math.max(roll.min, count));
    const pool = Object.keys(GEAR_AFFIXES);
    const picked = [];
    while (picked.length < count && pool.length) {
        const idx = Math.floor(Math.random() * pool.length);
        const id = pool.splice(idx, 1)[0];
        if (!picked.includes(id)) picked.push(id);
    }
    return picked;
}

function getEffectiveGearDef(inst) {
    const def = getInstanceDef(inst);
    if (!def || !inst?.compose) return def;
    return {
        ...def,
        name: inst.compose.displayName || def.name,
        emoji: inst.compose.emoji || def.emoji,
        slot: inst.compose.slot || def.slot,
        weaponType: inst.compose.weaponType != null ? inst.compose.weaponType : def.weaponType,
        tier: inst.compose.gearTier != null ? inst.compose.gearTier : def.tier,
        gearTierLabel: inst.compose.gearTierLabel || def.gearTierLabel
    };
}

function getGearSlotForInstance(inst) {
    const eff = getEffectiveGearDef(inst);
    return eff?.slot || null;
}

function createGearInstance(defId, options) {
    options = options || {};
    ensureGearState();
    const def = getGearDef(defId);
    if (!def) return null;
    if (!options.skipBag && typeof getTravelKitGearBlockReason === 'function') {
        const block = getTravelKitGearBlockReason();
        if (block) {
            if (typeof addLog === 'function') addLog(`🎒 ${block}`);
            return null;
        }
    }
    const gradeId = options.grade || getDefaultGearGrade(options.source);
    const gradeDef = getGearGradeDef(gradeId);
    const baseMax = getGearMaxDurability(def);
    const maxDur = Math.max(1, Math.floor(baseMax * (gradeDef.durMult ?? 1)));
    const uid = nextGearUid();
    const inst = {
        uid,
        defId,
        grade: gradeDef.id,
        affixes: options.affixes || rollGearAffixes(def.tier || 1, options.noAffix),
        durability: options.durability != null ? options.durability : maxDur,
        maxDurability: maxDur
    };
    if (options.compose) inst.compose = { ...options.compose };
    G.gearInstances[uid] = inst;
    if (!options.skipBag) G.gearBag.push(uid);
    return uid;
}

function migrateLegacyGearInventory() {
    const oldInv = G.gearInventory;
    const oldEquip = { ...(G.equipment || {}) };
    if (oldInv && typeof oldInv === 'object' && !Array.isArray(oldInv)) {
        Object.entries(oldInv).forEach(([defId, qty]) => {
            for (let i = 0; i < qty; i++) createGearInstance(defId, { noAffix: true, skipBag: true });
        });
        Object.values(G.gearInstances).forEach(inst => {
            if (!G.gearBag.includes(inst.uid)) G.gearBag.push(inst.uid);
        });
    }
    GEAR_SLOT_IDS.forEach(slot => {
        const val = oldEquip[slot];
        if (!val) {
            G.equipment[slot] = null;
            return;
        }
        if (G.gearInstances[val]) {
            G.equipment[slot] = val;
            const idx = G.gearBag.indexOf(val);
            if (idx >= 0) G.gearBag.splice(idx, 1);
            return;
        }
        if (getGearDef(val)) {
            const bagIdx = G.gearBag.findIndex(uid => G.gearInstances[uid]?.defId === val);
            if (bagIdx >= 0) {
                G.equipment[slot] = G.gearBag.splice(bagIdx, 1)[0];
            } else {
                G.equipment[slot] = createGearInstance(val, { noAffix: true, skipBag: true });
            }
        } else {
            G.equipment[slot] = null;
        }
    });
    G.gearInventory = null;
}

function getGearInstance(uid) {
    ensureGearState();
    return uid ? G.gearInstances[uid] || null : null;
}

function getEquippedInstance(slot) {
    ensureGearState();
    return getGearInstance(G.equipment[slot]);
}

function getInstanceDef(inst) {
    return inst ? getGearDef(inst.defId) : null;
}

function getGearDef(defId) {
    return GEAR_ITEMS[defId] || null;
}

function getEquippedGearDef(slot) {
    return getInstanceDef(getEquippedInstance(slot));
}

function getGearBagCount() {
    ensureGearState();
    return G.gearBag.length;
}

function getGearInventoryCount(defId) {
    ensureGearState();
    let count = G.gearBag.filter(uid => G.gearInstances[uid]?.defId === defId).length;
    GEAR_SLOT_IDS.forEach(slot => {
        const inst = getEquippedInstance(slot);
        if (inst?.defId === defId) count++;
    });
    return count;
}

function addGearToInventory(defId, qty, options) {
    options = options || {};
    qty = qty || 1;
    if (!getGearDef(defId)) return false;
    for (let i = 0; i < qty; i++) createGearInstance(defId, options);
    return true;
}

function removeGearFromBag(uid) {
    ensureGearState();
    const idx = G.gearBag.indexOf(uid);
    if (idx < 0) return false;
    G.gearBag.splice(idx, 1);
    return true;
}

function addCraftMaterial(matId, qty) {
    ensureGearState();
    qty = qty || 1;
    if (!CRAFT_MATERIALS[matId]) return false;
    if (typeof getTravelKitMaterialBlockReason === 'function') {
        const block = getTravelKitMaterialBlockReason(matId, qty);
        if (block) {
            if (typeof addLog === 'function') addLog(`🎒 ${block}`);
            return false;
        }
    }
    G.materials[matId] = (G.materials[matId] || 0) + qty;
    return true;
}

function removeCraftMaterials(costs) {
    ensureGearState();
    for (const [matId, qty] of Object.entries(costs || {})) {
        if ((G.materials[matId] || 0) < qty) return false;
    }
    for (const [matId, qty] of Object.entries(costs || {})) {
        G.materials[matId] -= qty;
        if (G.materials[matId] <= 0) delete G.materials[matId];
    }
    return true;
}

function getMaterialCount(matId) {
    ensureGearState();
    return G.materials[matId] || 0;
}

/** Commit all required inputs together at the start of a billed activity. */
function commitTimedActivityCosts({ stones = 0, materials, legendary }) {
    if ((G.stones || 0) < stones) return `Need ${stones} Spirit Stones.`;
    const legendaryIndex = legendary ? (G.legendaryMaterials || []).indexOf(legendary) : -1;
    if (legendary && legendaryIndex < 0) return `Need legendary: ${legendary}.`;
    if (materials && !removeCraftMaterials(materials)) return 'The required materials are no longer available.';
    if (stones) G.stones -= stones;
    if (legendary) G.legendaryMaterials.splice(legendaryIndex, 1);
    return null;
}

function mergeStatBlock(target, source, mult) {
    mult = mult != null ? mult : 1;
    if (!source) return;
    Object.entries(source).forEach(([key, val]) => {
        if (typeof val === 'number') {
            target[key] = (target[key] || 0) + val * mult;
        }
    });
}

function getDurabilityMult(inst) {
    if (!inst) return 1;
    const pct = inst.durability / Math.max(1, inst.maxDurability);
    if (pct <= 0) return GEAR_DURABILITY.brokenMult || 0.55;
    if (pct >= 0.2) return 1;
    return 0.55 + pct * 2.25;
}

function sumInstanceStats(inst, includeResonance) {
    const stats = {};
    const def = getInstanceDef(inst);
    if (!def) return stats;
    const durMult = getDurabilityMult(inst);
    const gradeMult = getGearGradeMult(inst);
    const martialMult = durMult * gradeMult;
    // Grade scales metal quality (base + affixes). Resonance is path fit — no grade mult in Phase B.
    if (inst.compose?.martialBase) {
        mergeStatBlock(stats, inst.compose.martialBase, martialMult);
    } else {
        mergeStatBlock(stats, def.stats, martialMult);
    }
    (inst.affixes || []).forEach(affId => {
        mergeStatBlock(stats, GEAR_AFFIXES[affId]?.stats, martialMult);
    });
    if (includeResonance !== false) {
        mergeStatBlock(stats, def.resonance?.[G.path], durMult);
    }
    return stats;
}

function countEquippedSetPieces(setId) {
    if (!setId) return 0;
    let count = 0;
    GEAR_SLOT_IDS.forEach(slot => {
        const def = getInstanceDef(getEquippedInstance(slot));
        if (def?.gearSet === setId) count++;
    });
    return count;
}

function getActiveGearSetBonuses() {
    const totals = {};
    const seen = new Set();
    GEAR_SLOT_IDS.forEach(slot => {
        const def = getInstanceDef(getEquippedInstance(slot));
        const setId = def?.gearSet;
        if (!setId || seen.has(setId)) return;
        seen.add(setId);
        const setDef = GEAR_SETS[setId];
        if (!setDef) return;
        const count = countEquippedSetPieces(setId);
        [3, 2].forEach(threshold => {
            if (count >= threshold && setDef.bonuses?.[threshold]) {
                mergeStatBlock(totals, setDef.bonuses[threshold]);
            }
        });
    });
    return totals;
}

function formatGearBonusSummary() {
    const b = getGearBonuses();
    const parts = [];
    Object.entries(GEAR_STAT_LABELS).forEach(([key, label]) => {
        const v = b[key];
        if (v == null || v === 0) return;
        const suffix = key.includes('Pct') ? '%' : '';
        parts.push(`+${v}${suffix} ${label}`);
    });
    return parts.length ? parts.join(' · ') : 'No bonuses from equipped gear.';
}

function formatGearBonusPanelHtml() {
    const b = getGearBonuses();
    const rows = Object.entries(GEAR_STAT_LABELS).map(([key, label]) => {
        const v = b[key];
        if (v == null || v === 0) return '';
        const suffix = key.includes('Pct') ? '%' : '';
        return `<div class="gear-bonus-row"><span class="gear-bonus-label">${label}</span><span class="gear-bonus-val">+${v}${suffix}</span></div>`;
    }).filter(Boolean);
    if (!rows.length) {
        return `<div class="gear-bonus-panel empty"><div class="gear-bonus-title">⚔️ Gear Bonuses</div><div class="gear-bonus-empty">Equip gear to boost stats.</div></div>`;
    }
    return `<div class="gear-bonus-panel"><div class="gear-bonus-title">⚔️ Gear Bonuses (equipped)</div>${rows.join('')}</div>`;
}

function getWeaponFlatDamage() {
    const inst = getEquippedInstance('weapon');
    if (!inst) return 0;
    const stats = sumInstanceStats(inst, false);
    return Math.max(0, Math.floor(stats.flatDmg || 0));
}

function getGearBonuses() {
    ensureGearState();
    const b = {
        flatDmg: 0,
        dmgPct: 0,
        defenseBonus: 0,
        maxQiBonus: 0,
        qiDensityBonus: 0,
        maxHpBonus: 0,
        hpRegenBonus: 0,
        staminaRegenBonus: 0,
        focusRegenBonus: 0,
        spirit: 0,
        will: 0,
        daoSpeedPct: 0
    };

    GEAR_SLOT_IDS.forEach(slot => {
        mergeStatBlock(b, sumInstanceStats(getEquippedInstance(slot)));
    });
    mergeStatBlock(b, getActiveGearSetBonuses());
    return b;
}

function getGearDamageMult() {
    const pct = getGearBonuses().dmgPct || 0;
    return 1 + pct / 100;
}

function getGearDefenseBonus() {
    return getGearBonuses().defenseBonus || 0;
}

function getGearDaoSpeedMult() {
    const pct = getGearBonuses().daoSpeedPct || 0;
    return 1 + pct / 100;
}

function getWeaponTechniqueSynergyMult(tech) {
    const inst = getEquippedInstance('weapon');
    const def = getEffectiveGearDef(inst);
    if (!def?.weaponType || !tech?.weaponType) return 1;
    if (def.weaponType === tech.weaponType) return 1.12;
    if (tech.weaponType === 'fist') return 1.05;
    return 1;
}

function getEffectiveMaxHp() {
    let hp = G.maxHp + (getGearBonuses().maxHpBonus || 0);
    if (typeof getScarDown === 'function') {
        hp = Math.floor(hp * (1 + getScarDown('maxHpPct', 0)));
    }
    if (typeof getBodyChamberMaxHpMult === 'function') {
        hp = Math.floor(hp * getBodyChamberMaxHpMult());
    }
    if (typeof getBodyChamberFlatHp === 'function') {
        hp += getBodyChamberFlatHp();
    }
    if (typeof getDrawbackMaxHpMult === 'function') {
        hp = Math.floor(hp * getDrawbackMaxHpMult());
    }
    return Math.max(20, hp);
}

function getPathResonanceLabel() {
    const labels = { qi: 'Qi Flow', body: 'Iron Body', soul: 'Soul Focus' };
    return labels[G.path] || 'Path';
}

function formatGearResonanceLine(def) {
    if (!def?.resonance?.[G.path]) return '';
    const r = def.resonance[G.path];
    const parts = [];
    if (r.maxQiBonus) parts.push(`+${r.maxQiBonus} Max Qi`);
    if (r.qiDensityBonus) parts.push(`+${r.qiDensityBonus} Density`);
    if (r.maxHpBonus) parts.push(`+${r.maxHpBonus} HP`);
    if (r.defenseBonus) parts.push(`+${r.defenseBonus} Def`);
    if (r.dmgPct) parts.push(`+${r.dmgPct}% Dmg`);
    if (r.staminaRegenBonus) parts.push(`+${r.staminaRegenBonus} Stamina regen`);
    if (r.focusRegenBonus) parts.push(`+${r.focusRegenBonus} Focus regen`);
    if (r.spirit) parts.push(`+${r.spirit} Spirit`);
    if (r.will) parts.push(`+${r.will} Will`);
    if (r.daoSpeedPct) parts.push(`+${r.daoSpeedPct}% Dao speed`);
    return parts.join(' · ');
}

function formatAffixLine(inst) {
    if (!inst?.affixes?.length) return '';
    return inst.affixes.map(id => GEAR_AFFIXES[id]?.label || id).join(', ');
}

function formatDurabilityLine(inst) {
    if (!inst) return '';
    const pct = Math.round((inst.durability / Math.max(1, inst.maxDurability)) * 100);
    const cls = pct <= 20 ? 'gear-dur-low' : pct <= 50 ? 'gear-dur-mid' : '';
    return `<span class="gear-dur ${cls}">Durability ${inst.durability}/${inst.maxDurability}</span>`;
}

function formatInstanceBaseName(inst) {
    const def = getEffectiveGearDef(inst);
    if (!def) return 'Unknown';
    const aff = formatAffixLine(inst);
    return aff ? `${def.name} (${aff})` : def.name;
}

/** Include grade when not Common (logs / equip messages). UI chips use formatInstanceBaseName. */
function formatInstanceName(inst) {
    const base = formatInstanceBaseName(inst);
    if (base === 'Unknown') return base;
    const gradeId = inst?.grade || 'common';
    if (gradeId === 'common') return base;
    return `${formatGearGradeLabel(gradeId, 'chip')} ${base}`;
}

function formatStatDelta(val, key) {
    if (!val || Math.abs(val) < 0.001) return '';
    const label = GEAR_STAT_LABELS[key] || key;
    if (key === 'qiDensityBonus') return `${val > 0 ? '+' : ''}${val.toFixed(2)} ${label}`;
    if (key === 'dmgPct' || key === 'daoSpeedPct') return `${val > 0 ? '+' : ''}${Math.round(val * 10) / 10}% ${label}`;
    return `${val > 0 ? '+' : ''}${Math.round(val * 10) / 10} ${label}`;
}

function compareGearStats(candidateUid, slot) {
    const cand = getGearInstance(candidateUid);
    if (!cand) return [];
    const def = getEffectiveGearDef(cand);
    if (!def || getGearSlotForInstance(cand) !== slot) return [];
    const candStats = sumInstanceStats(cand);
    const eqInst = getEquippedInstance(slot);
    const eqStats = eqInst ? sumInstanceStats(eqInst) : {};
    const keys = new Set([...Object.keys(candStats), ...Object.keys(eqStats)]);
    const lines = [];
    keys.forEach(key => {
        const delta = (candStats[key] || 0) - (eqStats[key] || 0);
        if (Math.abs(delta) < 0.001) return;
        const cls = delta > 0 ? 'gear-compare-up' : 'gear-compare-down';
        lines.push({ key, delta, text: formatStatDelta(delta, key), cls });
    });
    return lines;
}

function formatCompareHtml(lines) {
    if (!lines.length) return '<span class="gear-compare-neutral">≈ same as equipped</span>';
    return lines.map(l => `<span class="${l.cls}">${l.text}</span>`).join(' · ');
}

function getActiveGearSetsDisplay() {
    const rows = [];
    const seen = new Set();
    GEAR_SLOT_IDS.forEach(slot => {
        const def = getInstanceDef(getEquippedInstance(slot));
        const setId = def?.gearSet;
        if (!setId || seen.has(setId)) return;
        seen.add(setId);
        const setDef = GEAR_SETS[setId];
        if (!setDef) return;
        const count = countEquippedSetPieces(setId);
        rows.push({ setDef, count, active2: count >= 2, active3: count >= 3 });
    });
    return rows;
}

function equipGear(uidOrDefId) {
    ensureGearState();
    let uid = uidOrDefId;
    let inst = getGearInstance(uid);
    if (!inst && getGearDef(uidOrDefId)) {
        const idx = G.gearBag.findIndex(id => G.gearInstances[id]?.defId === uidOrDefId);
        if (idx < 0) return { success: false, message: 'You do not carry that item.' };
        uid = G.gearBag[idx];
        inst = getGearInstance(uid);
    }
    const def = getEffectiveGearDef(inst);
    if (!def) return { success: false, message: 'Unknown gear.' };
    if (!G.gearBag.includes(uid) && !GEAR_SLOT_IDS.some(s => G.equipment[s] === uid)) {
        return { success: false, message: 'You do not carry that item.' };
    }

    const slot = getGearSlotForInstance(inst);
    if (!slot) return { success: false, message: 'Cannot equip this item.' };
    if (G.equipment[slot] && G.equipment[slot] !== uid) {
        G.gearBag.push(G.equipment[slot]);
    }
    removeGearFromBag(uid);
    G.equipment[slot] = uid;
    clampCurrentQi();
    return { success: true, message: `Equipped ${formatInstanceName(inst)}.` };
}

function unequipGear(slot) {
    ensureGearState();
    if (!GEAR_SLOT_IDS.includes(slot)) return { success: false, message: 'Invalid slot.' };
    const uid = G.equipment[slot];
    if (!uid) return { success: false, message: 'Nothing equipped there.' };
    if (typeof getTravelKitGearBlockReason === 'function') {
        const block = getTravelKitGearBlockReason();
        if (block) return { success: false, message: block };
    }
    G.gearBag.push(uid);
    G.equipment[slot] = null;
    clampCurrentQi();
    const inst = getGearInstance(uid);
    return { success: true, message: `Stored ${formatInstanceName(inst)}.` };
}

function wearEquippedGear(amount) {
    ensureGearState();
    amount = amount || GEAR_DURABILITY.combatWear || 3;
    GEAR_SLOT_IDS.forEach(slot => {
        const inst = getEquippedInstance(slot);
        if (!inst) return;
        inst.durability = Math.max(0, inst.durability - amount);
    });
}

function getRepairCost(inst) {
    if (!inst) return null;
    const missing = inst.maxDurability - inst.durability;
    if (missing <= 0) return null;
    const chunks = Math.ceil(missing / 10);
    return {
        months: chunks * (GEAR_REPAIR.monthsPer10 || 1),
        stones: chunks * (GEAR_REPAIR.stonesPer10 || 2),
        iron: chunks * (GEAR_REPAIR.ironPer10 || 1),
        restore: missing
    };
}

function repairGear(uid, options) {
    options = options || {};
    const inForgeRepair = options.fromForgeChamber && G.inForgeChamber;
    if (typeof actionBlocked === 'function' && actionBlocked() && !inForgeRepair) return { success: false };
    ensureGearState();
    const inst = getGearInstance(uid);
    if (!inst) return { success: false, message: 'Item not found.' };
    const cost = getRepairCost(inst);
    if (!cost) return { success: false, message: 'Nothing to repair.' };
    if (G.stones < cost.stones) return { success: false, message: `Need ${cost.stones} Stones.` };
    if (getMaterialCount('iron_ore') < cost.iron) return { success: false, message: `Need ${cost.iron}× Iron Ore.` };
    beginActionLog();
    const time = advanceTimeResult(cost.months, `Repairing ${getInstanceDef(inst)?.name || 'gear'}`, {
        commitCosts: () => {
            if (getGearInstance(uid) !== inst || inst.maxDurability - inst.durability !== cost.restore) {
                return 'The item changed before repair could begin.';
            }
            return commitTimedActivityCosts({ stones: cost.stones, materials: { iron_ore: cost.iron } });
        }
    });
    if (!time.complete) {
        cancelActionLog();
        return { success: false, message: time.reason.message };
    }
    inst.durability = inst.maxDurability;
    const name = formatInstanceName(inst);
    const msg = `🔧 Repaired ${name}.`;
    commitActionLog(msg);
    return { success: true, message: msg, logged: true };
}

function grantStarterGear() {
    ensureGearState();
    addGearToInventory('mortal_chipped_sword', 1, { noAffix: true, grade: getDefaultGearGrade('starter'), source: 'starter' });
    addGearToInventory('mortal_thread_robe', 1, { noAffix: true, grade: getDefaultGearGrade('starter'), source: 'starter' });
    addCraftMaterial('iron_ore', 3);
    addCraftMaterial('leather_scrap', 2);
    addCraftMaterial('spirit_herb', 2);
    addCraftMaterial('silk_thread', 2);
    addCraftMaterial('heartwood_splint', 1);
    addCraftMaterial('spirit_crystal', 1);
    const swordUid = G.gearBag.find(uid => G.gearInstances[uid]?.defId === 'mortal_chipped_sword');
    const robeUid = G.gearBag.find(uid => G.gearInstances[uid]?.defId === 'mortal_thread_robe');
    if (swordUid) equipGear(swordUid);
    if (robeUid) equipGear(robeUid);
}

function buyMerchantMaterial(matId) {
    const zoneId = typeof getActiveZoneId === 'function' ? getActiveZoneId() : (G.currentZone || currentZone);
    const stock = typeof MERCHANT_MATERIAL_STOCK !== 'undefined' ? MERCHANT_MATERIAL_STOCK[zoneId] : null;
    if (!stock) return { success: false, message: 'No materials sold here.' };
    const item = stock.find(s => s.matId === matId);
    if (!item) return { success: false, message: 'Not sold here.' };
    const mat = CRAFT_MATERIALS[matId];
    if (!mat) return { success: false, message: 'Unknown material.' };
    if (item.reqRealm != null && G.realmIdx < item.reqRealm) {
        return { success: false, message: 'Your realm is too low.' };
    }
    if (G.stones < item.price) return { success: false, message: `Need ${item.price} Stones.` };
    beginActionLog();
    if (!advanceTime(0, `Purchasing ${mat.name}`)) {
        cancelActionLog();
        return { success: false, message: 'Your lifespan ends...' };
    }
    G.stones -= item.price;
    addCraftMaterial(matId, item.qty || 1);
    const msg = `🏪 Purchased ${item.qty || 1}× ${mat.emoji} ${mat.name} for ${item.price} Stones.`;
    commitActionLog(msg);
    return { success: true, message: msg, logged: true };
}

function buyMerchantGear(gearId) {
    const zoneId = typeof getActiveZoneId === 'function' ? getActiveZoneId() : (G.currentZone || currentZone);
    const stock = MERCHANT_GEAR_STOCK[zoneId];
    if (!stock) return { success: false, message: 'No gear sold here.' };
    const item = stock.find(s => s.gearId === gearId);
    if (!item) return { success: false, message: 'Not sold here.' };
    const def = getGearDef(gearId);
    if (!def) return { success: false, message: 'Unknown item.' };
    if (item.reqRealm != null && G.realmIdx < item.reqRealm) {
        return { success: false, message: 'Your realm is too low.' };
    }
    if (G.stones < item.price) return { success: false, message: `Need ${item.price} Stones.` };
    beginActionLog();
    if (!advanceTime(0, `Purchasing ${def.name}`)) {
        cancelActionLog();
        return { success: false, message: 'Your lifespan ends...' };
    }
    G.stones -= item.price;
    addGearToInventory(gearId, 1, { noAffix: true, grade: getDefaultGearGrade('merchant'), source: 'merchant' });
    const gradeLabel = formatGearGradeLabel('common', 'full');
    const msg = `🏪 Purchased ${def.emoji} ${gradeLabel} ${def.name} for ${item.price} Stones.`;
    commitActionLog(msg);
    return { success: true, message: msg, logged: true };
}

function mapExploreLootToCraftMaterial(lootName) {
    return EXPLORE_CRAFT_MATERIAL_MAP[lootName] || null;
}

function applyExploreCraftMaterial(lootName) {
    const matId = mapExploreLootToCraftMaterial(lootName);
    if (!matId) return false;
    addCraftMaterial(matId, 1);
    const mat = CRAFT_MATERIALS[matId];
    addLog(`⛏️ Craft material: +1 ${mat?.name || matId}`);
    return true;
}

function migrateGearForExistingSave() {
    ensureGearState();
    if (G.gearMigrated) return;
    if (!G.materials || Object.keys(G.materials).length === 0) {
        addCraftMaterial('iron_ore', 2);
        addCraftMaterial('spirit_herb', 1);
    }
    G.gearMigrated = true;
}

/** Phase B: stamp missing grade as Common. Do not rescale grandfathered durability. */
function migrateGearGradesForExistingSave() {
    if (!G.gearInstances) return;
    Object.values(G.gearInstances).forEach(inst => {
        if (!inst || typeof inst !== 'object') return;
        if (!inst.grade || !getGearGradeDef(inst.grade)?.id) {
            inst.grade = getDefaultGearGrade('migrate');
        }
    });
}
