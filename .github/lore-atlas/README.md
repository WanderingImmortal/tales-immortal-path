# Wandering Immortal Lore Atlas

An interactive developer workspace for Wandering Immortal’s authored world, including its War Legends, historical factions, regional lore and Sealed Ancients. The Capital Turn is the entry collection. The owning lore notes and cited author decisions keep their authority. [Phase 1 audit](../../docs/audits/lore-atlas-phase-1/README.md) · [Design Authority Map](../../docs/design-authority.md) · [Phase 3B coverage](coverage.md)

## Launch locally

From the repository root with Node.js 24:

```sh
node .github/lore-atlas/serve.mjs
```

Open **http://127.0.0.1:4176/** on the same computer. Pass a different port as the first argument if needed, for example `node .github/lore-atlas/serve.mjs 4177`. The Atlas uses Node’s built-in HTTP server and plain browser modules. Install project development dependencies for schema validation and browser checks.

## Receive updates from merged PRs

From your Atlas checkout, check your branch and local changes before updating.

```sh
git status --short --branch
git fetch origin
git log --oneline HEAD..origin/main
```

If this is a clean `main` checkout and you intend to update it, run
`git pull --ff-only origin main`, restart the Atlas server, and refresh the
browser. If you have local work or another branch, keep that checkout and use a
separate clean checkout of the latest `main` for the Atlas. The server does not
update Git. Use the same browser profile, hostname and port to retain focus and
notes. Export notes from Focus and [back up the workspace](workspace.md#back-up-and-review) before moving to a different browser or port. [Maintenance and draft refresh](maintenance.md)

## Explore and run a session

- **Relationships** opens on the Capital Turn. Drag a node to move it, drag the background to pan, and scroll or use the zoom controls. Fit shows the current graph page, and Reset layout restores automatic placement. Switch between Capital Turn, War Legends, Ancients & Sites, Faction Index and World Index. The explorer can filter by region, era, entity type, relationship, authority and in-world visibility. Large selections show up to 32 nodes per page. Search spans the index and opens the profile and its page when available.
- **Timeline** opens the global era overview. Explore an era, a sourced sequence such as the Capital Turn, regional lanes, or events with open historical placement. The event inspector links the timing evidence to people, factions, places and the relationship graph. [Timeline guide and screenshots](history.md)
- **Techniques** searches named arts, Canons, Scriptures, formations and inheritances. Open **Catalogue filters** to narrow evidence. Faction profiles link to their catalogue and technique graph. Use the **Technique Index** graph collection to examine cultivation relationships. [Technique guide, coverage and screenshots](techniques.md)
- **Workshop** develops local technique sketches, links components to indexed evidence, and exports a discussion brief or SVG. [Technique Workshop guide and screenshots](technique-workshop.md)
- **Canvas** opens the relative chronology workspace. Arrange cards for readability, propose timings, and inspect unresolved conflicts alongside their evidence. [Canvas guide and screenshots](canvas.md)
- **Inbox** gathers your local ideas, entities and connections. Choose **+ Idea** anywhere or attach a thought to a profile, relationship or sequence. Use **Show local work** to display graph proposals and local canvas events. [Worldbuilding guide, backups and screenshots](workspace.md)
- **Inspector** opens from a graph node, search result, timeline card, or connection. It shows character development, relationships, evidence and open questions. The lore authority filter changes graph and timeline inclusion. The inspector labels individual sources and claims, including proposals. The Evidence control beside each claim opens its citations. Information visibility also applies to the inspector. Use **Show connections** to map a profile’s directly linked neighbours across the index.
- **Worldbuilding gaps** marks documented questions and provisional material. An intentional mystery has its own marker and profile label. The Atlas does not score completeness.
- **Focus** accepts Shift-select, Control/Command-select, or the inspector’s **Add to focus** button. Change the focus list, name it, list objectives, and optionally include directly connected neighbours. The rest of the graph fades and remains navigable. Use **Map focus** to bring a selection and its optional neighbours into the same map, with pages for large sessions. On a phone, tap a node and use the inspector button.
- **Notes and prompts** store the active focus and its questions, objectives, decisions, and parked ideas in the local browser’s Atlas storage. Export notes as JSON from the focus panel. Copy a deterministic discussion, read-only audit, or session handover brief. The brief applies the selected authority and knowledge settings and can include local notes. There is no external network call to generate it.
- **Sync** shows the last local check, pinned and current source revisions, review findings, and intentionally partial coverage. Select a linked profile to investigate.
- **Export SVG** downloads the current graph page, historical view, canvas or the matching graph or timeline focus selection. The SVG carries the active filters and the displayed authority and uncertainty labels.

## Deployment boundary

The Atlas root lives under `.github/lore-atlas/`, which GitHub Pages excludes when packaging the repository root. The Netlify rule denies access to that directory on the root publish. The local server only listens on loopback and serves a fixed set of Atlas assets, with its data at `/api/atlas`. The game has no Atlas loader or route. The Atlas origin has separate browser storage from the game.

The checked-in seed only indexes evidence already available in repository sources. “Public,” “private,” and “secret” in the data describe knowledge **inside the setting**. Local session notes are never written back to the repository and may contain unpublished material. Keep that material in local storage or a local export rather than adding it to the seed.

## Validate and capture

```sh
npm ci --ignore-scripts
node .github/lore-atlas/validate.mjs
node .github/lore-atlas/sync.mjs
node --test .github/lore-atlas/*.test.mjs
npx playwright install --only-shell chromium
node .github/lore-atlas/check-browser.mjs
node .github/lore-atlas/check-browser.mjs --screenshots
node .github/lore-atlas/check-browser.mjs --timeline-screenshots
node .github/lore-atlas/check-browser.mjs --canvas-screenshots
node .github/lore-atlas/check-browser.mjs --workspace-screenshots
node .github/lore-atlas/check-browser.mjs --technique-screenshots
node .github/lore-atlas/check-browser.mjs --technique-workshop-screenshots
```

For an installed system Chromium, set `PLAYWRIGHT_CHROMIUM_EXECUTABLE` to its absolute path. The browser check starts its own loopback server and verifies graph geometry, filters, inspector navigation, relative ordering, focus persistence, notes, clipboard and download behavior, and phone layout. It exercises the World Index, all five regional views, scoped graph export and newly indexed evidence. It also checks that the Atlas server does not serve game files. The data check verifies pinned source paths and line ranges when the cited revision is available locally and reports refs that are absent. [Desktop screenshot](screenshots/desktop.png) · [Phone screenshot](screenshots/mobile.png)

## Coverage and maintenance

The index reuses the Phase 1 schema and stable IDs. Each citation pins a source revision and locates the supporting passage. Keep the Atlas descriptions short and record new decisions and approvals in the owning lore documents. Preserve alternate accounts, runtime text, superseded lore, and the timing and audience of each claim. Add runtime external IDs for newly linked registry records so Sync can report changes to those keys. [Coverage report](coverage.md) · [Maintenance guide](maintenance.md)

## Roadmap

- **Phase 4B — Interactive chronology canvas.** Local arrangements and proposals for the indexed history.
- **Phase 4C — [Worldbuilding workspace](workspace.md).** Local profiles, connections, attached ideas, development inbox and discussion handoff.
- **Phase 5 — [Authored technique and inheritance catalogue](techniques.md).** Pinned profiles, cultivation legacies, personal techniques, historical links and local designs.
- **Phase 5B — [Technique Workshop](technique-workshop.md).** Local technique designs and their conceptual components, relationships, and cited discussion briefs.
- **Phase 6 — Maintenance and accessibility.** Use the author’s experience with the populated Atlas to improve accessibility, safe local repository updates, agent-assisted semantic reconciliation and detection of newly authored but unindexed lore.
- **Phase 7 — AI integration feasibility.** Parked.
