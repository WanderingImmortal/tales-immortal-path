// ============================================
// MAIN.JS — Initialization & Event Binding
// ============================================

// ===== DAO FUNCTIONS (moved from actions for clarity) =====
function canFindDaoFragment(fragment) {
    if (G.realmIdx < getDaoFragmentReqRealm(fragment)) return false;
    if (!fragment.forbiddenClear) return true;
    ensureForbiddenState();
    return getGroundProgress(fragment.forbiddenClear).cleared;
}

function getDaoActionMonths(baseMonths) {
    let mult = typeof getScarDaoMonthsMult === 'function' ? getScarDaoMonthsMult() : 1;
    if (typeof getTranscendenceDaoSpeedMult === 'function') mult *= getTranscendenceDaoSpeedMult();
    if (typeof getConsolidationDaoSpeedMult === 'function') mult *= getConsolidationDaoSpeedMult();
    if (typeof getGearDaoSpeedMult === 'function') mult *= getGearDaoSpeedMult();
    mult *= getPlayerTraitMultPct('daoSpeedPct', 0);
    if (typeof getDrawbackDaoSpeedMult === 'function') mult *= getDrawbackDaoSpeedMult();
    if (typeof getLegacyDaoBonusMult === 'function') mult *= getLegacyDaoBonusMult();
    if (typeof getSoulChamberDaoComprehensionMult === 'function') mult *= getSoulChamberDaoComprehensionMult();
    return Math.max(1, Math.ceil(baseMonths / mult));
}

function findDaoFragment() {
    ensureDaoState();
    if (G.realmIdx < getDaoFragmentReqRealm(null)) {
        return { success: false, message: `You must reach ${getDaoSeekingRealmLabel()} before seeking Dao fragments.` };
    }
    const available = DAO_FRAGMENT_POOL.filter(f => {
        if (G.daoState.fragments.includes(f.name)) return false;
        if (!canFindDaoFragment(f)) return false;
        if (f.requiresGreaterCount != null) {
            if (countComprehendedTier('greater') < f.requiresGreaterCount) return false;
            if (G.realmIdx < (f.reqRealm || 6)) return false;
            if (isDaoComprehended(f.daoId)) return false;
        }
        if (f.type === 'greater' && isDaoComprehended(f.daoId)) return false;
        return true;
    });
    if (available.length === 0) return { success: false, message: "No new fragments available." };
    beginActionLog();
    if (!advanceTime(getDaoActionMonths(ACTION_MONTHS.daoSearch), "Searching for Dao insight")) {
        cancelActionLog();
        return { success: false, message: "Your lifespan ends..." };
    }
    const fragment = available[Math.floor(Math.random() * available.length)];
    G.daoState.fragments.push(fragment.name);
    syncDaoFragmentArrays();
    const def = getDaoDef(fragment.daoId);
    const desc = def?.desc || '';
    const msg = `📜 You find a Dao Fragment: ${fragment.name}. ${desc}`;
    if (hasAnyGreaterElementDao() || countComprehendedTier('greater') >= 1) rollForbiddenClueFromDao();
    commitActionLog(msg);
    return { success: true, message: msg, logged: true };
}

function comprehendDao(fragmentName) {
    ensureDaoState();
    const fragment = getDaoFragmentPoolEntry(fragmentName);
    if (!fragment) return { success: false, message: "Fragment not found." };
    const block = canComprehendFragment(fragment);
    if (block) return { success: false, message: block };

    const cost = 30 + G.daoComprehensionAttempts * 5;
    if (G.qi < cost || G.spirit < Math.floor(cost / 2)) {
        return { success: false, message: `Need ${cost} Qi and ${Math.floor(cost/2)} Spirit.` };
    }
    beginActionLog();
    if (!advanceTime(getDaoActionMonths(ACTION_MONTHS.daoComprehend), "Comprehending the Dao")) {
        cancelActionLog();
        return { success: false, message: "Your lifespan ends..." };
    }
    G.qi -= cost;
    G.spirit -= Math.floor(cost / 2);
    G.daoComprehensionAttempts++;

    const prevPct = getDaoComprehensionProgress(fragment.daoId);
    const result = comprehendFragment(fragmentName);
    if (!result.success) {
        cancelActionLog();
        return result;
    }

    if (result.comprehended) {
        const cdef = getDaoDef(result.comprehended);
        const foundationGain = cdef?.branch === 'elements' ? 10 : 12;
        grantFoundation(foundationGain);
        const fameGain = cdef?.branch === 'elements' ? 15 : 18;
        const fameAdded = typeof addFame === 'function' ? addFame(fameGain) : (G.fame += fameGain, fameGain);
        result.message += ` +${foundationGain} Foundation, +${fameAdded} Fame.`;
        if (typeof shiftDaoAlignment === 'function' && cdef?.branch === 'elements') {
            shiftDaoAlignment(DAO_ALIGNMENT.shifts.trueDao, 'comprehending Greater Dao');
        }
        if (typeof getActiveScars === 'function' && getActiveScars().length && typeof healScarByMethod === 'function') {
            healScarByMethod('dao_enlightenment', getActiveScars()[0].id);
        }
    } else if (getDaoComprehensionProgress(fragment.daoId) > prevPct) {
        grantFoundation(Math.min(5, Math.floor((getDaoComprehensionProgress(fragment.daoId) - prevPct) / 10)));
    }

    commitActionLog(result.message);
    return { success: true, message: result.message, logged: true };
}

function mergeDaoPair(mergedName) {
    const fundamentalId = DAO_LEGACY_MAP[mergedName] || MERGED_DAOS[mergedName]?.id || mergedName;
    return mergeDaoFundamental(fundamentalId);
}

// ===== TECHNIQUE FUNCTION =====
function learnTechnique(techName, opts) {
    const template = TECHNIQUE_POOL.find(t => t.name === techName);
    if (!template) return false;
    if (!opts?.skipGates && typeof canLearnTechnique === 'function' && !canLearnTechnique(template, opts)) {
        if (!opts?.silent) {
            const alignBlock = typeof getTechniqueAlignmentBlockReason === 'function'
                ? getTechniqueAlignmentBlockReason(template) : null;
            if (alignBlock) addLog(`📜 ${alignBlock}`);
            else addLog(`📜 You cannot yet comprehend ${techName}.`);
        }
        return false;
    }
    if (G.techniques.some(t => t.name === techName)) {
        if (!opts?.silent) addLog(`📜 You already know ${techName}.`);
        return false;
    }
    const newTech = {
        name: template.name,
        path: template.path,
        element: template.element || 'neutral',
        category: template.category || 'attack',
        combatTier: template.combatTier || null,
        setId: template.setId || null,
        weaponType: template.weaponType || null,
        baseDamage: template.baseDamage,
        baseCost: template.baseCost,
        costType: template.costType,
        rarity: template.rarity,
        desc: template.desc,
        uses: 0
    };
    G.techniques.push(newTech);
    const leader = typeof getPlayerControlledNpc === 'function' ? getPlayerControlledNpc() : null;
    if (leader && !(leader.knownTechniques ||= []).includes(techName)) leader.knownTechniques.push(techName);
    if (!opts?.silent) addLog(`📜 You learned ${techName}! (${template.rarity})`);
    return true;
}

function useTechnique(techName) {
    const tech = getTechniqueByName(techName);
    if (!tech) return { error: "Technique not found." };
    const cost = getTechCost(tech);
    if (tech.costType === "qi" && G.qi < cost) return { error: "Not enough Qi!" };
    if (tech.costType === "spirit" && G.spirit < cost) return { error: "Not enough Spirit!" };
    if (tech.costType === "qi") G.qi -= cost;
    else if (tech.costType === "spirit") G.spirit -= cost;
    tech.uses = (tech.uses || 0) + 1;
    if (!G.sectTechs.includes(techName) && tech.uses >= 3) {
        G.sectTechs.push(techName);
        addLog(`🏯 ${techName} added to sect technique hall!`);
    }
    const dmg = getTechDamage(tech);
    const tier = getTechniqueTier(tech.uses);
    if (G.weaponIntent) useWeaponIntent();
    return { damage: dmg, tier: tier.name, cost: cost };
}

// ===== CREATION (CP budget + legacy) =====
const creationState = {
    selectedEmphasis: 'dantian',
    selectedComposition: 'pentamixed',
    selectedGrade: 'inferior',
    selectedDeviant: null,
    previewElements: null,
    selectedTraits: new Set(),
    selectedOrigin: 'village_orphan',
    selectedDrawbacks: new Set()
};

function resetCreationState() {
    creationState.selectedPath = 'qi';
    creationState.selectedComposition = 'pentamixed';
    creationState.selectedGrade = 'inferior';
    creationState.selectedDeviant = null;
    creationState.previewElements = null;
    creationState.selectedTraits = new Set();
    creationState.selectedOrigin = 'village_orphan';
    creationState.selectedDrawbacks = new Set();
    const pathOptions = document.getElementById('pathOptions');
    if (pathOptions) {
        pathOptions.querySelectorAll('.popup-item').forEach(el => {
            el.classList.toggle('selected', el.dataset.path === 'qi');
        });
    }
}

function calcCreationSpend() {
    let spent = 0;
    const comp = SPIRIT_ROOT_COMPOSITION_BY_ID?.[creationState.selectedComposition];
    const grade = SPIRIT_ROOT_GRADE_BY_ID?.[creationState.selectedGrade];
    if (comp) spent += comp.cpCost;
    if (grade) spent += grade.cpCost;
    if (creationState.selectedDeviant) {
        const dev = SPIRIT_ROOT_DEVIANT_BY_ID?.[creationState.selectedDeviant];
        if (dev) spent += dev.cpCost;
    }
    creationState.selectedTraits.forEach(id => {
        spent += TRAIT_CP_COSTS[id] || 0;
    });
    const origin = ORIGIN_BY_ID[creationState.selectedOrigin];
    if (origin) spent += origin.cpCost;
    creationState.selectedDrawbacks.forEach(id => {
        const d = DRAWBACK_BY_ID[id];
        if (d) spent -= d.cpRefund;
    });
    return spent;
}

function getCreationRemainingCP() {
    return getCreationTotalCP() - calcCreationSpend();
}

function isTalentSelectable(talentId) {
    const def = TALENT_BY_ID?.[talentId];
    if (!def) return false;
    if (talentId === 'heavenly' && typeof isHeavenlyRootLocked === 'function' && isHeavenlyRootLocked()) return false;
    return true;
}

function bindSpiritRootCreationOptions() {
    const compositionOptions = document.getElementById('spiritCompositionOptions');
    if (compositionOptions && !compositionOptions.dataset.bound) {
        compositionOptions.dataset.bound = '1';
        compositionOptions.addEventListener('click', function(e) {
            const card = e.target.closest('.popup-item[data-composition]');
            if (!card || !compositionOptions.contains(card)) return;
            compositionOptions.querySelectorAll('.popup-item').forEach(el => el.classList.remove('selected'));
            card.classList.add('selected');
            creationState.selectedComposition = card.dataset.composition;
            invalidateCreationPreviewElements();
            updateCreationUI();
        });
    }
    const gradeOptions = document.getElementById('spiritGradeOptions');
    if (gradeOptions && !gradeOptions.dataset.bound) {
        gradeOptions.dataset.bound = '1';
        gradeOptions.addEventListener('click', function(e) {
            const card = e.target.closest('.popup-item[data-grade]');
            if (!card || card.classList.contains('locked') || !gradeOptions.contains(card)) return;
            gradeOptions.querySelectorAll('.popup-item').forEach(el => el.classList.remove('selected'));
            card.classList.add('selected');
            creationState.selectedGrade = card.dataset.grade;
            updateCreationUI();
        });
    }
    const deviantOptions = document.getElementById('spiritDeviantOptions');
    if (deviantOptions && !deviantOptions.dataset.bound) {
        deviantOptions.dataset.bound = '1';
        deviantOptions.addEventListener('click', function(e) {
            const card = e.target.closest('.popup-item[data-deviant]');
            if (!card || !deviantOptions.contains(card)) return;
            deviantOptions.querySelectorAll('.popup-item').forEach(el => el.classList.remove('selected'));
            card.classList.add('selected');
            creationState.selectedDeviant = card.dataset.deviant || null;
            updateCreationUI();
        });
    }
}

function getCreationPreviewElements() {
    if (!creationState.previewElements?.length) {
        creationState.previewElements = rollSpiritRootElements(creationState.selectedComposition);
    }
    return creationState.previewElements;
}

function invalidateCreationPreviewElements() {
    creationState.previewElements = null;
}

function getCreationValidationHint() {
    if (!creationState.selectedComposition || !creationState.selectedGrade) return 'Select composition and grade.';
    if (!isSpiritRootGradeSelectable(creationState.selectedGrade)) return 'Heavenly grade is locked — earn it through reincarnation.';
    if (creationState.selectedDeviant && !isSpiritRootDeviantSelectable(creationState.selectedDeviant)) {
        return 'That deviant root is not unlocked yet.';
    }
    if (getCreationRemainingCP() < 0) return 'Not enough Creation Points.';
    return '';
}

function updateCreationUI() {
    const total = getCreationTotalCP();
    const remaining = getCreationRemainingCP();
    const totalEl = document.getElementById('cpTotalDisplay');
    const remainEl = document.getElementById('cpRemainingDisplay');
    if (totalEl) totalEl.textContent = String(total);
    if (remainEl) {
        remainEl.textContent = String(remaining);
        const bar = document.getElementById('creationCpBar');
        if (bar) bar.classList.toggle('cp-negative', remaining < 0);
    }
    const previewRemain = document.getElementById('previewRemainingCp');
    if (previewRemain) previewRemain.textContent = String(remaining);
    const preview = typeof previewSpiritRoot === 'function'
        ? previewSpiritRoot(
            creationState.selectedComposition,
            creationState.selectedGrade,
            creationState.selectedDeviant,
            creationState.selectedOrigin,
            getCreationPreviewElements()
        )
        : null;
    const previewHeight = document.getElementById('previewInnateHeight');
    if (previewHeight) previewHeight.textContent = preview?.innateHeightLabel || '—';
    const previewSpeed = document.getElementById('previewCultivateSpeed');
    if (previewSpeed && preview) previewSpeed.textContent = `${preview.speedPct}%`;
    const previewElements = document.getElementById('previewElements');
    if (previewElements) {
        const els = preview?.elements || [];
        previewElements.textContent = els.length ? formatSpiritRootElements(els) : '—';
        previewElements.title = '';
    }
    const previewOracle = document.getElementById('previewOracle');
    if (previewOracle) previewOracle.textContent = preview?.oracleLine || '—';
    const hint = document.getElementById('creationValidationHint');
    if (hint) hint.textContent = getCreationValidationHint();
    const startBtn = document.getElementById('startBtn');
    if (startBtn) startBtn.disabled = !!getCreationValidationHint();
    const slotLabel = document.getElementById('traitSlotLabel');
    if (slotLabel) slotLabel.textContent = `(optional, max ${getMaxTraitSlots()})`;
}

function renderCreationSpiritCompositions() {
    const container = document.getElementById('spiritCompositionOptions');
    if (!container || typeof SPIRIT_ROOT_COMPOSITIONS === 'undefined') return;
    container.innerHTML = SPIRIT_ROOT_COMPOSITIONS.map(c => {
        const selected = c.id === creationState.selectedComposition ? ' selected' : '';
        const costLabel = c.cpCost < 0 ? `Refunds ${Math.abs(c.cpCost)} CP` : `${c.cpCost} CP`;
        const tip = `${c.notes}\nInnate height: ${c.heightLabel}\n${costLabel}`;
        return `<button type="button" class="popup-item trait-card${selected}" data-composition="${c.id}" title="${tip.replace(/"/g, '&quot;')}">
            <div class="name">${c.name}</div>
            <div class="desc">${c.heightLabel}</div>
            <div class="cp-tag">${costLabel}</div>
        </button>`;
    }).join('');
}

function renderCreationSpiritGrades() {
    const container = document.getElementById('spiritGradeOptions');
    if (!container || typeof SPIRIT_ROOT_GRADES === 'undefined') return;
    container.innerHTML = SPIRIT_ROOT_GRADES.map(g => {
        const selected = g.id === creationState.selectedGrade ? ' selected' : '';
        const locked = !isSpiritRootGradeSelectable(g.id) ? ' locked' : '';
        const costLabel = `${g.cpCost} CP`;
        const tip = `${g.notes}\n${costLabel}`;
        return `<button type="button" class="popup-item trait-card${selected}${locked}" data-grade="${g.id}" title="${tip.replace(/"/g, '&quot;')}">
            <div class="name">${g.name}</div>
            <div class="desc">${g.notes}</div>
            <div class="cp-tag">${costLabel}</div>
        </button>`;
    }).join('');
}

function renderCreationSpiritDeviants() {
    const section = document.getElementById('spiritDeviantSection');
    const container = document.getElementById('spiritDeviantOptions');
    if (!container || typeof SPIRIT_ROOT_DEVIANTS === 'undefined') return;
    const unlocked = SPIRIT_ROOT_DEVIANTS.filter(d => isSpiritRootDeviantSelectable(d.id));
    if (section) section.style.display = unlocked.length ? '' : 'none';
    if (!unlocked.length) return;
    const noneSelected = !creationState.selectedDeviant ? ' selected' : '';
    let html = `<button type="button" class="popup-item trait-card${noneSelected}" data-deviant="">
        <div class="name">None</div>
        <div class="desc">Classical root only</div>
        <div class="cp-tag">0 CP</div>
    </button>`;
    html += unlocked.map(d => {
        const selected = d.id === creationState.selectedDeviant ? ' selected' : '';
        const tip = `${d.notes}\n${d.cpCost} CP`;
        return `<button type="button" class="popup-item trait-card${selected}" data-deviant="${d.id}" title="${tip.replace(/"/g, '&quot;')}">
            <div class="name">${d.name}</div>
            <div class="desc">${d.notes}</div>
            <div class="cp-tag">${d.cpCost} CP</div>
        </button>`;
    }).join('');
    container.innerHTML = html;
}

function renderCreationTraits() {
    const container = document.getElementById('traitOptions');
    if (!container || typeof TRAITS === 'undefined') return;
    const maxSlots = getMaxTraitSlots();
    container.innerHTML = TRAITS.map(t => {
        const selected = creationState.selectedTraits.has(t.id) ? ' selected' : '';
        const cost = TRAIT_CP_COSTS[t.id] || 0;
        const tip = `${t.flavor}\n${t.upside}\n${t.downside}`;
        return `<button type="button" class="popup-item trait-card${selected}" data-trait="${t.id}" title="${tip.replace(/"/g, '&quot;')}">
            <div class="name">${t.emoji} ${t.name}</div>
            <div class="desc trait-upside">${t.upside}</div>
            <div class="cp-tag">${cost} CP</div>
        </button>`;
    }).join('');
    container.dataset.maxSlots = String(maxSlots);
}

function renderCreationOrigins() {
    const container = document.getElementById('originOptions');
    if (!container || typeof ORIGINS === 'undefined') return;
    container.innerHTML = ORIGINS.map(o => {
        const selected = o.id === creationState.selectedOrigin ? ' selected' : '';
        const locked = !isOriginUnlocked(o.id) ? ' locked' : '';
        const costLabel = o.cpCost === 0 ? 'Free' : `${o.cpCost} CP`;
        return `<button type="button" class="popup-item trait-card${selected}${locked}" data-origin="${o.id}">
            <div class="name">${o.name}</div>
            <div class="desc">${o.desc}</div>
            <div class="cp-tag">${costLabel}</div>
        </button>`;
    }).join('');
}

function renderCreationDrawbacks() {
    const container = document.getElementById('drawbackOptions');
    if (!container || typeof CREATION_DRAWBACKS === 'undefined') return;
    container.innerHTML = CREATION_DRAWBACKS.map(d => {
        const selected = creationState.selectedDrawbacks.has(d.id) ? ' selected' : '';
        return `<button type="button" class="popup-item trait-card refund${selected}" data-drawback="${d.id}">
            <div class="name">${d.name}</div>
            <div class="desc">${d.desc}</div>
            <div class="cp-tag">+${d.cpRefund} CP</div>
        </button>`;
    }).join('');
}

function applyOriginEffects() {
    const def = ORIGIN_BY_ID[G.origin?.id || 'village_orphan'];
    if (!def?.startEffect) return;
    const fx = def.startEffect;
    if (fx.stones) G.stones = Math.max(0, (G.stones || 0) + fx.stones);
    if (fx.fame) G.fame = Math.max(0, (G.fame || 0) + fx.fame);
    if (fx.randomCommonTechnique) {
        const pool = TECHNIQUE_POOL.filter(t =>
            (t.path === G.path || t.path === 'neutral') && t.rarity === 'common' && t.category !== 'utility'
            && (typeof canRandomGrantTechnique !== 'function' || canRandomGrantTechnique(t))
        );
        if (pool.length) {
            const pick = pool[Math.floor(Math.random() * pool.length)];
            learnTechnique(pick.name);
            addLog(`📜 Origin technique: ${pick.name}.`);
        }
    }
}

function applyDrawbackStartingEffects() {
    (G.creationDrawbacks || []).forEach(id => {
        const d = DRAWBACK_BY_ID[id];
        if (d?.effect?.fame) G.fame = Math.max(0, (G.fame || 0) + d.effect.fame);
    });
}

function setupCreation(refreshOnly) {
    renderLegacyChroniclePanel(document.getElementById('legacyChroniclePanel'));
    renderCreationSpiritCompositions();
    renderCreationSpiritGrades();
    renderCreationSpiritDeviants();
    renderCreationTraits();
    renderCreationOrigins();
    renderCreationDrawbacks();
    updateCreationUI();

    if (refreshOnly) return;

    const emphasisOptions = document.getElementById('emphasisOptions');
    if (emphasisOptions && !emphasisOptions.dataset.bound) {
        emphasisOptions.dataset.bound = '1';
        emphasisOptions.addEventListener('click', function(e) {
            const card = e.target.closest('.popup-item[data-emphasis]');
            if (!card || !emphasisOptions.contains(card)) return;
            emphasisOptions.querySelectorAll('.popup-item').forEach(el => el.classList.remove('selected'));
            card.classList.add('selected');
            creationState.selectedEmphasis = card.dataset.emphasis;
            updateCreationUI();
        });
    }

    bindSpiritRootCreationOptions();

    const traitOptions = document.getElementById('traitOptions');
    if (traitOptions && !traitOptions.dataset.bound) {
        traitOptions.dataset.bound = '1';
        traitOptions.addEventListener('click', function(e) {
            const card = e.target.closest('.popup-item[data-trait]');
            if (!card || !traitOptions.contains(card)) return;
            const id = card.dataset.trait;
            const maxSlots = getMaxTraitSlots();
            if (creationState.selectedTraits.has(id)) {
                creationState.selectedTraits.delete(id);
                card.classList.remove('selected');
            } else {
                if (creationState.selectedTraits.size >= maxSlots) return;
                creationState.selectedTraits.add(id);
                card.classList.add('selected');
            }
            updateCreationUI();
        });
    }

    const originOptions = document.getElementById('originOptions');
    if (originOptions && !originOptions.dataset.bound) {
        originOptions.dataset.bound = '1';
        originOptions.addEventListener('click', function(e) {
            const card = e.target.closest('.popup-item[data-origin]');
            if (!card || card.classList.contains('locked') || !originOptions.contains(card)) return;
            originOptions.querySelectorAll('.popup-item').forEach(el => el.classList.remove('selected'));
            card.classList.add('selected');
            creationState.selectedOrigin = card.dataset.origin;
            updateCreationUI();
        });
    }

    const drawbackOptions = document.getElementById('drawbackOptions');
    if (drawbackOptions && !drawbackOptions.dataset.bound) {
        drawbackOptions.dataset.bound = '1';
        drawbackOptions.addEventListener('click', function(e) {
            const card = e.target.closest('.popup-item[data-drawback]');
            if (!card || !drawbackOptions.contains(card)) return;
            const id = card.dataset.drawback;
            const max = typeof CREATION_MAX_DRAWDACKS !== 'undefined' ? CREATION_MAX_DRAWDACKS : 2;
            if (creationState.selectedDrawbacks.has(id)) {
                creationState.selectedDrawbacks.delete(id);
                card.classList.remove('selected');
            } else {
                if (creationState.selectedDrawbacks.size >= max) return;
                creationState.selectedDrawbacks.add(id);
                card.classList.add('selected');
            }
            updateCreationUI();
        });
    }

    const startBtn = document.getElementById('startBtn');
    if (startBtn && !startBtn.dataset.bound) {
        startBtn.dataset.bound = '1';
        startBtn.addEventListener('click', function() {
            if (getCreationValidationHint()) return;
            const name = document.getElementById('nameInput').value.trim() || 'Wandering Immortal';
            G.name = name;
            if (typeof ensureCultivationTracksState === 'function') ensureCultivationTracksState();
            if (typeof setFocusTrack === 'function') setFocusTrack('dantian');
            else G.path = 'qi';
            G.talent = buildSpiritRoot({
                composition: creationState.selectedComposition,
                grade: creationState.selectedGrade,
                deviant: creationState.selectedDeviant || null
            });
            G.bareQiCirculation = true;
            if (typeof ensureCultivationMethodState === 'function') {
                G.cultivationMethod = null;
                ensureCultivationMethodState();
            }
            G.basinTierBonus = 0;
            G.talentCapBypassed = false;
            G.origin = { id: creationState.selectedOrigin, name: ORIGIN_BY_ID[creationState.selectedOrigin]?.name };
            G.creationDrawbacks = [...creationState.selectedDrawbacks];
            const traitIds = [...creationState.selectedTraits];
            G.traits = traitIds.map(id => TRAIT_BY_ID[id]).filter(Boolean);
            G.trait = G.traits[0] || null;
            G.gameOver = false;
            G.inCombat = false;
            G.combatPhase = 'player';
            G.enemy = null;
            G.inQiChamber = false;
            G.inBodyChamber = false;
            G.inSoulChamber = false;
            G.inAlchemyChamber = false;
            G.inForgeChamber = false;
            G.inCultivationHub = false;
        const base = typeof NEUTRAL_STARTING_BASE !== 'undefined'
            ? NEUTRAL_STARTING_BASE
            : PATHS.qi.base;
        G.qiDensity = 0;
        G.qiPurity = 0;
        G.maxQiBonus = Math.max(0, (base.qi || 10) - QI_BALANCE.maxQiBase);
        G.vitality = base.vitality;
        G.spirit = base.spirit;
        G.will = base.will;
        G.qi = getMaxQi();
        clampCurrentQi();
        G.maxHp = base.hp || 70;
        G.hp = G.maxHp;
        G.vitalityHpBonus = 0;
        applyVitalityToMaxHp();
        G.foundation = 0;
        G.cultivationBase = { root: 0, flow: 0, stability: 0 };
        G.cultivationMilestones = { density: {} };
        G.foundationCracks = 0;
        G._cultivationBaseMigrated = true;
        G.breakAttempts = 0;
        delete G.trackBreakAttempts;
        G.qiExhausted = false;
        G.combatResource = 0;
        G.maxCombatResource = 0;
        G.fortifyActive = false;
        G.mirrorTrial = false;
        G.crucibleTrial = false;
        G.crucibleRegenMult = 1;
        G.silenceTrial = false;
        G.silenceEchoResist = 0;
        G.mawTrial = false;
        G.mawDoubtResist = 0;
        G.forbiddenTitles = [];
        G.forbiddenLifespanMult = 1;
        G.forbidden = { grounds: createEmptyForbiddenGrounds(), activeTrial: null, trialState: null };
        G.fame = 0;
        G.disciples = [];
        G.techniques = [];
        G.sectTechs = [];
        G.sect = null;
        if (typeof ensureSectState === 'function') ensureSectState();
        G.ancients = null;
        if (typeof ensureAncientsState === 'function') ensureAncientsState();
        G.factions = null;
        if (typeof ensureFactionState === 'function') ensureFactionState();
        G.sectPassiveIncome = 0;
        G.meridians = Array(13).fill(false);
        G.meridianAttempts = Array(13).fill(0);
        G.physique = null;
        G.physiqueCultivation = null;
        if (typeof ensurePhysiqueCultivationState === 'function') ensurePhysiqueCultivationState();
        G.physiqueUnlocked = [];
        G.weaponIntent = null;
        G.weaponIntents = [];
        G.activeIntentWeapon = null;
        G.weaponIntentChoices = [];
        G.intentCombatState = null;
        G.vesselRule = null;
        G.vesselRuleCooldownUntilMonth = 0;
        G.daoFragments = [];
        G.trueDaos = [];
        G.primeDaos = [];
        G.mergedDaos = [];
        G.daoState = { comprehended: [], progress: {}, fragments: [], seerLastReadingMonth: null };
        G._daoMigrated = true;
        G.perfectCultivation = false;
        G.hasGoldenNeedle = false;
        G.hasAncientText = false;
        G.tribulationCount = 0;
        G.daoComprehensionAttempts = 0;
        G.corruptionLevel = 0;
        G.corruptionNoticed = false;
        G.heavenTheftCount = 0;
        G.heavenLedger = [];
        G.cultivationLimbo = null;
        G.pendingIntentChoice = null;
        G.qiRegenMult = 1;
        G.dmgMult = 1;
        G.evasionBonus = 0;
        G.defenseBonus = 0;
        G.lightningResist = 0;
        G.regenBonus = 0;
        G.inventory = [];
        G.legendaryMaterials = [];
        G.equipment = null;
        G.gearInventory = null;
        G.gearInstances = null;
        G.gearBag = null;
        G.materials = null;
        G.travelRingId = null;
        G.gearMigrated = false;
        G.refinedLegendary = [];
        G.encounterState = null;
        G.encounterCombat = null;
        G.tribulationState = null;
        G.tribulationCombat = null;
        G.tribulationMarks = [];
        G.lastTribulationCue = null;
        G.transcendencePerks = [];
        G.realmConsolidation = {};
        G.consolidationBonuses = { breakthrough: 0, techniqueDmgPct: 0, daoSpeedPct: 0, allStatsPct: 0, mentalResistPct: 0 };
        G._consolidationMigrated = false;
        G._qiMigrated = true;
        G.daoAlignment = 0;
        G.alignmentLog = [];
        G.alignmentActionUses = {};
        G.pendingAlignmentFriction = null;
        G.npcState = null;
        G.worldNpcs = [];
        G.passiveCultivation = null;
        G.world = {
            lesserSects: { version: 1, seed: null, generatedAtMonths: 0, sects: [] },
            geography: { version: 1, populationSeed: null, initialized: false },
            generatedLocations: { byId: {} },
            locationMeta: {}
        };
        G.nextDemonicEmergenceMonths = null;
        G.worldSchedule = [];
        G.worldEventBoundary = null;
        G.worldChronicle = [];
        G.npcQuests = [];
        G.npcKillLog = [];
        G.npcCombat = null;
        G.storyArcState = null;
        G.npcRelationships = null;
        G.npcTies = null;
        G.npcIncidents = null;
        G.npcObservations = null;
        G.npcBeliefs = null;
        G.npcDecisions = null;
        G.npcSituationThreads = null;
        G.npcSituationOutcomes = null;
        G.npcAmbitions = null;
        G.npcGoals = null;
        G.npcGoalAttempts = null;
        G.storyCombat = null;
        G.sectQuests = null;
        G.worldEventQuests = null;
        G.questJournal = null;
        G.legacyChain = null;
        G.questPerks = null;
        G.demonicRedemption = null;
        G.tutorialLog = null;
        G.milestones = null;
        G._pendingTribulation = null;
        G.affinities = null;
        G.fiveElementCycleIdx = 0;
        G.realmIdx = 0;
        G.mortalLadderVersion = typeof MORTAL_LADDER_SAVE_VERSION !== 'undefined' ? MORTAL_LADDER_SAVE_VERSION : 9;
        G._nineRealmLadderMigrated = true;
        if (typeof ensureCultivationTracksState === 'function') {
            ensureCultivationTracksState();
            CULTIVATION_TRACKS.forEach(t => { G.cultivation[t].realmIdx = 0; });
            G.cultivation.soulEmbryo = false;
            G.cultivation.soulEmbryoOrigin = null;
            G.cultivation.focusTrack = 'dantian';
            if (typeof syncLegacyPathShims === 'function') syncLegacyPathShims();
        }
        currentZone = 'dustbone';
        G.currentZone = 'dustbone';
        G.currentLocation = typeof getDefaultLocationForZone === 'function' ? getDefaultLocationForZone('dustbone') : 'redwell';
        initLifespan();
        ensureAffinities();
        if (typeof applyTalentStartingAffinity === 'function') applyTalentStartingAffinity();
        G.log = [];
        G.stones = typeof getPlaytestStartingStones === 'function' ? getPlaytestStartingStones() : 20;
        G.pills = 0;
        G.pillStock = { spirit_gathering: 3, blood_recovery: 1, meridian_soothing: 0, soul_nourishing: 0, foundation_stabilizing: 0 };
        applyOriginEffects();
        applyDrawbackStartingEffects();
        if (typeof applyPendingCarryPerk === 'function') applyPendingCarryPerk();
        if (typeof applyPlayerTraitStartingEffects === 'function') applyPlayerTraitStartingEffects();
        updateShield();
        addLog(`🌟 Welcome, ${G.name}. You begin as a wandering cultivator — all three roads lie open.`);
        const elementNote = G.talent.elements?.length
            ? ` (${formatSpiritRootElements(G.talent.elements)})`
            : (G.talent.element ? ` (${G.talent.element})` : '');
        addLog(`🧘 Three Refinements — open the Cultivation Hub when you are ready to refine dantian, vessel, or spirit. 🌱 ${G.talent.name}${elementNote} · ${G.talent.innateHeightLabel || '—'}`);
        if (G.traits.length) {
            addLog(`🎭 Traits: ${G.traits.map(t => `${t.emoji || ''} ${t.name}`).join(', ')}`);
        }
        if (G.origin?.name) addLog(`📜 Origin: ${G.origin.name}`);
        if (G.creationDrawbacks?.length) {
            addLog(`⚠️ Drawbacks: ${G.creationDrawbacks.map(id => DRAWBACK_BY_ID[id]?.name || id).join(', ')}`);
        }
        addLog(`⏳ You are ${STARTING_AGE_YEARS} years old with ${LIFESPAN_BY_REALM[0]} years ahead. Cultivation may extend your life.`);
        addLog(`🚶 You begin without a sect. Earn Fame, then found your legacy from the Sect panel.`);
        if (typeof grantStarterGear === 'function') grantStarterGear();
        if (typeof grantStarterAlchemyMaterials === 'function') grantStarterAlchemyMaterials();
        if (G.carryPerkReceipt) saveCarriedLifeAndEnter();
        else enterCreatedGame();
        });
    }
}

function grantRandomAdeptTechnique() {
    const track = typeof getFocusTrack === 'function' ? getFocusTrack() : 'dantian';
    const legacyPath = typeof getLegacyPathForTrack === 'function' ? getLegacyPathForTrack(track) : (G.path || 'qi');
    const pool = TECHNIQUE_POOL.filter(t => (t.path === legacyPath || t.path === 'neutral') && t.category !== 'utility'
        && (typeof canRandomGrantTechnique !== 'function' || canRandomGrantTechnique(t)));
    if (!pool.length) return null;
    const template = pool[Math.floor(Math.random() * pool.length)];
    if (!learnTechnique(template.name)) return null;
    const tech = G.techniques.find(t => t.name === template.name);
    if (tech) tech.uses = 5;
    addLog(`📜 Your master's legacy awakens: ${template.name} (Adept).`);
    return template.name;
}


function enterCreatedGame() {
    document.getElementById('load-error').hidden = true;
    document.getElementById('creation-screen').style.display = 'none';
    document.getElementById('game-screen').style.display = 'flex';
    if (isPhoneWorkspaceMounted()) selectPhoneWorkspace('world');
    if (typeof resetWorldClockForGameStart === 'function') resetWorldClockForGameStart();
    fullRender();
    if (typeof initActionUnlockSnapshot === 'function') initActionUnlockSnapshot();
    saveState();
    setTimeout(function() {
        if (typeof triggerTutorial === 'function') triggerTutorial('first_boot');
    }, 500);
}

function saveCarriedLifeAndEnter() {
    if (!saveState()) {
        showLoadRecovery('Your new life could not be saved. Check browser storage, then retry.', saveCarriedLifeAndEnter);
        return;
    }
    enterCreatedGame();
}

function showLoadRecovery(message, retry = () => location.reload()) {
    document.getElementById('creation-screen').style.display = 'none';
    document.getElementById('game-screen').style.display = 'none';
    const detail = document.getElementById('load-error-detail');
    if (detail) detail.textContent = message;
    document.getElementById('load-error').hidden = false;
    document.getElementById('retry-load').onclick = retry;
}

// ===== INIT =====
function initGame() {
    if (!canMutateGame()) return;
    if (typeof loadLegacy === 'function' && !loadLegacy()) {
        showLoadRecovery('Legacy progress could not be loaded. Any existing data is untouched. Check browser storage, then retry.');
        return;
    }
    const loaded = loadState();
    if (getSaveLoadDiagnostics().loadFailure) {
        showLoadRecovery('Any data in the existing save slot is untouched. Check browser storage access, then retry.');
        return;
    }
    if (loaded && G.reincarnationIntent) {
        returnToCreationAfterReincarnation();
        return;
    }
    ensureForbiddenState();
    if (typeof ensureSectState === 'function') ensureSectState();
    if (typeof ensureAncientsState === 'function') ensureAncientsState();
    if (typeof ensureFactionState === 'function') ensureFactionState();
    if (typeof ensureNpcState === 'function') ensureNpcState();
    if (typeof seedWorldNpcsIfEmpty === 'function') seedWorldNpcsIfEmpty();
    if (typeof migrateWorldPopulationForExistingSave === 'function') migrateWorldPopulationForExistingSave();
    if (typeof tickNpcWorld === 'function') tickNpcWorld(0);
    if (typeof bindTutorialEvents === 'function') bindTutorialEvents();
    if (typeof ensureChamberState === 'function') ensureChamberState();
    if (typeof ensureCultivationMethodState === 'function') ensureCultivationMethodState();
    if (typeof ensureBodyChamberState === 'function') ensureBodyChamberState();
    if (typeof ensureAlchemyState === 'function') ensureAlchemyState();
    if (loaded && G.name && (G.path || G.cultivation)) {
        document.getElementById('creation-screen').style.display = 'none';
        document.getElementById('game-screen').style.display = 'flex';
        if (typeof resetWorldClockForGameStart === 'function') resetWorldClockForGameStart();
        if (typeof sanitizeOrphanedUiLocks === 'function') {
            sanitizeOrphanedUiLocks({ log: true });
        }
        if (typeof restoreTimePlaybackOverlay === 'function') restoreTimePlaybackOverlay();
        addLog(`📜 Welcome back, ${G.name}. Your journey continues.`);
        if (G.ancients?.pendingBargain && typeof openAncientBargainPopup === 'function') {
            setTimeout(() => openAncientBargainPopup(G.ancients.pendingBargain), 600);
        }
        fullRender();
        if (G.encounterState && typeof renderEncounterOverlay === 'function') {
            renderEncounterOverlay();
            document.getElementById('encounterOverlay')?.classList.add('active');
        }
        if (G.transcendencePerkOffer?.active && typeof renderTranscendencePerkPopup === 'function') {
            renderTranscendencePerkPopup();
            document.getElementById('transcendencePerkPopup')?.classList.add('active');
        }
        if (G.tribulationState?.active && typeof renderTribulationOverlay === 'function') {
            renderTribulationOverlay();
            document.getElementById('tribulationOverlay')?.classList.add('active');
        }
        if (G.sectSuccessionActive && typeof openSectSuccessionPopup === 'function') openSectSuccessionPopup();
        if (!G.tribulationState?.active && G._pendingTribulation && typeof runPendingTribulationIfAny === 'function') {
            requestAnimationFrame(() => runPendingTribulationIfAny());
        }
    } else {
        setupCreation();
    }
}

// ===== EVENT BINDING =====
function initOwnedGameUi() {
    // Core buttons
    document.getElementById('btnCultivate').addEventListener('click', event => {
        if (typeof openCultivationHub === 'function') openCultivationHub(event.currentTarget);
        else if (typeof openQiChamber === 'function') openQiChamber(event.currentTarget);
        else actionCultivate();
    });
    document.getElementById('btnConsolidate').addEventListener('click', () => {
        const tracks = CULTIVATION_TRACKS.filter(track => canSealAtCurrentProgress(track));
        if (tracks.length === 1) actionConsolidate(tracks[0]);
        else openCultivationHub(document.getElementById('btnConsolidate'));
    });
    document.getElementById('btnExplore').addEventListener('click', actionExplore);
    document.getElementById('btnLookAround')?.addEventListener('click', () => {
        if (typeof actionLookAround === 'function') actionLookAround();
    });
    document.getElementById('btnSearch').addEventListener('click', actionSearch);
    document.getElementById('btnBreakthrough').addEventListener('click', () => openBreakthrough());
    document.getElementById('btnPill').addEventListener('click', actionPill);
    document.getElementById('btnRecuperate').addEventListener('click', actionRecuperate);
    document.getElementById('btnRecruit').addEventListener('click', actionRecruit);
    document.getElementById('btnSect').addEventListener('click', event => actionSect(event.currentTarget));
    document.getElementById('btnFactions').addEventListener('click', actionFactionsWrapper);
    document.getElementById('btnMap').addEventListener('click', event => actionMap(event.currentTarget));
    document.getElementById('btnMarket').addEventListener('click', actionMarket);
    document.getElementById('btnThresholdJobs')?.addEventListener('click', () => {
        if (typeof openThresholdJobsPopup === 'function') openThresholdJobsPopup();
    });
    document.getElementById('btnDwelling')?.addEventListener('click', () => {
        if (typeof openDwellingPopup === 'function') openDwellingPopup();
    });
    document.getElementById('btnWellRing')?.addEventListener('click', () => {
        if (typeof openWellRingPopup === 'function') openWellRingPopup();
    });
    document.getElementById('btnCityLord')?.addEventListener('click', () => {
        if (typeof openRedwellCityLordPopup === 'function') openRedwellCityLordPopup();
    });
    document.getElementById('btnCombat').addEventListener('click', actionCombat);
    document.getElementById('btnTech').addEventListener('click', event => actionTech(event.currentTarget));
    document.getElementById('btnReset').addEventListener('click', event => {
        if (!canMutateGame()) return;
        showGameConfirmation({
            opener: event.currentTarget,
            title: 'Reset your cultivation journey?',
            message: 'All progress will be lost.',
            confirmLabel: 'Reset Journey',
            onConfirm: resetGame
        });
    });
    document.getElementById('btnTrueReincarnation')?.addEventListener('click', () => {
        if (typeof openTrueReincarnationChoice === 'function') openTrueReincarnationChoice();
    });

    document.getElementById('btnMeridian').addEventListener('click', actionMeridian);
    document.getElementById('btnIntent').addEventListener('click', actionIntent);
    document.getElementById('btnDao').addEventListener('click', actionDao);
    document.getElementById('btnInventory').addEventListener('click', actionInventory);
    document.getElementById('btnAlchemy')?.addEventListener('click', () => {
        if (typeof actionAlchemy === 'function') actionAlchemy();
    });
    document.getElementById('btnForge')?.addEventListener('click', () => {
        if (typeof actionForge === 'function') actionForge();
    });
    document.getElementById('inventoryHeaderForge')?.addEventListener('click', () => {
        document.getElementById('inventoryPopup')?.classList.remove('active');
        if (typeof openForgeChamber === 'function') openForgeChamber();
    });
    document.getElementById('sidebarGearStrip')?.addEventListener('click', actionInventory);
    document.getElementById('btnForbidden').addEventListener('click', actionForbidden);

    // Map events
    bindMapEvents();
    if (typeof bindTimePlaybackEvents === 'function') bindTimePlaybackEvents();
    if (typeof bindSeclusionProjectEvents === 'function') bindSeclusionProjectEvents();
    if (typeof initChamberEvents === 'function') initChamberEvents();
    if (typeof initBodyChamberEvents === 'function') initBodyChamberEvents();
    if (typeof initSoulChamberEvents === 'function') initSoulChamberEvents();
    if (typeof initCultivationHubEvents === 'function') initCultivationHubEvents();
    if (typeof initAlchemyChamberEvents === 'function') initAlchemyChamberEvents();
    if (typeof initForgeChamberEvents === 'function') initForgeChamberEvents();
    if (typeof initPlaytestFeedback === 'function') initPlaytestFeedback();
    if (typeof initPlaytestMode === 'function') initPlaytestMode();
    if (typeof initUiSettings === 'function') initUiSettings();
    if (typeof initActionHelp === 'function') initActionHelp();
    if (typeof initMainPanelActionHelp === 'function') initMainPanelActionHelp();
    if (typeof initFactionsPopupTabs === 'function') initFactionsPopupTabs();

    // Popup close buttons
    document.getElementById('techClose').addEventListener('click', function() {
        closeOverlaySurface('techPopup');
    });
    document.getElementById('techSortBar')?.querySelectorAll('[data-tech-sort]').forEach(btn => {
        btn.addEventListener('click', function() {
            techSortMode = this.dataset.techSort;
            renderTechPopup();
        });
    });
    document.getElementById('pillClose')?.addEventListener('click', function() {
        document.getElementById('pillPopup').classList.remove('active');
    });
    document.getElementById('sectClose').addEventListener('click', function() {
        document.getElementById('sectPopup').classList.remove('active');
    });
    document.getElementById('meridianClose').addEventListener('click', function() {
        document.getElementById('meridianPopup').classList.remove('active');
    });
    document.getElementById('intentClose').addEventListener('click', function() {
        document.getElementById('intentPopup').classList.remove('active');
    });
    document.getElementById('daoClose').addEventListener('click', function() {
        document.getElementById('daoPopup').classList.remove('active');
    });
    document.getElementById('thresholdJobsClose')?.addEventListener('click', function() {
        document.getElementById('thresholdJobsPopup')?.classList.remove('active');
    });
    document.getElementById('dwellingClose')?.addEventListener('click', function() {
        document.getElementById('dwellingPopup')?.classList.remove('active');
    });
    document.getElementById('merchantClose')?.addEventListener('click', function() {
        document.getElementById('merchantPopup').classList.remove('active');
    });
    document.getElementById('npcClose')?.addEventListener('click', closeNpcPopup);

    // Combat buttons
    document.getElementById('cbAttack').addEventListener('click', combatAttack);
    document.getElementById('cbSecondary').addEventListener('click', combatSecondary);
    document.getElementById('cbSealBlood')?.addEventListener('click', () => {
        if (typeof combatSealBlood === 'function') combatSealBlood();
    });
    document.getElementById('cbSkill').addEventListener('click', event => combatSkill(event.currentTarget));
    document.getElementById('cbFlee').addEventListener('click', combatFlee);
    document.getElementById('cbVoidStep').addEventListener('click', combatVoidStep);
    document.getElementById('cbMoveN')?.addEventListener('click', () => {
        if (typeof combatSpineMovePlayer === 'function') combatSpineMovePlayer(-1, 0);
    });
    document.getElementById('cbMoveS')?.addEventListener('click', () => {
        if (typeof combatSpineMovePlayer === 'function') combatSpineMovePlayer(1, 0);
    });
    document.getElementById('cbMoveW')?.addEventListener('click', () => {
        if (typeof combatSpineMovePlayer === 'function') combatSpineMovePlayer(0, -1);
    });
    document.getElementById('cbMoveE')?.addEventListener('click', () => {
        if (typeof combatSpineMovePlayer === 'function') combatSpineMovePlayer(0, 1);
    });

    // Breakthrough buttons
    document.getElementById('btBalanced').addEventListener('click', () => executeBreakthrough('balanced'));
    document.getElementById('btPower').addEventListener('click', () => executeBreakthrough('power'));
    document.getElementById('btWisdom').addEventListener('click', () => executeBreakthrough('wisdom'));
    document.getElementById('btCancel').addEventListener('click', closeBreakthrough);

    // Event log expand/collapse
    document.getElementById('btnLogExpand').addEventListener('click', toggleLogExpand);

    // Advanced stats toggle
    document.getElementById('btnStatsToggle').addEventListener('click', toggleAdvancedStats);
    document.getElementById('btnStatGuide')?.addEventListener('click', event => {
        if (typeof actionStatGuide === 'function') actionStatGuide(event.currentTarget);
    });
    document.getElementById('statGuideClose')?.addEventListener('click', () => {
        closeOverlaySurface('statGuidePopup');
    });

    document.getElementById('forbiddenClose')?.addEventListener('click', () => {
        document.getElementById('forbiddenPopup').classList.remove('active');
    });
    document.getElementById('btnForbiddenSearch')?.addEventListener('click', actionForbiddenSearch);
    document.getElementById('gardenQuit')?.addEventListener('click', gardenQuitTrial);
    document.getElementById('silenceQuit')?.addEventListener('click', silenceQuitTrial);
    document.getElementById('mawQuit')?.addEventListener('click', mawQuitTrial);
    document.getElementById('templeQuit')?.addEventListener('click', templeQuitTrial);
    document.getElementById('observatoryQuit')?.addEventListener('click', observatoryQuitTrial);
    document.getElementById('encounterQuit')?.addEventListener('click', encounterQuit);
    document.getElementById('questPopupClose')?.addEventListener('click', () => {
        if (typeof closeQuestPopup === 'function') closeQuestPopup();
    });
    document.getElementById('combatRewardClose')?.addEventListener('click', () => {
        if (typeof closeCombatRewardPopup === 'function') closeCombatRewardPopup();
    });
    document.getElementById('btnQuestJournal')?.addEventListener('click', event => {
        if (typeof openQuestJournal === 'function') openQuestJournal(undefined, event.currentTarget);
    });
    document.getElementById('questJournalClose')?.addEventListener('click', () => {
        closeOverlaySurface('questJournalPopup');
    });
    document.querySelectorAll('#questJournalTabs .journal-tab').forEach(btn => {
        btn.addEventListener('click', function() {
            if (typeof renderQuestJournalPopup === 'function') renderQuestJournalPopup(this.dataset.journalTab);
        });
    });
    document.getElementById('ancientBargainClose')?.addEventListener('click', () => {
        if (G.ancients?.pendingBargain && typeof resolveAncientBargain === 'function') {
            resolveAncientBargain(G.ancients.pendingBargain, 'accept');
        }
        document.getElementById('ancientBargainPopup')?.classList.remove('active');
        fullRender();
    });
    document.getElementById('factionsClose')?.addEventListener('click', () => {
        document.getElementById('factionsPopup')?.classList.remove('active');
    });
    document.getElementById('btnAlignmentPanel')?.addEventListener('click', () => {
        if (typeof actionAlignment === 'function') actionAlignment();
    });
    document.getElementById('alignmentClose')?.addEventListener('click', () => {
        document.getElementById('alignmentPopup')?.classList.remove('active');
    });
    document.getElementById('inventoryClose')?.addEventListener('click', () => {
        document.getElementById('inventoryPopup').classList.remove('active');
    });
    document.getElementById('markDetailClose')?.addEventListener('click', () => {
        document.getElementById('markDetailPopup').classList.remove('active');
    });
    document.getElementById('consolidateClose')?.addEventListener('click', () => {
        document.getElementById('consolidatePopup').classList.remove('active');
    });
    document.getElementById('consolidateConfirm')?.addEventListener('click', () => {
        const tech = document.getElementById('consolidateTechSelect')?.value || null;
        executeConsolidation({ perfect: false, sacrificeTechnique: tech || null });
    });
    document.getElementById('consolidatePerfect')?.addEventListener('click', () => {
        const tech = document.getElementById('consolidateTechSelect')?.value || null;
        executeConsolidation({ perfect: true, sacrificeTechnique: tech || null });
    });
    document.getElementById('consolidatePeakGrind')?.addEventListener('click', () => {
        executePeakGrind();
    });

    initOverlayNavigation();

    // Start the game
    if (typeof initWorldClockUi === 'function') initWorldClockUi();
    initGame();
}

function showSaveOwnershipBlock(reason) {
    const messages = {
        busy: 'This save is active in another tab. Reload after closing the active tab, or return to that tab to continue.',
        stale: 'This tab no longer owns the save. Its unsaved progress cannot safely be committed. Reload to open the current save.',
        unsupported: 'This browser could not lock the save. Use a current browser on HTTPS or localhost, then reload.'
    };
    document.body.classList.remove('save-owner');
    document.getElementById('save-ownership-detail').textContent = messages[reason];
    const reload = document.getElementById('retry-save-ownership');
    reload.hidden = false;
    reload.focus();
}

function stopOwnedGame() {
    stopWorldClockLoop();
    clearTimePlaybackTimer();
    clearCombatTurnTimer();
    stopCombatSpineLoop();
}

document.addEventListener('DOMContentLoaded', () => {
    const panel = document.getElementById('save-ownership');
    document.getElementById('retry-save-ownership').onclick = () => location.reload();
    for (const type of ['click', 'keydown']) {
        window.addEventListener(type, event => {
            if (!canMutateGame() && !panel.contains(event.target)) event.stopImmediatePropagation();
        }, true);
    }

    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') checkpointCalendarOnExit();
    });
    window.addEventListener('pagehide', () => {
        const owned = saveOwnership.canWrite();
        if (owned) checkpointCalendarOnExit();
        saveOwnership.release();
        if (owned) {
            document.body.classList.remove('save-owner');
            stopOwnedGame();
        }
    });
    window.addEventListener('pageshow', event => {
        if (event.persisted) showSaveOwnershipBlock('stale');
    });

    saveOwnership.start(() => {
        document.body.classList.add('save-owner');
        initOwnedGameUi();
    }, reason => {
        if (reason === 'stale') stopOwnedGame();
        showSaveOwnershipBlock(reason);
    });
});

function toggleAdvancedStats() {
    const panel = document.getElementById('advancedStats');
    const btn = document.getElementById('btnStatsToggle');
    const open = panel.classList.toggle('open');
    btn.textContent = open ? 'Less stats ▲' : 'More stats ▼';
}

function toggleLogExpand() {
    if (isPhoneWorkspaceMounted()) {
        togglePhoneLogExpand();
        return;
    }
    const panel = document.getElementById('logPanel');
    const btn = document.getElementById('btnLogExpand');
    const expanded = panel.classList.toggle('expanded');
    btn.textContent = expanded ? '⬇ Collapse' : '⬆ Expand';
    btn.title = expanded ? 'Collapse log' : 'Expand log';
    btn.setAttribute('aria-expanded', String(expanded));
    if (!expanded) {
        const log = document.getElementById('log');
        log.scrollTop = 0;
    }
}
