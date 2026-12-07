# Deploy BoardBrief: exact steps

## Status (7 Dec 2026, evening WIB)

Done, no payment, no new accounts:

- `forge register boardbrief` after Yunay accepted the Developer Terms. App id: `ari:cloud:ecosystem::app/f48ac553-eda7-43b0-ae43-ea33cfa3bc03`
- `forge lint`: no issues. `npm test`: 25 passing.
- `forge deploy -e development`: version **2.1.0**, eligible for Runs on Atlassian. Development install `70d1cf1e-2ca7-4c1e-905e-1d2a263db7a5` is Up-to-date.
- `forge deploy -e production`: version **2.0.0** (first production deploy; environments version independently), eligible for Runs on Atlassian.
- Production installed on the Codegeist demo site https://one-atlas-pmwr.atlassian.net (active until **2027-02-26**):
  - Jira (required) then Confluence, installation `3799a053-3504-4871-886b-339c4f965679`, version 2, Up-to-date.
- The development install is still on the same demo site, so Rovo may list two BoardBrief agents until one is removed.
- Public repo: https://github.com/yunnaysy/boardbrief (MIT).
- 7 Dec 2026 fixes: Teamwork Graph `JiraWorkItem` query now uses official fields (`summary`, `key`, `status`), not `title`; Rovo no longer defaults to project `MS`; docs describe the demo as `MSB` / `EO1`.

Not done from the CLI (the stored Atlassian API token is no longer valid, as flagged before 5 Dec; `forge whoami` still works because the CLI has its own login — do not export `FORGE_API_TOKEN` from the expired env file):

- Creating Jira project `MSB` (Journal Manuscripts) and Confluence space `EO1` (Editorial Office) is done in the browser. The "Editorial Board (sample)" team may still need to be confirmed.
- Loading sample manuscripts (that button runs inside the installed app; Forge KVS cannot be written from outside).
- Distribution / "Start sharing" install link.
- Live checks of the panel, Confluence drafts, Teamwork Graph, and Rovo.

A new API token would unlock further REST setup, but the team, sample loader, Graph consent, and distribution link still need a browser. The demo project is `MSB` and the space is `EO1` — not `MS`/`EO` (`MS` is an unrelated Marketing Services project on the demo site).

## What already exists (from the Stillpoint entry, 28 Nov 2026)

- Atlassian account (Yunay). The Forge CLI on the box is logged in: `forge whoami` succeeded on 7 Dec 2026. Credentials file: `/home/box/agent-data/agents/E3E9FCA3-4A41-4E46-B986-A322994D444F/private/atlassian-forge.env` (never print it).
- Developer Space "Yunay", id `a2a747ef-0f4a-4cf6-b757-dfede68a684a`.
- Codegeist demo site from `forge site provision`: https://one-atlas-pmwr.atlassian.net (Jira, Confluence, JSM, Rovo Enterprise; 90 days from 28 Nov 2026, so until about 26 Feb 2027). Only one demo site per developer; reuse it.
- yunay-dev.atlassian.net (free developer site) has **no Rovo**; use the demo site for anything Rovo.

## Human or browser steps (need Yunay or a signed-in browser)

1. **API token, only if `forge whoami` starts failing.** Browser: https://id.atlassian.com/manage-profile/security/api-tokens → Create API token (name `codegeist26`) → then `forge login` with the Atlassian email and the token. The earlier token was noted as expiring 5 Dec 2026; the CLI still worked on 7 Dec, so check first.
2. **Accept the Forge terms for the new app.** `forge register` shows the Atlassian Developer Terms, Privacy Policy and Forge pricing page and asks "Do you accept?". Yunay must agree (then the CLI can run with `-y`). This is the only legal click. Forge stays $0 inside the free allowance; BoardBrief makes no LLM calls.
3. **Demo-site content (browser, as Yunay):**
   - Jira: the demo project is "Journal Manuscripts", key `MSB` (do not use `MS` — that key belongs to Marketing Services).
   - Confluence: the demo space is "Editorial Office", key `EO1`.
   - Atlassian Home → Teams: create "Editorial Board (sample)" and add Yunay plus 2–3 of the demo site's seeded users.
4. **Teamwork Graph consent.** Install as org admin (Yunay is the demo site's admin). If capacity comes back empty: admin.atlassian.com → Apps → Connected apps → BoardBrief → Permissions → make sure the four `read:graph:*` scopes are on, wait a minute.
5. **Distribution (developer console, browser):** https://developer.atlassian.com/console/myapps/ → BoardBrief → Distribution → **Start sharing**. Fill: app name BoardBrief, vendor Yunay, privacy policy URL = `PRIVACY.md` in the public repo, terms URL = `TERMS.md`, support = repo issues, "Does the app store personal data?" = **Yes** (reviewer and author names/emails). Copy the **installation link** (Jira + Confluence).
6. **Public repository.** Create `github.com/yunnaysy/boardbrief` (public) and push. Not required by the rules but README/LICENSE are expected and it helps judges.
7. **Video.** Record per `docs/VIDEO_SCRIPT.md`, upload to YouTube as **Public**, add captions.
8. **ChatGPT critique** of the description, video and UI (Yunay's rule for contest entries), then apply fixes.
9. **Devpost.** https://codegeist2026.devpost.com/ → Join (if not yet) → Start project → paste `docs/SUBMISSION.md`, installation link, YouTube URL; Category **Apps for Specialized Industries**; bonus **Best apps with Teamwork Graph integration**. Yunay confirms before **Submit**. Deadline **23 Dec 2026, 03:00 WIB** (22 Dec 12:00 PT).

## CLI steps (the box can run these once steps 1–2 are done)

```bash
export FORGE_NON_INTERACTIVE=on
cd /workspace/contests/codegeist2026/boardbrief
npm install && npm --prefix static/app install
npm test
npm run build:ui
forge register boardbrief -s a2a747ef-0f4a-4cf6-b757-dfede68a684a -y --non-interactive   # writes the real app id into manifest.yml
forge lint
forge deploy -e development --non-interactive
forge install --demo-site -p Jira -e development --confirm-scopes --non-interactive
forge install --demo-site -p Confluence -e development --confirm-scopes --non-interactive
forge install list          # expect one row: Jira (required) + Confluence
# when stable, for judges:
forge deploy -e production --non-interactive
```

Then in the browser: Jira `MSB` → Apps → Board brief → Load sample manuscripts → open an MSB item → BoardBrief → Settings: journal name, signer, default project key `MSB`, space key `EO1` → walk through the video script once and take landscape screenshots (chrome cropped) into `docs/screens/`.

## Things to verify live (cannot be tested from the box)

- The issue panel and project page render, and the first `boot` call is under ~3 s.
- Confluence drafts are created from the Jira-side panel (cross-product `asUser().requestConfluence`; needs the Confluence side of the same installation).
- `requestTeamworkGraph` returns teams, members and assigned work on the demo site.
- Rovo lists exactly one BoardBrief agent (one installation) and calls the four actions.
