# Wandering Immortal Lore Atlas

An interactive developer workspace for the end of the Dao Wars, with a small War Legends collection for testing incomplete profiles and provisional evidence. The owning lore notes and cited author decisions keep their authority. [Phase 1 audit](../../docs/audits/lore-atlas-phase-1/README.md) · [Design Authority Map](../../docs/design-authority.md)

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
notes. Export notes from the Focus panel if you plan to move to a different
browser or port. [Maintenance and draft refresh](maintenance.md)

## Explore and run a session

- **Relationships** opens on the Capital Turn. Drag a node to move it, drag the background to pan, and scroll or use the zoom controls. Fit shows the filtered graph, and Reset layout restores automatic placement. Search includes names, aliases, and places, even if the current graph filter excludes their nodes.
- **Timeline** uses the same events as the graph. A row can contain events whose relative order remains open. The side panel links to documented participants, places, and qualifying evidence. Events without a usable chronological anchor can be listed without a date.
- **Inspector** opens from a graph node, search result, timeline card, or connection. It shows character development, relationships, evidence and open questions. The lore authority filter changes graph and timeline inclusion. The inspector labels individual sources and claims, including proposals. Information visibility also applies to the inspector.
- **Worldbuilding gaps** marks documented questions and provisional material. An intentional mystery has its own marker and profile label. The Atlas does not score completeness.
- **Focus** accepts Shift-select, Control/Command-select, or the inspector’s **Add to focus** button. Change the focus list, name it, list objectives, and optionally include directly connected neighbours. The rest of the graph fades and remains navigable. On a phone, tap a node and use the inspector button.
- **Notes and prompts** store the active focus and its questions, objectives, decisions, and parked ideas in the local browser’s Atlas storage. Export notes as JSON from the focus panel. Copy a deterministic discussion, read-only audit, or session handover brief. The brief applies the selected authority and knowledge settings and can include local notes. There is no external network call to generate it.
- **Sync** shows the last local check, pinned and current source revisions, review findings, and intentionally partial coverage. Select a linked profile to investigate.
- **Export SVG** downloads the filtered graph, or the intersection of that graph and the focus. The SVG includes a legend and active filter context. Notes, source prose, and filtered-out claims stay outside the SVG.

## Deployment boundary

The Atlas root lives under `.github/lore-atlas/`, which GitHub Pages excludes when packaging the repository root. The Netlify rule denies access to that directory on the root publish. The local server only listens on loopback and serves a fixed set of Atlas assets, with its data at `/api/atlas`. The game has no Atlas loader or route. The Atlas origin has separate browser storage from the game.

The checked-in seed only indexes evidence already available in repository sources. “Public,” “private,” and “secret” in the data describe knowledge **inside the setting**. Local session notes are never written back to the repository and may contain unpublished material. Keep that material in local storage or a local export rather than adding it to the seed.

## Validate and capture

```sh
npm ci --ignore-scripts
node .github/lore-atlas/validate.mjs
node .github/lore-atlas/sync.mjs
node --test .github/lore-atlas/sync.test.mjs
npx playwright install --only-shell chromium
node .github/lore-atlas/check-browser.mjs
node .github/lore-atlas/check-browser.mjs --screenshots
```

For an installed system Chromium, set `PLAYWRIGHT_CHROMIUM_EXECUTABLE` to its absolute path. The browser check starts its own loopback server and verifies graph geometry, filters, inspector navigation, relative ordering, focus persistence, notes, clipboard and download behavior, and phone layout. It also checks that the Atlas server does not serve game files. The data check verifies pinned source paths and line ranges when the cited revision is available locally and reports refs that are absent. [Desktop screenshot](screenshots/desktop.png) · [Phone screenshot](screenshots/mobile.png)

## Coverage and next steps

The seed uses the Phase 1 schema format. Its scope is the siege and settlement, the Tian, Sword, Phoenix, Lotus, Void and Cult connections around them, and a few candidate War Legends. A supplied relationship may be official, a working proposal, or a reported belief. A dossier can therefore contain multiple attributed accounts. The phone graph starts close to the selection so text remains readable. Fit is available for the whole map. A single active focus is persisted per browser origin. The graph uses modifier-click or the inspector to add entities. Box-selection, shared sessions, import of exported notes, and large graph layouts are deferred.

For expansion, add dossiers one connected historical slice at a time, beginning with the Jade maritime settlement or Dustbone’s consecutive dynasties. Reuse the Phase 1 IDs, add precise evidence for each claim and preserve chronology as constraints. Give draft statements from open PRs a fixed revision and working authority. When an author approves a change, record it in the owning note before promoting the indexed claim. Treat JSON as curated source pointers and concise projections. The repository’s lore notes remain the authoring surface.


## Roadmap

- **Global historical timeline.** Cover established and provisional eras with expandable periods and campaigns, parallel regional developments, and geographic context. Retain uncertain dates, durations, and partial ordering.
- **Authored techniques and inheritances.** Index major authored techniques, sect-defining Canons and Scriptures, signature arts, secrets, and significant legacies. Record requirements, limits, functions, feats, creators, lineages, owners and known practitioners. Track possession and mastery separately and surface unfinished sect legacies. Routine procedural techniques are outside the initial catalogue.
