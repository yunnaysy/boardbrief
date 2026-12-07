import test from 'node:test';
import assert from 'node:assert/strict';
import { mergePolicy } from '../src/core/profiles.js';
import { makeReviewer, reviewerState, transition, summarizeReviewers, canTransition } from '../src/core/reviewers.js';
import { consensus } from '../src/core/consensus.js';
import { checkConflicts, sameAffiliation } from '../src/core/coi.js';
import { draftLetter } from '../src/core/letters.js';
import { manuscriptBrief, boardBrief, boardBriefStorage, briefForAgent } from '../src/core/brief.js';
import { rankCapacity } from '../src/core/capacity.js';
import { connection, interpret, isOpenItem, namedQuery, pickBoardTeam, userAri, workItemLabel } from '../src/core/twg.js';
import { addDays, daysBetween, formatDate } from '../src/core/time.js';

const policy = mergePolicy({});
const T0 = '2026-12-01T00:00:00.000Z';

function submitted(name, rec, comments = '') {
  let r = makeReviewer({ name }, T0, policy);
  r = transition(r, 'accepted', T0, policy);
  return transition(r, 'submitted', addDays(T0, 5), policy, { recommendation: rec, commentsToAuthor: comments, confidentialComments: 'SECRET NOTE' });
}

test('time helpers', () => {
  assert.equal(daysBetween(T0, addDays(T0, 10)), 10);
  assert.equal(formatDate('2027-01-12T10:00:00Z'), '12 January 2027');
  assert.equal(daysBetween(null, T0), null);
});

test('policy merge clamps bad values and keeps defaults', () => {
  const p = mergePolicy({ minReviews: 0, responseDays: 'x', revisionDays: { minor: 10 } });
  assert.equal(p.minReviews, 1);
  assert.equal(p.responseDays, 7);
  assert.deepEqual(p.revisionDays, { minor: 10, major: 45 });
});

test('reviewer lifecycle and effective state', () => {
  const r = makeReviewer({ name: 'Dr. Ana Lim', email: 'ana@uni.edu' }, T0, policy);
  assert.equal(reviewerState(r, addDays(T0, 3), policy).state, 'awaiting-response');
  assert.equal(reviewerState(r, addDays(T0, 9), policy).state, 'no-response');
  const a = transition(r, 'accepted', addDays(T0, 1), policy);
  assert.equal(daysBetween(a.respondedAt, a.dueAt), 21);
  assert.equal(reviewerState(a, addDays(T0, 10), policy).state, 'in-progress');
  assert.equal(reviewerState(a, addDays(T0, 20), policy).state, 'due-soon');
  const late = reviewerState(a, addDays(T0, 25), policy);
  assert.equal(late.state, 'overdue');
  assert.equal(late.daysLate, 3);
  assert.throws(() => transition(a, 'submitted', T0, policy, {}), /recommendation/);
  const s = transition(a, 'submitted', addDays(T0, 12), policy, { recommendation: 'minor' });
  assert.equal(reviewerState(s, addDays(T0, 40), policy).state, 'submitted');
  assert.throws(() => transition(s, 'withdrawn', T0, policy), /cannot move/);
  assert.equal(canTransition('declined', 'invited'), true);
});

test('reviewer input validation', () => {
  assert.throws(() => makeReviewer({ name: '' }, T0, policy), /name/);
  assert.throws(() => makeReviewer({ name: 'X', email: 'nope' }, T0, policy), /valid email/);
});

test('summary counts committed reviewers', () => {
  const rs = [submitted('A', 'accept'), transition(makeReviewer({ name: 'B' }, T0, policy), 'accepted', T0, policy), makeReviewer({ name: 'C' }, T0, policy)];
  const s = summarizeReviewers(rs, addDays(T0, 2), policy);
  assert.equal(s.committed, 2);
  assert.equal(s.submitted, 1);
  assert.equal(s.active, 2);
});

test('consensus: not ready, unanimous, cautious middle, split', () => {
  assert.equal(consensus([], policy).ready, false);
  const one = consensus([submitted('A', 'accept')], policy);
  assert.equal(one.ready, false);
  assert.equal(one.need, 1);
  const two = consensus([submitted('A', 'minor'), submitted('B', 'minor')], policy);
  assert.equal(two.ready, true);
  assert.equal(two.suggested, 'minor');
  assert.equal(two.agreement, 'unanimous');
  const mixed = consensus([submitted('A', 'accept'), submitted('B', 'minor')], policy);
  assert.equal(mixed.suggested, 'minor', 'lower median of 2 is the more cautious');
  assert.equal(mixed.disagreement, false);
  const split = consensus([submitted('A', 'accept'), submitted('B', 'reject'), submitted('C', 'minor')], policy);
  assert.equal(split.suggested, 'minor');
  assert.equal(split.disagreement, true);
  assert.match(split.reasons.join(' '), /adjudicate/);
  const legal = consensus([submitted('A', 'major'), submitted('B', 'major')], policy, 'legal');
  assert.match(legal.reasons[0], /Revise and resubmit/);
});

test('conflict of interest screen', () => {
  assert.equal(sameAffiliation('Universitas Sumatera Utara', 'Faculty of Law, Universitas Sumatera Utara'), true);
  assert.equal(sameAffiliation('University of Melbourne', 'University of Sydney'), false);
  const ms = {
    authors: [{ name: 'Sri Wahyuni', email: 'sri@usu.ac.id', affiliation: 'Universitas Sumatera Utara' }],
    excludedReviewers: ['Budi Santoso'],
  };
  assert.equal(checkConflicts({ name: 'Ana Lim', email: 'ana@nus.edu.sg', affiliation: 'National University of Singapore' }, ms).clear, true);
  const same = checkConflicts({ name: 'Rina', email: 'rina@usu.ac.id', affiliation: 'USU, Universitas Sumatera Utara' }, ms);
  assert.deepEqual(same.flags.map((f) => f.code).sort(), ['same-affiliation', 'same-email-domain']);
  assert.equal(checkConflicts({ name: 'Rina', email: 'rina@gmail.com' }, { authors: [{ name: 'X', email: 'x@gmail.com' }] }).clear, true, 'generic domains are not a conflict');
  assert.equal(checkConflicts({ name: 'Wahyuni, Sri' }, ms).flags[0].code, 'is-author');
  assert.equal(checkConflicts({ name: 'budi santoso' }, ms).flags[0].code, 'author-excluded');
  assert.equal(checkConflicts({ name: 'Lee', recentCoauthors: ['Sri  Wahyuni'] }, ms).flags[0].code, 'recent-coauthor');
});

test('decision letter: anonymised, no confidential text, deadline, missing fields', () => {
  const reviewers = [submitted('Dr. Ana Lim', 'major', 'Clarify the sampling frame.'), submitted('Prof. Ben', 'minor', 'Fix Table 2.')];
  const l = draftLetter({
    decision: 'major',
    manuscript: { title: 'Fiscal decentralisation and village funds', ref: 'MS-7', authors: [{ name: 'Sri Wahyuni', corresponding: true }] },
    reviewers,
    config: { profile: 'journal', venue: 'Journal of Public Finance', editorName: '' },
    policy,
    now: T0,
  });
  assert.match(l.text, /Dear Sri Wahyuni/);
  assert.match(l.text, /Reviewer 1:\nClarify the sampling frame\./);
  assert.match(l.text, /Reviewer 2:\nFix Table 2\./);
  assert.doesNotMatch(l.text, /Ana Lim|Prof\. Ben|SECRET NOTE/);
  assert.match(l.text, /by 15 January 2027/);
  assert.deepEqual(l.missing, ['editor']);
  assert.match(l.storage, /background-color: rgb\(255,240,179\)/);
  assert.match(l.subject, /Major revision/);
  assert.throws(() => draftLetter({ decision: 'maybe', manuscript: {}, reviewers: [], config: {}, policy, now: T0 }), /Choose a decision/);
});

test('legal profile letter uses legal vocabulary and escapes XML', () => {
  const l = draftLetter({
    decision: 'minor',
    manuscript: { title: 'Vendor MSA <Acme & Co>', ref: 'LEG-3', authors: [{ name: 'Procurement' }] },
    reviewers: [submitted('Counsel A', 'minor', 'Cap liability at 12 months of fees.')],
    config: { profile: 'legal', venue: 'Legal Ops', editorName: 'Head of Legal' },
    policy,
    now: T0,
  });
  assert.match(l.subject, /Approve with changes/);
  assert.match(l.text, /Counsel 1:/);
  assert.match(l.storage, /&lt;Acme &amp; Co&gt;/);
  assert.equal(l.missing.length, 0);
});

test('manuscript brief: stages, risks and next actions', () => {
  const issue = { key: 'MS-7', summary: 'Village funds', created: '2026-09-01T00:00:00Z' };
  const config = { profile: 'journal' };
  const setup = manuscriptBrief({ manuscript: { authors: [] }, reviewers: [], decisions: [] }, issue, config, T0);
  assert.equal(setup.stage, 'setup');
  const authors = [{ name: 'Sri Wahyuni', email: 'sri@usu.ac.id', affiliation: 'Universitas Sumatera Utara' }];
  const invited = makeReviewer({ name: 'Silent Sam' }, '2026-11-01T00:00:00Z', policy);
  const late = transition(makeReviewer({ name: 'Late Lee', affiliation: 'Universitas Sumatera Utara' }, '2026-10-01T00:00:00Z', policy), 'accepted', '2026-10-02T00:00:00Z', policy);
  const b = manuscriptBrief({ manuscript: { authors }, reviewers: [invited, late], decisions: [] }, issue, config, T0);
  assert.equal(b.stage, 'inviting');
  assert.ok(b.risks.some((r) => /overdue/.test(r.text)));
  assert.ok(b.risks.some((r) => /not answered/.test(r.text)));
  assert.ok(b.risks.some((r) => /Possible conflict/.test(r.text)));
  assert.ok(b.risks.some((r) => /target to first decision/.test(r.text)));
  assert.ok(b.actions.some((a) => /Invite 1 more reviewer/.test(a)));
  const ready = manuscriptBrief({ manuscript: { authors }, reviewers: [submitted('A', 'minor'), submitted('B', 'accept')], decisions: [] }, issue, config, T0);
  assert.equal(ready.stage, 'ready');
  assert.match(ready.headline, /Suggested: Minor revision/);
  assert.match(ready.actions.at(-1), /Draft the Minor revision letter/);
  const agent = briefForAgent(ready);
  assert.equal(agent.suggestedDecision, 'Minor revision');
  assert.ok(!JSON.stringify(agent).includes('SECRET NOTE'), 'agent payload never carries confidential comments');
});

test('board brief sorts decisions first and writes storage format', () => {
  const authors = [{ name: 'A' }];
  const cfg = { profile: 'journal' };
  const b1 = manuscriptBrief({ manuscript: { authors }, reviewers: [], decisions: [] }, { key: 'MS-1', summary: 'One', created: T0 }, cfg, T0);
  const b2 = manuscriptBrief({ manuscript: { authors }, reviewers: [submitted('A', 'accept'), submitted('B', 'accept')], decisions: [] }, { key: 'MS-2', summary: 'Two & <b>', created: T0 }, cfg, T0);
  const board = boardBrief([b1, b2], cfg, T0);
  assert.equal(board.items[0].key, 'MS-2');
  assert.equal(board.totals.ready, 1);
  assert.equal(board.title, 'Editorial board brief, 1 December 2026');
  const html = boardBriefStorage(board, 'https://x.atlassian.net');
  assert.match(html, /href="https:\/\/x\.atlassian\.net\/browse\/MS-2"/);
  assert.match(html, /Two &amp; &lt;b&gt;/);
});

test('capacity ranking skips taken and conflicted members', () => {
  const ms = { authors: [{ name: 'Sri Wahyuni', affiliation: 'Universitas Sumatera Utara' }], excludedReviewers: ['Busy Bea'] };
  const members = [
    { accountId: 'a', name: 'Busy Bea', openItems: 0 },
    { accountId: 'b', name: 'Carl', openItems: 7 },
    { accountId: 'c', name: 'Dina', openItems: 2, affiliation: 'Universitas Sumatera Utara' },
    { accountId: 'd', name: 'Eko', openItems: 2 },
    { accountId: 'e', name: 'Sri Wahyuni', openItems: 1 },
  ];
  const r = rankCapacity(members, ms, [{ name: 'Carl' }]);
  assert.deepEqual(r.suggestions.map((s) => s.name), ['Eko', 'Dina']);
  assert.match(r.suggestions[0].reason, /lightest load/);
  assert.deepEqual(r.skipped.map((s) => s.name).sort(), ['Busy Bea', 'Carl', 'Sri Wahyuni']);
});

test('capacity ranking keeps members whose workload could not be read', () => {
  const r = rankCapacity(
    [
      { accountId: 'a', name: 'Known Kim', openItems: 2 },
      { accountId: 'b', name: 'Unknown Uma', workloadUnknown: true },
    ],
    { authors: [], excludedReviewers: [] },
  );
  assert.deepEqual(r.suggestions.map((s) => [s.name, s.workloadUnknown, s.reason.split(' ')[0]]), [
    ['Known Kim', false, '2'],
    ['Unknown Uma', true, 'open'],
  ]);
});

test('teamwork graph helpers', () => {
  const q = namedQuery('teamMembers');
  assert.equal(q.operationName, 'boardbrief_teamMembers');
  assert.match(q.query, /^query boardbrief_teamMembers\(/);
  assert.match(q.operationName, /^[a-z]{3,}_[A-Za-z]{4,}$/);
  assert.throws(() => namedQuery('nope'));
  assert.equal(userAri('712020:abc'), 'ari:cloud:identity::user/712020:abc');
  assert.equal(interpret({ data: { x: 1 } }).ok, true);
  const opErr = interpret({ data: null, errors: [{ message: 'You must set an operation name', extensions: { classification: 'DataFetchingException' } }] });
  assert.equal(opErr.ok, false);
  assert.equal(opErr.transient, false);
  assert.equal(interpret({ errors: [{ message: 'RATE_LIMIT_EXCEEDED' }] }).transient, true);
  assert.equal(interpret({}).error, 'no-data');
  const c = connection({ atlassianTeamMembers: { edges: [{ node: { id: 'u1' } }, { node: null }], pageInfo: { hasNextPage: true, endCursor: 'c1' } } });
  assert.equal(c.nodes.length, 1);
  assert.equal(c.endCursor, 'c1');
  const assigned = namedQuery('assignedWork');
  assert.match(assigned.query, /\bsummary\b/);
  assert.doesNotMatch(assigned.query, /\btitle\b/);
  assert.equal(workItemLabel({ summary: 'Village funds', key: 'MSB-1' }), 'Village funds');
  assert.equal(workItemLabel({ key: 'MSB-1' }), 'MSB-1');
  assert.equal(isOpenItem({ status: { name: 'Done' } }), false);
  assert.equal(isOpenItem({ status: { name: 'In review' } }), true);
  assert.equal(isOpenItem({ status: { name: 'In Progress', statusCategory: { key: 'done' } } }), false);
  assert.equal(isOpenItem({ status: { name: 'To Do', statusCategory: { key: 'new' } } }), true);
  const teams = [{ id: 't1', displayName: 'Marketing' }, { id: 't2', displayName: 'Editorial Board' }];
  assert.equal(pickBoardTeam(teams, '').id, 't2');
  assert.equal(pickBoardTeam(teams, 't1').id, 't1');
  assert.equal(pickBoardTeam([{ id: 'x', displayName: 'Ops' }], ''), null);
});
