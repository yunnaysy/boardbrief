/**
 * Vocabulary and default policy for the two board types BoardBrief supports.
 * Everything here is deterministic configuration: no model calls.
 */

export const DECISIONS = ['accept', 'minor', 'major', 'reject'];

/** Higher is more favourable. Used for consensus maths. */
export const DECISION_SCORE = { accept: 4, minor: 3, major: 2, reject: 1 };

export const PROFILES = {
  journal: {
    id: 'journal',
    label: 'Journal editorial board',
    item: 'manuscript',
    itemTitle: 'Manuscript',
    reviewer: 'reviewer',
    reviewerTitle: 'Reviewer',
    board: 'editorial board',
    decisionLabels: {
      accept: 'Accept',
      minor: 'Minor revision',
      major: 'Major revision',
      reject: 'Reject',
    },
  },
  legal: {
    id: 'legal',
    label: 'Legal review team',
    item: 'matter',
    itemTitle: 'Matter',
    reviewer: 'reviewing counsel',
    reviewerTitle: 'Counsel',
    board: 'review committee',
    decisionLabels: {
      accept: 'Approve',
      minor: 'Approve with changes',
      major: 'Revise and resubmit',
      reject: 'Decline',
    },
  },
};

export const DEFAULT_POLICY = {
  /** Reviews needed before a decision is suggested. */
  minReviews: 2,
  /** Days a reviewer has to answer an invitation. */
  responseDays: 7,
  /** Days a reviewer has to submit after accepting. */
  reviewDays: 21,
  /** Flag a review as "due soon" this many days before the due date. */
  dueSoonDays: 3,
  /** Target days from submission to first decision. */
  targetDecisionDays: 60,
  /** Days authors get for a revision. */
  revisionDays: { minor: 14, major: 45 },
  /** Score spread (max - min) that counts as reviewer disagreement. */
  disagreementSpread: 2,
};

export function getProfile(id) {
  return PROFILES[id] || PROFILES.journal;
}

export function mergePolicy(policy) {
  const p = { ...DEFAULT_POLICY, ...(policy || {}) };
  p.revisionDays = { ...DEFAULT_POLICY.revisionDays, ...((policy && policy.revisionDays) || {}) };
  for (const k of ['minReviews', 'responseDays', 'reviewDays', 'dueSoonDays', 'targetDecisionDays', 'disagreementSpread']) {
    const n = Number(p[k]);
    p[k] = Number.isFinite(n) && n >= 0 ? Math.round(n) : DEFAULT_POLICY[k];
  }
  if (p.minReviews < 1) p.minReviews = 1;
  return p;
}

export function decisionLabel(profileId, decision) {
  return getProfile(profileId).decisionLabels[decision] || decision;
}
