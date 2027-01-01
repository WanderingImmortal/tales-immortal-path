# Settlement lore (cities & markets)

| Field | Value |
|-------|-------|
| **Status** | `idea` |
| **Blocked on** | none for lore |
| **Issue** | none yet |
| **Chat / PR** | parked 2026-07-25; Threshold rename 2026-07-26 |
| **Updated** | 2026-07-31 |

**Hub:** [`mortal-life-sim-cluster.md`](mortal-life-sim-cluster.md)  
**Cosmology:** [`dustbone-dynasties-entropy-lore.md`](dustbone-dynasties-entropy-lore.md)  
**Tiers:** [`city-tiers.md`](city-tiers.md)  
**QC / living board:** [`dustbone-living-board.md`](dustbone-living-board.md) · [`redwell-starter-city.md`](redwell-starter-city.md)

## Per-settlement template

History, motivation, power, property gate, jobs, risk tone, marketKey, **cityTier**.

## Priority IDs

`redwell` (Redwell) **P0 spawn** · `bone_crossroads` (Threshold City) P0 capital · Dustbone mid city (unnamed) P1 · `celestial_market` P1 · `tide_harbor` P1 · `frost_gate` P2 · `ashvein_village` P2

---

## Redwell (P0 spawn) — id `redwell`

**Display name:** Redwell · **Type:** City · **Tier:** 4th ([`city-tiers.md`](city-tiers.md))

Full v1 inventory (bazaar, Inn, courtyard, seats, fields): [`redwell-starter-city.md`](redwell-starter-city.md).

**One-liner:** Post–Third Cascade well-town on the Second red sand layer, near Ironscar dig-scars; no dense Registry core; FE can be local top dog. **New games start here.**

---

## Threshold City (P0 capital) — id `bone_crossroads`

**Display name:** Threshold City · **Type:** City · **Tier:** 1st ([`city-tiers.md`](city-tiers.md))

### History

**Threshold** lies broadly in the centre of Dustbone. Its predecessor was the First
Dynasty's greatest city and the heart and symbol of the Pinwright's empire. Its name
and whether it was the dynasty's original capital or first settlement remain open.
The Pinwright's attempt to preserve his civilisation displaced entropy and caused
the First Cascade. The Order Anchor protected the
immediate epicentre. Subsequent cascades originate at Threshold. The Second Dynasty
built the **towering sandstone walls** and Registry, and the Third garrison collapsed
in the Third Cascade. Today's city occupies a **shrunken shell** inside walls built
for millions, with dispersed settlement to keep beneath the cascade threshold.
[Dustbone dynasty lore](dustbone-dynasties-entropy-lore.md#three-dynasties-successive)

### Empty wards (owner lock 2026-07-31)

**Not ruin — deliberate negative space.** Towers planned for millions; population kept thin on purpose. Taboo is **civic knowledge**, not paranormal:

- Everyone knows **occupancy = order density** — one squat too many is a **basin-wide** bet, not a housing dispute.
- **No** haunted feelings / cursed plazas / supernatural unease in design.
- **Squatters:** rare (desperate migrants, road fools); **harsh treatment** from locals + fast Registry eviction — rumors teach the lesson (“they’d rather run you out than count you twice”).
- Player read: limits of Pinwright’s ambition **visible in brick and vacancy**.

### Motivation

- **Registry:** maintain pin; prevent Fourth Cascade (building caps, census).
- **Dune Riders:** open roads, tolls (HQ flavor at Miraj).
- **Sunscar:** reject soft city.
- **Ashen:** rites; warn against order concentration.

### Power

**Inside:** Registry Quarter (neutral scribes, well-keepers). **Gates:** Sandveil Tribunal — tribes do not garrison oasis (truce, fear, trade). Stationed apex thinner than a classic 1st-tier City Lord; full spines at camps/shrine.

### Property gate

Capital lodging later; **QC rent/buy lives in Redwell** ([`redwell-starter-city.md`](redwell-starter-city.md)). Full cot→manor ladder later ([`personal-residence.md`](personal-residence.md)).

### Physical layers (built archaeology at pin)

**Not the same as basin sand strata** — see [`dustbone-dynasties-entropy-lore.md`](dustbone-dynasties-entropy-lore.md).

Earlier settlement notes identify spring and channels as First Dynasty fabric.
Their precise relationship to the original Anchor remains open. Second sandstone
towers, Third iron scars, and the bone totems of oath-road law are separate layers.

### Market

Registry bazaar — denser / more capped than Redwell; luxuries = import or travel. Not the QC starter shelf.

### Risk

Safe inside walls (mostly); roads bandits; wealth display → visibility later. Occasional **NS** presence as capital spectacle ([`dustbone-living-board.md`](dustbone-living-board.md)).

### Jobs

Prestige / Registry / Su caravan weight — **not** the QC menial wage board (that’s Redwell). See [`work-and-professions.md`](work-and-professions.md).

---

## Celestial Market (P1 stub)

Merit + money; auction inner lots; political risk; auction clerk jobs. Imperial / Longcheng cluster.

## Tide Harbor (P1 stub)

Money talks; Guild power; pirate cargo risk; dock jobs. Strong 1st-tier candidate.

---

## Implementation crumbs

`WORLD_LOCATIONS.bone_crossroads` — `name: 'Threshold City'`; `marketKey`; future `SETTLEMENT_PROFILES`
