# Nine-realm mortal ladder

| Field | Value |
|-------|-------|
| **Status** | `designed` — **north-star ready** for sketching future work (owner 2026-10-14); code migration still separate |
| **Blocked on** | **Code ship:** `PATHS.*` 9 names, save shift, audit `reqRealm`. **Not blocking design:** spirit idx 5+ polish, Half-Step ability kit, body idx 0–2 name swaps |
| **Issue** | none yet |
| **Chat / PR** | Owner 2026-09-28 — Celestial Avatar; Soul Root [PR #149](https://github.com/WanderingImmortal/tales-immortal-path/pull/149); body upper ladder [PR #148](https://github.com/WanderingImmortal/tales-immortal-path/pull/148) |
| **Updated** | 2026-10-14 |

## Author direction — 2026-12-05: Nascent Soul

Source: author playtest/design conversation, 2026-12-05. Accepted direction, not implemented.

The Golden Core transforms into a Nascent Soul: a Qi-born spiritual avatar, not an actual second soul or independently conscious person. It resides in the dantian and is fundamentally tied to the physical body. Limited externalisation is possible. If the body is destroyed, the avatar can temporarily sustain the cultivator's existence, but cannot sustain itself for long without a host. Possession of another body is possible as a desperate survival measure, not routine travel or a consequence-free second life.

This clarifies the earlier Qi-born avatar distinction and preserves Soul cultivation as development of the actual soul. Exact survival duration, possession mechanics, compatibility, lifespan, injury and cultivation consequences, and Nascent Soul realm progression remain unresolved. The existing [Celestial Avatar design](celestial-avatar.md) already describes maturation, merging back into the cultivator and outward projection; retain it rather than treating today's discussion as a replacement. Reconcile its inheritance and progression details with the revised core design later. No changes to the ladder, names or lifespan bands are authorised by this entry.

---

## Design ship readiness (owner 2026-10-14)

**Question:** Can we treat nine realms as the scaffold everything else sketches against?

**Yes — for design.** Use **spirit track / qi `realmIdx` 0–8** in new docs, tribulation plans, NPC tiers, and chronicle. **No — for one code PR** until migration runs (today: **7** qi names in [`data.js`](../../data.js); missing **Celestial Avatar** @4 and **Dao Manifestation** @7).

| Layer | Verdict | Notes |
|-------|---------|--------|
| **Qi ladder 0–8** | **Ship (lock)** | Names, order, dao sequence, [`realm-claims.md`](realm-claims.md), idx 4 [`celestial-avatar.md`](celestial-avatar.md) |
| **Lifespan table** | **Ship (lean)** | Manifestation / Seeking law bumps **playtest** — fine to tune in code |
| **Half-Step / Pseudo God** | **Ship (names)** | Ability kits **open** — does not block idx sketch |
| **Body 9 names** | **Ship (lock)** | idx **4–8 locked** 2026-10-12; idx **0–3 lean** — § Body path names + owner locks |
| **Spirit 9 names** | **Sketch** | idx **1, 3 locked**; idx **5+ lean** — safe to cite **idx** |
| **Soul Root five branches** | **Designed, phased** | **Illusion + Memory** first when spirit ships; **Karma + Fate** after living world ([`soul-root-dao.md`](soul-root-dao.md)) |
| **Spiritual roots v2 height** | **Later** | Ladder change = **index bump** only first ([`spiritual-roots-taxonomy-v2.md`](spiritual-roots-taxonomy-v2.md)) |

**Do not block on:** Fate/Karma implement, True Self apex pick, body idx 0–2 rename swaps (Marrow Pearl / Inner Seed), upper celestial nine.

**Do before code land:** save migration rule (+2 shift for idx≥4), one pass on `reqRealm` / market / tribulation tiers, update [`watershed-realms-lifespan-pacing.md`](watershed-realms-lifespan-pacing.md) for nine entries.

**Hub rule for new features:** tag content with **`realmIdx`** (and path if not qi), not legacy “realm 4 = Void” muscle memory.

---

## Intent

Expand the mortal qi ladder from **7 → 9 realms** (indices `0–8`). Early block **unchanged** (QC → FE → Golden Core). New realms slot **after Nascent Soul** because that band is the most flexible — not because NS is special for pacing.

**Upper celestial nine** is a separate ladder later (mirror structure, different plane).

**Half-Step Immortal** is a **peak / consolidation state** before true Immortal Ascension — not necessarily its own realm index (stub below).

## Owner locks (2026-10-12) — body path + implementation scope

- **Phase 1 implementation scope (owner):** **Fat slice** — nine-realm index migration **plus** upper-realm gameplay (not ladder-only renames). Body fat includes PT → runes → Source Furnace → Inner Source loops when built.
- **Three-path policy:** All **nine** names on qi, body, and soul ship together in `PATHS` when the ladder lands in code.
- **Body idx 0–8 names (owner lock 2026-10-12):** see § Body path names below. **Retired on body:** Hollow Refinement, Origin Seeking, Origin Manifestation (void/dao parallels — wrong lane vocabulary).
- **Soul embryo (owner lean 2026-10-12):** shared auto-awaken from dantian/vessel at idx 3 is **deprecated** — remove or restrict to **spirit track only** when spirit/combat pass ships. Body ladder does **not** depend on embryo. See [`spirit-path-full-design.md`](spirit-path-full-design.md) § Soul embryo policy.
- **Body vs soul combat (owner lean 2026-10-12):** minimal **realm / dense lifeforce** soul resist; **treasures** (wards, dharma-style gear) as primary counter to soul arts; **Martial Intent** = tempo / stagger / press — **not** soul HP damage (qi Weapon Intent keeps soul-cut at high investment). [`body-martial-intent.md`](body-martial-intent.md).

## Independent player progression (author direction, 2026-12-05)

Qi, Body and Soul each own their realm, progress and breakthrough. The player can practise and advance any of them without choosing a primary path. The ordered indices identify stages within each ladder. Access to a shared system still follows that system’s own design.

### Current implementation and verification

- The character summary and Three Refinements report each path. A chamber works on its own track. Break shows all ready paths when more than one can advance. Existing saves keep their track records and legacy focus, which still supplies compatibility fields for systems such as combat.
- Qi Condensation uses the stored band and the same overall fill for its label and bar. Late and Peak allow a breakthrough. Later Qi realms use their own seals. Qi’s Foundation Establishment nature stamp belongs to the Qi seal. See [Qi Condensation](qi-condensation-depth.md) and [the Qi method lock](technique-driven-cultivation.md#stamp--lock-q4-q7).
- External Tempering’s Shell Tempered is a title. Exterior Progress is the Skin and Flesh average. Each layer must meet the Settled floor and the shell must be sealed before bracing. Body’s Nerve Sea follows Body layers. Upper Body realms use the existing placeholder seal flow, and the interface identifies their training as pending. See [External Tempering’s breakthrough axes](body-external-tempering-baseline.md#breakthrough-vs-training-axes-owner-2026-10-16) and [the meridian design lock](body-path-no-meridians.md).
- Soul readiness uses the Spirit Foundation threshold, the Soul track’s own seal and its existing Soul Mass alternatives. Soul birth from another track still opens the palace depths in the current implementation. See [the Spirit path](spirit-path-full-design.md).
- Browser regressions cover the individual paths, simultaneous readiness, a successful independent advance, a Body seal after reload, legacy focus and failed-attempt state, and desktop and touch navigation. See [the production browser tests](../../tests/browser/independent-cultivation.spec.js).

### World access

- **Documented Qi-specific requirements.** Weapon Intent follows the Dantian’s realm and can sleep off the Qi focus under its existing rules. Meridians belong to Qi. Redwell’s courtyard is documented as requiring Foundation Establishment, although the purchase and listings compare the saved focus realm. That implementation can admit another path or hide eligibility from a qualified Qi cultivator. The earlier note describes the required realm by name without resolving eligibility by another route. See [Weapon Intent](weapon-intent-cultivation.md), [meridians](body-path-no-meridians.md) and [Redwell](redwell-starter-city.md).
- **Existing shared gates.** Sect founding and forbidden grounds already use an any-refinement major-realm check. The old Qi Condensation UI could hide Forbidden Grounds even for a qualified Body or Soul cultivator. The shared action display now follows its action gate. See [action gates](../../action-gates.js).
- **Focus-dependent world code awaiting review.** Regional and location access, danger warnings, and some Dao fragment checks still read the saved focus realm. The Dao action and its fragment checks use different tier sources. Resolve each gate’s ownership before changing who can travel, qualify or buy. See [locations](../../locations.js), [geography](../../world-geography.js), [Redwell and travel](../../qc-depth.js) and [Dao fragment actions](../../main.js).

### Inherited dependencies for the calendar and cultivation audits

- **Calendar.** Seals and peak practice bill time through the shared calendar and still settle weekly circulation. During those rites, the acting track supplies the existing circulation path and Qi band check. Outside the rites, passive circulation still uses the saved focus. Breakthrough seclusion suppresses passive ticks, and active tribulation already holds passive circulation. Audit passive gains, interruptions and the settlement order before revisiting them. [Consolidation](../../consolidation.js) · [Calendar billing](../../advance-time-rules.js) · [Passive circulation](../../passive-cultivation.js)
- **Shared cultivation economy.** Seals on any track use the shared cost table and can grant Stability, Max Qi and density. Perfect seals can require meridians and grant bonuses used elsewhere. Breakthrough odds still use shared Qi power, Foundation, meridians, traits and other permanent bonuses. The relevant realm term comes from the advancing track. The common Qi pool and vitality-to-HP conversion still read legacy focus in general play. Lifespan keeps its existing highest-track rule. [Consolidation](../../consolidation.js) · [Player stats](../../core.js)
- **Tribulation and legacy.** Body and Qi reuse the transition scripts and reward tables. The stored Peak Qi band still affects tribulation severity, and the shared first-crossing rite grants its inherited resistance bonus. Body’s use of that rite has no live Qi band contribution. Peak eligibility for True Reincarnation uses the existing highest-track rule, while the legacy chronicle still names the saved focus realm. [Tribulation](../../tribulation.js) · [Legacy chronicle](../../legacy.js)
- **Qi entry footing.** The live breakthrough historically computes Foundation Establishment’s pillar grant after leaving Qi Condensation, so the band itself is unavailable at that point. The progression audit’s pre-crossing formula can score Late and Peak differently. The regression review preserved the live payout and recorded the timing mismatch for the cultivation audit. [Breakthrough execution](../../cultivation.js) · [Qi footing calculation](../../qc-fe-foundation.js)

### Open design questions

- Which rites and scars should Body use at the transitions that currently reuse Qi tribulation scripts?
- Should Soul continue inheriting a seal on entering a new realm, and when should the deferred soul-embryo policy replace the current cross-path awakening?
- What world privileges should each Body or Soul realm confer in places currently described by Qi names? Which gates are institutional recognition, and which require a particular technique or capacity?

## Mortal ladder (draft)

| Idx | Realm | Notes |
|-----|-------|-------|
| 0 | Qi Condensation | Unchanged |
| 1 | Foundation Establishment | Unchanged |
| 2 | Core Formation (Golden Core) | Unchanged — “major realm” watershed |
| 3 | Nascent Soul | Unchanged — qi-path soul externalized; distinct from **soul refinement track** |
| 4 | **Celestial Avatar** (owner lock 2026-09-28) | 法相 — the matured nascent soul stands up as a visible image over a region. Renamed off the 神 lane. System: [`celestial-avatar.md`](celestial-avatar.md) |
| 5 | Void Refinement | Existing — shift index from `4` → `5` |
| 6 | Dao Seeking | Existing — comprehend / pursue dao **before** manifestation |
| 7 | Dao Manifestation | **New** — dao is worn / embodied, not merely studied |
| 8 | Immortal Ascension | Mortal capstone; heavenly ceiling / chaos revelation |

### Lane words (owner rule, 2026-09-25)

Each path has one apex word; its vocabulary is **reserved** for that lane in realm names and titles.

| Lane | Hanzi | Apex | Reserved words |
|------|-------|------|----------------|
| Qi | 仙 | Immortal Ascension | immortal, celestial, transcendent |
| Body | 圣 | Saintly Flesh | saint, holy, sage |
| Spirit | 神 | God | divine, deity, god, godhood |

The spirit apex is **God**, in three kinds (Worshipped, Devouring, Personal). See [`heaven-cycle-and-apexes.md`](heaven-cycle-and-apexes.md). That is not one realm name called Soul Deification.

**Deity Transformation** (化神) was on the wrong lane and is retired. Qi idx 4 is **Celestial Avatar**. Live titles that still leak lanes: qi idx 3 *Soul Sovereign*, body *War God Incarnate*, *Vajra Immortal* (body titles go with the body rename anyway). **Nascent Soul stays** — 元婴 is literally “origin infant”; the English “soul” is a translation habit, it is the qi-born avatar, not the spirit lane.

### Idx 4 — Celestial Avatar (owner lock 2026-09-28)

Soul path is its own refinement (`PATHS.soul`). Qi-path idx 4 is the **dantian / nascent** line given a form the world can see — a claim over a region — not “Soul Transformation” (that name stays available for spirit idx 4).

**Name:** **Celestial Avatar**. Hanzi open (法相境?). *Celestial Transformation* can stay as breakthrough event text. *Mortal Shedding* can stay as an oracle line. The system is [`celestial-avatar.md`](celestial-avatar.md).

| Use | Label |
|-----|-------|
| Formal realm name | Celestial Avatar |
| Short / sidebar | Avatar |
| Retired | Deity Transformation · Deity Form · Spirit Form · 化神 |

#### Why this beat (2026-09-26 survey, kept)

What usually follows Nascent Soul in the genre is 化神, and authors show some mix of: the infant maturing and merging back, sense exploding to region scale, the soul leaving the body, a first touch of laws, and a **法相** — power standing up as a visible form.

Against this ladder: out-of-body belongs to the spirit path. Domain is the Golden Core claim. Laws are Dao Seeking. Void is idx 5. What is left for qi idx 4 is the merge and the image, which are the same event. The matured nascent soul is turned outward. An idx 4 cultivator can stand as a figure over a town. That figure is the realm claim, not a second creature.

### Dao order (owner confirmed)

```text
… → Void → Dao Seeking → Dao Manifestation → Immortal
```

- **Seeking** = comprehend laws, witness signs, open pursuit threads  
- **Manifestation** = embody a law; local imposition; bridge to immortal politics  

**Deep doc:** [`dao-seeking-and-manifestation.md`](dao-seeking-and-manifestation.md) — Lesser vs Greater, library/merge/wear, Manifestation depth, sword example.

## Half-Step Immortal (pseudo-state — not a realm)

**Owner lean (2026-09-25, refined 2026-09-28):** Half-Step is a step above ordinary peak. It is not its own realm. Do not add a tenth index. What it grants is a limited claim on the next realm, not a new spell rank.

It sits on **Dao Manifestation** (the last realm before ascension): past that realm’s normal peak, short of the Immortal Ascension breakthrough. Same family as Peak Golden Core — a condition on the character, not a new row on the ladder. While you are Half-Step, you are still a Manifestation cultivator. Immortal Ascension is the breakthrough that comes after.

**Owner definition (2026-09-28):** a **threshold state** is a **second peak** above the realm's normal peak. Standing there, you hold a **limited claim** on the next realm's abilities. Heaven **permits** that claim because the life still ends — the clock is what makes it allowed. The specific abilities are not designed yet. Each lane has its own name:

| Lane | Threshold state | Sits on | Leads to |
|------|-----------------|---------|----------|
| Qi | **Half-Step Immortal** | Peak Dao Manifestation | Immortal (仙) |
| Body | **Demi-Saint** | Body-path peak before sanctification | Saint (圣) |
| Soul | **Pseudo God** | Soul-path peak before godhood | God (神) |

Use these three names in chronicles and NPC text. Do not write "half-step toward X" for lower realms. That phrasing belongs only to these threshold states.

**Rejected:** a separate realm index. That would be ten mortal realms.

**Can hang here later, without deciding them now:** the final tribulation, the court, the chaos revelation ([`chaos-cultivation-path.md`](chaos-cultivation-path.md)). Upper celestial nine still starts after mortal Immortal, not at Half-Step.

**Open:**

- [x] What a threshold state does → a **limited claim** on the next realm's abilities, permitted because the life still ends (owner 2026-09-28). Which abilities, still open. It is not the immortal kit — [`immortal-powers-adaptation.md`](immortal-powers-adaptation.md).
- [ ] Can you fail and drop back to ordinary peak?
- [x] What chronicles and NPCs call someone standing there → Half-Step Immortal / Demi-Saint / Pseudo God (owner 2026-09-26)

## Lifespan pacing philosophy (owner direction)

**Goal (2026-08-02):** **Xianxia time-scale** — each watershed grants enough years that high-realm figures are **fixtures on the world map**, not one-generation cameos. A 3rd-tier GC lord can still be ruling when you return centuries later; imperial ancients and sect patriarchs are names you hear across eras without needing bespoke story arcs.

**Basin rule unchanged:** lifespan extension buys calendar for the *next* climb; most cultivators peak late and die in-basin. Long caps at the top reward those who cross — they become the jianghu's long memory.

**QC / FE anchors stay:** inferior peak FE @ **80–90** with **120y** cap ([`watershed-realms-lifespan-pacing.md`](watershed-realms-lifespan-pacing.md)). Everything above FE scales up sharply.

### Acquisition realms (owner lock 2026-08-02)

**VR only:** breakthrough opens the void basin; power acquired inside (early VR ≈ DT Peak).

**Seeking:** breakthrough is **Glimpse + Rulebook Retaliation survived** — moderate power and board weight immediately. Lifespan rises **to 10,000** if you were below that, and does not go past a perfected Void cultivator until laws extend it. See [`void-cosmology-and-refinement.md`](void-cosmology-and-refinement.md).

**Manifestation:** first wield opens embodiment grind.

### Grade vs tier (basin cap)

| Axis | What it does | Pacing impact |
|------|----------------|---------------|
| **Tier / basin cap** (spirit root composition + ceiling) | Highest **realm index** you can ever reach without aid | Tragedy ending: stuck at peak FE, etc. |
| **Grade** (inferior → heavenly) | **Speed** within each basin; breakthrough odds | Same basins, faster or slower climb — not shorter basins |

Grade changes **how fast** you move, not the **ceiling years** at a given peak quality.

### Lifespan caps — nine realms (owner lean 2026-08-02)

**Breakthrough** = cap on entering the realm. **GC+** also use **in-basin milestones** (consolidate / competent peak / perfected peak) to extend within the band — matches substage grind ([`golden-core-cultivation-journey.md`](golden-core-cultivation-journey.md)).

| Idx | Realm | On breakthrough | Competent peak | Perfected peak | Δ (breakthrough) |
|-----|-------|-----------------|----------------|----------------|------------------|
| 0 | Qi Condensation | **80** | 80 | 80 | — |
| 1 | Foundation Establishment | **120** | 120 | 120 | +40 |
| 2 | Core Formation | **300** | **400** | **500** | +180 |
| 3 | Nascent Soul | **1,000** | **1,250** | **1,500** | +700 |
| 4 | Celestial Avatar | **2,000** | **2,500** | **3,000** | +1,000 |
| 5 | Void Refinement | **5,000** | **7,500** | **10,000** | +3,000 |
| 6 | Dao Seeking | **10,000** | via laws (playtest) | via laws (playtest) | +0 if Void is already perfected |
| 7 | Dao Manifestation | **~45,000** | **50,000** | **50,000** | TBD |
| 8 | Immortal Ascension | **unbound** (99999) | unbound | unbound | — |

**Refinements from brainstorm:**

- **GC 300–500**, **NS 1k–1.5k**, **DT 2k–3k** — in-basin bands; **exact milestone bumps TBD** when consolidate/substage milestones are designed ([`golden-core-cultivation-journey.md`](golden-core-cultivation-journey.md)).
- **VR 5k–10k** — owner lock: **5,000** on breakthrough (clean half of 10k), **7,500** competent, **10,000** perfected.
- **Dao Seeking** — entry **10,000** (owner 2026-09-25). Years above that come from laws; the amounts are playtest. See [Dao Seeking lifespan](#dao-seeking-lifespan-owner-lean-2026-09-25).
- **Dao Manifestation** — first wield still the big jump (**~45,000–50,000**). Unchanged.
- **Immortal** — mortal-map lifespan display ends; Court / immortal layer owns time.

### Dao Seeking lifespan (owner lean 2026-09-25)

**Entry cap: 10,000 years.** Same clock as a perfected Void cultivator.

A fresh Seeker does not outlive a Void peak expert. That was the worry behind the old 12,000–15,000 lean: even a “modest” bump still let a brand-new Seeker bury someone who had finished Void. At 10,000 they tie.

If you already perfected Void, the breakthrough does not add years. The reward is the mandate: moderate power, board weight, and permission to earn more years from laws. If you cross earlier, you are raised **to** 10,000, not past it (Void’s 5,000 or 7,500 both become 10,000).

**Above 10,000 is playtest.** How much each law adds, and whether going deeper on a law adds more than picking up another one, needs testing. Do not lock that math in the first ladder change.

**Guardrail while testing:** a Seeker who never wields a law should stay under the Manifestation jump (~45,000–50,000 on first wield). The old ~30,000 “deep Seek” figure is a test target for that band, not a number to ship. If a library of laws can outlive a law-wearer, the 50,000-year legends stop meaning anything.

**Test depth before count.** A pile of shallow laws should not equal one law you have actually gone deep on. Seeking is a comprehension realm. Add a second dial only after the first one is readable in play.

| Beat | Lifespan | Why |
|------|----------|-----|
| Enter Dao Seeking | **10,000** | Ties perfected Void. Earlier Void is raised to this floor. |
| Laws / depth | **Playtest**, staying under the Manifestation jump | Years earned by what you understand |
| First **wield** → Manifestation | **~45,000–50,000** | Embodiment is a different contract from study |

**NPC implication:** a Seeker with no laws yet shares a clock with a hidden Void elder (10,000). Seekers who never wield live somewhere above that and below the law-wearers. True **~50,000** figures are still the ones who wear a law.

**Open:**

- [ ] Which beats grant years — depth of one law, number of laws, or both? (playtest; try depth first)
- [ ] Where the no-wield plateau sits inside the under-Manifestation band
- [ ] Manifestation perfected — stay 50,000 or allow 55,000 before Immortal?

**For implementers later:** one “years you can live” number per character. Breakthrough sets it to 10,000 if it was lower. Law milestones add on top later. No need to decide file names now.

### World-map presence (why the numbers matter)

Tie to [`city-tiers.md`](city-tiers.md) civic apex. Lifespan is how long **ambient power** can hold a seat without chronicle hand-waving.

| Figure | Typical realm / peak | Lifespan band | Player experience |
|--------|----------------------|---------------|-------------------|
| 4th-tier town lord (Redwell) | FE / strong QC | ~120y | May outlive a reckless QC run; generational turnover |
| 3rd-tier capital lord | GC competent–peak | **400–500y** | **Same name when you return** after decades of cultivation |
| 2nd-tier regional lord | NS | **1,000–1,500y** | Dynasty-scale; rumors and grudges span your whole GC climb |
| Great sect elder (retired peak) | GC perfected | ~500y | Roster fixture; not a quest NPC — still there |
| Sect patriarch / imperial minister | NS–Avatar | 1k–3k | Background power; chronicle entries, not mandatory scenes |
| 1st-tier vault elder | VR (hidden) | **7.5k–10k** | Mythic; name on laws and ruins |
| Fresh Seeker (no laws yet) | Seek | **10,000** | Same clock as a perfected Void elder |
| Deep Seeker (laws, no wield) | Seek | **above 10k, under ~45k** (playtest) | Ancient scholar; not yet law-on-skin |
| Dao-wearer legend | Manifest | **~50k** | Era-defining; mortal map treats them like weather |

**Design intent:** not every elder is a story character — **persistence** sells scale. Chronicle + living clock can reference “still Lord Chen” without bespoke scripting if lifespan and role data agree.

**Supersedes:** earlier draft +40y gentle steps (2026-07) — kept for history in git only.

## Realm claims (draft — 9 tiers)

| Idx | Claim | Travel / world hook |
|-----|-------|---------------------|
| 0 | Perception | Sense qi |
| 1 | Anchor | Intent, probe sealed sites |
| 2 | Domain | Light body (local), sect / forbidden |
| 3 | Sovereignty | Sky travel (zones), soul sense |
| 4 | Avatar | Celestial Avatar — regional presence made visible (法相) — [`celestial-avatar.md`](celestial-avatar.md) |
| 5 | Passage | Blink / void skip |
| 6 | Law (seek) | Dao panel, insight pursuit |
| 7 | Law (wear) | Embody law; local imposition |
| 8 | Transcendence | Above mortal map; immortal fork |

## Body path names (owner lock 2026-10-12 — idx 0–3 lean, idx 4–8 locked)

**Refinement philosophy & ceilings (owner-approved direction 2026-11-09):** [`body-refinement-philosophy-and-ceilings.md`](body-refinement-philosophy-and-ceilings.md) — how realms change **refinement potential** (not RPG stat caps); potency vs properties; Essence Pearl → Inner Source continuity **unchanged** here.

**Realm journey 0–5, Vital Essence & Runeforging (2026-11-09):** [`body-realm-journey-and-vital-essence.md`](body-realm-journey-and-vital-essence.md) — continuous idx 0–5 identities, physical Pearl nexus, foundational runes, combat parity; **extends** ceiling doc, does not rename realms.

The live list (Bronze Skin through Indestructible Vajra) ranks materials. Replace with nine names when the ladder ships. **Saintly Flesh** stays the apex (Saint / 圣, parallel to Immortal / God).

**Through-line:** **external shell** → **inner soak** → **Essence Pearl** seed → **Nascent Physique** born → **Physique Transformation** → **Runeforging** → **Source Furnace** → craft **Inner Source** → **Saintly Flesh**. Power is **made and installed**, not dao-comprehended. **Body lane does not use void/hollow vocabulary** at idx 5 — same **index** as qi Void Refinement, different fantasy.

| Idx | Qi neighbor | Body realm | What the step is |
|-----|-------------|------------|------------------|
| 0 | Qi Condensation | **External Tempering** | **Skin + flesh** — external refine (salve, grind, drills). Not interior soak. See [`body-external-tempering-baseline.md`](body-external-tempering-baseline.md). |
| 1 | Foundation Establishment | **Inner Tempering** | **Bones + organs** — interior **soak / steep** under a braced shell. Break **into** this step = **brace** act (Stillness v1); **Vessel Establishment** retires as a realm **name**. |
| 2 | Core Formation | **Essence Pearl** | **Blood + nerves** (nerve capstone required; extra nerve polish optional) → **condense** one kernel — **future Inner Source engine (X)** seed (“recipe memory”). |
| 3 | Nascent Soul | **Nascent Physique** | Pearl **hatches** into named **vessel physique**; integrate / lock recipe. Chamber dig **ends**. **No meridians** (qi-only — [`body-path-no-meridians.md`](body-path-no-meridians.md)). Not soul. |
| 4 | Celestial Avatar | **Physique Transformation** | **Metamorphosis** — new **kind** of flesh (forge-grade stock). Sets **body line** (ice/poison/steel…), **forge budget**, rune affinities (**Y** prep). **Feel** = Avatar-tier jump in scope, not a longer chamber bar. |
| 5 | Void Refinement | **Runeforging** | **Forge runes** on the transformed body — materials + **body-art recipes** (majors) + material filings (minors). Permanent **physical capability**, not batteries. Cap by **forge load / PT budget**, not head/chest slots. |
| 6 | Dao Seeking | **Source Furnace** *(working name)* | **Preamble** to Inner Source: open/prepare **one inner hearth** (smith’s cavity — **not** qi void). Qualify for installation. |
| 7 | Dao Manifestation | **Inner Source** | **Craft/install** the generative core; refine in-basin. See § Inner Source composition (X/Y/Z). |
| 8 | Immortal Ascension | **Saintly Flesh** | **Sanctify** the installed source. |

### Nascent Physique vs Physique Transformation

| | **Nascent Physique (3)** | **Physique Transformation (4)** |
|--|--------------------------|----------------------------------|
| Job | **Birth** of the vessel physique the soaks **made** | **Category change** — war-elder / non-human-scale **medium** for runes |
| Chamber | Finishes here | Work leaves layer screen |
| Locks | **Recipe** of the built body | **Line**, budget, rune families |

### Runeforging (idx 5)

**Body Rune & foundational principles (owner lock 2026-11-09):** [`body-runeforging-and-vessel-rules.md`](body-runeforging-and-vessel-rules.md) — Runeforging breakthrough = **Body Rune** (connection capacity); then Strength / Endurance / Regeneration / Movement principle runes; Vessel Rule unique inscriptions; Da Chi / Unnamed.

- Runes are **made**, not comprehended. **Major** keystones: recipes from **body arts** cultivated (soft linearity — pick order among unlocked arts). **Minor** filings: material tables within PT line.
- **No dead runes** — failed forge must not waste a seat (scar / weaker variant / time — tune at implement).
- **Physique Transformation** determines **what** runes you can forge (element/line), not meridian graphs.
- **Martial Intent** feeds forge options / late expression; see [`body-martial-intent.md`](body-martial-intent.md).
- **Vessel Rules (owner lean 2026-10-12):** move swear gate to **upper path (idx 5–6 band)** — late power / interior peak, **not** required to reach Inner Source. Oath **modifies** payoff; does not define source **type**. Code today swears at idx 2 — migration when body fat ships.

### Inner Source composition (X / Y / Z) — owner lock 2026-10-12

**Inner Source** = **Essence Pearl in engine phase** — same object as idx 2, new job. Runes **stay on the body**; they do not merge into the source.

| Layer | From journey | Controls |
|-------|--------------|----------|
| **X — Engine** | Essence Pearl (recipe, consolidation) | Output rhythm, depth curve, recovery under load |
| **Y — Expression** | Physique Transformation line | Element / presence / how power **shows** |
| **Z — Affordances** | **Major** runes (modules); minors **tune** | Source-backed **verbs** — not a dao library |

**Install recipe (idx 7 breakthrough):** pearl **kernel** + **Source Furnace** seat + **sovereign quench** (material act) + **template** from PT line + major keystones. UI/copy: three headers (Engine / Expression / Modules) — avoid one blended stat blob.

### Naming rule (unchanged)

A body realm name is either the **work** or the **change**. **Indestructible Vajra** leaves the generic ladder. **Golden Body Arhat** = Vajra Ridge nickname at Saintly Flesh, not a realm.

**Swaps still on table (idx 0–2 only):** Essence Pearl → Marrow Pearl / Inner Seed.

**Chamber:** mortal dig **0–3** only — [`body-path-refining-rewrite.md`](body-path-refining-rewrite.md).

## Spirit path names (proposal — not locked, 2026-09-25)

Same naming rule as body: each realm is **the work** (what you’re doing) or **the change** (what you’re becoming). The ladder follows the spirit-sea idiom through soul birth. The ending is **God**, parallel to Immortal and Saint, in the three kinds from [`heaven-cycle-and-apexes.md`](heaven-cycle-and-apexes.md). Full path design: [`spirit-path-full-design.md`](spirit-path-full-design.md).

| Idx | Qi neighbor | Proposed spirit name | What the step is |
|-----|-------------|----------------------|------------------|
| 0 | Qi Condensation | **Sea Opening** | What you’re doing. Open the spirit sea (识海). |
| 1 | Foundation Establishment | **Sea Stilling** *(owner lock 2026-09-26)* | What you’re doing. An opened sea churns with every thought; still it so it can hold anything. Sea **size** is the meter, not a realm. |
| 2 | Core Formation | **Soul Seed** | What you’ve become. The still sea condenses one bright thing. The watershed. |
| 3 | Nascent Soul | **Soul Birth** *(owner lock 2026-09-26)* | What you’re becoming. The seed hatches; the soul exists. **Target:** spirit-track **Soul Birth** at idx 3 — **not** auto-embryo from dantian/vessel (see owner locks 2026-10-12). |
| 4 | Celestial Avatar | **Soul Transformation** | What you’re becoming. The soul is no longer bound to the shell — it can leave and act (出窍 / 阳神 flavour). Vocabulary deliberately kept off the qi ladder for this use. |
| 5 | Void Refinement | **Ego Refinement** *(lean 2026-10-13)* | Strip false attachment before godhood. Owner 2026-09-28: dissolve rung before the three god kinds. Swap still open: *Selfless Refinement*. |
| 6 | Dao Seeking | **Divinity Seeking** *(owner lean)* | What you’re doing. Seek what makes a soul a god. |
| 7 | Dao Manifestation | **Divine Soul** *(owner lean)* | What you’re becoming. The soul is divine in nature; not yet seated as a god. |
| 8 | Immortal Ascension | **Soul Deification** *(working)* | What you’ve become. God. The three kinds (Worshipped, Devouring, Personal) are the real ending, not this label by itself. |

**Owner 2026-09-26:** idx 1 *Sea Stilling* and idx 3 *Soul Birth* are picked. **Owner 2026-09-28:** the path runs **parallel** to Immortal and Saint, and ends in the three god kinds. Idx 5 and the names above it stay a working set.

**Avoided on purpose:** *Manifestation* as a spirit realm (collides with Dao Manifestation 显法); *Nascent Soul* (qi idx 3); *True Soul* (Paragon of Sin); *Void Soul* (owner: tacky).

**Collision resolved the other way:** divinity stays on the spirit lane. Qi idx 4 is Celestial Avatar. **Enthroned Soul** (神位) is not a realm. It is the Worshipped God flavour in [`heaven-cycle-and-apexes.md`](heaven-cycle-and-apexes.md), not a second system.

**Swaps still on the table:** Soul Seed → Spirit Seed · Sea Stilling → Sea Settling · Selfless Refinement → Ego Refinement · Soul Transformation → Unbound Soul.

**Maturity labels** in `SOUL_MATURITY_LABELS` (Hollow Nascent / Nascent Soul / Settled / Ascendant) must be renamed so “Nascent Soul” means only the qi realm.

### Soul Root branches — unlock on spirit idx (2026-10-13)

Full ladder jobs, inherited skill stubs, and power benchmarks: [`soul-root-dao.md`](soul-root-dao.md).

| Spirit idx | Realm (short) | Branch opens | Notes |
|------------|---------------|--------------|-------|
| 1 | Sea Stilling | **Illusion** | First purview; **Misdirecting Gaze** (foe Misread) — see [`soul-root-dao.md`](soul-root-dao.md) § Illusion |
| 2 | Soul Seed | **Memory** | **Surface Inscription** @2 → **Soul Search** @3 — [`soul-root-dao.md`](soul-root-dao.md) § Memory |
| 3 | Soul Birth | **Karma** | **Thread Sense** @3 → **Reinforce + Retribution** @4 — [`soul-root-dao.md`](soul-root-dao.md) § Karma |
| 4 | Soul Transformation | **Fate** | Out-of-body rung; thread / nudge fantasy |
| 5 | Ego Refinement | **True Self** | Personal God runway |
| 6–7 | Divinity Seeking → Divine Soul | *(committed branch)* | Clauses + **seated statute** — not a sixth branch |

## Implementation migration (when building)

- `PATHS.*.realms` — add 2 names; shift indices 4+
- `LIFESPAN_BY_REALM` — 9 entries. Dao Seeking entry is **10,000**. Law bonuses are not part of this change.
- `DAO_SEEKING_REALM_IDX`: `5` → `6`
- Immortal is already “the last name on the list” in code. It stays correct if qi, body, and soul all grow to nine names together.
- Audit `reqRealm`, `minRealm`, tribulation tiers, enemies, market stock. Old saves store a realm number: anyone past Nascent Soul has to be shifted.
- **Body names:** **idx 4–8 locked 2026-10-12** (PT, Runeforging, Source Furnace, Inner Source, Saintly Flesh). Idx 0–3 = lean above. **Golden Body Arhat** (金身罗汉) is **Vajra Ridge only**. Spirit: idx 1 & 3 picked; **idx 5+ open**.
- **Spirit roots (owner 2026-09-25):** bump existing ceiling numbers so they still mean the same realm (Void Horizon stays Void, which moves from index 4 to 5). Do not redesign roots in the ladder change. What a root is allowed to reach once Celestial Avatar and Dao Manifestation exist is a later pass — see [`spiritual-roots-taxonomy-v2.md`](spiritual-roots-taxonomy-v2.md).
- **Soul Root Dao branches (2026-10-13):** unlock stagger + inherited benchmarks — [`soul-root-dao.md`](soul-root-dao.md) (spirit track realm idx, not spiritual roots v2).

## Links

- [`watershed-realms-lifespan-pacing.md`](watershed-realms-lifespan-pacing.md) — basin grind vs lifespan (needs update for 9)
- [`spiritual-roots-taxonomy-v2.md`](spiritual-roots-taxonomy-v2.md) — index bump with the ladder; height expansion later
- [`realm-claims.md`](realm-claims.md) — per-realm abilities & travel
- [`chaos-cultivation-path.md`](chaos-cultivation-path.md) — revelation at immortal endgame

## Open questions

- [x] Idx 4 name — **Celestial Avatar** (owner lock 2026-09-28; was Deity Transformation). Hanzi open. System doc: [`celestial-avatar.md`](celestial-avatar.md)
- [x] Half-Step is not a realm — a second peak on Dao Manifestation. **Limited claim** on the next realm, permitted because the life still ends (owner 2026-09-28). Which abilities, still open.
- [x] Lifespan philosophy — **xianxia scale**, nine-realm table (owner 2026-08-02)
- [x] VR breakthrough floor — **5,000** (owner aesthetic: half of 10k)
- [x] Dao Seeking entry — **10,000**, tying perfected Void (owner 2026-09-25). Law amounts are playtest.
- [ ] GC+ in-basin milestone **+years** — when milestones exist
- [ ] Dao Seeking — which law beats add years (playtest; try depth before count)
- [ ] Does idx 7 Dao Manifestation gate immortal-layer legislation preview?  
- [ ] Upper celestial nine names — mirror this list or fresh set?
- [x] Body path upper ladder (runes, Source Furnace, Inner Source X/Y/Z) — owner lock 2026-10-12 (this doc § Body path names)
- [ ] Body runeforge: major/minor counts, reforge rules, idx 6 furnace trib copy
- [ ] Soul embryo — remove or spirit-only ([`spirit-path-full-design.md`](spirit-path-full-design.md))
