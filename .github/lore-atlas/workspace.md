# Worldbuilding workspace

[Launch the developer Atlas](README.md#launch-locally) and use the same browser profile, host and port on your next visit. The examples below use invented material in a temporary browser. Only the existing author review process can change the lore.

## Capture an idea

- Choose **+ Idea** in any view. Write a thought and save. An empty attachment list puts it in the general workspace.
- Choose **Attach idea** in an inspector to start with that item. On a graph, select a connection label or line to inspect it. You can also use **Inspect relationship & ideas** in a profile. For a historical sequence, open it in Timeline or Canvas and choose **Sequence ideas & notes**.
- Search by name or relationship label to add more attachments. Select **Attach visible focus items** to add the current selection. Use **×** to detach an item. **Copy to Inbox** on a focus note opens a separate editable copy and leaves the original in the session.

[Attached idea](screenshots/workspace-attached.png)

## Try a profile or connection

**+ Entity** needs a working name and type. You can add a description, an indexed region or an era. Use a connection for a tentative affiliation. The graph marks local profiles with a dashed gold border and a LOCAL label. **Show local work** opts into this layer for the current visit. Creating or mapping a proposal also turns it on.

Choose **Connect from here** on a profile and select another graph node, or use **+ Connection** and pick two profiles. Write your own label, optionally add an arrow and explanation, then save. Select the label to inspect it, edit the connection, add an idea or include it in Focus. A specific relationship filter shows indexed predicates only. Use **All relationships** for exploratory connections. **Show on graph** brings the endpoints together even when a large collection spans pages.

For local events and agreements, use **Open on canvas**. The [chronology canvas](canvas.md) includes these cards in Open placement and in their tagged era. The era tag helps find a card. Use **Propose timing** to test an era or order against the visible evidence. Local eras do not extend the indexed era order. The historical timeline, sourced sequence memberships, evidence and authority labels stay unchanged.

[Entity editor](screenshots/workspace-entity.png) · [Working connection](screenshots/workspace-graph.png)

## Return and discuss

**Inbox** lists ideas, entities, connections and [technique designs](technique-workshop.md). Filter ideas by status, entity, era, region or current focus. The filters include relationship endpoints and sequence members. Select a row to read the full text and follow its links. Edit an idea to move it between Parked, Ready for discussion, In development, Resolved and Discarded. Each status is a local label. Deletion requires confirmation and keeps references in other records for review.

Choose **Discussion brief** in the inspector for one item, or add items to **Focus** and choose **Discussion prompts → Current focus**. Review the working proposals, source-backed claims with their dispositions, open questions, citations, timing constraints and relevant conflict warnings. You can omit the separate focus objectives and notes. **Copy brief** only copies text. Review it for unpublished material before sharing.

[Development inbox](screenshots/workspace-inbox.png) · [Discussion handoff](screenshots/workspace-brief.png)

## Back up and review

1. For a **complete** backup, open Inbox, set **All authority levels** and **All recorded knowledge** in Explore, then choose **Workspace JSON → Export working JSON**. Canvas also offers this command and requires **All regions** for a full export. Inbox list filters and the graph display toggle do not limit backups. A filtered file may omit records and is unsuitable for full recovery.
2. Keep backups private. Information visibility limits indexed evidence and attached items. It cannot infer secrets in free text. Focus, objectives and session notes keep their original separate export.
3. Import validates the file before asking to replace the **entire** local workspace. Export first and use one editing tab at a time. An unreadable saved workspace blocks ordinary edits. Keep the original stored value before resetting or importing.
4. Check **Review** rows and [Sync](maintenance.md) after updating the index. References resolve through redirects at display time. Missing or filtered references can hide dependent items until you select all authority and knowledge. Inspect the current evidence and edit the affected record to repair links or renew its reference fingerprint. An active Sync finding continues to warn. No automatic rewrite or approval occurs.

Version 3 uses the Phase 4B storage key and reads earlier version 1 and 2 backups. Migration preserves layouts, timing proposals, provisional entities, connections, ideas, and their original IDs and fingerprints. The next save writes version 3, including [technique designs](technique-workshop.md#storage-and-limits). A reference fingerprint detects changes to linked records and evidence revisions. The chronology checks have the [same limits as the canvas](canvas.md#evidence-and-checks). Files are limited to 2 MB, 3,000 layouts, 500 timing proposals and 2,000 entries per local collection. Names and labels allow 100 characters, descriptions and ideas allow 20,000, and each idea allows 100 attachments.
