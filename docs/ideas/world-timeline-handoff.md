# World timeline — handoff checklist

| Field | Value |
|-------|-------|
| **Status** | `idea` — **timeline not built**; events below need **dates / ordering** |
| **Blocked on** | Owner + timeline agent pass |
| **Issue** | none yet |
| **Chat / PR** | Cult/gorge lore agent → timeline agent, 2026-07-29; author spine brainstorm same day |
| **Updated** | 2026-07-29 |

## Intent

Establish **when** major setting beats happened relative to each other (Seal → Dao Wars → mandate → **now**). Lore docs were written **story-first**; many lack **year, duration, or “how long ago.”**

**Author spine (eras, Warring States, sites, taboo break):** [`world-timeline-author-spine.md`](world-timeline-author-spine.md).

**Do not** contradict locked beats without owner pass — use this as an **anchor list**, not gospel dates.

---

## Canonical docs (Heavenly Demon / gorge thread)

| Doc | What it holds |
|-----|----------------|
| [`heavenly-demon-cult.md`](heavenly-demon-cult.md) | Cult history, founder, Mo Xuan, pulpit clone, ranks |
| [`blood-sealing-gorge.md`](blood-sealing-gorge.md) | HQ districts (mouth → pit) |
| [`dao-wars-capital-turn.md`](dao-wars-capital-turn.md) | Tianjing, Half-Step walk, post-war arcs |
| [`imperial-clan.md`](imperial-clan.md) | Tian first Half-Step, Longcheng growth |
| [`void-temple-sect.md`](void-temple-sect.md) | Ancient Watch, prisoner, Archive Oath |

**Branch / PR:** `cursor/heavenly-demon-cult-design-1534` · PR **#92** (docs-only).

---

## Events needing **time / place** (priority)

### Cosmology (pre-history)

- [ ] **Primordial Chaos → Seal** — when heaven’s law “starts” for cultivation
- [ ] **Blood Sealing Gorge** — natural seal **before** Tian names Heartlands; optional “older war” camp legend
- [ ] **Void Watch** binds **prisoner** — **before** Dao Wars great sects; centuries of maintenance

### Dustbone and Early Heaven

- [x] **Pinwright's birth** — near the beginning of Early Heaven, after Heaven's creation.
- [x] **Relative sequence** — First Dynasty experiment and First Cascade, followed by
  the Second and Third Dynasties and their cascades. The Pinwright vanished after the
  destruction of his empire. The Third Cascade predates the Dao Wars.
- [ ] **First and Second Dynasty chronology** — date the Pinwright's known activity and
  disappearance separately from his birth. Place both dynasties in relation to the
  Golden Era when its boundaries and the dynasties' chronology are decided.

[Author spine](world-timeline-author-spine.md#before-warring-states--early-heaven-not-chaos-era) · [Dustbone chronology](dustbone-dynasties-entropy-lore.md#timeline)

### Heavenly Demon Cult

- [ ] Gorge **scab camp** → **Bloodrift swells** (Dao Wars?)
- [ ] Founder **meteoric rise** (DM) — **during** Dao Wars window
- [ ] **Tianjing** — Demon Blood Clone destroyed; **Great Withdrawal** same era as [`dao-wars-capital-turn.md`](dao-wars-capital-turn.md)
- [ ] Founder **silent Immortal** — **after** war; how long before mandate “extirpation” fiction spreads?
- [ ] **Pulpit clone** tradition — restarted **when** after Tianjing?
- [ ] **Great Draught** vs **Withdrawal** — duration of open harvest vs dormancy
- [~] **“Now”** — **~3,000 years** since the Dao Wars ended (working, owner 2026-09-26; may change). Sleeping Dragon / founding Immortal (Half-Step at Tianjing, Immortal now — owner 2026-09-26) still in voluntary seclusion beneath Tianjing; **reigning emperor** = his elder brother (family revision 2026-11-07 — [`tian-clan-family-history.md`](tian-clan-family-history.md)).

### Mandate & map

- [ ] **Half-Step breakthrough** inside Tianjing cordon → **garden walk** — same day vs days ([`dao-wars-capital-turn.md`](dao-wars-capital-turn.md) Seven Days fork)
- [ ] **Longcheng** outer city — **starts growing after** mandate; Tianjing inner core unchanged name?
- [ ] **Archive Oath** (Void) — **after** capital outcome clear
- [ ] **Lotus** never assaulted Tian — what they did **same years** elsewhere

### Memory / who remembers

- [ ] **QC/GC** “cult dead” — how many **generations** since Withdrawal?
- [ ] **VR envoys** — war survivors vs post-war appointees — **age** band

---

## Suggested timeline **layers** (structure only)

See full era names and brainstorm in [`world-timeline-author-spine.md`](world-timeline-author-spine.md).

```text
[ Myth ] Seal → heaven’s law (not “Chaos Era” for all deep time)
       ↓
[ Early heaven ] Void prison · ancient danger pins · pre–Warring States
       ↓
[ Warring States Era ] long controlled wars · DM homeland deterrence
       ↓
[ Dao War Era ] short · field-DM taboo break · Tianjing / Half-Step
       ↓
[ Imperial Sky Era ] mandate · present · cult dormancy fiction
```

---

## Open questions for owner (timeline agent)

- [ ] Mortal **calendar name** (era, reign, sect year)?
- [ ] **Player start** — how many years after mandate?
- [ ] Single **continuum** — no numbered apocalypses ([`cosmology-ancients-taxonomy.md`](cosmology-ancients-taxonomy.md))

## Implementation crumbs

- Chronicle entries should cite **timeline doc** once it exists
- `docs/NOW.md` — add timeline under Focus when `designed`
