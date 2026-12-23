# Apex ascension design audit

## Principal findings

- **Qi has a recoverable three-route sketch.** Open PR #139 describes retaining a share refined by Heaven through Mandate, using and releasing the draw through a self-refined Door B, and intercepting what other beings would return through the Heavenly Demon method. These produce different dependencies. The fork and the Demon's actual crossing still need author approval. Door B's old *True Immortal* label conflicts with the later designation for genuine transcendence of natural death at a much higher attainment. [October route sketch and approvals][qi-sketch] · [Later Immortal direction][higher]
- **Body has one established transformation and one documented personal crossing.** The vessel and its installed Inner Source are sanctified. Da Chi's Vessel Rule helped him hold his crossing. The ordinary path allows sanctification without an oath. Materials, blood refinement and a closed cycle appear in a three-way brainstorm, with only the material investment and sanctification spine established more broadly. Da Chi's draft character record suggests natural bodily death stops, while the general policy on aging, damage, Source upkeep and permanent death remains open. [Body design][body-spine] · [Optional Rule][optional-rule] · [Da Chi’s crossing][da-chi] · [Three-way brainstorm][analogy] · [Da Chi draft][da-chi-draft]
- **Soul has three named kinds and an incomplete crossing.** Faith, other souls and the self are different ways to sustain a soul outside Heaven's adjudicated reincarnation. The Emperor of Souls demonstrates the first two preparations as a finite Pseudo God. His ambition to attain Personal Godhood supplies no completed example. The evidence leaves the trial, loss of sustenance, bodily death and voluntary rebirth open. [Author direction][godhood] · [Emperor's account][emperor]
- **The paths can stay distinct and leave room above their apexes.** Qi changes the cultivator's relationship to the world's supply or to their own Dao as support. Body changes the condition and possibilities of flesh and Source. Soul changes who controls the continuing existence of the soul. Greater power and lifespan alone would undersell all three. Ordinary Qi Ascension completes mortal Qi cultivation and opens another range. Raw True Dao, True Law, genuine eternity and durable law authorship stay outside its automatic grants under the brief. [Thresholds][threshold] · [Three costs][costs] · [Post-Ascension direction][higher]
- **Origin Essence is optional at this stage.** The existing World Fortune sketch already distinguishes a deep stock from ordinary Qi and the opportunities it produces. Its independent replenishment, role in stability and relationship to held Qi are unresolved. Origin Essence could supply a distinct link to ordered reality if the author wants one. Permanent Body investments and Soul-cycle authority already give Heaven different interests. The Golden Era can have more Immortals and Saints through better conditions and lighter restrictions without a fixed population cap. Ancient God prevalence is still open. [Stock and draw][fortune] · [Rejection of a cap][cap] · [Ancient conditions and costs][era]

## Where to read

| File | Focus |
| --- | --- |
| [Qi](qi.md) | The Half-Step, all three recovered route sketches, historical alternatives, death and departure |
| [Body](body.md) | Ordinary and Rule-assisted sanctification, unapproved variants, durability and further refinement |
| [Soul](soul.md) | Three God kinds, soul circulation, consent and predation, continued existence |
| [Cross-path](cross-path.md) | What each transformation retains, the resource alternatives, Heaven's jurisdiction and historical rarity |
| [Decisions](decisions.md) | Evidence and consequences in the order the author can resolve them |

## Evidence and scope

The audit uses `main` at `8dcff886ee9e185f1ef4c2073604e83a1ef0b076` (merged PR #291), the progression audit merged in [#288][progression-pr], the open cosmology audit [#292][cosmology-pr] at `85ee9f2a94f75c96100eb0283615cbbe6b2913d3`, and focused owning sources and history. Open PRs [#139][fortune-pr] and [#238][history-pr] supply the earlier route sketch and later historical and cosmological direction respectively. The new brief supplies working constraints for this audit. Attribution to an author in an open draft is scoped to what that record says. It does not give the surrounding proposals the same status as an accepted decision. The audit cites the owning passages for each material claim. [Prior progression audit][progression] · [Design authority guide][authority]

Private design conversations, local author sketches and unpublished lore were inaccessible. Where Git and PR history preserve only a note about an earlier decision, the files identify the surviving evidence and the open questions. The three path investigations used a common baseline, with targeted cross-checks of historical examples and current runtime. [Local-sketch boundary][local-sketch] · [PR #292 access scope][prior-access]

## Runtime verification

| Crossing | Prepared index-7 → index-8 browser result |
| --- | --- |
| **Qi** | Required its seal and advanced Dantian alone. Opened generic lightning under `manifestation_to_immortal`. |
| **Body** | Required its seal and advanced Vessel alone. Opened generic lightning under the same Qi-labelled transition. The index-based Vessel seal uses shared Stones and Dao Fragment costs in source, separate from the designed material transformation. |
| **Soul** | Required its seal and advanced Spirit alone. Opened no trial and offered no God kind. The normal preview reads the current index's “enthronement still waits” vision. |

The focused Chromium check used fresh browser profiles, seeded the starting index, lifespan and seal, bypassed the common talent ceiling, and fixed the crossing roll for reproducibility. It used the normal Break and Balanced controls and checked the promoted path, trial dispatch and reload. On Qi and Body it invoked the existing ordinary failed-trial outcome handlers directly and confirmed the promoted index remained. All three passed the player age-exemption check and opened the voluntary reincarnation modal. The generic NPC finite lifespan and ordinary lethal-combat path were traced in code. [Readiness][readiness] · [Shared seal cost commit][seal-cost] · [Advance and dispatch][advance] · [Shared trial outcome][trial-end] · [Trial completion][trial-finish] · [Player age rule][age] · [NPC lifespan][npc] · [Legacy entry][legacy]

The existing independent-cultivation and reincarnation browser specs passed all **10** cases. The architecture and reincarnation safety Node tests passed all **30** cases. These checks cover selected production paths and fresh, prepared apex saves. The audit did not play a full late-realm campaign, simulate long-run apex demographics, or test fictional routes that production does not implement. The PR contains six Markdown files. [Browser cultivation spec][browser-cultivation] · [Browser reincarnation spec][browser-reincarnation] · [Node architecture tests][node-architecture] · [Node reincarnation tests][node-reincarnation]

## Recommended discussion sequence

1. Set what Heaven protects and when it can intervene.
2. Define what each ordinary apex changes, including the limits of its longevity and autonomy.
3. Decide what Qi Ascension takes from the world, what is replenished independently and what returns.
4. Resolve each route's crossing, failure and death, then check historical precedents before revising the owning lore or runtime. [Decision record](decisions.md)

[qi-sketch]: https://github.com/WanderingImmortal/tales-immortal-path/blob/1f2bca418c56df7faeee465f28d73f272e6b9d5b/docs/ideas/qi-ascension-path.md#L134-L192
[higher]: https://github.com/WanderingImmortal/tales-immortal-path/blob/94471abf6fd44080fe8e4701fb7f800a312ce54e/docs/ideas/lore-scratchpad.md#L176-L184
[body-spine]: https://github.com/WanderingImmortal/tales-immortal-path/blob/8dcff886ee9e185f1ef4c2073604e83a1ef0b076/docs/ideas/body-refinement-philosophy-and-ceilings.md#L185-L229
[optional-rule]: https://github.com/WanderingImmortal/tales-immortal-path/blob/8dcff886ee9e185f1ef4c2073604e83a1ef0b076/docs/ideas/body-runeforging-and-vessel-rules.md#L133-L162
[da-chi]: https://github.com/WanderingImmortal/tales-immortal-path/blob/8dcff886ee9e185f1ef4c2073604e83a1ef0b076/docs/ideas/body-runeforging-and-vessel-rules.md#L208-L214
[da-chi-draft]: https://github.com/WanderingImmortal/tales-immortal-path/blob/d05006476e98eb11c292b88466c73a128a2a07ea/docs/ideas/high-level-character-relationships.md#L18-L29
[analogy]: https://github.com/WanderingImmortal/tales-immortal-path/blob/8dcff886ee9e185f1ef4c2073604e83a1ef0b076/docs/ideas/heaven-cycle-and-apexes.md#L169-L177
[godhood]: https://github.com/WanderingImmortal/tales-immortal-path/blob/8dcff886ee9e185f1ef4c2073604e83a1ef0b076/docs/ideas/heaven-cycle-and-apexes.md#L152-L167
[emperor]: https://github.com/WanderingImmortal/tales-immortal-path/blob/8dcff886ee9e185f1ef4c2073604e83a1ef0b076/docs/ideas/hollow-throne-sect.md#L53-L100
[threshold]: https://github.com/WanderingImmortal/tales-immortal-path/blob/8dcff886ee9e185f1ef4c2073604e83a1ef0b076/docs/ideas/nine-realm-ladder.md#L139-L163
[costs]: https://github.com/WanderingImmortal/tales-immortal-path/blob/8dcff886ee9e185f1ef4c2073604e83a1ef0b076/docs/ideas/heaven-cycle-and-apexes.md#L128-L165
[fortune]: https://github.com/WanderingImmortal/tales-immortal-path/blob/1f2bca418c56df7faeee465f28d73f272e6b9d5b/docs/ideas/personal-fortune.md#L90-L132
[cap]: https://github.com/WanderingImmortal/tales-immortal-path/blob/8dcff886ee9e185f1ef4c2073604e83a1ef0b076/docs/ideas/heaven-cycle-and-apexes.md#L72-L83
[era]: https://github.com/WanderingImmortal/tales-immortal-path/blob/94471abf6fd44080fe8e4701fb7f800a312ce54e/docs/ideas/lore-scratchpad.md#L148-L174
[progression-pr]: https://github.com/WanderingImmortal/tales-immortal-path/pull/288
[cosmology-pr]: https://github.com/WanderingImmortal/tales-immortal-path/pull/292
[fortune-pr]: https://github.com/WanderingImmortal/tales-immortal-path/pull/139
[history-pr]: https://github.com/WanderingImmortal/tales-immortal-path/pull/238
[progression]: https://github.com/WanderingImmortal/tales-immortal-path/blob/8dcff886ee9e185f1ef4c2073604e83a1ef0b076/docs/audits/cultivation-progression/README.md
[authority]: https://github.com/WanderingImmortal/tales-immortal-path/blob/8dcff886ee9e185f1ef4c2073604e83a1ef0b076/docs/design-authority.md#L5-L19
[local-sketch]: https://github.com/WanderingImmortal/tales-immortal-path/blob/8dcff886ee9e185f1ef4c2073604e83a1ef0b076/docs/ideas/world-timeline-author-spine.md#L71-L77
[prior-access]: https://github.com/WanderingImmortal/tales-immortal-path/blob/85ee9f2a94f75c96100eb0283615cbbe6b2913d3/docs/audits/heaven-chaos-true-dao/README.md#verification-and-access-limits
[readiness]: https://github.com/WanderingImmortal/tales-immortal-path/blob/8dcff886ee9e185f1ef4c2073604e83a1ef0b076/cultivation-chamber-steps.js#L25-L47
[seal-cost]: https://github.com/WanderingImmortal/tales-immortal-path/blob/8dcff886ee9e185f1ef4c2073604e83a1ef0b076/consolidation.js#L462-L489
[advance]: https://github.com/WanderingImmortal/tales-immortal-path/blob/8dcff886ee9e185f1ef4c2073604e83a1ef0b076/cultivation.js#L267-L359
[trial-end]: https://github.com/WanderingImmortal/tales-immortal-path/blob/8dcff886ee9e185f1ef4c2073604e83a1ef0b076/tribulation.js#L1090-L1166
[trial-finish]: https://github.com/WanderingImmortal/tales-immortal-path/blob/8dcff886ee9e185f1ef4c2073604e83a1ef0b076/tribulation.js#L1229-L1246
[age]: https://github.com/WanderingImmortal/tales-immortal-path/blob/8dcff886ee9e185f1ef4c2073604e83a1ef0b076/advance-time-rules.js#L81-L83
[npc]: https://github.com/WanderingImmortal/tales-immortal-path/blob/8dcff886ee9e185f1ef4c2073604e83a1ef0b076/world.js#L1441-L1450
[legacy]: https://github.com/WanderingImmortal/tales-immortal-path/blob/8dcff886ee9e185f1ef4c2073604e83a1ef0b076/legacy.js#L280-L295
[browser-cultivation]: https://github.com/WanderingImmortal/tales-immortal-path/blob/8dcff886ee9e185f1ef4c2073604e83a1ef0b076/tests/browser/independent-cultivation.spec.js
[browser-reincarnation]: https://github.com/WanderingImmortal/tales-immortal-path/blob/8dcff886ee9e185f1ef4c2073604e83a1ef0b076/tests/browser/reincarnation.spec.js
[node-architecture]: https://github.com/WanderingImmortal/tales-immortal-path/blob/8dcff886ee9e185f1ef4c2073604e83a1ef0b076/scripts/test-architecture-correctness.js
[node-reincarnation]: https://github.com/WanderingImmortal/tales-immortal-path/blob/8dcff886ee9e185f1ef4c2073604e83a1ef0b076/scripts/test-reincarnation-safety.js
