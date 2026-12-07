import { DECISIONS } from './profiles.js';
import { addDays, daysBetween, toMs } from './time.js';

/** Stored status values, in lifecycle order. */
export const STATUSES = ['invited', 'accepted', 'declined', 'submitted', 'withdrawn'];

/** Allowed transitions. "submitted" is final; withdrawn can be re-invited. */
const TRANSITIONS = {
  invited: ['accepted', 'declined', 'withdrawn'],
  accepted: ['submitted', 'withdrawn'],
  declined: ['invited'],
  withdrawn: ['invited'],
  submitted: [],
};

export function canTransition(from, to) {
  return (TRANSITIONS[from] || []).includes(to);
}

export function cleanText(value, max = 2000) {
  if (value == null) return '';
  return String(value).replace(/\u0000/g, '').trim().slice(0, max);
}

let counter = 0;
export function newId(prefix = 'r') {
  counter = (counter + 1) % 1e6;
  return `${prefix}${Date.now().toString(36)}${counter.toString(36)}`;
}

/** Normalise reviewer input from the UI or an action. Throws on invalid input. */
export function makeReviewer(input, now, policy) {
  const name = cleanText(input?.name, 120);
  if (!name) throw new Error('A reviewer needs a name.');
  const email = cleanText(input?.email, 200).toLowerCase();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error(`"${email}" is not a valid email address.`);
  return {
    id: input?.id || newId(),
    name,
    email,
    affiliation: cleanText(input?.affiliation, 200),
    accountId: cleanText(input?.accountId, 128) || null,
    expertise: cleanText(input?.expertise, 200),
    recentCoauthors: Array.isArray(input?.recentCoauthors)
      ? input.recentCoauthors.map((s) => cleanText(s, 120)).filter(Boolean).slice(0, 50)
      : [],
    status: 'invited',
    invitedAt: new Date(toMs(now)).toISOString(),
    respondedAt: null,
    dueAt: null,
    submittedAt: null,
    recommendation: null,
    commentsToAuthor: '',
    confidentialComments: '',
    responseDays: policy.responseDays,
  };
}

/** Apply a status change and keep timestamps consistent. Returns a new object. */
export function transition(reviewer, to, now, policy, extra = {}) {
  if (!STATUSES.includes(to)) throw new Error(`Unknown reviewer status "${to}".`);
  if (!canTransition(reviewer.status, to)) {
    throw new Error(`A reviewer who is ${reviewer.status} cannot move to ${to}.`);
  }
  const at = new Date(toMs(now)).toISOString();
  const next = { ...reviewer, status: to };
  if (to === 'accepted') {
    next.respondedAt = at;
    next.dueAt = extra.dueAt && toMs(extra.dueAt) ? new Date(toMs(extra.dueAt)).toISOString() : addDays(at, policy.reviewDays);
  } else if (to === 'declined') {
    next.respondedAt = at;
    next.declineReason = cleanText(extra.reason, 300);
  } else if (to === 'invited') {
    Object.assign(next, { invitedAt: at, respondedAt: null, dueAt: null, submittedAt: null, recommendation: null });
  } else if (to === 'submitted') {
    const rec = extra.recommendation;
    if (!DECISIONS.includes(rec)) throw new Error('A submitted review needs a recommendation: accept, minor, major or reject.');
    next.recommendation = rec;
    next.submittedAt = at;
    next.commentsToAuthor = cleanText(extra.commentsToAuthor, 8000);
    next.confidentialComments = cleanText(extra.confidentialComments, 4000);
  }
  return next;
}

/**
 * Effective state, computed from stored status and the clock:
 * awaiting-response | no-response | in-progress | due-soon | overdue | submitted | declined | withdrawn
 */
export function reviewerState(reviewer, now, policy) {
  const s = reviewer.status;
  if (s === 'submitted' || s === 'declined' || s === 'withdrawn') {
    return { state: s, daysLate: 0, daysLeft: null };
  }
  if (s === 'invited') {
    const waited = daysBetween(reviewer.invitedAt, now) ?? 0;
    const limit = reviewer.responseDays ?? policy.responseDays;
    return waited > limit
      ? { state: 'no-response', daysLate: waited - limit, daysLeft: null, waited }
      : { state: 'awaiting-response', daysLate: 0, daysLeft: limit - waited, waited };
  }
  // accepted
  const left = daysBetween(now, reviewer.dueAt);
  if (left == null) return { state: 'in-progress', daysLate: 0, daysLeft: null };
  if (left < 0) return { state: 'overdue', daysLate: -left, daysLeft: left };
  if (left <= policy.dueSoonDays) return { state: 'due-soon', daysLate: 0, daysLeft: left };
  return { state: 'in-progress', daysLate: 0, daysLeft: left };
}

export const STATE_LABEL = {
  'awaiting-response': 'Awaiting response',
  'no-response': 'No response',
  'in-progress': 'Reviewing',
  'due-soon': 'Due soon',
  overdue: 'Overdue',
  submitted: 'Submitted',
  declined: 'Declined',
  withdrawn: 'Withdrawn',
};

/** Counts per effective state, plus active (still expected to deliver). */
export function summarizeReviewers(reviewers, now, policy) {
  const counts = Object.fromEntries(Object.keys(STATE_LABEL).map((k) => [k, 0]));
  for (const r of reviewers || []) counts[reviewerState(r, now, policy).state] += 1;
  const active = counts['awaiting-response'] + counts['no-response'] + counts['in-progress'] + counts['due-soon'] + counts.overdue;
  const committed = counts['in-progress'] + counts['due-soon'] + counts.overdue + counts.submitted;
  return { counts, active, committed, submitted: counts.submitted, total: (reviewers || []).length };
}
