import { checkConflicts } from './coi.js';
import { consensus } from './consensus.js';
import { decisionLabel, getProfile, mergePolicy } from './profiles.js';
import { reviewerState, STATE_LABEL, summarizeReviewers } from './reviewers.js';
import { daysBetween, formatDate } from './time.js';
import { escapeXml } from './letters.js';

export const STAGES = {
  setup: 'Needs setup',
  inviting: 'Finding reviewers',
  review: 'Under review',
  ready: 'Ready for decision',
  decided: 'Decided',
};

/** Severity order for sorting the board agenda. */
const STAGE_PRIORITY = { ready: 0, review: 1, inviting: 2, setup: 3, decided: 4 };

/**
 * One-screen brief for a manuscript or matter.
 * @param record {manuscript, reviewers, decisions}
 * @param issue {key, summary, status, created}
 */
export function manuscriptBrief(record, issue, config, now) {
  const policy = mergePolicy(config?.policy);
  const profileId = getProfile(config?.profile).id;
  const profile = getProfile(profileId);
  const manuscript = { ...(record?.manuscript || {}) };
  manuscript.title = manuscript.title || issue?.summary || '';
  manuscript.ref = manuscript.ref || issue?.key || '';
  const reviewers = record?.reviewers || [];
  const decisions = record?.decisions || [];
  const latestDecision = decisions.length ? decisions[decisions.length - 1] : null;
  const submittedAt = manuscript.submittedAt || issue?.created || null;
  const daysOpen = daysBetween(submittedAt, now);
  const summary = summarizeReviewers(reviewers, now, policy);
  const agreement = consensus(reviewers, policy, profileId);

  const rows = reviewers.map((r, i) => {
    const st = reviewerState(r, now, policy);
    const coi = checkConflicts(r, manuscript);
    return {
      id: r.id,
      label: `${profile.reviewerTitle} ${i + 1}`,
      name: r.name,
      affiliation: r.affiliation,
      status: r.status,
      state: st.state,
      stateLabel: STATE_LABEL[st.state],
      daysLeft: st.daysLeft,
      daysLate: st.daysLate,
      dueAt: r.dueAt,
      recommendation: r.recommendation,
      recommendationLabel: r.recommendation ? decisionLabel(profileId, r.recommendation) : null,
      coi: coi.flags,
    };
  });

  let stage;
  if (latestDecision && latestDecision.final) stage = 'decided';
  else if (!(manuscript.authors || []).length) stage = 'setup';
  else if (agreement.ready) stage = 'ready';
  else if (summary.committed >= policy.minReviews) stage = 'review';
  else stage = 'inviting';

  const risks = [];
  const actions = [];
  const overdue = rows.filter((r) => r.state === 'overdue');
  const silent = rows.filter((r) => r.state === 'no-response');
  const coiRows = rows.filter((r) => r.coi.length && r.status !== 'declined' && r.status !== 'withdrawn');
  const shortfall = Math.max(0, policy.minReviews - summary.committed);

  for (const r of overdue) risks.push({ severity: 'high', text: `${r.label} (${r.name}) is ${r.daysLate} day${r.daysLate === 1 ? '' : 's'} overdue.` });
  for (const r of silent) risks.push({ severity: 'medium', text: `${r.label} (${r.name}) has not answered the invitation.` });
  for (const r of coiRows) for (const f of r.coi) risks.push({ severity: f.severity, text: `Possible conflict: ${f.message}` });
  if (agreement.disagreement) risks.push({ severity: 'high', text: 'Reviewers disagree strongly.' });
  if (daysOpen != null && stage !== 'decided' && daysOpen > policy.targetDecisionDays) {
    risks.push({ severity: 'medium', text: `Open ${daysOpen} days; the target to first decision is ${policy.targetDecisionDays}.` });
  }

  if (stage === 'setup') actions.push(`Add the authors and their affiliations so ${profile.reviewer} conflicts can be screened.`);
  const pending = summary.counts['awaiting-response'];
  const toInvite = shortfall - pending;
  if (stage !== 'decided' && stage !== 'setup' && toInvite > 0) {
    actions.push(`Invite ${toInvite} more ${profile.reviewer}${toInvite === 1 ? '' : 's'} (policy needs ${policy.minReviews} committed).`);
  }
  for (const r of silent) actions.push(`Chase or replace ${r.name} (invited, no answer).`);
  for (const r of overdue) actions.push(`Send a reminder to ${r.name} (due ${formatDate(r.dueAt)}).`);
  for (const r of coiRows) actions.push(`Check the possible conflict for ${r.name} before relying on the review.`);
  if (stage === 'ready') {
    actions.push(
      agreement.disagreement
        ? 'Adjudicate the split or invite a tie-break review before drafting the letter.'
        : `Draft the ${decisionLabel(profileId, agreement.suggested)} letter for the editor to send.`
    );
  }

  const headline = headlineFor(stage, agreement, summary, profileId, profile, policy, latestDecision);
  return {
    key: issue?.key || manuscript.ref,
    title: manuscript.title,
    ref: manuscript.ref,
    profile: profileId,
    stage,
    stageLabel: STAGES[stage],
    headline,
    daysOpen,
    submittedAt,
    reviewers: rows,
    summary,
    consensus: { ...agreement, suggestedLabel: agreement.suggested ? decisionLabel(profileId, agreement.suggested) : null },
    risks,
    actions,
    latestDecision,
    authors: manuscript.authors || [],
    policy,
  };
}

function headlineFor(stage, agreement, summary, profileId, profile, policy, latestDecision) {
  switch (stage) {
    case 'decided':
      return `Decided: ${decisionLabel(profileId, latestDecision.decision)} on ${formatDate(latestDecision.at)}.`;
    case 'setup':
      return `Add ${profile.item} details to start.`;
    case 'ready':
      return agreement.disagreement
        ? `${summary.submitted} reviews in, but they disagree. Needs the handling editor.`
        : `${summary.submitted} reviews in. Suggested: ${decisionLabel(profileId, agreement.suggested)}.`;
    case 'review':
      return `${summary.submitted} of ${policy.minReviews} reviews in; ${summary.committed - summary.submitted} still reviewing.`;
    default:
      return `${summary.committed} of ${policy.minReviews} ${profile.reviewer}s committed.`;
  }
}

/** Agenda for the board meeting: decisions first, then risk. */
export function boardBrief(briefs, config, now) {
  const profile = getProfile(config?.profile);
  const sorted = [...briefs].sort((a, b) => {
    const p = STAGE_PRIORITY[a.stage] - STAGE_PRIORITY[b.stage];
    if (p) return p;
    const ra = a.risks.filter((r) => r.severity === 'high').length;
    const rb = b.risks.filter((r) => r.severity === 'high').length;
    if (rb !== ra) return rb - ra;
    return (b.daysOpen || 0) - (a.daysOpen || 0);
  });
  const totals = { total: briefs.length };
  for (const k of Object.keys(STAGES)) totals[k] = briefs.filter((b) => b.stage === k).length;
  totals.overdueReviews = briefs.reduce((n, b) => n + b.reviewers.filter((r) => r.state === 'overdue').length, 0);
  totals.conflicts = briefs.reduce((n, b) => n + b.reviewers.filter((r) => r.coi.length).length, 0);
  const open = briefs.filter((b) => b.stage !== 'decided' && b.daysOpen != null);
  totals.medianDaysOpen = open.length ? median(open.map((b) => b.daysOpen)) : null;
  return {
    title: `${capitalize(profile.board)} brief, ${formatDate(now)}`,
    generatedAt: new Date(now).toISOString(),
    totals,
    items: sorted,
    profile: profile.id,
  };
}

function median(xs) {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
}

function capitalize(s) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Confluence storage-format page body for the board brief. */
export function boardBriefStorage(board, siteUrl = '') {
  const t = board.totals;
  const parts = [];
  parts.push(`<p><strong>${t.ready}</strong> ready for decision · <strong>${t.review}</strong> under review · <strong>${t.inviting}</strong> finding reviewers · <strong>${t.overdueReviews}</strong> overdue reviews · <strong>${t.conflicts}</strong> possible conflicts</p>`);
  parts.push('<table><tbody><tr><th>Item</th><th>Stage</th><th>Brief</th><th>Days open</th><th>Next action</th></tr>');
  for (const b of board.items) {
    const link = siteUrl ? `<a href="${escapeXml(siteUrl)}/browse/${escapeXml(b.key)}">${escapeXml(b.key)}</a>` : escapeXml(b.key);
    parts.push(
      `<tr><td>${link}<br/>${escapeXml(b.title)}</td><td>${escapeXml(b.stageLabel)}</td><td>${escapeXml(b.headline)}</td><td>${b.daysOpen ?? ''}</td><td>${escapeXml(b.actions[0] || '—')}</td></tr>`
    );
  }
  parts.push('</tbody></table>');
  parts.push(`<p><em>Generated by BoardBrief from Jira on ${escapeXml(formatDate(board.generatedAt))}. Rule-based; no AI text in this table.</em></p>`);
  return parts.join('');
}

/** Short plain-text version for Rovo. Keeps the payload small. */
export function briefForAgent(b) {
  return {
    key: b.key,
    title: b.title,
    stage: b.stageLabel,
    headline: b.headline,
    daysOpen: b.daysOpen,
    reviewers: b.reviewers.map((r) => ({
      label: r.label,
      name: r.name,
      state: r.stateLabel,
      recommendation: r.recommendationLabel,
      daysLate: r.daysLate || undefined,
      conflicts: r.coi.map((f) => f.message),
    })),
    suggestedDecision: b.consensus.suggestedLabel,
    consensusReasons: b.consensus.reasons,
    risks: b.risks.map((r) => `${r.severity}: ${r.text}`),
    nextActions: b.actions,
    latestDecision: b.latestDecision ? { decision: b.latestDecision.label, at: b.latestDecision.at, by: b.latestDecision.byName } : null,
  };
}
