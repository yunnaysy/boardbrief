# BoardBrief concept, refined against the Codegeist 2026 rules

Checked on 7 Dec 2026 against https://codegeist2026.devpost.com/rules and /resources.

## Category and bonus

- **Category: Apps for Specialized Industries.** The rules' text: "Give experts in healthcare, finance, manufacturing, automotive, or other fields the context to do their best work. Turn insider knowledge into solutions built for your world." Academic publishing is a specialised field with its own process (peer review, COPE-style conflict rules, decision letters). Legal is named under Business Teams, so the **journal profile leads** and legal is a second profile, not the pitch.
- **Bonus to select: Best apps with Teamwork Graph integration** ("consumes data from the Teamwork Graph API"). A submission can win one grand prize plus one bonus. Yunay's other entry, Stillpoint, already targets Best Agents (Rovo), so BoardBrief takes the Teamwork Graph bonus to avoid competing with itself. BoardBrief still includes `rovo:agent` and `rovo:mcp`, so Atlassian can reassign it.
- **Multiple submissions** are allowed if "unique and substantially different". Stillpoint = decisions and open questions for business-team work items with a Confluence brief byline. BoardBrief = peer-review workflow: reviewer roster, deadlines, conflict screening, recommendation consensus, decision letters, revision rounds, board agenda, Teamwork Graph capacity. Different users, data model, surfaces and bonus.

## Judging criteria (equally weighted) and how the build answers each

| Criterion | Design answer |
| --- | --- |
| Technological implementation ("not a shallow wrapper or a single hardcoded demo path") | Real state machine, policy engine, conflict screen, consensus rules, template letters, Confluence drafts, Teamwork Graph traversal with paging and rate-limit handling; 25 automated tests; works on any project, not one demo item. |
| Design ("complete, coherent product experience") | One panel with five tabs, one project page, consistent glass/charcoal UI, light and dark theme, empty states, errors shown in place, a sample-data loader for first run. |
| Potential impact ("specific case for a real problem for a real audience") | Editorial offices chase reviewers by email and copy reviewer comments into letters by hand. Founder story: Yunay prepares and submits journal manuscripts for authors and sees the editor side every week. |
| Innovation | Peer review inside Jira with a rule-based, explainable decision suggestion and a Teamwork-Graph "who has capacity" check; no LLM text in letters, which matters for academic integrity. |
| Presentation | Under-3-minute video: problem in 20 s, live demo end to end on the demo site, Rovo chat, Teamwork Graph, close. |

## $0 constraints respected

- Free Forge developer space and the free Codegeist demo site (Rovo Enterprise included).
- No Forge LLM API calls. No paid Atlassian plan. No Marketplace listing (that bonus is not targeted).
