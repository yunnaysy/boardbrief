import test from 'node:test';
import assert from 'node:assert/strict';
import { createService } from '../src/service.js';
import { fakeConfluence, fakeGraph, fakeJira, fakeStore } from './fakes.js';

const ISSUES = [
  { key: 'MS-1', summary: 'Village funds and fiscal transparency', status: 'In review', created: '2026-10-01T00:00:00.000Z', projectKey: 'MS' },
  { key: 'MS-2', summary: 'Courts and land disputes', status: 'Submitted', created: '2026-11-20T00:00:00.000Z', projectKey: 'MS' },
];

function setup({ confluenceFail = false, graphData } = {}) {
  let now = '2026-12-01T00:00:00.000Z';
  const store = fakeStore();
  const confluence = fakeConfluence({ fail: confluenceFail });
  const graph = fakeGraph(graphData || {});
  const svc = createService({ store, jira: fakeJira(ISSUES), confluence, graph, clock: () => now });
  return { svc, store, confluence, graph, setNow: (d) => (now = d) };
}

const AUTHORS = [{ name: 'Sri Wahyuni', email: 'sri@usu.ac.id', affiliation: 'Universitas Sumatera Utara', corresponding: true }];

test('end-to-end: setup, reviewers, reviews, suggested decision, letter draft saved to Confluence', async () => {
  const { svc, confluence, setNow } = setup();
  await svc.saveConfig({ venue: 'Jurnal Akuntansi Publik', editorName: 'Dr. Editor', confluenceSpaceKey: 'eo' });
  let v = await svc.view('MS-1');
  assert.equal(v.brief.stage, 'setup');

  v = await svc.saveManuscript('MS-1', { ref: 'JAP-2026-041', authors: AUTHORS, excludedReviewers: ['Rival Reviewer'] });
  assert.equal(v.brief.stage, 'inviting');
  assert.equal(v.brief.ref, 'JAP-2026-041');

  const a = await svc.addReviewer('MS-1', { name: 'Ana Lim', email: 'ana@nus.edu.sg', affiliation: 'National University of Singapore' });
  assert.deepEqual(a.conflicts, []);
  const b = await svc.addReviewer('MS-1', { name: 'Rina Putri', email: 'rina@usu.ac.id', affiliation: 'Universitas Sumatera Utara' });
  assert.equal(b.conflicts.length, 2, 'same affiliation + same domain flagged on add');
  await assert.rejects(svc.addReviewer('MS-1', { name: 'ana lim' }), /already on this round/);

  const [ra, rb] = b.record.reviewers;
  await svc.setReviewerStatus('MS-1', ra.id, 'accepted');
  v = await svc.setReviewerStatus('MS-1', rb.id, 'accepted');
  assert.equal(v.brief.stage, 'review');
  await assert.rejects(svc.setReviewerStatus('MS-1', ra.id, 'declined'), /cannot move/);

  setNow('2026-12-10T00:00:00.000Z');
  await svc.setReviewerStatus('MS-1', ra.id, 'submitted', { recommendation: 'minor', commentsToAuthor: 'Report the sample size in the abstract.', confidentialComments: 'Possibly salami slicing.' });
  v = await svc.setReviewerStatus('MS-1', rb.id, 'submitted', { recommendation: 'major', commentsToAuthor: 'The model needs a robustness check.' });
  assert.equal(v.brief.stage, 'ready');
  assert.equal(v.brief.consensus.suggested, 'major');

  const draft = await svc.draftLetter('MS-1');
  assert.equal(draft.decision, 'major');
  assert.equal(draft.agreesWithSuggestion, true);
  assert.doesNotMatch(draft.text, /salami|Ana Lim|Rina/);
  assert.match(draft.text, /JAP-2026-041/);

  const d = await svc.recordDecision('MS-1', { decision: 'major', by: { accountId: 'me', name: 'Editor Me' } });
  assert.equal(d.brief.stage, 'decided');
  assert.equal(d.page.id, '101');
  assert.equal(confluence.pages[0].spaceKey, 'EO');
  assert.match(confluence.pages[0].title, /Decision on your manuscript JAP-2026-041: Major revision/);
  assert.equal(d.record.decisions[0].overrodeSuggestion, false);

  // Revision round: submitted reviewers are re-invited, the old round is archived.
  const r2 = await svc.startNextRound('MS-1');
  assert.equal(r2.record.round, 2);
  assert.equal(r2.record.reviewers.length, 2);
  assert.ok(r2.record.reviewers.every((r) => r.status === 'invited' && !r.recommendation));
  assert.equal(r2.record.rounds[0].decision, 'major');
  assert.notEqual(r2.brief.stage, 'decided');
  await assert.rejects(svc.startNextRound('MS-1'), /Record a decision/);
});

test('decision still recorded when Confluence fails, with a clear error', async () => {
  const { svc } = setup({ confluenceFail: true });
  await svc.saveConfig({ confluenceSpaceKey: 'EO' });
  await svc.saveManuscript('MS-2', { authors: AUTHORS });
  const r = await svc.recordDecision('MS-2', { decision: 'reject' });
  assert.match(r.pageError, /not saved to Confluence/);
  assert.equal(r.brief.stage, 'decided');
  await assert.rejects(svc.startNextRound('MS-2'), /final decision/);
});

test('decision without a configured space explains how to fix it', async () => {
  const { svc } = setup();
  await svc.saveManuscript('MS-2', { authors: AUTHORS });
  const r = await svc.recordDecision('MS-2', { decision: 'accept' });
  assert.match(r.pageError, /Set a Confluence space/);
  await assert.rejects(svc.recordDecision('MS-2', { decision: 'perhaps' }), /Choose a decision/);
});

test('board brief lists tracked items, decisions first, and publishes a draft', async () => {
  const { svc, confluence } = setup();
  await svc.saveConfig({ confluenceSpaceKey: 'EO' });
  await svc.saveManuscript('MS-1', { authors: AUTHORS });
  const { board, untracked } = await svc.board('MS');
  assert.equal(board.items.length, 1);
  assert.deepEqual(untracked.map((u) => u.key), ['MS-2']);
  const p = await svc.publishBoard('MS', 'https://x.atlassian.net');
  assert.match(confluence.pages[0].storage, /<table>/);
  assert.equal(p.page.id, '101');
  await assert.rejects(svc.board('bad key'), /Jira project/);
});

test('capacity: Teamwork Graph traversal, board team pick, ranking and exclusions', async () => {
  const graphData = {
    userTeams: () => [{ id: 'ari:team/1', displayName: 'Platform' }, { id: 'ari:team/2', displayName: 'Editorial Board' }],
    teamMembers: ({ teamAri }) =>
      teamAri === 'ari:team/2'
        ? [
            { id: 'ari:cloud:identity::user/u1', accountId: 'u1', name: 'Heavy Hana' },
            { id: 'ari:cloud:identity::user/u2', accountId: 'u2', name: 'Light Lukas' },
            { id: 'ari:cloud:identity::user/u3', accountId: 'u3', name: 'Rival Reviewer' },
          ]
        : [],
    assignedWork: ({ userId }) =>
      userId.endsWith('u1')
        ? [{ summary: 'A', key: 'AA-1', status: { name: 'In progress' } }, { summary: 'B', key: 'AA-2', status: { name: 'To Do' } }, { summary: 'C', key: 'AA-3', status: { name: 'Done' } }]
        : [{ summary: 'D', key: 'BB-1', status: { name: 'Done' } }],
  };
  const { svc, graph } = setup({ graphData });
  await svc.saveManuscript('MS-1', { authors: AUTHORS, excludedReviewers: ['Rival Reviewer'] });
  const r = await svc.capacity('MS-1', 'me');
  assert.equal(r.team.name, 'Editorial Board');
  assert.deepEqual(r.suggestions.map((s) => [s.name, s.openItems]), [['Light Lukas', 0], ['Heavy Hana', 2]]);
  assert.equal(r.skipped[0].name, 'Rival Reviewer');
  assert.equal(graph.calls[0].vars.userId, 'ari:cloud:identity::user/me');
});

test('capacity explains when no board team is found or graph fails', async () => {
  const { svc } = setup({ graphData: { userTeams: () => [{ id: 't', displayName: 'Ops' }] } });
  const r = await svc.capacity('MS-1', 'me');
  assert.equal(r.suggestions.length, 0);
  assert.match(r.notes[0], /No editorial board/);
  const { svc: s2 } = setup({ graphData: {} });
  const r2 = await s2.capacity('MS-1', 'me');
  assert.match(r2.notes[0], /could not read your teams/);
});

test('capacity still ranks members when assigned work fails', async () => {
  const graphData = {
    userTeams: () => [{ id: 'ari:team/2', displayName: 'Editorial Board' }],
    teamMembers: () => [
      { id: 'ari:cloud:identity::user/u1', accountId: 'u1', name: 'Heavy Hana' },
      { id: 'ari:cloud:identity::user/u2', accountId: 'u2', name: 'Light Lukas' },
    ],
    assignedWork: ({ userId }) =>
      userId.endsWith('u1')
        ? { error: "ValidationError: Field 'title' in type 'JiraWorkItem' is undefined" }
        : [{ summary: 'Only this', status: { name: 'To Do' } }],
  };
  const { svc } = setup({ graphData });
  await svc.saveManuscript('MS-1', { authors: AUTHORS });
  const r = await svc.capacity('MS-1', 'me');
  assert.deepEqual(r.suggestions.map((s) => s.name), ['Light Lukas', 'Heavy Hana']);
  assert.equal(r.suggestions[0].openItems, 1);
  assert.equal(r.suggestions[1].workloadUnknown, true);
  assert.match(r.suggestions[1].reason, /could not be read/);
  assert.match(r.notes.join(' '), /Heavy Hana/);
});

test('resolveProjectKey uses config, then unique BoardBrief data, and never a hardcoded key', async () => {
  const { svc } = setup();
  let r = await svc.resolveProjectKey('');
  assert.match(r.error, /I need a Jira project key/);
  assert.equal(r.key, undefined);

  r = await svc.resolveProjectKey('msb');
  assert.equal(r.key, 'MSB');
  assert.equal(r.source, 'hint');

  await svc.saveConfig({ jiraProjectKey: 'msb' });
  r = await svc.resolveProjectKey('');
  assert.equal(r.key, 'MSB');
  assert.equal(r.source, 'config');

  const { svc: s2 } = setup();
  await s2.saveManuscript('MS-1', { authors: AUTHORS });
  r = await s2.resolveProjectKey('');
  assert.equal(r.key, 'MS');
  assert.equal(r.source, 'data');

  const issues = [
    { key: 'MS-1', summary: 'A', status: 'In review', created: '2026-10-01T00:00:00.000Z', projectKey: 'MS' },
    { key: 'JR-1', summary: 'B', status: 'Submitted', created: '2026-11-20T00:00:00.000Z', projectKey: 'JR' },
  ];
  const { createService } = await import('../src/service.js');
  const { fakeConfluence, fakeGraph, fakeJira, fakeStore } = await import('./fakes.js');
  const s3 = createService({ store: fakeStore(), jira: fakeJira(issues), confluence: fakeConfluence(), graph: fakeGraph({}), clock: () => '2026-12-01T00:00:00.000Z' });
  await s3.saveManuscript('MS-1', { authors: AUTHORS });
  await s3.saveManuscript('JR-1', { authors: AUTHORS });
  r = await s3.resolveProjectKey('');
  assert.match(r.error, /MS, JR|JR, MS/);
  assert.deepEqual(r.projects.sort(), ['JR', 'MS']);
  r = await s3.resolveProjectKey('JR');
  assert.equal(r.key, 'JR');
});

test('guards: bad issue key, removing a submitted review', async () => {
  const { svc } = setup();
  await assert.rejects(svc.view('not-a-key'), /Open BoardBrief/);
  await svc.saveManuscript('MS-1', { authors: AUTHORS });
  const { record } = await svc.addReviewer('MS-1', { name: 'X' });
  const id = record.reviewers[0].id;
  await svc.setReviewerStatus('MS-1', id, 'accepted');
  await svc.setReviewerStatus('MS-1', id, 'submitted', { recommendation: 'accept' });
  await assert.rejects(svc.removeReviewer('MS-1', id), /cannot be removed/);
});

test('agent brief payload is compact and has no confidential comments', async () => {
  const { svc } = setup();
  await svc.saveManuscript('MS-1', { authors: AUTHORS });
  const { record } = await svc.addReviewer('MS-1', { name: 'X' });
  const id = record.reviewers[0].id;
  await svc.setReviewerStatus('MS-1', id, 'accepted');
  await svc.setReviewerStatus('MS-1', id, 'submitted', { recommendation: 'accept', confidentialComments: 'TOP SECRET' });
  const a = await svc.agentBrief('MS-1');
  const s = JSON.stringify(a);
  assert.ok(!s.includes('TOP SECRET'));
  assert.ok(s.length < 5000);
  assert.equal(a.reviewers[0].recommendation, 'Accept');
});

test('sample loader creates work items and replays a realistic history, shifted to today', async () => {
  const issues = [];
  const { createService: cs } = await import('../src/service.js');
  const store = fakeStore();
  const svc = cs({ store, jira: fakeJira(issues), confluence: fakeConfluence(), graph: fakeGraph({}), clock: () => '2027-01-10T03:00:00.000Z' });
  await svc.saveConfig({ venue: 'My Real Journal' });
  const r = await svc.loadSample('JR');
  assert.equal(r.created.length, 4);
  assert.match(issues[0].summary, /\(sample\)$/);
  const stages = Object.fromEntries(r.board.items.map((b) => [b.key, b.stage]));
  assert.equal(stages[r.created[0]], 'ready');
  assert.equal(stages[r.created[1]], 'review');
  assert.equal(stages[r.created[2]], 'inviting');
  assert.deepEqual(r.untracked.map((u) => u.key), [r.created[3]]);
  const ms1 = r.board.items.find((b) => b.key === r.created[0]);
  assert.equal(ms1.daysOpen, 96, 'history is shifted so days-open matches the original story');
  const cfg = await svc.getConfig();
  assert.equal(cfg.venue, 'My Real Journal', 'existing settings are not overwritten');
  assert.equal(cfg.jiraProjectKey, 'JR', 'sample loader records the project as the default');
});
