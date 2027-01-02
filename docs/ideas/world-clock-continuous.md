# Living world clock (continuous calendar)

| Field | Value |
|-------|-------|
| **Status** | `building` (Phase 2 on PR #86) |
| **Blocked on** | none |
| **Issue** | none yet |
| **Chat / PR** | [PR #86](https://github.com/WanderingImmortal/tales-immortal-path/pull/86) · `cursor/world-clock-phase-2` |
| **Updated** | 2026-07-27 |

Sister: [`chronicle-and-projects.md`](chronicle-and-projects.md) (bounded seclusion playback). QC cultivate polish / Practice Session = Phase 3.

## Intent

Replace shuttered “time only moves when you click” with a **soft real-time living calendar**: age can advance while Play is on; Pause freezes time for thinking. Fiction lifespan stays long; wall-clock sessions get shorter.

## Design notes (Phase 1 locks)

### Rates

| Preset | Rate |
|--------|------|
| Slow | 1 game week / 8 real seconds |
| **Normal** | **1 game week / 5 real seconds** |
| Fast | 1 game week / 2.5 real seconds |

Week chunk ≈ `1/4` month (`ageMonths`).

### Pause

- **Start Paused** on load / new game
- Dedicated Play/Pause (top-right clock bar) + **Space**
- Hard freeze: combat, tribulation, blocking overlays, creation screen, game over, tab blur, seclusion playback

### Time ownership (Phase 1)

- **Play (live):** clock owns age; `advanceTime` month costs zeroed (action effects still run)
- **Paused:** legacy action month costs unchanged

### UI

Top-right clock bar: Play/Pause · Slow/Normal/Fast · activity · age `Yy Mm` (left of cultivator silhouette)

### Perf

One `advanceTimeQuiet` per week flush (batched delta) — not per-day × NPC loops.

---

## Phase 2 locks (owner 2026-07-27) — shipping

### Monthly digests

One quiet diary line per month while live (`⏳ A month passes…`).

### Action taxonomy

| Kind | Feel | Examples |
|------|------|----------|
| **Stance / toggle** | On while clock runs; fractional yield each week | Cultivate (gather qi); Explore (forage) |
| **Timed project** | Start → busy N months → done; locks you | Threshold jobs; travel |
| **Instant / moment** | No calendar cost | Market buy, pill, converse, trade, Look around |
| **Transit** | Locked on the road until arrival | Map travel |
| **Seek → event** | Short wait → encounter → clock pauses | Fight — **1 week** seek |

### Rent / upkeep

- Auto-pay each month while renting
- Warning when stones cover **≤3 months** of upkeep

### World calendar (parked)

Top-of-screen world date — later.

---

## Timed activity settlement

**Accepted · 2026-12-09 · Author direction for Phase 1 of the calendar remediation plan.**

Timed activities generally validate eligibility and affordability before they
start, then consume required resources at commencement. Those inputs are
unavailable to rent or other spending while the activity runs. A rejected
start leaves the inputs with the player. Completed work earns its usual reward.
This resolves the charge-timing decision raised in the
[calendar audit](../audits/calendar-time-settlement.md#6-decisions-for-the-author-before-implementation).

Phase 1 applies this order to gear repairs, forging and seals. A scheduled
event already due at the current date can still stop work before it starts.
Rent runs against the stones left after a successful start, so committing
stones to a repair can leave too little for that month's room. Once work
starts, an interruption keeps the elapsed time and committed inputs without
awarding gear, durability or a seal. Legendary forging retains its existing
material loss and catalyst return on a completed unsuccessful roll. Forging
checks for space for the output after accounting for the materials it will
consume. If the pack fills during the forge and delivery fails, Phase 1
keeps the committed inputs and awards no gear or experience.

A timed sect decision stays pending until its effects settle. After an
interruption, the player can choose again once the competing event clears.
Elapsed time stays on the calendar and a new response pays its usual full
time. A decision interrupted at its deadline still waits for resolution,
following the existing priority of mandatory attention over the payout.
Accepting a rival's challenge follows the same rule through the time needed
to begin the duel. The duel then awards its separate combat outcome as usual.

Future activity designs still need to decide which interruptions pause or
end an activity, when recovery or refunds make sense, whether unfinished work
has value, and which payout should win when events share a deadline. The
forbidden time modifier applies once to billed actions. Applying it to quiet
time or live projects remains an open design question. See the
[shared time handoff](time-npc-state-consistency.md).

## Calendar remediation Phase 3 checkpoints

While a short project, focused session, cultivation routine, or Explore stance
is active, each settled live week can write one save. That write includes the
calendar date, project and cultivation progress, costs, rewards, and events.
Saves requested during a week settle together at its end. Idle Play keeps the
monthly checkpoint. Hiding or leaving the page also attempts to save elapsed
time or retry a failed write while the tab still holds the save lock. A failed
write leaves the preceding complete snapshot available. Reload starts paused.

Seclusion uses the same checkpoint guard with its existing yearly steps.
See [seclusion recovery](chronicle-and-projects.md#calendar-remediation-phase-3).

## Prerequisites

- [x] Owner Phase 1 locks
- [x] Phase 1 ship (ticker + UI + advanceTime gate) — PR #85
- [x] Phase 2 monthly digests + rent warn + stance/project/instant/transit (this pass)
- [ ] Phase 3 QC cultivate polish — see [`qc-cultivate-excitement.md`](qc-cultivate-excitement.md) (no postures; pill buffs; reasoned interrupts)

## Open questions

- Merge lifespan chip with clock bar later?
- When to open Fast year-scale for immortals only?
- World date format (era name vs plain year/month)?
- Explore deeper redesign — parked
- Fight system redesign — parked (interim: 1 week seek)
- Road bandits / travel random events — parked (may share DNA with cultivate interrupts)

Sister Phase 3: [`qc-cultivate-excitement.md`](qc-cultivate-excitement.md)
