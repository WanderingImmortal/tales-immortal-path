# Lore Atlas Phase 1

Developer audit of Wandering Immortal’s setting, historical relationships and available evidence. The index is a starting point for a developer-only atlas that can be rebuilt from the owning lore notes and implementation evidence.

## Plain-English findings

- **The end of the Dao Wars has the clearest historical record.** Tianjing, the garden walk, the Seven Days, Ember Crown and the Phoenix truce form a sequence. The elder Tian brother organized defense and built the imperial government. The younger broke the siege and provided the new regime’s military deterrence. Sword withdrew to its mountain, Lotus made a bluff into an alliance, and Void joined the Archive Oath on its own terms. Regional wars and long stretches of the ensuing peace have far fewer named events. [Historical inventory](history.md)
- **The War Legends have more feats than campaigns.** The separate open roster in PR #266 gives the Soul King, Time Envoy, Black Flame Queen, Asura and Blood General distinctive roles. Most still lack named battles, mapped locations, confirmed allegiances or present fates. The Zither defender’s possible wartime opponent and whether she or her master fought remain provisional. [War Legends](characters.md#war-legends)
- **The Forbidden Grounds and Sealed Sites already carry different obligations.** The game has seven trials, five hidden sites and five attached Ancient encounters. PR #238 gives several trials independent historical origins and questions the old expectation of one Ancient or reward per site. Dustbone especially needs review. The living game’s buried-court account, the older order threshold, and the proposed Dune Sovereign’s voluntary stewardship put different weight on the Order Anchor and the proposed grand array. [Places](entities.md#locations-regions-forbidden-grounds-and-sealed-sites) · [Open conflicts](gaps.md#open-contradictions-and-dependencies)
- **Some of the most important relationships are private or change with time.** Shuyu’s claim of imperial backing precedes the actual alliance. Tian publicly claims the Heavenly Demon is dead, while the founding Immortal knows he survived the loss of his clone. Wartime opposition also changes in peace. An atlas edge needs a source, type, time and audience to carry those distinctions. [Relationship inventory](relationships.md)
- **Several famous identities depend on explicit author decisions.** Sword Ancestor and Sword Immortal are successive titles of one person. The Tian emperor and founding Immortal are brothers. Da Chi and Rib-Hammer are separate figures, and Zither’s defender is separate from the city lord. Ancient lifespan vocabulary, other hypothesized identity links, and the new golden-era placement remain open. [Character inventory](characters.md) · [Identity handling](gaps.md#identity-handling-examples)

## Deliverables

| Document | Coverage |
| --- | --- |
| [Entities](entities.md) | Named factions and institutions, historical dynasties, regions and sites, cultivation, treasures and inheritances. |
| [Characters and War Legends](characters.md) | Identity, titles, powers, realm, disposition, events, ties, status and missing fields. |
| [Relationships](relationships.md) | Explicit ties and event participation, historical changes and information access, plus author proposals with their own evidence. |
| [Historical inventory](history.md) | Era anchors and chronological constraints, conflict participants and outcomes, regional theatres, settlement and peace. |
| [Implemented world register](runtime-register.md) | Static registry crosswalk for localities, factions, faction NPCs, story NPCs, arc opponents, trials and hidden sites. |
| [Gap and contradiction report](gaps.md) | Remaining authority conflicts, unresolved identity links, and concrete underdeveloped areas for author review. |
| [Proposed architecture](architecture.md) | Synchronization, phased plan and developer-only graph/timeline/map/profile/gap/SVG projections, with JSON Schema and example. |

## How to read the audit

| Mark | Evidence used |
| --- | --- |
| A | Explicit owner-approved or established for the stated claim. |
| D | Documented setting design, owner lean or working history where approval for the full detail is unverified. |
| H | Explicit author direction or agreed working concept in an open PR, pending placement in an owning note. |
| P | Provisional sketch, optional anecdote, question, folklore concept, parked direction or draft interpretation. |
| I | Implemented registry, world text, quest or runtime effect. Runtime presentation can be conditional or in-world misinformation. |
| S | Superseded in the stated scope, or explicitly deferred/dropped. The old string can remain searchable. |
| U | Unresolved authority, cross-source conflict or uncertainty. Often described in the row and detailed in the gap report. |

A row can combine marks. Qualification applies to individual assertions. Whole-file status, branch placement and date are discovery cues. Canon decisions come from their owning notes and explicit author approval. Sources include an immutable revision and, where possible, a line anchor. Temporary roles such as “unnamed city lord” or “unidentified assassin” have stable editorial IDs that can acquire names later. Confirmed aliases map together. Potential links stay open. Runtime IDs and names are kept in the crosswalk so that renames need no gameplay migration for this audit.

The event catalogue and relationship inventory represent participation without implying personal ties. In character coverage, **M** is an explicit mystery or author-held open choice and **U** is an undeveloped or unverified field. Missing information in a source does not establish its absence from the world. [Design Authority Map](../../design-authority.md)

## Sources and coverage limits

| Evidence set | Reviewed scope |
| --- | --- |
| Main at [b0d3bca](https://github.com/WanderingImmortal/tales-immortal-path/commit/b0d3bca6f92de9c7e645cc63650dba8a71c11868) | Idea index and lore/design topic families covering the world timeline and handoff, Tian and the four sects, Cults, regional authorities, named lore/lineages, creation guilds, independent sanctuary, Ancients and apex/cosmology. Main also supplies the September consistency review, geography and sect audits, task authority and relevant implementation. |
| Draft [PR #238](https://github.com/WanderingImmortal/tales-immortal-path/pull/238) at [94471ab](https://github.com/WanderingImmortal/tales-immortal-path/commit/94471abf6fd44080fe8e4701fb7f800a312ce54e) | Reviewed all five changed paths and the latest scratchpad text, Forbidden Grounds checkpoint, Second Dynasty and Body Dao updates. PR metadata listed no conversation comments or reviews at the checked revision. |
| Open [PR #266](https://github.com/WanderingImmortal/tales-immortal-path/pull/266) at 73c823c | Followed PR #238’s explicit links to the War Legends roster. Included innate gifts and soul shearing where relevant. Used scope and status from the individual concepts. |
| Open [PR #275](https://github.com/WanderingImmortal/tales-immortal-path/pull/275) at 761b43b | Prior Forbidden Grounds/Sealed Sites audit, used as a secondary index and checked against main’s registries and production entry points. |
| Related [#236](https://github.com/WanderingImmortal/tales-immortal-path/pull/236), [#234](https://github.com/WanderingImmortal/tales-immortal-path/pull/234), [#159](https://github.com/WanderingImmortal/tales-immortal-path/pull/159), [#145](https://github.com/WanderingImmortal/tales-immortal-path/pull/145), [#138](https://github.com/WanderingImmortal/tales-immortal-path/pull/138) | Targeted additional evidence for personal relationships, seer/design overlap, creative fame and folklore, poison inheritance, and Tianjing’s named array. These are bounded source checks rather than a review of every open design PR. |
| Unavailable sources | The world spine refers to pre-sync author PC sketches. No independent copy of those sketches, private design conversations or private maps was available. Later repository notes provide only the detail they record. |
| Runtime boundaries | Source inspection of statically authored factions/characters, world locations, Ancient/Forbidden Ground data and relevant callers. Per-seed NPCs, settlement occupants, procedural sect instances, player-generated history, branch outcomes, exhaustive item rolls and unreferenced dialogue are outside the authored inventory. We did not run complete playthroughs or verify all gameplay paths. |

The strongest profile coverage is for the Heartlands and Dustbone. Several northern, maritime, jungle, mid-tier and ancient entries consist of a titled role, a mention or an unresolved concept. The inventories cover evidence reachable at the pinned revisions, including explicit gaps where it remains fragmented.
