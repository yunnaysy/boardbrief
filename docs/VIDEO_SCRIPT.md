# BoardBrief demo video script (target 2:50, hard limit under 5:00)

Rules: public on YouTube; show the app working on Atlassian; no third-party music or trademarks beyond the Atlassian UI being demonstrated; English. Record on the Codegeist demo site with the sample manuscripts loaded. Landscape 1920×1080, browser chrome cropped. Burn in captions or upload an .srt.

| Time | Screen | Voiceover |
| --- | --- | --- |
| 0:00–0:18 | Title card: "BoardBrief — peer review, briefed in one screen" on white, charcoal type. Then a cluttered inbox mock of reviewer reminder emails (own design, no real data). | "A journal editor runs dozens of manuscripts. Each one has reviewers who don't answer, reviews that arrive late, and recommendations that disagree. Most editorial offices track this in email and spreadsheets, even when the rest of their work is in Jira." |
| 0:18–0:30 | Jira project → Apps → Board brief, empty state → click **Load sample manuscripts**. | "BoardBrief is a Forge app for editorial boards and legal review teams. Here I load four fictional manuscripts to show a real review history." |
| 0:30–0:55 | Board brief page: stats row, agenda table. Hover the overdue risk on MSB-2 (Accrual accounting). | "The board brief is the meeting agenda. Items ready for a decision come first, then items at risk. One reviewer is 29 days overdue, and one reviewer may have a conflict of interest. All of it is computed from rules you control, not guessed." |
| 0:55–1:25 | Open the "Accrual accounting" item → BoardBrief panel → Reviewers tab. Point at "Overdue" and "2 possible conflicts" with the explanation line. | "On the work item, BoardBrief shows each reviewer's live state from your deadlines. This reviewer shares an affiliation and an email domain with the author, so BoardBrief flags it. It never blocks; the editor decides." |
| 1:25–1:50 | Click **Check with Teamwork Graph**. Results: team "Editorial Board (sample)", members ranked by open work, one skipped "authors asked not to be reviewed by". Click **Use** on the top member, then **Add as invited**. | "Who has time to review? BoardBrief asks Teamwork Graph for my editorial board team, its members and their open Jira work, and ranks them. It skips anyone the authors excluded or who has a conflict." |
| 1:50–2:20 | Open "Village fund transparency" → Brief tab: Suggested decision "Major revision", reasons. → Decision tab → Preview letter, scroll. Click **Record decision and save draft** → "Open the draft" → Confluence draft page with the letter. | "Two reviews are in: one minor, one major. BoardBrief suggests the cautious middle and says why. The decision letter is filled from a template, with reviewer comments anonymised and the revision deadline set. Confidential comments to the editor never appear. It's saved as a Confluence draft, ready for the editor to read and send." |
| 2:20–2:40 | Rovo chat → BoardBrief agent → "What is on the agenda for the board meeting?" → answer. Then "Who on the board has capacity to review?" → answer. | "The BoardBrief Rovo agent uses the same data. Ask for the board agenda or who has capacity, and it answers from BoardBrief's records, not from guesses. The same tools are available to MCP clients." |
| 2:40–2:50 | Settings tab: switch profile to "Legal review team"; decision chips change to Approve / Approve with changes / Revise and resubmit / Decline. End card: "BoardBrief · Forge · Jira · Confluence · Rovo · Teamwork Graph · No paid AI · Open source (MIT)". | "Switch the profile and the same engine runs legal reviews. BoardBrief: the context editorial boards need, inside the tools they already use." |

## Shot checklist

- [ ] Sample data loaded on the demo site (project **MSB**, space **EO1**); settings: journal name and signer set, default Jira project key **MSB**, Confluence space key **EO1**.
- [ ] A team named "Editorial Board (sample)" exists with 3–4 members, and the recording user is a member.
- [ ] Rovo chat shows the BoardBrief agent and both answers.
- [ ] Every name on screen is fictional and labelled "(sample)".
- [ ] Voiceover: Yunay's own voice is best for Presentation; a TTS voice is allowed by these rules but less personal.
