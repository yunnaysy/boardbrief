/**
 * Fictional sample data for the demo site and the local preview.
 * Every name, journal and manuscript here is invented.
 */
export const SAMPLE_CONFIG = {
  profile: 'journal',
  venue: 'Journal of Public Sector Accounting (sample)',
  editorName: 'Handling Editor, JPSA (sample)',
  confluenceSpaceKey: 'EO1',
  policy: { minReviews: 2, responseDays: 7, reviewDays: 21, targetDecisionDays: 60 },
};

export const SAMPLE_ISSUES = [
  { key: 'MS-1', summary: 'Village fund transparency and local audit findings in North Sumatra', created: '2026-09-02T02:00:00.000Z' },
  { key: 'MS-2', summary: 'Accrual accounting adoption in Indonesian regional governments', created: '2026-10-14T02:00:00.000Z' },
  { key: 'MS-3', summary: 'Zakat institutions and disclosure quality: a mixed-methods study', created: '2026-11-03T02:00:00.000Z' },
  { key: 'MS-4', summary: 'Public procurement e-catalogues and price efficiency', created: '2026-11-28T02:00:00.000Z' },
];

/**
 * Steps replayed through the real service (so the demo exercises real code).
 * `at` is the clock for each step.
 */
export const SAMPLE_SCRIPT = [
  // MS-1: two reviews in, they disagree by one step -> ready, suggested Major revision
  { at: '2026-09-03', issue: 'MS-1', op: 'saveManuscript', args: { ref: 'JPSA-2026-118', authors: [{ name: 'Dewi Lestari', email: 'dewi.lestari@example.ac.id', affiliation: 'Universitas Contoh Medan', corresponding: true }, { name: 'Arif Nugroho', affiliation: 'Universitas Contoh Medan' }] } },
  { at: '2026-09-04', issue: 'MS-1', op: 'addReviewer', args: { name: 'Dr. Maya Hartono', email: 'maya.h@example.edu.sg', affiliation: 'Example University Singapore', expertise: 'Public sector audit' } },
  { at: '2026-09-04', issue: 'MS-1', op: 'addReviewer', args: { name: 'Prof. Daniel Reyes', email: 'd.reyes@example.edu.ph', affiliation: 'Example State University Manila', expertise: 'Fiscal decentralisation' } },
  { at: '2026-09-06', issue: 'MS-1', op: 'accept', reviewer: 0 },
  { at: '2026-09-08', issue: 'MS-1', op: 'accept', reviewer: 1 },
  { at: '2026-09-25', issue: 'MS-1', op: 'submit', reviewer: 0, extra: { recommendation: 'minor', commentsToAuthor: 'The audit-finding index is clear. Please report how many villages were dropped for missing reports, and add the 2025 data to Table 3.', confidentialComments: 'Solid paper; the sample attrition worries me a little.' } },
  { at: '2026-09-28', issue: 'MS-1', op: 'submit', reviewer: 1, extra: { recommendation: 'major', commentsToAuthor: 'The causal claim in Section 5 needs a robustness check (for example, district fixed effects). The literature review should engage with recent work on village fund capture.' } },
  // MS-2: one reviewer overdue, one in progress, one with a possible conflict
  { at: '2026-10-15', issue: 'MS-2', op: 'saveManuscript', args: { ref: 'JPSA-2026-131', authors: [{ name: 'Rudi Hartanto', email: 'rudi@example-univ.ac.id', affiliation: 'Example Institute of Technology Bandung', corresponding: true }], excludedReviewers: ['Dr. Lina Wijaya'] } },
  { at: '2026-10-16', issue: 'MS-2', op: 'addReviewer', args: { name: 'Dr. Sarah Okafor', email: 's.okafor@example.ac.uk', affiliation: 'Example University London' } },
  { at: '2026-10-16', issue: 'MS-2', op: 'addReviewer', args: { name: 'Dr. Bima Saputra', email: 'bima@example-univ.ac.id', affiliation: 'Example Institute of Technology Bandung' } },
  { at: '2026-10-18', issue: 'MS-2', op: 'accept', reviewer: 0 },
  { at: '2026-11-20', issue: 'MS-2', op: 'accept', reviewer: 1 },
  // MS-3: invitations out, one silent, one declined
  { at: '2026-11-04', issue: 'MS-3', op: 'saveManuscript', args: { ref: 'JPSA-2026-150', authors: [{ name: 'Nur Aisyah', affiliation: 'Example Islamic University Jakarta', corresponding: true }] } },
  { at: '2026-11-05', issue: 'MS-3', op: 'addReviewer', args: { name: 'Dr. Omar Haddad', affiliation: 'Example University Amman' } },
  { at: '2026-11-05', issue: 'MS-3', op: 'addReviewer', args: { name: 'Dr. Fatimah Zahra', affiliation: 'Example University Kuala Lumpur' } },
  { at: '2026-11-09', issue: 'MS-3', op: 'decline', reviewer: 1 },
  // MS-4: just submitted, needs setup (no authors yet)
];

/** Board members for the Teamwork Graph fake in the preview. */
export const SAMPLE_TEAM = {
  teams: [{ id: 'ari:cloud:identity::team/sample-eb', displayName: 'Editorial Board (sample)' }],
  members: [
    { id: 'ari:cloud:identity::user/s1', accountId: 's1', name: 'Dr. Maya Hartono', open: 4 },
    { id: 'ari:cloud:identity::user/s2', accountId: 's2', name: 'Dr. Lina Wijaya', open: 0 },
    { id: 'ari:cloud:identity::user/s3', accountId: 's3', name: 'Dr. Kevin Tan', open: 1 },
    { id: 'ari:cloud:identity::user/s4', accountId: 's4', name: 'Dr. Ayu Pratiwi', open: 3 },
  ],
};

export const SAMPLE_BASE = '2026-12-07T03:00:00.000Z';

/**
 * Replay the sample script through a real service.
 * @param makeService (clockFn) => service
 * @param keyMap old sample key -> real Jira key
 * @param shiftMs added to every sample timestamp (keeps the story "current")
 */
export async function replaySample({ makeService, store, keyMap = {}, shiftMs = 0 }) {
  let cur = SAMPLE_BASE;
  const svc = makeService(() => cur);
  const at = (d) => new Date(Date.parse(`${d}T03:00:00.000Z`) + shiftMs).toISOString();
  const k = (key) => keyMap[key] || key;
  for (const step of SAMPLE_SCRIPT) {
    cur = at(step.at);
    const key = k(step.issue);
    const rec = (await store.get(`ms:${key}`)) || { reviewers: [] };
    const rid = step.reviewer != null ? rec.reviewers[step.reviewer]?.id : null;
    if (step.op === 'saveManuscript') {
      const issue = SAMPLE_ISSUES.find((i) => i.key === step.issue);
      await svc.saveManuscript(key, { ...step.args, submittedAt: new Date(Date.parse(issue.created) + shiftMs).toISOString() });
    } else if (step.op === 'addReviewer') await svc.addReviewer(key, step.args);
    else if (step.op === 'accept') await svc.setReviewerStatus(key, rid, 'accepted');
    else if (step.op === 'decline') await svc.setReviewerStatus(key, rid, 'declined');
    else if (step.op === 'submit') await svc.setReviewerStatus(key, rid, 'submitted', step.extra);
  }
}
