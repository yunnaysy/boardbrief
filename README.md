# BoardBrief

**Peer review and legal review, briefed in one screen.** BoardBrief is an Atlassian Forge app for journal editorial offices and legal review teams that already run their review work in Jira. It tracks reviewers and their deadlines on each manuscript or matter, screens reviewers for conflicts of interest, turns submitted reviews into a rule-based suggested decision, and drafts the decision letter into Confluence. A Rovo agent answers "brief me on this manuscript" and "who on the board has capacity?" using the same data, and Teamwork Graph supplies the board's real workload.

Built for **Codegeist 2026, Apps for Specialized Industries** (academic publishing and legal).

![Issue panel](docs/screens/preview-ms1.png)

## Who it is for

- **Journal editorial offices.** A managing editor runs dozens of manuscripts, each with two or three external reviewers, invitations that go unanswered, reviews that arrive late, and recommendations that disagree. Most of that lives in email and spreadsheets next to Jira.
- **Legal review teams.** In-house counsel review contracts and policies with the same shape: a matter, two reviewers, a recommendation each, a decision memo. Switch the profile to "Legal review team" and the vocabulary changes (Matter, Counsel, Approve, Approve with changes, Revise and resubmit, Decline).

## What it does

| Surface | What you get |
| --- | --- |
| **Jira issue panel** "BoardBrief" | Stage and one-line headline; reviewer roster with live state (awaiting response, no response, reviewing, due soon, overdue, submitted, declined); conflict-of-interest flags; suggested decision with its reasons; risks and next actions; decision letter preview; decision history and revision rounds. |
| **Jira project page** "Board brief" | The board meeting agenda: items ready for decision first, then items at risk; totals for overdue reviews and possible conflicts; one click to save the agenda as a Confluence draft. "Load sample manuscripts" creates four fictional manuscripts so judges can try it in a minute. |
| **Confluence** | Decision letters and board briefs are saved as **drafts** in a space you choose. Missing fields are highlighted yellow. Nothing is published or sent automatically. |
| **Rovo agent** "BoardBrief" | Four GET actions: `get-manuscript-brief`, `get-board-brief`, `draft-decision-letter`, `find-reviewer-capacity`. The same four are exposed to MCP clients through `rovo:mcp`. |
| **Teamwork Graph** | "Who has capacity?" reads, as the signed-in user, your teams (`atlassianUserInTeams`), your editorial board's members (`atlassianTeamMembers`) and each member's assigned Jira work (`atlassianUserAssignedJiraWorkItems`), then ranks members by open workload and skips anyone already on the item or with a high conflict flag. |

## The rules (deliberately simple and auditable)

- **Reviewer state** comes from the stored status plus the clock: an invitation with no answer after *responseDays* (default 7) is "No response"; an accepted review is "Due soon" within 3 days of its due date (*reviewDays*, default 21, after acceptance) and "Overdue" after it.
- **Suggested decision** = the lower median of submitted recommendations (Accept 4, Minor 3, Major 2, Reject 1), so a 1–1 split rounds to the more cautious option. It needs *minReviews* (default 2). A spread of 2 or more steps is flagged as a split and the agent says "adjudicate or invite a tie-break reviewer". The editor can override; BoardBrief records the override.
- **Conflict screen** flags: reviewer is an author (handles "Surname, Given"), recent co-author, excluded by the authors, same affiliation (distinctive words, so "Faculty of Law, Universitas Sumatera Utara" matches "Universitas Sumatera Utara"), or same non-generic email domain. Flags never block; the editor decides.
- **Letters** are filled from fixed templates per profile and decision. Reviewer comments to the author are included as "Reviewer 1", "Reviewer 2". **Confidential comments to the editor are never included** in letters, board briefs or agent answers. Revision deadlines come from policy (14 days minor, 45 days major).
- **Revision rounds.** After a minor or major revision decision, "Start revision round" archives the round and re-invites the reviewers who submitted.

All policy numbers are editable in the panel's Settings tab.

## No paid AI

BoardBrief does not call the Forge LLM API or any other model. Every sentence it writes is a template line or text a reviewer typed. The only AI is Rovo itself, which you choose to chat with.

## Architecture

```
manifest.yml            jira:issuePanel, jira:projectPage, rovo:agent, rovo:mcp, 4 actions
src/core/               pure, tested logic (no Forge imports)
  profiles.js           journal / legal vocabulary, default policy
  reviewers.js          lifecycle, effective state, validation
  consensus.js          suggested decision and reasons
  coi.js                conflict-of-interest screen
  letters.js            template letters + Confluence storage format
  brief.js              manuscript brief, board agenda, compact agent payload
  capacity.js           workload ranking with exclusions
  twg.js                named Teamwork Graph queries, response interpretation
src/service.js          application service; all side effects injected
src/lib/adapters.js     Forge KVS, Jira REST, Confluence REST v2 (asUser)
src/lib/twgClient.js    requestTeamworkGraph as the user, paging and rate-limit retries
src/index.js            resolver + Rovo action handlers
static/app/             Custom UI (React + Vite): issue panel and board page
static/app/preview/     in-browser mock bridge for a local preview with sample data
test/                   node:test unit and end-to-end service tests
```

Teamwork Graph notes learned the hard way (and handled in `twg.js`): every query needs an operation name of the form `company_operation` or it fails with HTTP 200; a missing scope returns an empty result, not an error; curated queries page at 25; the API runs as the user only. Scopes requested: `read:graph:user:atlassian`, `read:graph:team:atlassian`, `read:graph:issue:jira`, `read:graph:issue-status:jira`.

The Codegeist demo site (https://one-atlas-pmwr.atlassian.net) uses Jira project **MSB** (Journal Manuscripts) and Confluence space **EO1** (Editorial Office). BoardBrief does not hardcode those keys: the Rovo agent uses the current project, the default project in Settings, or a project that already has BoardBrief records.

Teamwork Graph assigned-work queries select official `JiraWorkItem` fields (`id`, `key`, `summary`, `webUrl`, `status { name statusCategory { key } }`). The title-like field is `summary`, not `title`.

## Install and configure (judges)

1. Open the installation link from the Devpost page and install on **Jira**, then on **Confluence** for the same site (one installation; Confluence is needed only to save drafts). Install as an organization admin so the Teamwork Graph scopes are granted.
2. In Jira, open any project (on the demo site, **MSB** / Journal Manuscripts), then **Apps → Board brief** in the project sidebar. Click **Load sample manuscripts**. Four fictional work items are created and their review history is replayed.
3. Open one of the new work items and find **BoardBrief** under the work item's apps. In **Settings**, set a Confluence space key (on the demo site, **EO1**) so letters can be saved as drafts, and optionally a default Jira project key for the Rovo agent.
4. Try: the Brief tab on the "Village fund transparency" item (ready for decision), the Reviewers tab on "Accrual accounting" (overdue reviewer, possible conflict), **Decision → Preview letter → Record decision and save draft**, and **Who has capacity? → Check with Teamwork Graph** (needs a team whose name contains Editorial, Board, Review or Legal that you belong to).
5. In Rovo chat, pick the **BoardBrief** agent and ask "Brief me on this manuscript" from a work item, or "What is on the agenda for the board meeting?" (from the MSB project, or with no project in context so the agent uses the configured default).

## Develop

```bash
npm install && npm --prefix static/app install
npm test                 # unit + service tests (node:test)
npm run build:ui         # Custom UI -> static/app/dist
npm run preview          # local preview with sample data -> preview-dist/
python3 -m http.server 8765 --directory preview-dist   # local preview keys are MS-1…MS-4; live demo uses MSB / EO1
# open /?surface=issue&issue=MS-1 or /?surface=board
forge deploy -e development && forge install --upgrade
```

## Honest limits

- Anyone who can open the work item can open its BoardBrief panel, including confidential comments. Use Jira project permissions to restrict access.
- The capacity ranking is by open Jira workload, not by expertise; it only sees people and work the signed-in user can see.
- Letters are drafts. BoardBrief never emails authors.

## License

MIT. See [LICENSE](LICENSE), [PRIVACY.md](PRIVACY.md) and [TERMS.md](TERMS.md).
