# Cultivation Atlas

Open **Cultivation** in the local Lore Atlas. Qi, Body and Soul each ascend from the bottom of the canvas. Read the connections within a path. Positions are specific to that path.

## Navigate the canvas

- Drag to pan. Use the mouse wheel, a touch pinch or the **−** and **+** buttons to zoom. With the canvas focused, the arrow keys pan and **−** and **+** zoom. Tab to a realm, route or expansion control and press Enter to activate it.
- **Fit all** shows all paths in the current collection. **Fit path** isolates and fits the selected profile’s path, or the first available path when there is no selection. **Reset view** returns to a readable scale near the starting realm. The **Path** menu also lets you choose a path directly.
- Collapse or reopen **Explorer** and **Inspector** independently for more canvas space. Inspecting a realm or route preserves the canvas camera. On a phone, **Back to canvas** returns to the map with the same zoom and pan.
- Choose **Historical & alternative** to see the archived and proposed traditions. The canvas shows Dharma as a profile with unspecified progression and the raw Chaos proposal as a scoped record.

## Inspect the evidence

- Select a realm card to see its nature. Expand inspector sections for development, abilities, limitations, lifespan and associated profiles. Select a card’s **+** to show its substages, thresholds and transitional states. The Inspector can also expand them on the canvas.
- Select a line or its small junction dot to inspect that breakthrough. Solid arrows show advancement. Branches distinguish alternatives, provisional routes, recovery and local proposals. **Break Through** commits Core Formation before trial. **Condense Core** commits only after a passing trial. Both branches remain selectable when Peak Foundation is collapsed.
- Open **Map key** for the route styles and markers. Select a marked realm or route for its evidence and issues. Use **Review issues** to filter the full list or the current path. **Depends on** links to prerequisites and **Needed by** shows the decisions they support. The confirmed latent Soul Mass loss and the open design of birth quality, conversion and recovery have separate records.
- Use the Explorer’s **Lore authority** and **Information visibility** controls to narrow claims, connections, issue markers, illustrations and briefs. Evidence links open the pinned passage. **Sync** flags the affected profiles, routes and issues when a pinned source changes.

## Develop ideas and start a Focus session

1. Use **Attach idea or context** on a realm, substage or transition for a question, replacement description, proposed transformation or related profiles. The idea editor can attach existing characters, factions, events, techniques and relationships.
2. Use **New proposal** to sketch a realm, transitional state, substage or alternative route. A working name or a sentence is enough for a new concept. Give a route a start and destination. **Show local work** displays the proposed nodes and routes. Edit them from the local inspector or Inbox.
3. Add a profile or issue to **Focus**. Use **Focus adjacent realms** on a realm or **Focus path** on a path profile. A shared question can anchor a cross-path session. Open **Focus** to add objectives and notes. Choose **Discussion brief** for the selected item or **Discussion prompts → Current focus** to copy the complete selection.

## Back up the workspace

Cultivation proposals use the same browser-local workspace v3 entities, connections and ideas as the Inbox. Open **Workspace JSON** under Cultivation or Inbox. Choose **All authority levels** and **All recorded knowledge** for a full workspace export. Use the same dialog to restore the file. Focus sessions use **Export notes** in Focus. Keep the normal Atlas browser profile and address, **http://127.0.0.1:4176/**, to reopen local work.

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
- Inspector [Realm](screenshots/cultivation-realm.png) · [Core-route contradiction](screenshots/cultivation-core-contradiction.png) · [Enlarged illustration](screenshots/cultivation-artwork.png) · [Local proposal](screenshots/cultivation-proposed-realm.png)
- Phone [Canvas](screenshots/cultivation-phone-ladder.png) · [Inspector](screenshots/cultivation-phone-inspector.png)
