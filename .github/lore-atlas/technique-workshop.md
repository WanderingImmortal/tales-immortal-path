# Technique Workshop

Open **Workshop** from the Atlas header or **Technique Workshop** in the [Techniques catalogue](techniques.md). Enter a working name or write one sentence in **Author notes**, then save. You can leave the canvas empty. For an existing local technique, Canon, Scripture or inheritance, use **Open in Workshop** in its inspector. On an indexed technique, use **Start working proposal**. The Workshop gives the proposal its own editable profile and links back to the original catalogue entry.

[Minimal draft](screenshots/technique-workshop-blank.png) · [Cultivation method](screenshots/technique-workshop-cultivation.png)

## Build and review a design

- Choose an optional starting layout for a cultivation method, combat technique, body refinement art, soul art or formation. Each layout starts with editable component titles. Add, move or delete the cards as the design develops.
- Add a **Component** and choose a suggested or custom type. Add a **Connection** by choosing its direction, relationship and optional notes. A design can branch, cycle or have disconnected cards. Drag cards to rearrange them. Drag the background or use the arrow keys to pan, and scroll or use the controls to zoom. Open **Components & connections** to select any card or edge. The component inspector offers four movement buttons for keyboard or touch editing.
- Use **Find Atlas evidence** in the component editor to search profiles, local relationships or individual indexed claims. Exact claims show their recorded disposition, truth, in-world visibility and pinned citations. A profile link opens its standard inspector. The indexed starting point of a proposal is also available in **Design details**.
- Use **Link technique** to add an indexed or local technique to the design. Connect those cards in any direction. Open their Workshop designs or inspect their profiles from the card references. For relationships that belong in the wider working world, use **Connect profile** in Design details. It creates an ordinary Atlas workspace relationship.
- Assign **Alternative idea**, **Open question** or **Needs reconciliation** to a component or connection. Mark a component **Unfinished** to surface it and any **Requires** connection that depends on it. The **Review** drawer lists these items, unavailable references and changes reported by source fingerprints or Sync. Select a review item to inspect it. Refresh a pin after reviewing the current evidence. Active Sync findings stay visible.

[Combat design with cost and limits](screenshots/technique-workshop-combat.png) · [Sect legacy](screenshots/technique-workshop-legacy.png) · [Open alternatives](screenshots/technique-workshop-alternatives.png) · [Phone editing](screenshots/technique-workshop-mobile.png)

## Resume, focus and share

Use **Inbox → Designs** to filter designs by development status or current focus. **Design details** contains the author’s original notes, focus control and existing idea controls. You can attach a previously saved idea or write a new one. Add multiple technique profiles to the same Focus session to discuss the related designs together.

**Discussion brief** opens the text for the active design. Change the scope to **Current focus** to bring in other selected designs. The brief includes working notes, the conceptual relationships, attached ideas, review items, and visible indexed evidence with citations. It also supports the Atlas’s optional session notes. **Copy brief** copies text to the clipboard. **Export SVG** saves the visible design with its labels and arrows. It includes the full visible graph even when you have panned or zoomed into part of it.

[Generated brief](screenshots/technique-workshop-brief.png)

## Storage and limits

The Workshop uses the [existing workspace](workspace.md), including its browser storage key and portable JSON. Version 3 adds one design per local technique profile. Designs keep component positions, conceptual edges, authoring states, and references by stable ID. Atlas profiles, ideas, and connections keep their original IDs. Imports of versions 1 and 2 migrate in memory and preserve the existing layouts, proposals, records and fingerprints. The next save writes version 3. Focus keeps its separate session export and can still refer to the same local profile IDs.

Choose **Workspace JSON** with **All authority levels** and **All recorded knowledge** for a complete Workshop backup. Restricted views omit a proposal if its indexed starting point is hidden. If a component references restricted or unavailable evidence, those views omit the component and its connections. Full backups preserve unresolved IDs so they can be repaired after an index change. Authority and visibility filters apply to structured links. Review your own free text before sharing.

The review reports explicit authoring states, dependency markers, reference changes and Sync findings. The Atlas has no shared technique rules to use for automatic semantic validation. A design can contain up to 250 components, 1,000 connections and 100 references per component within the existing 2 MB workspace limit. Large diagrams may need zoom or the component list. The local Atlas server is the only entry point. The examples in the screenshots come from disposable browser workspaces.
