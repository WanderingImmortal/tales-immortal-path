# Global historical timeline

Open **Timeline** to see the six indexed eras from Primordial disorder through Imperial Sky. Select an era to see its evidence and events. The overview follows the author’s qualitative outline and labels the proposed golden era with its working terminology. [Author spine](../../docs/ideas/world-timeline-author-spine.md) · [Phase 1 historical inventory](../../docs/audits/lore-atlas-phase-1/history.md)

- Open **Capital Turn** from Global history or Dao Wars to follow the Tianjing and Phoenix events through to the settlement. **Regional lanes** shows independent lists for the five regions and a lane for events with no assigned region. Each cross-region card opens the same event profile.
- Open **Dustbone dynastic cascades** for a sequence with established internal order and uncertain placement in the world chronology. **Era unassigned** also includes events that have a tentative transition or a broader before/after placement. A transition can appear in both era views. Counts across eras or lanes can overlap.
- Select an event to see its timing, participants, geography, causes, consequences and pinned evidence where recorded. **Show relationship graph** opens the event’s connected entities. From a character or faction inspector, **Historical involvement** opens its indexed event links under the current authority and visibility settings.
- Add an event to the current focus with **+**, or use **Add events to focus** for all matching events in a sequence or detailed view. Repeated regional appearances add the event once. Existing objectives and notes are retained. **Discussion prompts** can include chronology, participants, source links and recorded questions. **Export SVG** includes the current historical view, with a focus-only option and the current authority and knowledge labels.
- Use **Worldbuilding gaps** to see sparse era coverage, open sequence links, intentional mysteries and recorded source conflicts. Authority and information visibility are separate filters. The default timeline lens includes all authority levels and the current knowledge setting. The inspector exposes superseded accounts with their evidence.

## How to read placement

| Label or view | Meaning |
| --- | --- |
| Recorded relative links | Explicit before/after links connect the events within a chain. Ordering applies only where the named links support it. Branches and separate chains have no common scale. |
| Recorded overlap | An active documented or approved account explicitly says events overlap or one occurs during another. Regional lane rows represent independently listed events. |
| Approximate timing | An owning claim supplies an approximate duration, offset or era placement. A `~` next to a duration marks approximation. |
| Candidate timing | An author sketch, provisional claim or proposed ordering supplies the connection. Candidate claims do not arrange the recorded sequences. |
| Events outside the displayed chains | The current view has no usable precedence link connecting these events to a chain. Some have a known era or a link to an event outside the current filter. |
| Ordering conflict | Active assertions create a cycle or claim both overlap and precedence. The timeline and Sync cite the competing edges for review and leave the affected order open. Superseded claims remain available as evidence of earlier versions. |
| Region or era unassigned | The index lacks a specific assignment for the active accounts. Scoped coverage and details depend on the evidence filters. An empty view leaves room for further authoring. |

## Maintenance

Chronology stays in [`atlas.json`](atlas.json) alongside the graph and profile claims. Phase 4 retains schema version 1 and adds optional display metadata. `history.eraOrder` names the qualitative browsing order. `history.sequences` supplies stable collection IDs, labels, unordered membership and pinned evidence for the grouping. Event order comes from existing claims, with no ordinal numbers in collection membership. A sequence can include events across eras or events without an era. [Schema](../../docs/audits/lore-atlas-phase-1/atlas.schema.json) · [Sync workflow](maintenance.md)

Keep strict precedence in `time.relative` on an event’s `overview` or a separate `chronology` claim. A separate claim is useful when timing and outcome have different authority or audiences. The Dustbone ordering claim and the superseded Ember Crown pursuit sketch illustrate this. Use `time.eraPlacement` with `before`, `after`, `approximate` or a two-era `transition` when the source supplies context without a single settled era. Keep dates, durations and precision on the same sourced claim. Existing relationship start and end bounds indicate the scope of that relationship.

Sync lists directly affected claims and sequences when their passages change. Ordering conflicts are review findings. Malformed metadata, broken IDs and invalid citations remain structural validation errors. The Atlas keeps the original source for each alternate account and leaves creative decisions with the owning notes. [Design Authority Map](../../docs/design-authority.md)

## Coverage limits

The timeline projects the existing 61 historical events and agreements. Public and authority filters can show fewer. Most records have no absolute date. Early Heaven, the transition into the Dao Wars and individual War Legend campaigns still have sparse context. Cross-region events have regional labels where documented. The evidence rarely fixes dates between theatres, routes between sites or the identities of minor participants. Present-era conditional outcomes remain conditional. [Phase 3B coverage snapshot](coverage.md)

[Global overview](screenshots/timeline-global.png) · [Capital Turn](screenshots/timeline-capital-turn.png) · [Regional lanes](screenshots/timeline-regional.png) · [Dustbone’s open placement](screenshots/timeline-unassigned.png) · [Event inspection and focus](screenshots/timeline-event-focus.png)
