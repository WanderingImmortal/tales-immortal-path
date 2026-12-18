# Cultivation Atlas

Open **Cultivation** in the local Lore Atlas. Qi, Body and Soul each ascend from the bottom of the canvas. Read the connections within a path. Positions are specific to that path.

## Navigate the canvas

- Drag to pan. Use the mouse wheel, a touch pinch or the **−** and **+** buttons to zoom. With the canvas focused, the arrow keys pan and **−** and **+** zoom. Tab to a realm, route or expansion control and press Enter to activate it.
- **Fit all** shows all paths in the current collection. **Fit path** isolates and fits the selected profile’s path, or the first available path when there is no selection. **Reset view** returns to a readable scale near the starting realm. The **Path** menu also lets you choose a path directly.
- Collapse or reopen **Explorer** and **Inspector** independently for more canvas space. Inspecting a realm or route preserves the canvas camera. On a phone, **Back to canvas** returns to the map with the same zoom and pan.
- Choose **Historical & alternative** to see the archived and proposed traditions. The canvas shows Dharma as a profile with unspecified progression and the raw Chaos proposal as a scoped record.

## Inspect realms, milestones and challenges

- Select a realm card for its evidence. Select **+** to open its internal development. Solid arrows connect the sourced sequential substages from bottom to top. Branches show associated states, including optional refinement, readiness and seal quality, attainment thresholds, alternatives, and failure or recovery. Realm inspectors can also expand the canvas.
- Select a breakthrough diamond or its connecting line to inspect that route. Expand the selected milestone to see its challenge types and available commitment summary on the canvas. **Break Through** commits Core Formation before trial. **Condense Core** forms a pending core and commits after a passing trial. **Initial Core Formation** appears as a transitional state. **Broken Core** appears as an exceptional failure outcome from the older proposal.
- **Tribulation or challenge** lists attributed challenge types and opens their evidence. A route can have multiple challenges. **No distinct tribulation** is a sourced finding about the ordinary Soul runtime dispatch. **Challenge unspecified** means the visible evidence has no classified challenge for that route. The proposed Heart Demon scenario remains a separate Soul Birth milestone. Shared runtime lightning and authored challenges can appear together with their own authority.
- Use the Explorer’s **Lore authority** and **Information visibility** controls to narrow claims, connections, challenge types, issue markers, illustrations and briefs. Follow the pinned evidence or use **Sync** to review source changes.
- Open **Map key** for the routes and markers or **Review issues** for the filterable list. Open **Depends on** and **Needed by** links in an issue to follow the decisions it affects.

## Substage audit

| Path | Indexed result |
| --- | --- |
| Qi | The live Qi Condensation bands are Early, Mid, Late and optional Peak. Extremity remains a proposed alternative. Foundation’s Settled, Peak and Perfect describe seal quality. The older Core sequence and optional refinement in the December direction are shown as separate accounts. The Avatar and v1 law mastery bands retain their documented order. Void Refinement groups Early / mid as one sourced band, with entry and peak on either side. Nascent Soul has no established named internal bands in the audit. |
| Body | Skin, Flesh, Bones, Organs, Blood and Nerves are training components. Seal the Shell and Peak shell are readiness or quality states. The older Early, Mid and Late soak account with optional Peak is displayed against Inner Tempering with the open mapping question about the earlier brace and current layer order. Higher Body has no documented ordinary bands to add. Closed Cycle remains optional, and Demi-Saint remains a threshold. |
| Soul | Spirit Foundation is a prelude measure, and latent Soul Mass is optional preparation. Palace layers, Soul Mass ratings, and inherited Settled seals run alongside progression and are scoped in the underlying evidence. No uniform named internal bands are established by them. Pseudo God is a threshold and the three Godhood outcomes are alternatives. |

The audit and pinned runtime sources establish the scope of these placements. The older Core and Body accounts retain their existing review questions. [Merged progression audit](../../docs/audits/cultivation-progression/README.md)

## Develop ideas and start a Focus session

1. Use **Attach idea or context** for a general note. In a milestone, open a specific aspect, such as **Realm commitment point**, **Recovery & retry**, or **Resulting quality & lasting effects**, and choose **Attach idea to this aspect**. For a challenge idea you can also propose a type. The idea editor can attach existing profiles and relationships. Multiple local ideas can develop separate or competing challenges.
2. Use **New proposal** to sketch a realm, transitional state, substage or alternative route. A working name or a sentence is enough for a new concept. Give a route a start and destination. **Show local work** displays the proposed nodes and routes. Edit them from the local inspector or Inbox.
3. Add a profile or issue to **Focus**. Use **Focus adjacent realms** on a realm or **Focus path** on a path profile. A shared question can anchor a cross-path session. Open **Focus** to add objectives and notes. Choose **Discussion brief** for the selected item or **Discussion prompts → Current focus** to copy the complete selection.

## Back up the workspace

Cultivation proposals and aspect-specific notes use the browser-local workspace v3 entities, connections and ideas in Inbox. Existing v3 backups open in the updated Atlas, and new exports preserve each breakthrough idea’s aspect and any proposed challenge type. Open **Workspace JSON** under Cultivation or Inbox. Choose **All authority levels** and **All recorded knowledge** for a full workspace export. Use the same dialog to restore the file. Focus sessions use **Export notes** in Focus. Keep the normal Atlas browser profile and address, **http://127.0.0.1:4176/**, to reopen local work.

## Artwork convention

Use **Artwork** to show or hide illustrations on the canvas and in the Inspector. Select an inspector illustration to enlarge it. The three sample diagrams are labelled conceptual placeholders.

| Item | Convention |
| --- | --- |
| Location and naming | Place repository-local files in [cultivation-art](cultivation-art/). Use lowercase kebab-case, with a path or tradition prefix such as `qi-condensation.svg` or `qi-condense-core.webp`. The asset server exposes only files listed in the artwork module. |
| Format and size | Use self-contained SVG for line work or PNG/WebP for painted assets. Aim for a 4:3 or square composition that reads at thumbnail size. Use a 640 × 480 SVG view box or a raster of roughly 960 × 720 px for the inspector. Use transparency for cutout diagrams and a solid background where contrast or composition depends on it. |
| Association and access | Register the stable realm or transition profile ID, filename, caption, alt text, status and existing visibility-gating claim IDs in [cultivation-art.mjs](cultivation-art.mjs). Use the claims whose scope the artwork depicts, so a visible realm can still omit an illustration under stricter filters. Repository assets need to be safe to share with anyone who can access the checkout. |
| Illustration status | Use **Conceptual placeholder**, **Explanatory illustration** or **Approved illustration**. Mark approval only when the author has reviewed the artwork. Artwork is visual context. Canon and citations come from the indexed claims. |
| Missing artwork | Unlisted profiles show a complete structural card and inspector. For a missing or unreadable file the illustration drops out and the canvas remains usable. |

The canvas uses the existing cultivation projection for all 27 runtime positions, 35 indexed routes, seven historical or alternative profiles, and the original audit issues. [Merged progression audit](../../docs/audits/cultivation-progression/README.md)

## Screenshots

- All paths [With artwork](screenshots/cultivation-ladders.png) · [Without artwork](screenshots/cultivation-overview-structural.png)
- Qi path [With artwork](screenshots/cultivation-path-illustrated.png) · [Without artwork](screenshots/cultivation-path-structural.png)
- Internal development [Qi Condensation](screenshots/cultivation-substages-qi.png) · [Foundation outcomes](screenshots/cultivation-core-states.png) · [Older Body stages](screenshots/cultivation-substages-body.png)
- Breakthrough [Expanded Core milestone](screenshots/cultivation-breakthrough-milestone.png)
- Inspector [Realm](screenshots/cultivation-realm.png) · [Core-route contradiction](screenshots/cultivation-core-contradiction.png) · [Enlarged illustration](screenshots/cultivation-artwork.png) · [Local proposal](screenshots/cultivation-proposed-realm.png)
- Phone [Canvas](screenshots/cultivation-phone-ladder.png) · [Inspector](screenshots/cultivation-phone-inspector.png)
