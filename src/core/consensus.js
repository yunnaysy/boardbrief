import { DECISION_SCORE, decisionLabel } from './profiles.js';

const BY_SCORE = Object.fromEntries(Object.entries(DECISION_SCORE).map(([k, v]) => [v, k]));

/**
 * Turn submitted recommendations into a suggested decision with reasons.
 * Rule set (documented in the README, deliberately simple and auditable):
 *  1. Fewer than policy.minReviews submitted -> not ready.
 *  2. Suggested decision = the lower median score (the more cautious middle).
 *  3. Spread >= policy.disagreementSpread -> flagged disagreement; recommend adjudication.
 *  4. Unanimous -> high agreement.
 */
export function consensus(reviewers, policy, profileId = 'journal') {
  const recs = (reviewers || [])
    .filter((r) => r.status === 'submitted' && DECISION_SCORE[r.recommendation])
    .map((r) => r.recommendation);
  const counts = { accept: 0, minor: 0, major: 0, reject: 0 };
  for (const r of recs) counts[r] += 1;
  const need = Math.max(0, policy.minReviews - recs.length);
  if (recs.length === 0) {
    return { ready: false, need, counts, suggested: null, agreement: 'none', disagreement: false, spread: 0, reasons: ['No reviews submitted yet.'] };
  }
  const scores = recs.map((r) => DECISION_SCORE[r]).sort((a, b) => a - b);
  const lowerMedian = scores[Math.floor((scores.length - 1) / 2)];
  const spread = scores[scores.length - 1] - scores[0];
  const unanimous = spread === 0;
  const disagreement = spread >= policy.disagreementSpread;
  const suggested = BY_SCORE[lowerMedian];
  const label = (d) => decisionLabel(profileId, d);
  const reasons = [];
  const tally = Object.entries(counts)
    .filter(([, n]) => n > 0)
    .map(([d, n]) => `${n} × ${label(d)}`)
    .join(', ');
  reasons.push(`Submitted: ${tally}.`);
  if (need > 0) reasons.push(`Policy needs ${policy.minReviews} reviews; ${need} more to go.`);
  if (unanimous) reasons.push('All reviewers agree.');
  else reasons.push(`Suggested decision is the cautious middle of the recommendations (${label(suggested)}).`);
  if (disagreement) {
    reasons.push(`Reviewers are ${spread} steps apart (${label(BY_SCORE[scores[scores.length - 1]])} vs ${label(BY_SCORE[scores[0]])}). Ask the handling editor to adjudicate or invite one more reviewer.`);
  }
  return {
    ready: need === 0,
    need,
    counts,
    suggested,
    agreement: unanimous ? 'unanimous' : disagreement ? 'split' : 'mixed',
    disagreement,
    spread,
    reasons,
  };
}
