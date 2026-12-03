# Phone playtest shell

| Field | Value |
| --- | --- |
| Status | Approved direction, first playable implementation |
| Updated | 2026-11-27 |
| Roadmap | [Mobile UI/UX audit](../audits/mobile-ui-ux-audit.md) · [Phase 1 interaction fixes](https://github.com/WanderingImmortal/tales-immortal-path/pull/264) · [Phase 2 navigation](https://github.com/WanderingImmortal/tales-immortal-path/pull/265) |

## Approved shell direction

The developer approved a world-focused phone shell for Phase 3. This replaces the September prototype's action-group dock and sheets in opt-in phone mode. The rollout remains opt-in through **Settings → Phone playtest layout** or `?phone=1`. The preference is saved per browser and the regular layout remains the default.

| Destination | Role |
| --- | --- |
| World | Default workspace. Current location, surroundings, map, travel entry points, local actions, sect and faction interfaces. |
| Cultivation | Existing cultivation actions, Three Refinements and the chambers, techniques and cultivation lessons. |
| Character | Personal attributes, standing, known people, quests and life history through the existing diary. |
| Inventory | Existing equipment, travel kit, possessions, resources and associated item actions. |
| More | Settings, playtest tools and secondary utilities. |

- A compact identity header, calendar, current activity, event log and labelled navigation stay visible across workspace changes. The workspace owns its own scroll and retains it while the player uses another workspace.
- The calendar reports the current world date and whether time is paused, running or held. Its controls use the existing clock. Committed activities retain their existing progress, cancellation and settlement rules.
- The event log opens compact. Players can expand it for more history or minimise it to an unread count. Those choices last across workspace switches. A player reading older events keeps their place when the log grows.
- The [Phase 2 navigation principles](escape-key-overlay-navigation.md#approved-navigation-principles) apply to temporary surfaces above a workspace. Back follows overlay steps and restores the opener. A protected decision blocks workspace selection for as long as it requires attention.
- The dark, muted-gold palette and existing typography carry forward. This phase aims for playable 320 × 568 and 390 × 844 portrait layouts and usable 844 × 390 landscape.

## Implemented behavior

[`phone-playtest.js`](../../phone-playtest.js) moves the existing game controls into five named workspace regions. The DOM nodes carry their original listeners. Turning off the preference returns them to their original positions. Inventory uses the same content renderer and item actions as the regular inventory dialog. In phone mode the primary navigation can enter it directly and temporary interfaces keep their usual rules.

The workspace selection, per-workspace scroll and log presentation are session UI state. The log shares the same game history and shows the newest entry first when the player is at the top. When the player scrolls away from the top, the mobile renderer keeps the first visible entry in place across new events. Minimising keeps the reading position, and reopening clears the unread count and restores the previous size. Reading position can move if the oldest visible entry ages out of the existing 100-entry history.

The shell uses a bounded layout with independent workspace and log regions. In short landscape the log is beside the workspace. Phone Back and Escape use the shared overlay stack. Workspace changes leave the world clock free to run under its existing rules. Existing dialogs, chambers and combat screens retain their own presentation.

## Provisional playtest decisions

- The navigation uses temporary monochrome line icons and short English labels. A setting-specific iconography pass will establish final symbols, treatment and any subsequent emoji changes.
- The calendar presents numbered years, months and weeks derived from the current world clock. Era names and date conventions remain open. Personal age remains separate in the identity header.
- The first pass groups sect and faction actions under World, diary and known people under Character, and pill, Alchemy and Forge shortcuts under Inventory. Playtest whether those placements and the Cultivate launcher are easy to find before making the layout the default.
- Compact log height, the expanded share of portrait space and landscape column widths are first-pass choices. Review the balance with long event entries, dense late-game saves and phone text enlargement before rollout.
- Device Safari and Android Chrome, screen readers and browser chrome interactions still need hands-on verification. Browser or OS Back and the default phone rollout remain separate decisions.

See [Phase 3 screenshot evidence](../audits/mobile-ui-ux-audit/phase-3/README.md) for the five destinations and log states.
