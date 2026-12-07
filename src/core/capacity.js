import { checkConflicts } from './coi.js';

/**
 * Rank board members by open Jira workload (from Teamwork Graph),
 * excluding people already on the manuscript and people with a high-severity conflict.
 * @param members [{accountId, name, openItems, sampleItems:[key], affiliation?, email?}]
 * @param manuscript {authors, excludedReviewers}
 * @param current reviewers already on the manuscript
 */
export function rankCapacity(members, manuscript, current = [], { limit = 5 } = {}) {
  const taken = new Set(current.filter((r) => r.accountId).map((r) => r.accountId));
  const takenNames = new Set(current.map((r) => String(r.name || '').toLowerCase()));
  const out = [];
  const skipped = [];
  for (const m of members) {
    if (taken.has(m.accountId) || takenNames.has(String(m.name || '').toLowerCase())) {
      skipped.push({ name: m.name, reason: 'already on this item' });
      continue;
    }
    const coi = checkConflicts({ name: m.name, email: m.email, affiliation: m.affiliation, recentCoauthors: [] }, manuscript);
    if (coi.flags.some((f) => f.severity === 'high')) {
      skipped.push({ name: m.name, reason: coi.flags[0].message });
      continue;
    }
    const unknown = !!m.workloadUnknown || m.openItems == null;
    out.push({
      accountId: m.accountId,
      name: m.name,
      openItems: unknown ? null : m.openItems,
      workloadUnknown: unknown,
      truncated: !!m.truncated,
      sampleItems: (m.sampleItems || []).slice(0, 3),
      cautions: coi.flags.map((f) => f.message),
    });
  }
  out.sort((a, b) => {
    if (a.workloadUnknown !== b.workloadUnknown) return a.workloadUnknown ? 1 : -1;
    if (!a.workloadUnknown) {
      const cmp = a.openItems - b.openItems;
      if (cmp) return cmp;
    }
    return a.cautions.length - b.cautions.length || a.name.localeCompare(b.name);
  });
  return {
    suggestions: out.slice(0, limit).map((s, i) => ({
      ...s,
      reason: s.workloadUnknown
        ? 'open Jira workload could not be read'
        : `${s.openItems}${s.truncated ? '+' : ''} open Jira work item${s.openItems === 1 ? '' : 's'} assigned${i === 0 ? ' (lightest load)' : ''}`,
    })),
    skipped,
  };
}
