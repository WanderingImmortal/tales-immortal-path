// ============================================
// CORE.JS — Game state, save/load, helpers
// ============================================

const createInitialGameState = () => ({
    name: "Wandering Immortal",
    path: "qi",
    realmIdx: 0,
    qi: 10,
    qiDensity: 0,
    qiPurity: 0,
    maxQiBonus: 0,
    vitality: 4,
    spirit: 5,
    will: 3,
    hp: 70,
    vitalityHpBonus: 0,
    maxHp: 70,
    shield: 0,
    maxShield: 0,
    stones: 20,
    pills: 3,
    pillStock: null,
    techniques: [],
    disciples: [],
    breakAttempts: 0,
    foundation: 0,
    cultivationBase: { root: 0, flow: 0, stability: 0 },
    foundationCracks: 0,
    fame: 0,
    trait: TRAITS[0],
    traits: [],
    talent: null,
    origin: null,
    creationDrawbacks: [],
    talentCapBypassed: false,
    basinTierBonus: 0,
    log: [],
    gameOver: false,
    seclusionActivity: null,
    inCombat: false,
    defending: false,
    enemy: null,
    enemyMaxHp: 0,
    combatLog: [],
    combatResource: 0,
    maxCombatResource: 0,
    fortifyActive: false,
    mirrorTrial: false,
    crucibleTrial: false,
    crucibleRegenMult: 1,
    silenceTrial: false,
    silenceEchoResist: 0,
    mawTrial: false,
    mawDoubtResist: 0,
    combatPhase: 'player',
    combatTurnTimer: null,
    qiExhausted: false,
    forbiddenTitles: [],
    forbiddenLifespanMult: 1,
    sectName: null,
    sectTechs: [],
    sectPassiveIncome: 0,
    meridians: Array(13).fill(false),
    meridianAttempts: Array(13).fill(0),
    physique: null,
    physiqueCultivation: null,
    physiqueUnlocked: [],
    weaponIntent: null,
    weaponIntents: [],
    activeIntentWeapon: null,
    weaponIntentChoices: [],
    intentCombatState: null,
    vesselRule: null,
    vesselRuleCooldownUntilMonth: 0,
    daoFragments: [],
    daoState: null,
    trueDaos: [],
    primeDaos: [],
    mergedDaos: [],
    perfectCultivation: false,
    hasGoldenNeedle: false,
    hasAncientText: false,
    tribulationCount: 0,
    daoComprehensionAttempts: 0,
    corruptionLevel: 0,
    corruptionThreshold: 100,
    corruptionNoticed: false,
    heavenTheftCount: 0,
    heavenLedger: [],
    cultivationLimbo: null,
    pendingIntentChoice: null,
    qiRegenMult: 1,
    dmgMult: 1,
    evasionBonus: 0,
    defenseBonus: 0,
    lightningResist: 0,
    regenBonus: 0,
    inventory: [],
    legendaryMaterials: [],
    equipment: null,
    gearInventory: null,
    gearInstances: null,
    gearBag: null,
    materials: null,
    travelRingId: null,
    gearMigrated: false,
    refinedLegendary: [],
    encounterState: null,
    encounterCombat: null,
    tribulationState: null,
    tribulationCombat: null,
    tribulationMarks: [],
    lastTribulationCue: null,
    transcendencePerks: [],
    transcendencePerkOffer: null,
    lastTranscendenceCue: null,
    realmConsolidation: {},
    consolidationBonuses: { breakthrough: 0, techniqueDmgPct: 0, daoSpeedPct: 0, allStatsPct: 0, mentalResistPct: 0 },
    affinities: null,
    fiveElementCycleIdx: 0,
    currentZone: "dustbone",
    currentLocation: "redwell",
    ageMonths: STARTING_AGE_YEARS * 12,
    lifespanMonths: LIFESPAN_BY_REALM[0] * 12,
    daoAlignment: 0,
    alignmentLog: [],
    alignmentActionUses: {},
    npcState: null,
    worldNpcs: [],
    nextDemonicEmergenceMonths: null,
    worldSchedule: [],
    worldChronicle: [],
    npcQuests: [],
    npcKillLog: [],
    npcCombat: null,
    storyArcState: null,
    npcRelationships: null,
    npcTies: null,
    npcIncidents: null,
    npcObservations: null,
    npcBeliefs: null,
    npcDecisions: null,
    npcSituationThreads: null,
    npcSituationOutcomes: null,
    npcAmbitions: null,
    npcGoals: null,
    npcGoalAttempts: null,
    storyCombat: null,
    sectQuests: null,
    worldEventQuests: null,
    questJournal: null,
    legacyChain: null,
    questPerks: null,
    demonicRedemption: null,
    tutorialLog: null,
    sect: null,
    milestones: null,
    knownFormations: [],
    formationShelf: null,
    formationMaster: null,
    worldFormations: null,
    cultivationMethod: null,
    methodShelf: null,
    foundationNatureId: null,
    foundationNatureGrade: null,
    worldClock: null
});
let G = createInitialGameState();

// ===== HELPERS =====
function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }

function getPlayerTraits() {
    if (G?.traits?.length) {
        return G.traits.map(t => {
            if (t.id && typeof TRAIT_BY_ID !== 'undefined') return TRAIT_BY_ID[t.id] || t;
            return t;
        }).filter(Boolean);
    }
    if (!G?.trait) return [];
    if (G.trait.id && typeof TRAIT_BY_ID !== 'undefined') return [TRAIT_BY_ID[G.trait.id] || G.trait];
    return [G.trait];
}

function getPlayerTraitDef() {
    const traits = getPlayerTraits();
    return traits.length ? traits[0] : null;
}

function getTraitBonus(key, fallback = 0) {
    return getPlayerTraitBonus(key, fallback);
}

function getPlayerTraitBonus(key, fallback = 0) {
    const traits = getPlayerTraits();
    let sum = 0;
    let found = false;
    for (const trait of traits) {
        const val = trait.bonus?.[key];
        if (val != null) {
            sum += val;
            found = true;
        }
    }
    if (found) return sum;
    return fallback;
}

function getPlayerTraitMultPct(key, fallbackPct = 0) {
    return 1 + (getPlayerTraitBonus(key, fallbackPct) / 100);
}

function getPlayerTraitTribulationResistPct() {
    return getPlayerTraitBonus('tribulationResistPct', 0);
}

function getPlayerTraitPerfectBreakBonus() {
    return getPlayerTraitBonus('perfectBreakPct', 0);
}

function scalePlayerRenownCost(base) {
    const cost = Math.max(0, base || 0);
    return Math.ceil(cost * getPlayerTraitMultPct('renownCostPct', 0));
}

function getPlayerTraitNpcMoodShift() {
    const pct = getPlayerTraitBonus('npcFriendlinessPct', 0);
    if (pct >= 15) return 1;
    if (pct > 0) return 1;
    if (pct <= -15) return -1;
    if (pct < 0) return -1;
    return 0;
}

function applyPlayerTraitStartingEffects() {
    const traits = getPlayerTraits();
    let adeptGranted = false;
    let heirStarted = false;
    for (const trait of traits) {
        if (trait.bonus?.lightningResist) {
            G.lightningResist = (G.lightningResist || 0) + trait.bonus.lightningResist;
        }
        if (trait.bonus?.startingFamePenalty) {
            G.fame = Math.max(0, (G.fame || 0) - Math.max(1, Math.floor(trait.bonus.startingFamePenalty / 5)));
        }
        if (trait.bonus?.startAdeptTechnique && !adeptGranted && typeof grantRandomAdeptTechnique === 'function') {
            grantRandomAdeptTechnique();
            adeptGranted = true;
        }
        if (trait.bonus?.forgottenHeirQuest && !heirStarted && typeof tryStartTraitStoryArcs === 'function') {
            tryStartTraitStoryArcs();
            heirStarted = true;
        }
    }
}

function getMaxCultivationRealmIdx(path) {
    const p = path || (typeof G !== 'undefined' ? G.path : null) || 'qi';
    return Math.max(0, (PATHS[p]?.realms?.length || 7) - 1);
}

function getRealm(track) {
    const t = track || (typeof getFocusTrack === 'function' ? getFocusTrack() : null);
    if ((!t || t === 'dantian') && typeof isQiCondensationRealm === 'function' && isQiCondensationRealm(t ?? undefined)
        && typeof getQcBandLabel === 'function') {
        const band = getQcBandLabel(t ?? undefined);
        if (band) return band;
    }
    if (typeof getTrackRealmName === 'function' && t) return getTrackRealmName(t);
    if (typeof getTrackRealmName === 'function' && typeof getFocusTrack === 'function') {
        return getTrackRealmName(getFocusTrack());
    }
    const idx = typeof getTrackRealmIdx === 'function' && typeof getFocusTrack === 'function'
        ? getTrackRealmIdx(getFocusTrack())
        : (G.realmIdx ?? 0);
    const pathKey = typeof getTrackPathKey === 'function' && typeof getFocusTrack === 'function'
        ? getTrackPathKey(getFocusTrack())
        : (G.path || 'qi');
    return PATHS[pathKey]?.realms[idx] || PATHS[G.path]?.realms[G.realmIdx] || 'MAX';
}
function getTitle(track) {
    if (typeof getTrackTitle === 'function' && track) return getTrackTitle(track);
    if (typeof getFocusTrack === 'function') return getTrackTitle(getFocusTrack());
    return PATHS[G.path].titles[G.realmIdx] || "Transcendent";
}

function getNextRealm(track) {
    const t = track || (typeof getFocusTrack === 'function' ? getFocusTrack() : null);
    if (t && typeof getTrackPathData === 'function') {
        const realms = getTrackPathData(t).realms;
        const idx = typeof getTrackRealmIdx === 'function' ? getTrackRealmIdx(t) : G.realmIdx;
        return (idx + 1 < realms.length) ? realms[idx + 1] : "MAX";
    }
    const realms = PATHS[G.path].realms;
    return (G.realmIdx + 1 < realms.length) ? realms[G.realmIdx + 1] : "MAX";
}

function getBreakChance(track) {
    if (typeof ensureConsolidationState === 'function') ensureConsolidationState();
    const statMult = (typeof getTranscendenceStatMult === 'function' ? getTranscendenceStatMult() : 1)
        * (1 + (G.consolidationBonuses?.allStatsPct || 0));
    let base = 30 + getEffectiveFoundation() * 2 + (getCultivationPowerStat(track) + G.vitality + G.spirit + G.will) * 1.5 * statMult;
    base += getPlayerTraitBonus('breakthroughPct', 0);
    if (typeof getTalentBreakthroughBonus === 'function') base += getTalentBreakthroughBonus();
    if (G.trait?.bonus?.breakthrough) base += G.trait.bonus.breakthrough;
    const attemptPenaltyPer = typeof isQiCondensationRealm === 'function' && isQiCondensationRealm(track) ? 2 : 5;
    base -= (typeof getTrackBreakAttempts === 'function' ? getTrackBreakAttempts(track) : G.breakAttempts || 0) * attemptPenaltyPer;
    const openCount = G.meridians.filter(m => m).length;
    base += openCount * 2;
    if (typeof getScarBreakthroughBonus === 'function') base += getScarBreakthroughBonus();
    if (typeof getConsolidationBreakBonus === 'function') base += getConsolidationBreakBonus();
    if (typeof getDaoAlignmentBreakBonus === 'function') base += getDaoAlignmentBreakBonus();
    return Math.max(10, Math.min(95, base));
}

function addFame(amount) {
    let scaled = amount;
    if (amount > 0) scaled = Math.floor(amount * getPlayerTraitMultPct('fameGainPct', 0));
    const gained = Math.max(0, Math.floor(scaled * (typeof getScarFameMult === 'function' ? getScarFameMult() : 1)));
    G.fame += gained;
    return gained;
}

function getFameLevel() {
    if (G.fame < 10) return { title: "Unknown", maxRecruits: 0, bonus: 0 };
    if (G.fame < 30) return { title: "Recognized", maxRecruits: 2, bonus: 1 };
    if (G.fame < 60) return { title: "Respected", maxRecruits: 4, bonus: 2 };
    if (G.fame < 100) return { title: "Renowned", maxRecruits: 6, bonus: 4 };
    return { title: "Legendary", maxRecruits: 10, bonus: 6 };
}

function getMeridianOpenCount() { return G.meridians.filter(m => m).length; }

function getMaxQi(realmIdx = G.realmIdx) {
    const b = QI_BALANCE;
    const foundation = getEffectiveFoundation();
    const base = b.maxQiBase + realmIdx * b.maxQiPerRealm + foundation * b.maxQiPerFoundation
        + getMeridianOpenCount() * b.maxQiPerMeridian;
    let total = base + (G.maxQiBonus || 0);
    if (typeof getGearBonuses === 'function') total += getGearBonuses().maxQiBonus || 0;
    if (typeof getScarDown === 'function') total = Math.floor(total * (1 + getScarDown('maxQiPct', 0)));
    total = Math.floor(total * getPlayerTraitMultPct('maxQiPct', 0));
    return Math.max(5, total);
}

function getQiDensity(realmIdx = G.realmIdx) {
    const b = QI_BALANCE;
    const foundation = getEffectiveFoundation();
    const base = b.densityBase + realmIdx * b.densityPerRealm + foundation * b.densityPerFoundation;
    let total = base + (G.qiDensity || 0);
    if (typeof getGearBonuses === 'function') total += getGearBonuses().qiDensityBonus || 0;
    if (typeof getScarQiRegenMult === 'function') total *= getScarQiRegenMult();
    total *= getPlayerTraitMultPct('qiDensityPct', 0);
    return Math.max(0.5, Math.round(total * 100) / 100);
}

function clampCurrentQi() {
    const cap = getMaxQi();
    if (G.qi == null) G.qi = cap;
    if (G.qi > cap) G.qi = cap;
    if (G.qi <= 0) {
        G.qi = 0;
        G.qiExhausted = true;
    } else if (G.qiExhausted && G.qi > 0) {
        G.qiExhausted = false;
    }
}

function getQiFillRatio() {
    return G.qi / Math.max(1, getMaxQi());
}

function getCultivationPowerStat(track) {
    const realmIdx = track ? getTrackRealmIdx(track) : G.realmIdx;
    let power = getMaxQi(realmIdx) + getQiDensity(realmIdx) * 6;
    if (typeof getQcBandPowerBonus === 'function') power += getQcBandPowerBonus(track);
    return power;
}

function migrateTechniqueRenames() {
    if (!G.techniques?.length) return;
    G.techniques.forEach(t => {
        if (t.name === 'Iron Mountain Fist') {
            t.name = 'Iron Mountain Stance';
            t.category = 'defense';
            t.combatTier = 'defense';
            t.baseDamage = 5;
        }
        const tpl = getTechniqueTemplate(t.name);
        if (tpl) {
            if (!t.combatTier && tpl.combatTier) t.combatTier = tpl.combatTier;
            if (tpl.category && t.category === 'attack' && tpl.category !== 'attack' && t.name === 'Iron Mountain Stance') {
                t.category = tpl.category;
            }
        }
    });
    if (G.sectTechs?.length) {
        G.sectTechs = G.sectTechs.map(n => n === 'Iron Mountain Fist' ? 'Iron Mountain Stance' : n);
    }
}

function migrateQiSystem() {
    if (G._qiMigrated) return;
    if (G.qiDensity == null && G.maxQiBonus == null && G.qi != null) {
        const cap = getMaxQi();
        G.qiDensity = Math.max(0, Math.round(((G.qi || cap) / Math.max(cap, 1)) * 1.2 * 10) / 10);
        G.maxQiBonus = 0;
    }
    if (G.qiDensity == null) G.qiDensity = 0;
    if (G.qiPurity == null) G.qiPurity = 0;
    if (G.maxQiBonus == null) G.maxQiBonus = 0;
    clampCurrentQi();
    G._qiMigrated = true;
}

function getMeridianName(index) {
    const names = ["Lung", "Large Intestine", "Stomach", "Spleen", "Heart", "Small Intestine", "Bladder", "Kidney", "Pericardium", "Triple Burner", "Gallbladder", "Liver", "Governor Vessel"];
    return names[index] || `Meridian ${index+1}`;
}

function getMeridianIcon(index) {
    const icons = ["🌬️", "🌀", "🔥", "💧", "❤️", "🫁", "💎", "🧠", "⚡", "🌙", "☀️", "🌿", "☯️"];
    return icons[index] || "☯️";
}

function applyVitalityToMaxHp() {
    const ratio = VITALITY_HP_RATIO[G.path] || 0.5;
    const target = Math.floor(G.vitality * ratio);
    if (G.vitalityHpBonus == null) G.vitalityHpBonus = target;
    const delta = target - G.vitalityHpBonus;
    if (delta === 0) return;
    G.vitalityHpBonus = target;
    G.maxHp += delta;
    if (delta > 0) G.hp += delta;
    else G.hp = Math.min(G.hp, G.maxHp);
    if (typeof getEffectiveMaxHpFromScars === 'function') {
        G.hp = Math.min(G.hp, getEffectiveMaxHpFromScars());
    }
}

function getTechniqueTemplate(name) {
    return TECHNIQUE_POOL.find(t => t.name === name);
}

function getTechniqueMeta(tech) {
    const tpl = getTechniqueTemplate(tech.name);
    if (typeof ensureTechniqueCultivationTiers === 'function') ensureTechniqueCultivationTiers();
    return {
        path: tech.path || tpl?.path || 'neutral',
        element: tech.element || tpl?.element || 'neutral',
        category: tech.category || tpl?.category || 'attack',
        combatTier: tech.combatTier || tpl?.combatTier || null,
        setId: tech.setId || tpl?.setId || null,
        weaponType: tech.weaponType || tpl?.weaponType || null,
        affinityCycle: tpl?.affinityCycle || null,
        cultivationTier: tpl?.cultivationTier || getTechniqueCultivationTierId?.(tech.name) || 'condensation',
        techniqueQuality: tpl?.techniqueQuality || null,
        intentReq: tpl?.intentReq || (typeof resolveIntentReq === 'function' ? resolveIntentReq(tpl) : null),
        reqTalent: tpl?.reqTalent || null,
        school: tech.school || tpl?.school || null,
        soulMassMin: tpl?.soulMassMin ?? null,
        spiritDamage: tpl?.spiritDamage || false,
        spiritBypassPhysiquePct: tpl?.spiritBypassPhysiquePct ?? null
    };
}

function getTechniqueCombatTier(tech) {
    const meta = getTechniqueMeta(tech);
    if (meta.combatTier) return meta.combatTier;
    if (meta.category === 'utility') return 'utility';
    if (meta.category === 'defense') return 'defense';
    if (meta.category === 'buff') return 'buff';
    if (tech.rarity === 'legendary' || (tech.rarity === 'rare' && (tech.baseDamage || 0) >= 18)) return 'heavy';
    if (tech.rarity === 'common') return 'light';
    return 'medium';
}

function getTechniqueStatCoeff(tech) {
    const meta = getTechniqueMeta(tech);
    const b = TECHNIQUE_BALANCE;
    const path = meta.path === 'neutral' ? G.path : meta.path;
    const tier = getTechniqueCombatTier(tech);
    if (path === 'body') {
        if (meta.category === 'defense' || meta.category === 'buff' || meta.category === 'utility') {
            return b.statCoeffBodyLow;
        }
        if (tier === 'heavy') return b.statCoeffBodyHeavy;
        return b.statCoeffBodyAttack;
    }
    if (meta.category === 'utility' || meta.category === 'defense' || meta.category === 'buff') {
        return b.statCoeffUtility;
    }
    if (tier === 'heavy') return b.statCoeffHeavy;
    if (tier === 'light') return b.statCoeffLight;
    return b.statCoeff;
}

// ===== AFFINITY & SET RESONANCE =====

function createEmptyAffinities() {
    const affinities = {};
    AFFINITY_KEYS.forEach(k => { affinities[k] = 0; });
    return affinities;
}

function ensureAffinities() {
    if (!G.affinities) G.affinities = createEmptyAffinities();
    AFFINITY_KEYS.forEach(k => {
        if (G.affinities[k] == null) G.affinities[k] = 0;
    });
    if (G.fiveElementCycleIdx == null) G.fiveElementCycleIdx = 0;
}

function getAffinityTierIndex(points) {
    const p = Math.min(AFFINITY_BALANCE.maxPoints, Math.max(0, points || 0));
    if (p >= 100) return 4;
    if (p >= 75) return 3;
    if (p >= 50) return 2;
    if (p >= 25) return 1;
    return 0;
}

function getAffinityTierName(points) {
    return AFFINITY_TIER_NAMES[getAffinityTierIndex(points)];
}

function getAffinityTierBonus(points) {
    return AFFINITY_TIER_BONUSES[getAffinityTierIndex(points)];
}

function mapElementToAffinity(element) {
    return ELEMENT_TO_AFFINITY[element] || null;
}

function getTechniquePrimaryAffinityKey(tech) {
    const meta = getTechniqueMeta(tech);
    if (meta.affinityCycle && meta.affinityCycle.length) {
        return meta.affinityCycle[G.fiveElementCycleIdx % meta.affinityCycle.length];
    }
    return mapElementToAffinity(meta.element);
}

function getTechniqueWeaponAffinityKey(tech) {
    const meta = getTechniqueMeta(tech);
    if (meta.weaponType && AFFINITY_KEYS.includes(meta.weaponType)) return meta.weaponType;
    if (G.weaponIntent && meta.category === 'attack') {
        const active = typeof getActiveIntent === 'function' ? getActiveIntent() : G.weaponIntent;
        const w = (active?.weapon || G.weaponIntent?.weapon || '').toLowerCase();
        if (AFFINITY_KEYS.includes(w)) return w;
    }
    return null;
}

function resolveTechniqueAffinityGains(tech) {
    ensureAffinities();
    const meta = getTechniqueMeta(tech);
    const gains = [];
    let gainAmount = AFFINITY_BALANCE.gainPerTechniqueUse;
    const setBonus = getTechniqueSetBonuses(tech);
    if (setBonus?.affinityGainBonus) gainAmount += setBonus.affinityGainBonus;

    if (meta.affinityCycle && meta.affinityCycle.length) {
        const key = meta.affinityCycle[G.fiveElementCycleIdx % meta.affinityCycle.length];
        G.fiveElementCycleIdx = (G.fiveElementCycleIdx + 1) % meta.affinityCycle.length;
        gains.push({ key, amount: gainAmount, cycle: true });
    } else {
        const elKey = mapElementToAffinity(meta.element);
        if (elKey) gains.push({ key: elKey, amount: gainAmount });
    }

    const weaponKey = getTechniqueWeaponAffinityKey(tech);
    if (weaponKey && !gains.some(g => g.key === weaponKey)) {
        gains.push({ key: weaponKey, amount: gainAmount });
    }
    return gains;
}

function grantTechniqueAffinity(tech, logFn) {
    const log = logFn || addLog;
    const gains = resolveTechniqueAffinityGains(tech);
    gains.forEach(({ key, amount, cycle }) => {
        const before = G.affinities[key] || 0;
        const beforeTier = getAffinityTierIndex(before);
        G.affinities[key] = Math.min(AFFINITY_BALANCE.maxPoints, before + amount);
        const afterTier = getAffinityTierIndex(G.affinities[key]);
        const label = AFFINITY_LABELS[key] || key;
        if (afterTier > beforeTier) {
            log(`🌟 ${label} Affinity — ${AFFINITY_TIER_NAMES[afterTier]}! (${G.affinities[key]}/100)`);
        } else if (cycle) {
            log(`✨ ${label} +${amount} (cycle · ${G.affinities[key]}/100)`);
        } else {
            log(`✨ ${label} +${amount} (${G.affinities[key]}/100)`);
        }
    });
}

function countOwnedSetTechniques(setId) {
    const set = TECHNIQUE_SETS[setId];
    if (!set) return 0;
    return set.techniques.filter(name => G.techniques.some(t => t.name === name)).length;
}

function getSetResonanceTier(setId) {
    const set = TECHNIQUE_SETS[setId];
    if (!set) return 0;
    const owned = countOwnedSetTechniques(setId);
    if (owned >= set.techniques.length) return set.techniques.length;
    if (owned >= 3) return 3;
    if (owned >= 2) return 2;
    return owned;
}

function getSetBonusesForId(setId) {
    const set = TECHNIQUE_SETS[setId];
    if (!set) return null;
    const tier = getSetResonanceTier(setId);
    if (tier >= set.techniques.length && set.bonuses.full) return set.bonuses.full;
    if (tier >= 3 && set.bonuses[3]) return set.bonuses[3];
    if (tier >= 2 && set.bonuses[2]) return set.bonuses[2];
    return null;
}

function getTechniqueSetBonuses(tech) {
    const meta = getTechniqueMeta(tech);
    if (!meta.setId) return null;
    return getSetBonusesForId(meta.setId);
}

function getActiveSetResonanceSummary() {
    ensureAffinities();
    return Object.values(TECHNIQUE_SETS).map(set => {
        const owned = countOwnedSetTechniques(set.id);
        const tier = getSetResonanceTier(set.id);
        const bonus = getSetBonusesForId(set.id);
        return { set, owned, tier, bonus, total: set.techniques.length };
    }).filter(s => s.owned > 0 || s.tier >= 2);
}

function getTechniqueAffinityDamageMult(tech) {
    ensureAffinities();
    let mult = 1;
    const elKey = getTechniquePrimaryAffinityKey(tech);
    if (elKey) mult += getAffinityTierBonus(G.affinities[elKey]).dmgMult;
    const weaponKey = getTechniqueWeaponAffinityKey(tech);
    if (weaponKey && weaponKey !== elKey) {
        mult += getAffinityTierBonus(G.affinities[weaponKey]).dmgMult;
    }
    return mult;
}

function getTechniqueAffinityCostMult(tech) {
    ensureAffinities();
    let reduction = 0;
    const elKey = getTechniquePrimaryAffinityKey(tech);
    if (elKey) reduction += getAffinityTierBonus(G.affinities[elKey]).costMult;
    const weaponKey = getTechniqueWeaponAffinityKey(tech);
    if (weaponKey && weaponKey !== elKey) {
        reduction += getAffinityTierBonus(G.affinities[weaponKey]).costMult;
    }
    return Math.max(0.5, 1 - reduction);
}

function getTechniqueSetDamageMult(tech) {
    const bonus = getTechniqueSetBonuses(tech);
    if (!bonus?.dmgMult) return 1;
    return 1 + bonus.dmgMult;
}

function getTechniqueSetCostMult(tech) {
    const bonus = getTechniqueSetBonuses(tech);
    if (!bonus?.costMult) return 1;
    return Math.max(0.5, 1 - bonus.costMult);
}

function rollFireIgniteBonus(tech) {
    const elKey = getTechniquePrimaryAffinityKey(tech);
    if (elKey !== 'fire') return 0;
    const tierBonus = getAffinityTierBonus(G.affinities.fire);
    if (!tierBonus.fireIgniteChance) return 0;
    if (Math.random() >= tierBonus.fireIgniteChance) return 0;
    return Math.max(2, Math.floor(G.maxHp * 0.04));
}

function rollTrueDaoCombatEffects(tech) {
    const fx = { bonusDmg: 0, skipTurns: 0, slowTurns: 0, root: false, log: '' };
    if (!tech) return fx;
    ensureDaoState();
    const el = getTechniquePrimaryAffinityKey(tech);
    const phaseId = ELEMENT_DAO_MAP[el] || ELEMENT_TO_PHASE_DAO[el];
    if (!phaseId) return fx;
    const hasPhase = isDaoComprehended(phaseId);
    const hasFive = isDaoComprehended('five_phases');
    if (!hasPhase && !hasFive) return fx;
    const def = getDaoDef(phaseId);
    if (!def) return fx;
    const proc = (chance) => Math.random() < chance;

    if (el === 'fire' && def.igniteChance && proc(def.igniteChance)) {
        fx.bonusDmg = Math.max(2, Math.floor(G.maxHp * 0.05));
        fx.log = '🔥 Phase of Fire ignites!';
    } else if ((el === 'water' || el === 'ice') && def.freezeChance && proc(def.freezeChance)) {
        fx.bonusDmg = Math.max(2, Math.floor(G.maxHp * 0.03));
        fx.skipTurns = 1;
        fx.log = '💧 Phase of Water freezes their meridians!';
    } else if (el === 'lightning' && proc(0.22)) {
        fx.bonusDmg = Math.max(2, Math.floor(G.maxHp * 0.04));
        fx.skipTurns = 1;
        fx.log = '⚡ Phase of Metal thunders through them!';
    } else if (el === 'wind' && proc(0.2)) {
        fx.slowTurns = 2;
        fx.log = '🌪️ Phase of Wood shears their momentum!';
    } else if (el === 'earth' && def.rootChance && proc(def.rootChance)) {
        fx.root = true;
        fx.log = '🪨 Phase of Earth roots them in place!';
    }
    return fx;
}

/** @deprecated use rollTrueDaoCombatEffects */
function rollTrueDaoCombatBonus(tech) {
    return rollTrueDaoCombatEffects(tech).bonusDmg;
}

function getTopAffinities(limit) {
    ensureAffinities();
    return AFFINITY_KEYS
        .map(key => ({ key, points: G.affinities[key] || 0, tier: getAffinityTierName(G.affinities[key] || 0) }))
        .filter(a => a.points > 0)
        .sort((a, b) => b.points - a.points)
        .slice(0, limit || 5);
}

function getTechniqueStatScale(tech) {
    const meta = getTechniqueMeta(tech);
    const path = meta.path === 'neutral' ? G.path : meta.path;
    if (path === 'soul') return (G.will + G.spirit) / 2;
    if (path === 'body') return G.vitality * 1.5 + getQiDensity() * 0.5;
    return getQiDensity() * 1.2 + G.will * 0.3;
}

function getElementDamageMult(element) {
    if (typeof getDaoElementMult === 'function') return getDaoElementMult(element);
    if (!element || element === 'neutral' || element === 'elemental' || element === 'blood') return 1;
    return 1;
}

function ensurePillStock() {
    if (!G.pillStock) {
        G.pillStock = {};
        Object.keys(PILL_TYPES).forEach(id => { G.pillStock[id] = 0; });
        if (G.pills > 0) G.pillStock.spirit_gathering = G.pills;
        else G.pillStock.spirit_gathering = 3;
        G.pillStock.blood_recovery = 1;
    }
    Object.keys(PILL_TYPES).forEach(id => {
        if (G.pillStock[id] == null) G.pillStock[id] = 0;
    });
}

function getTotalPills() {
    ensurePillStock();
    return Object.values(G.pillStock).reduce((sum, n) => sum + (n || 0), 0);
}

function addPill(id, qty) {
    if (!PILL_TYPES[id]) return false;
    ensurePillStock();
    qty = qty || 1;
    if (typeof getTravelKitPillBlockReason === 'function') {
        const block = getTravelKitPillBlockReason(qty);
        if (block) {
            if (typeof addLog === 'function') addLog(`🎒 ${block}`);
            return false;
        }
    }
    G.pillStock[id] = (G.pillStock[id] || 0) + qty;
    return true;
}

function rollRandomPillId() {
    const total = PILL_LOOT_WEIGHTS.reduce((s, p) => s + p.weight, 0);
    let roll = Math.random() * total;
    for (const entry of PILL_LOOT_WEIGHTS) {
        roll -= entry.weight;
        if (roll <= 0) return entry.id;
    }
    return PILL_LOOT_WEIGHTS[0].id;
}

function getTechniqueByName(name) {
    return G.techniques.find(t => t.name === name);
}

function getTechniqueTier(uses) {
    if (uses >= 50) return { name: "Transcendent", bonusDmg: 0.55, bonusCost: 0.40 };
    if (uses >= 30) return { name: "Grandmaster", bonusDmg: 0.25, bonusCost: 0.25 };
    if (uses >= 15) return { name: "Master", bonusDmg: 0.25, bonusCost: 0 };
    if (uses >= 5) return { name: "Adept", bonusDmg: 0, bonusCost: 0.15 };
    return { name: "Initiate", bonusDmg: 0, bonusCost: 0 };
}

function getTechCost(tech) {
    const tier = getTechniqueTier(tech.uses || 0);
    const base = typeof getTechniqueBaseStats === 'function' ? getTechniqueBaseStats(tech).baseCost : tech.baseCost;
    let cost = base * (1 - tier.bonusCost);
    if (typeof getTechniqueIntentMatch === 'function') {
        cost *= getTechniqueIntentMatch(tech).costMult;
    }
    if (typeof getTechniqueAffinityCostMult === 'function') {
        cost *= getTechniqueAffinityCostMult(tech);
    }
    if (typeof getTechniqueSetCostMult === 'function') {
        cost *= getTechniqueSetCostMult(tech);
    }
    if (typeof getQiPurityTechniqueCostMult === 'function') {
        cost *= getQiPurityTechniqueCostMult(tech);
    }
    return Math.max(1, Math.round(cost));
}

function getTechDamage(tech) {
    const tier = getTechniqueTier(tech.uses || 0);
    const meta = getTechniqueMeta(tech);
    const baseStats = typeof getTechniqueBaseStats === 'function' ? getTechniqueBaseStats(tech) : tech;
    const mastery = Math.floor((tech.uses || 0) / 10) * TECHNIQUE_BALANCE.masteryPerTenUses;
    const statPart = Math.floor(getTechniqueStatScale(tech) * getTechniqueStatCoeff(tech));
    const realmPart = G.realmIdx * TECHNIQUE_BALANCE.realmBonus;
    let dmg = baseStats.baseDamage + mastery + statPart + realmPart;
    dmg *= (1 + tier.bonusDmg);
    dmg *= getElementDamageMult(meta.element);
    dmg *= getTechniqueAffinityDamageMult(tech);
    dmg *= getTechniqueSetDamageMult(tech);
    if (typeof getTechniqueObsolescenceMult === 'function') dmg *= getTechniqueObsolescenceMult(tech);
    if (G.weaponIntent) dmg *= (1 + getIntentBonus());
    if (typeof getTechniqueIntentMatch === 'function') {
        const intent = getTechniqueIntentMatch(tech);
        if (intent.dmgMult !== 1) dmg *= intent.dmgMult;
    }
    if (typeof getDaoIntentSynergyMult === 'function') dmg *= getDaoIntentSynergyMult(tech);
    if (G.dmgMult > 1) dmg *= G.dmgMult;
    dmg *= getPlayerTraitMultPct('techniqueDmgPct', 0);
    const baseDmg = baseStats.baseDamage;
    return Math.max(baseDmg === 0 ? 0 : 1, Math.round(dmg));
}

function getTechDamageBreakdown(tech) {
    const tier = getTechniqueTier(tech.uses || 0);
    const meta = getTechniqueMeta(tech);
    const baseStats = typeof getTechniqueBaseStats === 'function' ? getTechniqueBaseStats(tech) : tech;
    const mastery = Math.floor((tech.uses || 0) / 10) * TECHNIQUE_BALANCE.masteryPerTenUses;
    const statPart = Math.floor(getTechniqueStatScale(tech) * getTechniqueStatCoeff(tech));
    const realmPart = G.realmIdx * TECHNIQUE_BALANCE.realmBonus;
    const elementMult = getElementDamageMult(meta.element);
    const affinityMult = getTechniqueAffinityDamageMult(tech);
    const setMult = getTechniqueSetDamageMult(tech);
    const obsoleteMult = typeof getTechniqueObsolescenceMult === 'function' ? getTechniqueObsolescenceMult(tech) : 1;
    return {
        base: baseStats.baseDamage,
        mastery,
        statPart,
        realmPart,
        tier: tier.name,
        elementMult,
        affinityMult,
        setMult,
        obsoleteMult,
        cultivationTier: meta.cultivationTier
    };
}

function getPhysiqueByName(name) {
    return ALL_PHYSIQUES.find(p => p.name === name);
}

function getPhysiqueById(id) {
    if (!id) return null;
    const trainable = typeof TRAINABLE_PHYSIQUES !== 'undefined'
        ? TRAINABLE_PHYSIQUES.find(p => p.id === id) : null;
    return trainable || null;
}

function formatPhysiqueEffectDesc(p) {
    if (!p) return '';
    if (p.effectDesc) return p.effectDesc;
    if (p.pro) return `${p.pro}${p.con && p.con !== 'None' ? ' · ' + p.con : ''}`;
    const b = p.bonus || {};
    const parts = [];
    if (b.qi) parts.push(`${b.qi > 0 ? '+' : ''}${b.qi} Qi`);
    if (b.vitality) parts.push(`${b.vitality > 0 ? '+' : ''}${b.vitality} Vitality`);
    if (b.spirit) parts.push(`${b.spirit > 0 ? '+' : ''}${b.spirit} Spirit`);
    if (b.will) parts.push(`${b.will > 0 ? '+' : ''}${b.will} Will`);
    if (b.lightningResist) parts.push(`+${b.lightningResist}% lightning resist`);
    if (b.evasion) parts.push(`+${b.evasion}% evasion`);
    if (b.defense) parts.push(`${b.defense > 0 ? '+' : ''}${b.defense}% defense`);
    if (b.regen) parts.push(`+${b.regen}% HP regen`);
    if (b.qiRegenMult) parts.push(`+${Math.round((b.qiRegenMult - 1) * 100)}% Qi regen`);
    if (b.dmgMult) parts.push(`+${Math.round((b.dmgMult - 1) * 100)}% damage`);
    if (b.hp) parts.push(`${b.hp}% max HP`);
    return parts.join(' · ') || 'Unique awakening bonus';
}

function getDaoFragmentReqRealm(fragment) {
    if (!fragment) return typeof DAO_SEEKING_REALM_IDX !== 'undefined' ? DAO_SEEKING_REALM_IDX : 6;
    return fragment.reqRealm ?? (typeof DAO_SEEKING_REALM_IDX !== 'undefined' ? DAO_SEEKING_REALM_IDX : 6);
}

function getDaoSeekingRealmLabel() {
    const idx = typeof DAO_SEEKING_REALM_IDX !== 'undefined' ? DAO_SEEKING_REALM_IDX : 6;
    const path = PATHS[G.path] || PATHS.qi;
    return path.realms[idx] || 'Dao Seeking';
}

function getIntentTier(usesOrIntent) {
    if (typeof getIntentTierForRecord === 'function' && usesOrIntent && typeof usesOrIntent === 'object') {
        return getIntentTierForRecord(usesOrIntent);
    }
    const uses = typeof usesOrIntent === 'number' ? usesOrIntent : 0;
    let tier = INTENT_TIERS[0];
    for (const t of INTENT_TIERS) {
        if (uses >= t.uses) tier = t;
    }
    return tier;
}

// ===== TIME & LIFESPAN =====
// G.ageMonths and G.lifespanMonths are calendar months. A successor can have a different birth month.
function getPlayerAgeMonths() {
    return G.ageMonths - (G.playerBirthMonth || 0);
}

function getPlayerLifespanMonths() {
    return G.lifespanMonths - (G.playerBirthMonth || 0);
}

function getLifespanForRealm(realmIdx) {
    const years = LIFESPAN_BY_REALM[Math.min(realmIdx, LIFESPAN_BY_REALM.length - 1)];
    return years * 12;
}

function isImmortal() {
    if (typeof getEffectiveRealmTier === 'function') {
        const maxIdx = Math.max(
            PATHS.qi.realms.length,
            PATHS.body.realms.length,
            PATHS.soul.realms.length
        ) - 1;
        return getEffectiveRealmTier() >= maxIdx;
    }
    return G.realmIdx >= PATHS[G.path].realms.length - 1;
}

function formatYears(months) {
    const m = Math.max(0, Number(months) || 0);
    const years = Math.floor(m / 12);
    const rem = Math.floor(m % 12);
    if (rem === 0) return `${years}y`;
    return `${years}y ${rem}m`;
}

function getYearsRemaining() {
    if (isImmortal()) return Infinity;
    return Math.max(0, Math.floor((G.lifespanMonths - G.ageMonths) / 12));
}

function formatDuration(months) {
    if (months > 0 && months < 1) {
        const weeks = Math.round(months * (typeof CHAMBER_BALANCE !== 'undefined' ? CHAMBER_BALANCE.weeksPerMonth : 4));
        return weeks === 1 ? '1 week' : `${weeks} weeks`;
    }
    if (months < 12) return months === 1 ? "1 month" : `${months} months`;
    const y = Math.floor(months / 12);
    const m = months % 12;
    if (m === 0) return y === 1 ? "1 year" : `${y} years`;
    return `${y}y ${m}m`;
}

function formatActionTimeMeta(months, remainStr) {
    return `${formatDuration(months)} · Age ${formatYears(getPlayerAgeMonths())} · ${remainStr}`;
}

function advanceTime(months, activity, options) {
    return advanceTimeResult(months, activity, options).complete;
}

/** Paid calendar advance with actual elapsed months and a reason when work cannot finish. */
function advanceTimeResult(months, activity, options) {
    const rejected = (code, message) => ({ elapsed: 0, batch: [], complete: false, reason: { code, message } });
    if (!canMutateGame()) return rejected('read_only', 'This tab does not own the save.');
    const opts = options && typeof options === 'object' ? options : {};
    months = typeof resolveBillableAdvanceMonths === 'function'
        ? resolveBillableAdvanceMonths(months, opts)
        : (Number(months) || 0);
    if (months <= 0) return { elapsed: 0, batch: [], complete: true, reason: null };
    if (typeof assertWorldTimeAvailable === 'function') assertWorldTimeAvailable();
    if (G.gameOver) return rejected('journey_ended', 'Your journey has ended.');
    if ((typeof getWorldClockProject === 'function' && getWorldClockProject())
        || (typeof getPlayerActivity === 'function' && getPlayerActivity())
        || (typeof isTimePlaybackActive === 'function' && isTimePlaybackActive())) {
        return rejected('busy', 'Finish or leave your current activity first.');
    }
    if (typeof shouldPauseLivingClockForPlayerAdvance === 'function'
        && shouldPauseLivingClockForPlayerAdvance(months, opts)
        && typeof setWorldClockPaused === 'function') {
        setWorldClockPaused(true);
    }
    if (typeof applyPlaytestTimeMonths === 'function') {
        months = applyPlaytestTimeMonths(months);
    }
    if (G.forbiddenLifespanMult && G.forbiddenLifespanMult > 1 && months >= 1) {
        months = Math.max(1, Math.floor(months / G.forbiddenLifespanMult));
    }
    const deferLogs = G._deferringLogs;
    if (G._actionLog) G._deferringLogs = true;
    let result;
    try {
        result = advanceSharedWorldTime(months, activity, opts);
    } finally {
        G._deferringLogs = deferLogs;
    }
    if (!result.complete && result.elapsed <= 1e-9) return result;
    const remaining = getYearsRemaining();
    const remainStr = isImmortal() ? 'immortal' : `${remaining}y left`;
    const timeMeta = formatActionTimeMeta(result.elapsed, remainStr);
    const worldMeta = typeof formatWorldChronicleLine === 'function'
        ? formatWorldChronicleLine(result.batch)
        : '';
    if (!result.complete && result.elapsed > 1e-9) {
        if (G._actionLog && typeof cancelActionLog === 'function') cancelActionLog();
        addLog(`⏳ ${activity} stopped after ${timeMeta}.${worldMeta ? ' ' + worldMeta : ''}`);
    } else if (G._actionLog) {
        const extras = G._pendingActionMeta?.extras || [];
        G._pendingActionMeta = { time: timeMeta, world: worldMeta, extras };
    } else {
        let line = `⏳ ${activity} — ${timeMeta}.`;
        if (worldMeta) line += ` ${worldMeta}`;
        addLog(line);
    }
    return result;
}

/** Rent and lodge-board upkeep. Same elapsed months, every time-advance entry point. */
function applySharedCalendarObligations() {
    if (typeof tickDwellingRent === 'function') tickDwellingRent();
    if (typeof tickWellRingCalendar === 'function') tickWellRingCalendar();
}

function extendLifespanOnBreakthrough(tier) {
    // Lifespan uses highest tier across dantian, vessel, and spirit tracks.
    const tierIdx = typeof getEffectiveRealmTier === 'function' ? getEffectiveRealmTier() : G.realmIdx;
    const newCap = (G.playerBirthMonth || 0) + getLifespanForRealm(tierIdx);
    if (newCap <= G.lifespanMonths) return;
    const scale = typeof getBreakthroughTierScale === 'function' && tier
        ? getBreakthroughTierScale(tier).lifespanMult
        : 1;
    const gainedMonths = Math.floor((newCap - G.lifespanMonths) * scale);
    if (gainedMonths <= 0) return;
    G.lifespanMonths += gainedMonths;
    if (typeof syncPlayerControlledNpc === 'function') syncPlayerControlledNpc();
    const gainedYears = Math.floor(gainedMonths / 12);
    if (isImmortal()) {
        addLog(`✨ You transcend mortal lifespan! Old age can no longer claim you.`);
    } else {
        const tierLabel = tier && typeof getBreakthroughTierScale === 'function'
            ? getBreakthroughTierScale(tier).label
            : null;
        const tierNote = tierLabel && tier !== 'peak' && tier !== 'perfect' ? ` (${tierLabel} seal)` : '';
        addLog(`🌿 Breakthrough extends your life by ${gainedYears} years${tierNote}! Lifespan: ${formatYears(getPlayerLifespanMonths())}.`);
    }
}

function initLifespan() {
    G.playerBirthMonth = 0;
    G.ageMonths = STARTING_AGE_YEARS * 12;
    G.lifespanMonths = getLifespanForRealm(0);
}

// ===== SAVE / LOAD =====
const RUN_SAVE_KEY = 'xianxia_save';
let saveFailure = null;
let loadFailure = null;
let loadingSave = false;
let calendarSettlement = null;
let calendarSaveGame = null;
let calendarSavedAge = null;

function isCalendarSettling() {
    return calendarSettlement !== null;
}

// A live week or seclusion step can trigger renders and autosaves before its
// rewards, project changes and world events have all finished settling.
function checkpointCalendarSettlement(settle) {
    if (isCalendarSettling()) return settle();
    const checkpoint = { requested: false };
    calendarSettlement = checkpoint;
    let changed;
    try {
        changed = settle();
    } finally {
        calendarSettlement = null;
    }
    if (G.reincarnationIntent?.endType === 'bitter') persistRunEndIntent();
    else if (changed || checkpoint.requested) saveState();
    return changed;
}

function checkpointCalendarOnExit() {
    if (G === calendarSaveGame && (G.ageMonths !== calendarSavedAge || saveFailure)) saveState();
}

function getSaveLoadDiagnostics() {
    return {
        saveFailure: saveFailure && { ...saveFailure },
        loadFailure: loadFailure && { ...loadFailure }
    };
}

function reportPersistenceFailure(operation, stage, error, previous) {
    const failure = { stage, name: error?.name || 'Error', message: error?.message || String(error) };
    if (!previous || previous.stage !== stage || previous.name !== failure.name) {
        console.error(`Game ${operation} failed (${stage}):`, error);
    }
    return failure;
}

function showSaveFailure(message, elementId = 'save-status') {
    const notice = typeof document === 'undefined' ? null : document.getElementById?.(elementId);
    if (notice && notice.textContent !== message) {
        notice.textContent = message;
        notice.hidden = !message;
    }
}

// Standalone simulation fixtures omit the browser ownership adapter.
function canMutateGame() {
    return typeof saveOwnership === 'undefined' || saveOwnership.canWrite();
}

function saveState(options = {}) {
    if (!canMutateGame()) return false;
    if (loadingSave || loadFailure || !G.name) return false;
    if (typeof isLegacyReadBlocked === 'function' && isLegacyReadBlocked()) return false;
    if (!options.writeReincarnationIntent && G.reincarnationIntent) return false;
    if (calendarSettlement) {
        calendarSettlement.requested = true;
        return false;
    }
    calendarSaveGame = G;

    let stage = 'serialize';
    try {
        G.currentZone = currentZone;
        if (typeof ensureRunId === 'function') ensureRunId();
        if (typeof prepareGameStateForSave === 'function') prepareGameStateForSave();
        if (typeof syncPlayerControlledNpc === 'function') syncPlayerControlledNpc();
        // The active leader owns the track object. The player shares it in memory.
        const leader = typeof getPlayerControlledNpc === 'function' ? getPlayerControlledNpc() : null;
        const snapshot = JSON.stringify(G, function(key, value) {
            return this === G && key === 'cultivation' && leader?.cultivation === value ? undefined : value;
        });
        stage = 'write';
        // Web Storage leaves the old value intact when setItem fails.
        localStorage.setItem(RUN_SAVE_KEY, snapshot);
    } catch (error) {
        saveFailure = reportPersistenceFailure('save', stage, error, saveFailure);
        showSaveFailure(saveFailure.name === 'QuotaExceededError'
            ? 'Game not saved. Browser storage is full. Free up space to resume autosaving.'
            : 'Game not saved. Check browser storage access and keep this page open until saving resumes.');
        return false;
    }

    if (saveFailure) showSaveFailure('');
    saveFailure = null;
    calendarSavedAge = G.ageMonths;
    if (typeof commitSavedCarryPerk === 'function') commitSavedCarryPerk();
    return true;
}

function validateLoadedSave(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data)
        || typeof data.name !== 'string' || !data.name.trim()) {
        throw new TypeError('Expected a saved character object with a name.');
    }
    for (const key of ['techniques', 'inventory', 'worldNpcs', 'worldSchedule']) {
        if (data[key] != null && !Array.isArray(data[key])) {
            throw new TypeError(`Expected ${key} to be an array.`);
        }
    }
    for (const key of ['cultivation', 'sect', 'worldClock', 'playerActivity']) {
        if (data[key] != null && (typeof data[key] !== 'object' || Array.isArray(data[key]))) {
            throw new TypeError(`Expected ${key} to be an object.`);
        }
    }
    if (data.ageMonths != null && (!Number.isFinite(data.ageMonths) || data.ageMonths < 0)) {
        throw new TypeError('Expected a valid world calendar date.');
    }
}

function loadState() {
    if (!canMutateGame() || loadingSave) return false;
    const previousState = G;
    const previousZone = currentZone;
    let stage = 'read';
    loadingSave = true;
    try {
        const raw = localStorage.getItem(RUN_SAVE_KEY);
        if (raw === null) {
            loadFailure = null;
            return false;
        }
        stage = 'parse';
        const data = JSON.parse(raw);
        stage = 'validate';
        validateLoadedSave(data);
        if (typeof validateReincarnationState === 'function') validateReincarnationState(data);

        stage = 'migrate';
        // Legacy migration helpers read G. Give them an isolated candidate and block saves
        // until every migration succeeds. Missing fields start from fresh defaults on each load.
        G = { ...createInitialGameState(), ...data };
        migrateLoadedGameState(data);
        loadFailure = null;
    } catch (error) {
        G = previousState;
        currentZone = previousZone;
        loadFailure = reportPersistenceFailure('load', stage, error, loadFailure);
        return false;
    } finally {
        loadingSave = false;
    }

    calendarSaveGame = G;
    calendarSavedAge = G.ageMonths;
    if (typeof clearTimePlaybackTimer === 'function') clearTimePlaybackTimer();
    if (G.reincarnationIntent || G.gameOver || G.sectSuccessionActive
        || (typeof isPlayerLifespanExhausted === 'function' && isPlayerLifespanExhausted())) {
        discardPlayerCalendarWork();
    }
    if (G.reincarnationIntent) return true;
    if (typeof commitSavedCarryPerk === 'function') commitSavedCarryPerk();

    // Settling activities can render or save. Run it only after migration commits, retaining
    // the existing attention checks and catch-up behavior.
    try {
        if (typeof recoverLoadedSeclusion === 'function') recoverLoadedSeclusion();
        recoverLoadedPlayerActivity();
    } catch (error) {
        console.error('player activity catch-up failed', error);
    }
    return true;
}

function discardPlayerCalendarWork() {
    G.seclusionActivity = null;
    G.playerActivity = null;
    if (!G.worldClock) return;
    G.worldClock.project = null;
    G.worldClock.stance = null;
    G.worldClock.paused = true;
}

function migrateLoadedGameState(data) {
    G.playerBirthMonth = data.playerBirthMonth ?? 0;
    G.passiveCultivation = data.passiveCultivation ?? null;
    G._quietTime = G._deferringLogs = G._actionLog = false;
    G._pendingActionMeta = null;
    if (G.trait && !G.trait.id && typeof TRAITS !== 'undefined') {
        const match = TRAITS.find(t => t.name === G.trait.name);
        if (match) G.trait = match;
    }
    if (!G.traits?.length && G.trait) G.traits = [G.trait];
    if (typeof ensureTalentState === 'function') ensureTalentState();
    if (typeof ensureHeavenLedgerState === 'function') ensureHeavenLedgerState();
    if (typeof ensureCultivationMethodState === 'function') ensureCultivationMethodState();
    if (!G.creationDrawbacks) G.creationDrawbacks = [];
    if (!G.techniques) G.techniques = [];
    if (!G.disciples) G.disciples = [];
    if (!G.log) G.log = [];
    if (!G.combatLog) G.combatLog = [];
    if (!G.sectTechs) G.sectTechs = [];
    if (!G.meridians) G.meridians = Array(13).fill(false);
    if (!G.meridianAttempts) G.meridianAttempts = Array(13).fill(0);
    if (!G.physiqueUnlocked) G.physiqueUnlocked = [];
    if (typeof ensurePhysiqueCultivationState === 'function') ensurePhysiqueCultivationState();
    if (typeof migratePhysiqueCultivationForExistingSave === 'function') migratePhysiqueCultivationForExistingSave();
    if (typeof syncPhysiqueBonuses === 'function') syncPhysiqueBonuses();
    if (!G.daoFragments) G.daoFragments = [];
    if (!G.trueDaos) G.trueDaos = [];
    if (!G.primeDaos) G.primeDaos = [];
    if (!G.mergedDaos) G.mergedDaos = [];
    if (typeof ensureDaoState === 'function') ensureDaoState();
    if (!G.weaponIntentChoices) G.weaponIntentChoices = [];
    if (!G.weaponIntents) G.weaponIntents = [];
    if (G.activeIntentWeapon == null) G.activeIntentWeapon = null;
    if (typeof ensureIntentState === 'function') ensureIntentState();
    if (G.vesselRule === undefined) G.vesselRule = null;
    if (G.vesselRuleCooldownUntilMonth == null) G.vesselRuleCooldownUntilMonth = 0;
    if (typeof ensureVesselRuleState === 'function') ensureVesselRuleState();
    if (G.soulMass === undefined) G.soulMass = null;
    if (!G.inventory) G.inventory = [];
    if (!G.legendaryMaterials) G.legendaryMaterials = [];
    if (typeof ensureGearState === 'function') ensureGearState();
    if (G.travelRingId === undefined) G.travelRingId = null;
    if (typeof ensureTravelRing === 'function') ensureTravelRing();
    if (!G.refinedLegendary) G.refinedLegendary = [];
    if (G.encounterState === undefined) G.encounterState = null;
    if (G.encounterCombat === undefined) G.encounterCombat = null;
    if (G.ancientGuardianCombat === undefined) G.ancientGuardianCombat = null;
    if (G.tribulationState === undefined) G.tribulationState = null;
    if (G.tribulationCombat === undefined) G.tribulationCombat = null;
    if (!G.tribulationMarks) G.tribulationMarks = [];
    if (!G.transcendencePerks) G.transcendencePerks = [];
    G.transcendencePerkOffer = data.transcendencePerkOffer ?? null;
    G.lastTribulationCue = null;
    G.lastTranscendenceCue = null;
    if (typeof migrateSaveToCultivationTracks === 'function') {
        // Earlier load hooks may initialize tracks or sync the legacy mirrors.
        // Migrate from the saved fields, including when an older save is loaded again.
        const leader = typeof getPlayerControlledNpc === 'function' ? getPlayerControlledNpc() : null;
        G.cultivation = data.cultivation ?? leader?.cultivation;
        G._cultivationTracksMigrated = data._cultivationTracksMigrated;
        G.path = data.path;
        G.realmIdx = data.realmIdx;
        G.realmConsolidation = data.realmConsolidation;
        migrateSaveToCultivationTracks();
    }
    else if (typeof ensureCultivationTracksState === 'function') ensureCultivationTracksState();
    if (typeof migrateNineRealmLadder === 'function') {
        G.mortalLadderVersion = data.mortalLadderVersion;
        G._nineRealmLadderMigrated = data._nineRealmLadderMigrated;
        migrateNineRealmLadder();
    }
    if (typeof repairCultivationRealmSync === 'function') repairCultivationRealmSync();
    if (typeof clearStuckChamberOverlayFlags === 'function') clearStuckChamberOverlayFlags();
    // Soul Mass after track/embryo migration so latent↔active split sees correct soul birth state.
    if (typeof ensureSoulMassState === 'function') ensureSoulMassState();
    if (typeof migrateConsolidationState === 'function') migrateConsolidationState();
    else if (typeof ensureConsolidationState === 'function') ensureConsolidationState();
    if (typeof ensureCultivationBaseState === 'function') ensureCultivationBaseState();
    if (typeof migrateCultivationBaseFromLegacy === 'function') migrateCultivationBaseFromLegacy();
    if (typeof migrateQiSystem === 'function') migrateQiSystem();
    if (typeof migrateTechniqueRenames === 'function') migrateTechniqueRenames();
    if (typeof migrateTechniqueManuals === 'function') migrateTechniqueManuals();
    if (typeof migrateLegacyScars === 'function') migrateLegacyScars();
    if (G.daoAlignment == null) G.daoAlignment = 0;
    if (!G.alignmentLog) G.alignmentLog = [];
    if (!G.alignmentActionUses) G.alignmentActionUses = {};
    if (typeof ensureDaoAlignment === 'function') ensureDaoAlignment();
    if (typeof ensureAlignmentState === 'function') ensureAlignmentState();
    if (typeof ensureNpcState === 'function') ensureNpcState();
    if (typeof migrateSectDiscipleMemberships === 'function') migrateSectDiscipleMemberships();
    if (typeof ensureWorldNpcs === 'function') ensureWorldNpcs();
    if (typeof migrateWellRingLodgeForExistingSave === 'function') migrateWellRingLodgeForExistingSave();
    else if (typeof ensureWellRingLodgeCast === 'function') ensureWellRingLodgeCast();
    if (typeof migrateNpcAgencyFoundationsAndTies === 'function') migrateNpcAgencyFoundationsAndTies();
    else {
        if (typeof migrateNpcFoundationsForExistingSave === 'function') migrateNpcFoundationsForExistingSave();
        if (typeof migrateNpcTiesForExistingSave === 'function') migrateNpcTiesForExistingSave();
    }
    if (typeof ensureAmbientNpcState === 'function') ensureAmbientNpcState();
    if (typeof ensureAllWorldNpcRelationships === 'function') ensureAllWorldNpcRelationships();
    if (G.worldNpcs == null) G.worldNpcs = [];
    if (G.npcTies == null) G.npcTies = null;
    if (typeof migrateNpcIncidentsForExistingSave === 'function') migrateNpcIncidentsForExistingSave();
    if (typeof migrateNpcDecisionsForExistingSave === 'function') migrateNpcDecisionsForExistingSave();
    if (typeof migrateNpcSituationsForExistingSave === 'function') migrateNpcSituationsForExistingSave();
    if (typeof migrateNpcAmbitionsForExistingSave === 'function') migrateNpcAmbitionsForExistingSave();
    if (typeof migrateResourceSourcesForExistingSave === 'function') migrateResourceSourcesForExistingSave();
    else if (typeof ensureAllAuthoredResourceSources === 'function') ensureAllAuthoredResourceSources();
    if (G.npcIncidents == null) G.npcIncidents = null;
    if (G.npcObservations == null) G.npcObservations = null;
    if (G.npcBeliefs == null) G.npcBeliefs = null;
    if (G.npcDecisions == null) G.npcDecisions = null;
    if (G.npcSituationThreads == null) G.npcSituationThreads = null;
    if (G.npcSituationOutcomes == null) G.npcSituationOutcomes = null;
    if (G.npcAmbitions == null) G.npcAmbitions = null;
    if (G.npcGoals == null) G.npcGoals = null;
    if (G.npcGoalAttempts == null) G.npcGoalAttempts = null;
    if (G.nextDemonicEmergenceMonths == null && typeof scheduleNextDemonicEmergence === 'function') {
        scheduleNextDemonicEmergence();
    }
    if (!G.worldSchedule) G.worldSchedule = [];
    if (!G.worldChronicle) G.worldChronicle = [];
    if (typeof ensureWorldClockState === 'function') ensureWorldClockState();
    if (typeof ensurePlayerActivityState === 'function') ensurePlayerActivityState();
    if (typeof migrateWorldScheduleFromLegacy === 'function') migrateWorldScheduleFromLegacy();
    if (typeof ensureNpcQuestState === 'function') ensureNpcQuestState();
    if (typeof ensureStoryQuestState === 'function') ensureStoryQuestState();
    if (typeof ensureExtendedQuestState === 'function') ensureExtendedQuestState();
    if (typeof syncStoryNpcQuests === 'function') syncStoryNpcQuests();
    if (typeof syncStoryQuestLog === 'function') syncStoryQuestLog();
    if (typeof ensureTutorialState === 'function') ensureTutorialState();
    if (typeof migrateTutorialForExistingSave === 'function') migrateTutorialForExistingSave();
    if (typeof ensureGearState === 'function') ensureGearState();
    if (typeof migrateGearForExistingSave === 'function') migrateGearForExistingSave();
    if (typeof ensureAlchemyState === 'function') ensureAlchemyState();
    if (typeof migrateAlchemyForExistingSave === 'function') migrateAlchemyForExistingSave();
    if (typeof ensureForgeState === 'function') ensureForgeState();
    if (typeof migrateForgeForExistingSave === 'function') migrateForgeForExistingSave();
    if (typeof ensureSectState === 'function') ensureSectState();
    if (typeof migrateSectForExistingSave === 'function') migrateSectForExistingSave();
    if (typeof migrateLesserSectsForExistingSave === 'function') migrateLesserSectsForExistingSave();
    if (typeof migrateWorldPopulationForExistingSave === 'function') migrateWorldPopulationForExistingSave();
    if (typeof migrateSectLeaderIdentity === 'function') migrateSectLeaderIdentity();
    if (typeof migrateNpcPresenceForExistingSave === 'function') migrateNpcPresenceForExistingSave();
    if (typeof migrateOrganizationProfilesForExistingSave === 'function') migrateOrganizationProfilesForExistingSave();
    if (typeof migrateFormationsForExistingSave === 'function') migrateFormationsForExistingSave();
    if (typeof migrateMilestonesFromLegacy === 'function') migrateMilestonesFromLegacy();
    if (typeof initActionUnlockSnapshot === 'function') initActionUnlockSnapshot();
    if (typeof ensureAncientsState === 'function') ensureAncientsState();
    if (typeof ensureFactionState === 'function') ensureFactionState();
    ensureAffinities();
    if (!G.maxHp) G.maxHp = G.hp || 70;
    if (G.currentZone) currentZone = G.currentZone;
    else G.currentZone = currentZone;
    if (typeof getDefaultLocationForZone === 'function') {
        if (!G.currentLocation) G.currentLocation = getDefaultLocationForZone(G.currentZone || currentZone);
    }
    if (typeof ensureLocationState === 'function') ensureLocationState();
    if (G.ageMonths == null) G.ageMonths = STARTING_AGE_YEARS * 12;
    if (G.combatResource == null) G.combatResource = 0;
    if (G.maxCombatResource == null) G.maxCombatResource = 0;
    if (G.fortifyActive == null) G.fortifyActive = false;
    if (G.qiExhausted == null) G.qiExhausted = false;
    if (!G.forbiddenTitles) G.forbiddenTitles = [];
    if (G.forbiddenLifespanMult == null) G.forbiddenLifespanMult = 1;
    if (G.mirrorTrial == null) G.mirrorTrial = false;
    if (G.crucibleTrial == null) G.crucibleTrial = false;
    if (G.crucibleRegenMult == null) G.crucibleRegenMult = 1;
    if (G.silenceTrial == null) G.silenceTrial = false;
    if (G.silenceEchoResist == null) G.silenceEchoResist = 0;
    if (G.mawTrial == null) G.mawTrial = false;
    if (G.mawDoubtResist == null) G.mawDoubtResist = 0;
    if (G.combatPhase == null) G.combatPhase = 'player';
    if (G.vitalityHpBonus == null) G.vitalityHpBonus = 0;
    ensurePillStock();
    applyVitalityToMaxHp();
    ensureForbiddenState();
    DAO_FRAGMENT_POOL.filter(f => f.forbiddenClear).forEach(f => {
        if (G.daoState?.fragments?.includes(f.name) && !getGroundProgress(f.forbiddenClear).cleared) {
            G.daoState.fragments = G.daoState.fragments.filter(d => d !== f.name);
            syncDaoFragmentArrays();
        }
    });
}

function recoverLoadedPlayerActivity() {
    const attention = typeof getPlayerTimeAttention === 'function' ? getPlayerTimeAttention() : null;
    if (attention && (G.worldClock?.project || G.worldClock?.stance || G.playerActivity)) {
        interruptPlayerTime(attention);
    } else if (G.worldClock?.project && typeof getWorldClockProjectStopReason === 'function') {
        const blocked = getWorldClockProjectStopReason();
        if (blocked) cancelWorldClockProject(null, blocked);
    }
    if (typeof catchUpPlayerActivity === 'function') catchUpPlayerActivity();
}

function resetGame() {
    if (!canMutateGame()) return;
    localStorage.removeItem(RUN_SAVE_KEY);
    calendarSaveGame = null;
    location.reload();
}
