# Maintain the Lore Atlas

The Atlas indexes claims for navigation. Record creative decisions and their
approval in the owning notes. The Atlas keeps the evidence revision, authority,
historical scope, and in-world audience of each assertion. Runtime registry
findings concern implementation evidence. Local notes remain on the author’s
device. [Design Authority Map](../../docs/design-authority.md) · [System reconciliation](../../docs/system-reconciliation.md)

## Check a checkout

Run from the repository root. The sync command uses Node.js and local Git.

```sh
node .github/lore-atlas/sync.mjs
node .github/lore-atlas/sync.mjs --base origin/main
node .github/lore-atlas/sync.mjs --json
```

The first command uses the recorded Phase 2 checkpoint for coverage and claim
changes. During a PR, use `--base` with its base ref or commit for a tighter
comparison. Each source is still checked against **its own immutable revision**.
The report gives the checked-out commit, index fingerprint, current and indexed
source locations, directly cited IDs, and adjacent claims to inspect. Adjacent
relationships and events may need review even when their own citations still
resolve. Working-tree edits are included. The report cannot tell whether your
checkout is behind GitHub until you fetch.

The **Sync** button runs the same local read-only comparison and shows when it
finished. Open a linked profile from a review finding or expand **Evidence
revisions**. The CLI additionally gives complete ID lists and finding IDs for
agent handoffs. For batches of claim additions or supersessions, the `--json`
output lists each affected ID in `indexChanges`. The check is read-only.

| Finding | Policy |
| --- | --- |
| Structural | Invalid schema, conflicting IDs, broken internal relationships, malformed evidence, or a confirmed broken immutable locator fail validation. |
| Review | Changed passages, removed documents, ambiguous locations, draft lifecycle changes, or changed scoped runtime records need review. The existing index and its evidence stay readable. |
| Unavailable | The commit or current draft state is missing locally. Obtain the relevant source or record the access limit. A shallow or offline checkout alone does not fail validation. |
| Informational | Unique relocation, an observed changed draft head, and claim additions or supersessions are visible in the report. Unrelated prose changes are noted on the affected source row. |
| Coverage | Changed uncited topic notes are candidates for future indexing. The [coverage report](coverage.md) describes what the index represents and where it is partial. |

## Update the index in a relevant PR

1. Locate the owning sections and their existing Atlas records. Run the sync
   report against the PR base. Limit registry review to the records associated
   with the change.
2. Record new approvals and corrections in the owning notes. Preserve proposals,
   abandoned alternatives, conflicting sources, and intentionally open mysteries
   using the existing decision and reconciliation process.
3. Follow cited and adjacent claims to related profiles, allegiances, events,
   places, and dependencies. Edit `atlas.json` for the affected slice. Keep
   stable entity IDs through display-name changes. For an approved identity
   redirect retain the old ID with `redirectTo`. A removed ID remains visible
   as unavailable in an existing focus until the author removes it or it returns.
4. Add a new pinned source record for new evidence. Retain older source records
   for claims still citing them. For a replacement claim preserve the old claim
   where useful, set its disposition to `superseded`, and use `supersedes` on
   the replacement. Keep proposals provisional after merge unless the approval
   itself is recorded. Use `deliberate_mystery` for intentionally held facts and
   `development_gap` for undeveloped fields.
5. Run schema validation and the sync report. When a registry difference has been
   reviewed, advance the baseline revision on the affected watch. Split a watch
   group first when its entries require separate review dates. A watch records
   implementation scope and does not establish a lore claim.
6. In the PR handoff identify the owning sections, indexed changes and unresolved
   or deferred dependencies. Record an intentionally postponed active review
   finding in `maintenance.json` with its report ID, affected scope and reason.

An example deferral has this shape:

```json
{
  "finding": "evidence-changed:0123456789abcdef",
  "scope": "Tianjing siege claims and the associated chronology",
  "reason": "Compare the two chronicle accounts with the author before updating the index."
}
```

The matching finding remains visible as deferred. A different change gets a new
finding ID. Remove the entry after reconciliation. Structural failures cannot be
deferred. Keep the author’s decision record in the owning note and use the PR
for its review handoff. Unrelated gameplay PRs only run the shared automated
checks.

```sh
npm ci --ignore-scripts
node .github/lore-atlas/validate.mjs
node --test .github/lore-atlas/sync.test.mjs
node .github/lore-atlas/check-browser.mjs
```

CI runs those checks and the PR-scoped report. Structural failures exit
nonzero. Editorial review, availability and coverage findings remain actionable
in the logs with a successful report exit.

## Review historical timing

Inspect **Timeline** and Sync when changing event chronology or adding a sourced historical sequence. A relative cycle, or overlap that competes with precedence, yields a review finding with the relevant claims and evidence. Keep unresolved alternatives with their original authority and audience. Collection membership and qualified era placement use the existing IDs and source pins. [Timeline metadata and review](history.md#maintenance)

## Refresh a draft explicitly

The normal check uses local refs and the last explicitly observed PR metadata.
It labels draft lifecycle status unknown until observed. Draft metadata includes
the observation time. No GitHub request is needed to launch or check the Atlas.

```sh
node .github/lore-atlas/sync.mjs --refresh-drafts
git fetch origin refs/pull/238/head:refs/remotes/origin/pr/238
node .github/lore-atlas/sync.mjs
```

The first command uses `gh` when available and writes an ignored local
observation file. It can see a changed head, merge, closure, or unavailable
metadata. The fetch is a separate, optional action to obtain the current draft
files for passage comparison. Substitute the referenced PR number when needed.
Reading or fetching a draft does not change its PR. To review an older missing
pin, obtain the recorded commit from a repository or archive that still has it.
The tool reports the source as unavailable until its content can be checked.

## Current limits

The comparison follows exact quoted passages, unique headings and Git rename
evidence. A rewritten or ambiguous passage needs a person to locate and
interpret its current counterpart. Coverage hints use changed files under
`docs/ideas/`, without judging which other documents contain new lore. Registry
checks read declared static entries in `maintenance.json` and supported runtime
external IDs. They do not execute game code or prove behavior. Draft status is
only as recent as the last explicit refresh.
