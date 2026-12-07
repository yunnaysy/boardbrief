/**
 * Forge entry points.
 *  - handler: resolver for the Custom UI (Jira issue panel + Jira project page)
 *  - Rovo actions (all GET): getManuscriptBrief, getBoardBrief, draftDecisionLetter, findReviewerCapacity
 */
import Resolver from '@forge/resolver';
import { confluence, graph, jira, store } from './lib/adapters.js';
import { createService, isIssueKey, PROJECT_KEY } from './service.js';

const service = createService({ store, jira, confluence, graph });
const resolver = new Resolver();

function issueKeyFrom(context) {
  const key = context?.extension?.issue?.key;
  if (!isIssueKey(key)) throw new Error('Open BoardBrief from a Jira work item.');
  return key;
}
function projectKeyFrom(context) {
  const key = context?.extension?.project?.key;
  if (!PROJECT_KEY.test(key || '')) throw new Error('Open the board brief from a Jira project.');
  return key;
}

resolver.define('boot', async ({ context }) => {
  const type = context?.extension?.type || '';
  const siteUrl = context?.siteUrl || null;
  if (type === 'jira:projectPage') {
    const projectKey = projectKeyFrom(context);
    return { surface: 'board', siteUrl, projectKey, ...(await service.board(projectKey)) };
  }
  return { surface: 'issue', siteUrl, issueKey: issueKeyFrom(context), ...(await service.view(issueKeyFrom(context))) };
});

resolver.define('view', ({ context }) => service.view(issueKeyFrom(context)));
resolver.define('saveManuscript', ({ payload, context }) => service.saveManuscript(issueKeyFrom(context), payload));
resolver.define('addReviewer', ({ payload, context }) => service.addReviewer(issueKeyFrom(context), payload));
resolver.define('setReviewerStatus', ({ payload, context }) =>
  service.setReviewerStatus(issueKeyFrom(context), payload.id, payload.to, payload.extra || {})
);
resolver.define('removeReviewer', ({ payload, context }) => service.removeReviewer(issueKeyFrom(context), payload.id));
resolver.define('draftLetter', ({ payload, context }) => service.draftLetter(issueKeyFrom(context), payload?.decision));
resolver.define('recordDecision', async ({ payload, context }) => {
  const me = await jira.myself().catch(() => ({ accountId: context?.accountId, name: null }));
  return service.recordDecision(issueKeyFrom(context), { decision: payload.decision, saveDraft: payload.saveDraft !== false, by: me });
});
resolver.define('startNextRound', ({ context }) => service.startNextRound(issueKeyFrom(context)));
resolver.define('capacity', ({ context }) => service.capacity(issueKeyFrom(context), context?.accountId));
resolver.define('getConfig', () => service.getConfig());
resolver.define('saveConfig', ({ payload }) => service.saveConfig(payload));
resolver.define('board', ({ context }) => service.board(projectKeyFrom(context)));
resolver.define('loadSample', ({ context }) => service.loadSample(projectKeyFrom(context)));
resolver.define('publishBoard', ({ context }) => service.publishBoard(projectKeyFrom(context), context?.siteUrl));

export const handler = resolver.getDefinitions();

/* ---------------- Rovo actions ---------------- */

const NEED_KEY = 'I need a Jira work item key. Open the work item or tell me its key.';

function rovoIssueKey(payload) {
  const fromInput = typeof payload?.issueKey === 'string' ? payload.issueKey.trim().toUpperCase() : '';
  if (isIssueKey(fromInput)) return fromInput;
  const ctxKey = String(payload?.context?.jira?.issueKey || '');
  if (isIssueKey(ctxKey)) return ctxKey;
  const m = String(payload?.context?.jira?.url || '').match(/\/browse\/([A-Z][A-Z0-9_]+-\d+)/);
  return m ? m[1] : null;
}

function rovoProjectKey(payload) {
  const fromInput = typeof payload?.projectKey === 'string' ? payload.projectKey.trim().toUpperCase() : '';
  if (PROJECT_KEY.test(fromInput)) return fromInput;
  const ctx = String(payload?.context?.jira?.projectKey || '');
  if (PROJECT_KEY.test(ctx)) return ctx;
  const key = rovoIssueKey(payload);
  return key ? key.split('-')[0] : null;
}

async function safe(fn) {
  try {
    return await fn();
  } catch (e) {
    return { error: String(e?.message || e).slice(0, 300) };
  }
}

export const getManuscriptBrief = (payload) =>
  safe(async () => {
    const key = rovoIssueKey(payload);
    if (!key) return { error: NEED_KEY };
    return service.agentBrief(key);
  });

export const getBoardBrief = (payload) =>
  safe(async () => {
    const resolved = await service.resolveProjectKey(rovoProjectKey(payload));
    if (resolved.error) return { error: resolved.error, projects: resolved.projects || [] };
    const { board, untracked } = await service.board(resolved.key);
    return {
      projectKey: resolved.key,
      title: board.title,
      totals: board.totals,
      agenda: board.items.slice(0, 15).map((b) => ({ key: b.key, title: b.title, stage: b.stageLabel, headline: b.headline, nextAction: b.actions[0] || null, highRisks: b.risks.filter((r) => r.severity === 'high').map((r) => r.text) })),
      notTrackedYet: untracked.slice(0, 10).map((u) => u.key),
    };
  });

export const draftDecisionLetter = (payload) =>
  safe(async () => {
    const key = rovoIssueKey(payload);
    if (!key) return { error: NEED_KEY };
    const d = typeof payload?.decision === 'string' ? payload.decision.trim().toLowerCase() : '';
    const map = { accept: 'accept', approve: 'accept', minor: 'minor', 'minor revision': 'minor', 'approve with changes': 'minor', major: 'major', 'major revision': 'major', 'revise and resubmit': 'major', reject: 'reject', decline: 'reject' };
    const letter = await service.draftLetter(key, map[d] || undefined);
    return { subject: letter.subject, decision: letter.decisionLabel, text: letter.text, missingFields: letter.missing, agreesWithSuggestion: letter.agreesWithSuggestion, note: letter.note };
  });

export const findReviewerCapacity = (payload) =>
  safe(async () => {
    const key = rovoIssueKey(payload);
    if (!key) return { error: NEED_KEY };
    const me = await jira.myself();
    const r = await service.capacity(key, me.accountId);
    return { team: r.team?.name || null, suggestions: r.suggestions.map((s) => ({ name: s.name, openItems: s.openItems, reason: s.reason, cautions: s.cautions })), skipped: r.skipped, notes: r.notes };
  });
