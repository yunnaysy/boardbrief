# Devpost submission draft: BoardBrief

Fill in the bracketed items before submitting. Do not submit until the installation link and video are tested.

- **Project name:** BoardBrief
- **Tagline (max 200 chars):** Peer review, briefed in one screen. Reviewer status, conflict checks, a rule-based suggested decision and the decision letter, inside Jira and Confluence, with a Rovo agent.
- **Category:** Apps for Specialized Industries
- **Bonus prize:** Best apps with Teamwork Graph integration
- **Installation link:** [paste from developer console → Distribution → Start sharing]
- **Video (YouTube, public):** [URL]
- **Repository:** [https://github.com/yunnaysy/boardbrief]
- **Built with:** forge, jira, confluence, rovo, teamwork-graph, rovo-mcp, react, vite, javascript, node.js

## Inspiration

I prepare and submit journal manuscripts for authors, so I see what happens on the editor's side every week: reviewer invitations that nobody answers, reviews that come in weeks late, two reviewers who disagree, and an editor who copies comments into a decision letter by hand. Many editorial offices and legal teams already track this work in Jira, but Jira does not know what a reviewer is, when a review is late, or what the board should decide. BoardBrief gives them that context.

## What it does

BoardBrief turns a Jira work item into a manuscript (or a legal matter) with a review process:

- **Reviewer roster with live state.** Invite, accept, decline, withdraw, log a review. Each reviewer shows "No response", "Due soon" or "Overdue" from policy deadlines you set.
- **Conflict-of-interest screen.** Flags a reviewer who is an author, a recent co-author, excluded by the authors, at the same institution, or on the same institutional email domain.
- **Suggested decision with reasons.** Once enough reviews are in, BoardBrief suggests the cautious middle of the recommendations, flags strong disagreement, and explains its reasoning in plain sentences. The editor decides and can override; the override is recorded.
- **Decision letters.** One click drafts the Accept, Minor revision, Major revision or Reject letter from templates, with reviewer comments anonymised as Reviewer 1 and Reviewer 2 and the revision deadline filled in. Confidential comments to the editor never appear. The letter is saved as a Confluence **draft**, with missing fields highlighted.
- **Revision rounds.** After a revision decision, start round 2 with the same reviewers re-invited.
- **Board brief.** A Jira project page builds the board meeting agenda: items ready for decision first, then items at risk, with overdue reviews and possible conflicts counted. Save it to Confluence as a draft.
- **Who has capacity?** Teamwork Graph finds your editorial board team, its members and each member's open Jira work, and ranks who can take the next review, skipping people already on the manuscript or with a conflict.
- **Rovo agent.** Ask "Brief me on this manuscript", "What is on the agenda for the board meeting?", "Draft the decision letter" or "Who on the board has capacity to review?". The same tools are available to MCP clients.
- **Legal profile.** Switch to "Legal review team" and the same engine speaks in matters, counsel, Approve / Approve with changes / Revise and resubmit / Decline.

## How we built it

- **Forge** app with a `jira:issuePanel` and a `jira:projectPage` (Custom UI, React + Vite), a `rovo:agent` with four GET actions, and a `rovo:mcp` module exposing the same actions.
- **Teamwork Graph API** (curated queries `atlassianUserInTeams`, `atlassianTeamMembers`, `atlassianUserAssignedJiraWorkItems`) called with `requestTeamworkGraph` as the signed-in user, with named operations, paging, and retries that only fire on rate limits. Assigned work items are read with official `JiraWorkItem` fields (`summary`, `key`, `status`), not the outdated `title` example from the curated-queries page.
- **Forge KVS** stores the review record per work item; **Jira REST** (as the user) reads work items; **Confluence REST v2** saves letters and agendas as drafts.
- **No LLM calls.** All logic is deterministic and lives in pure modules (`src/core`) behind an injected service, which is why it has 25 automated tests, including an end-to-end review cycle and the Teamwork Graph traversal with fakes.
- One app installation covers Jira and Confluence (`app.compatibility`), so storage and the Rovo agent are shared.

## Challenges we ran into

- **Teamwork Graph failures that look like success.** A query without a `company_operation` name returns HTTP 200 with an error, and a missing scope returns an empty list. BoardBrief names every operation, treats "data and no errors" as the only success, and tells the user when a read failed instead of showing an empty board. The curated-queries example still selects `title` on `JiraWorkItem`, but the official object type exposes `summary`; selecting `title` is a ValidationError. Capacity still lists team members if a workload query fails.
- **Raw Cypher is not available to new apps**, so the capacity feature had to be designed around curated queries.
- **Keeping AI out of the letters.** Decision letters affect careers and contracts. We chose templates plus reviewer text over generated prose, so every sentence can be traced.
- **Confidentiality.** Confidential comments must never leak into anything an author or an agent can see; tests check the letter, the agenda and the agent payload for it.

## Accomplishments that we're proud of

- A full peer-review cycle (invite → review → suggestion → letter → revision round) that runs inside Jira with no new tool to learn.
- A conflict screen that catches "Faculty of Law, Universitas Sumatera Utara" vs "Universitas Sumatera Utara" and "Surname, Given" names.
- A sample loader, so anyone can see a realistic editorial board in under a minute.

## What we learned

Teamwork Graph is most useful when it answers a question the product cannot answer alone. Here, that is "who has time", which Jira knows across projects and BoardBrief does not.

## What's next for BoardBrief

- Reviewer invitation emails through Jira notifications, with accept/decline links.
- Import from OJS (Open Journal Systems) exports.
- Persisted Teamwork Graph queries for expertise matching (reviewers who worked on similar topics).
- Marketplace listing.

## Testing instructions for judges

1. Install with the link above on Jira, then on Confluence for the same site. Use an org-admin account so the Teamwork Graph scopes are granted.
2. Jira → any project (on the official demo site, **MSB** / Journal Manuscripts) → **Apps → Board brief** → **Load sample manuscripts** (creates four fictional work items, labelled "(sample)").
3. Open a work item → **BoardBrief**. In **Settings**, enter a Confluence space key you can edit (on the demo site, **EO1**) and optionally a default Jira project key.
4. "Village fund transparency…" is ready for decision: **Decision → Preview letter → Record decision and save draft**, then open the draft.
5. "Accrual accounting…" shows an overdue reviewer and a possible conflict on the Reviewers tab.
6. Reviewers tab → **Check with Teamwork Graph** lists your board team by workload (you must be in a team whose name contains Editorial, Board, Review or Legal).
7. Rovo chat → **BoardBrief** agent → "Brief me on this manuscript" on a work item, or "What is on the agenda for the board meeting?".

No paid features, keys or external services are needed.
