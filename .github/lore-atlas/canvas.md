# Chronology canvas

Use [Timeline](history.md) to read the source accounts. Open **Canvas** in the [local Atlas](README.md#launch-locally) to try out an ordering. Both views read the same claims and share the history filters. Canvas positions and timing proposals leave the timeline, relationship graph, source documents and game unchanged. Turn on **Show local work** to arrange [local events](workspace.md#try-a-profile-or-connection) alongside indexed events.

## Try a working arrangement

1. Open one of the six eras on the horizontal line. The cards are evenly spaced in the qualitative order from the [author outline](../../docs/ideas/world-timeline-author-spine.md) and the indexed draft material. Dashed outlines mark working eras. Imperial Sky’s approximate length so far is a working anchor from the era account. No amount of space on the canvas represents a date or duration.
2. Use **Expand sequence** or the picker to open a sequence. **Collapse sequence** returns to its parent. **Overview** returns to the era line. **Open placement** includes events without a recorded era or a recorded before/after link. A transition may also appear in two eras. Use **Inspect a card** to locate an event, including one outside the current viewport.
3. In **Arrange**, drag a card, pan the background, use the wheel to zoom or choose **Fit canvas**. Keyboard users can pan with arrows, zoom with + and −, and press Enter on a card to inspect it. Select a moved card to reset its position in this view. Only arrows carry precedence. Vertical position, spacing and left-to-right arrangement of unrelated cards have no historical meaning.
4. In **Propose**, choose an event and an era or choose **Before**, **After** or **Overlaps** and a second event. **Save proposal** adds a local hypothesis. Use these links to try a different order within an era. Dragging always changes appearance only. A new era proposal replaces the previous local era choice for that event. Its original evidence and sequence memberships remain visible. A working move opens the target era.
5. Open **Timing evidence** to inspect source claims. Solid teal arrows show recorded order, dotted blue links show candidates and dashed gold links show proposals. Read overlap labels separately. **Source dispute** identifies a question from the index. **Conflict** identifies a chronology problem. Select the review button to see conflicting paths and citations or remove individual proposals. A conflict remains open until you change the working arrangement or the underlying evidence changes.
6. Shift-select cards or use **Add to focus** in an event profile. In **Discussion prompts**, choose the current canvas, focus or a selected profile. The overview covers all matching events. The brief separates indexed assertions from working proposals and flags unresolved conflicts. It can include existing objectives and notes. Local text may contain unpublished information. **Export SVG** includes the full current drawing with the active filter labels.

## Evidence and checks

The [Phase 4 model](history.md#maintenance) treats approved or documented assertions with asserted relative links as recorded. Canvas uses the same cycle and overlap checks for all active visible accounts and local proposals. A candidate can prompt a conflict and retains its own label. Superseded evidence remains available for inspection. The checks also compare explicit era membership, before/after era bounds and transition ranges along precedence paths, even through an event with no assigned era. Approximate placements remain open. The era outline includes draft material, so all findings require human review.

Sequence membership is a sourced collection that can span eras. Its array order supplies no chronology. Moving a card cannot edit membership. A reversal of sourced sequence order identifies the group and the claims involved. A changed grouping prompts review. The canvas does not evaluate lifespans, cultivation, travel or narrative feasibility.

Region filters limit cards. Constraints can cross regions. Authority and information visibility limit the evidence and available proposals. Check **All authority levels** and **All recorded knowledge** before drawing conclusions about consistency. A clear view only means the checks found no contradictions in the available evidence.

## Persistence and recovery

The [version 2 working layer](workspace.md#back-up-and-review) imports version 1 JSON and keeps scoped layouts and timing proposals alongside local entities, connections and ideas. Each layout stores a stable event ID and coordinates in one era, sequence or open-placement view. Each proposal stores its endpoints, relation and a fingerprint of relevant indexed timing, grouping and evidence revisions. The fingerprint detects changes and confers no authority. The browser saves the workspace separately from focus and notes. It survives a refresh and server restart on the same profile, host and port. Zoom, pan, selection and editing mode are temporary.

Use **Workspace JSON** to move between browsers. For a complete backup choose all regions, all authority and all knowledge. A filtered export includes matching working records only. Import checks the format, version, record types, identifiers, duplicate entries, coordinate bounds and size before asking to replace the **entire** workspace. The 2 MB limit includes up to 3,000 layouts, 500 timing proposals and 2,000 records per new collection. Reset clears all working material including filtered records. Neither operation changes focus notes. Use one editing tab at a time.

Labels come from the current index. New events enter the appropriate views automatically. Redirects resolve at display time. Missing references remain in the full backup for review. Changed claim or sequence evidence and relevant [Sync](maintenance.md) review findings flag affected proposals. Review the owning sources and explicitly remove or resubmit a proposal after checking it. Unavailable Git history and unobserved draft changes limit what Sync can detect.

## Screenshots

The last two examples use a temporary browser session. Neither the example placement nor the deliberately reversed cascade order is an author decision.

[Overview](screenshots/canvas-global.png) · [Dao Wars](screenshots/canvas-era.png) · [Dustbone sequence](screenshots/canvas-sequence.png) · [Proposed placement](screenshots/canvas-placement.png) · [Ordering conflict](screenshots/canvas-conflict.png)
