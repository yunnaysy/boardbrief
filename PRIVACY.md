# BoardBrief privacy notice

BoardBrief is a Forge app. It runs on Atlassian's infrastructure ("Runs on Atlassian") and sends no data to any server outside Atlassian.

**What it stores.** For each Jira work item where someone uses the BoardBrief panel, it stores in Forge storage (app-scoped key-value storage on the customer's site): author names, emails and affiliations typed in by an editor; reviewer names, emails, affiliations and expertise; review status and dates; recommendations; comments to the author; confidential comments to the editor; and the decisions recorded. It also stores the board settings (profile, journal or team name, signer name, Confluence space key, policy numbers).

**What it reads.** Jira work items (summary, status, created date) and, as the signed-in user, Teamwork Graph data about the user's teams, team members and their assigned Jira work items, only to rank reviewer capacity. That Teamwork Graph data is not stored.

**What it writes.** Draft Confluence pages (decision letters and board briefs) in the space an admin configures, and, only when someone clicks "Load sample manuscripts", four fictional Jira work items.

**Who can see it.** Anyone who can open the work item in Jira can open the BoardBrief panel, including confidential comments. Restrict the Jira project to the editorial office or legal team. Confidential comments are never included in letters, board briefs or Rovo agent answers.

**Deletion.** Forge storage belongs to the app's installation on the site, and Atlassian handles its retention after the app is uninstalled (see the Forge storage documentation). Removing a reviewer in the panel deletes that reviewer's entry. Confluence drafts and sample work items stay until someone deletes them.

**No AI processing by BoardBrief.** BoardBrief does not call any language model. If you chat with the BoardBrief agent in Rovo, Rovo's own terms apply to that chat.

Contact: open an issue in the project repository.
