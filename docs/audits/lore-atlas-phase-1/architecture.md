# Proposed Lore Atlas data architecture

Use the atlas as a developer index of source-backed claims. An author changes lore in the relevant owning note and records the approval there. A reviewer updates the atlas’s source pointers, controlled terms, and projections from that decision. The atlas has indexing authority for IDs and references. Topic notes retain creative authority and production code retains behavior authority. [Design Authority Map](../../design-authority.md) · [System reconciliation](../../system-reconciliation.md)

[Proposed JSON Schema](atlas.schema.json) · [Small source-backed example](atlas.example.json)

## Records and authority

| Record | Responsibility |
| --- | --- |
| Source | Dated evidence pointer by full commit, path and heading/line range. Capture channel, owning scope, availability, and optionally approval source. A historical audit remains traceable after a heading moves. |
| Entity | Stable ID, kind and editorial display label. Store dated or audience-specific aliases with provenance. Record runtime keys as qualified by registry so unrelated keys cannot collide. An identity redirect requires recorded approval. |
| Claim | Atomic subject, predicate and object or typed value, evidence references, scoped validity, disposition and in-world visibility. Repeat competing claims with shared issue references and independent status. A claim may explicitly supersede another. |
| Participation | Reified claim connecting an entity to an event with role, allegiance if attested and active phase. One battle can include attackers, defenders, observers, sponsors and non-belligerents. |
| Gap | A question, affected IDs, evidence, review owner by topic, and state. Distinguish author-held mystery, missing development, disputed claim, inaccessible evidence and migration. |
| Identity review | Two candidate endpoints linked by an editorial claim, such as possible reference or confirmed distinction. Promote an alias only after approval. Keep a retired ID as a redirect so old snapshots remain resolvable. |

The display entry can be curated in minutes while its assertions require evidence. Scope claims by era, event, place, path or actor as needed. Prefer binary directed assertions; declare a symmetric predicate only when supported. Model a treaty, faction split, shared conspiracy or wider obligation as its own event/agreement with roles, so membership does not imply pairwise alliances. Use distinct edges for membership, loyalty, friendship, command, armistice, enemy status and participation. For a change over time, end one claim and start another or give both qualified spans.

Record statement truth and access independently. The Heavenly Demon’s survival can be author-approved and strategically secret. “The Heavenly Demon died” can be publicly taught with the mandate as the believer and the proposition marked reported, linked to conflicting record. Knowledge can be public, restricted, private, secret or unspecified, and holders and believers can be named independently. An audience may know only a summary, so assertions of what the audience believes remain independent of what happened. Unspecified visibility requires review before inclusion in any restricted export.

Authority dispositions apply to claims, including approved, designed, author direction in review, provisional, implementation, superseded and unresolved. Keep source channel independently, so an explicit owner call can be cited in a prior audit and an open branch’s author direction remains visible without automatically promoting it to approved. Default approved-lore projection selects reviewed approved claims only, then allows opt-in for design, provisional, runtime, or old claims. An editor can open an evidence panel without flipping the graph to any single approved version of a contested fact.

## Time and geography

Use a partial order. An event may be bounded by an era, occur during another event or precede another by an approximate relation. Validate hard before/after cycles separately from uncertain relations and preserve parallel strands. Only attach a date when a calendar, unit, exactness, and evidence exist. The Seven Days are a relative duration. The current peace is an approximate anchor. Neither supplies dates for the whole war.

Use known regions and stable location IDs even when coordinates are unavailable. Each event’s place reference specifies precision (site, region, or unknown) and supports multiple locations along the same campaign. Prefer static map definitions as implementation evidence. Label schematic positions as schematic and keep proposed placements behind the draft filter. A character can have membership, residence, seat, battlefield location, and disputed whereabouts simultaneously.

## Synchronization and implementation sequence

1. **Review the crosswalk.** Adopt stable IDs and the evidence rules from this audit using the owning lore notes. The Markdown tables are a pinned Phase 1 snapshot. Resolve entity splits and redirects through review of evidence and document accepted changes at their owning links. Treat unpublished author sketches as explicitly unavailable.
2. **Index one vertical slice.** Begin with Tianjing → garden walk → Seven Days → Ember Crown → truce as sourced in the example. Maintain a versioned index under developer documentation, separate from game files. Index local topic sections with explicit ID metadata or sidecar anchor references. Keep concise display summaries and add citations instead of importing long prose into duplicate authored dossiers. Pin reviewed unmerged refs in a separate evidence manifest; handle sources that later move, merge or become inaccessible.
3. **Compile and validate.** Check JSON Schema, duplicate IDs, valid reference targets, allowed predicate/role types, date granularity, and cycles in hard time constraints and redirects. Require evidence for every factual assertion, ownership/approval evidence for approved claims, and source-ending references for aliases. Record scoped adjudication instead of overwriting a contradiction. Validate runtime keys against existing registries via a read-only adapter with a code revision, without the need for global game state. Run a stale-source report when referenced files change. Distinguish permanent source snapshots from current target links and verify both when possible.
4. **Generate developer projections.** A local/offline viewer or repository-authorized build consumes the compiled JSON. Keep it outside the game’s production scripts, saves, packaged assets and public deployment. Use authenticated access if it is hosted. Select the evidence filter, date horizon and visibility before layout and export.
5. **Review repeatability.** Compare output against known cases. Capital opponents remain political/military ties. Shuyu’s bluff remains a claim and then a separate alliance. Great Withdrawal shows different public and private views. The unresolved Dune Sovereign variants remain apparent with no default resolution. All views link to claim IDs and evidence.

| Consumer | Projection |
| --- | --- |
| Faction graph | Factions, typed obligations/alliances and membership edges filtered by time, with treaties as intermediary nodes where needed. |
| Character graph | Kinship, instruction, contacts, shared events and explicit personal ties with asymmetric claims when documented. |
| War Legends profiles and campaign maps | Roster disposition, attested feat and roles grouped by campaign; place extent and unknown position visible independently of feat certainty. |
| Historical timeline | Known order across parallel event lanes and named eras, with uncertain placement and approximate intervals. |
| Regional lore | Sites, polities, civic offices, event locations and legends with conflicting and proposed geography available by filter. |
| Entity profile | Current and historic names, runtime keys, roles, claims, evidence, gaps and relevant context. |
| Worldbuilding gaps | Aggregate missing/suppressed fields by faction/era, excluding deliberate mysteries from development counts while keeping their own indicator. Measure coverage over reviewed entities/fields. |
| SVG export | Generate from the same filtered nodes, edges, layout and legend. Include active filters, evidence revision and claim IDs/links. Remove private text, IDs, and metadata outside intended export scope before serializing. |

The schema demonstrates the core structures and extensible predicate strings. A controlled predicate and role registry, asset export policy, account model and full index import are later implementation decisions. The example intentionally covers only a few profiles and acts. The complete Phase 1 coverage is in the linked inventories.
