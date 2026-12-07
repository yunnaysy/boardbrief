// Local preview only (vite --mode preview). Runs the real service against in-memory fakes.
import { createService } from '../../../src/service.js';
import { SAMPLE_CONFIG, SAMPLE_ISSUES, SAMPLE_SCRIPT, SAMPLE_TEAM } from '../../../demo/sample-data.js';

const NOW = '2026-12-07T03:00:00.000Z';
let clockValue = NOW;
const mem = new Map();
const store = {
  get: async (k) => (mem.has(k) ? structuredClone(mem.get(k)) : undefined),
  set: async (k, v) => void mem.set(k, structuredClone(v)),
  list: async (p) => [...mem].filter(([k]) => k.startsWith(p)).map(([key, value]) => ({ key, value })),
};
const jira = {
  getIssue: async (key) => ({ ...SAMPLE_ISSUES.find((i) => i.key === key), status: 'In review', projectKey: 'MS' }),
  searchProject: async () => SAMPLE_ISSUES,
  myself: async () => ({ accountId: 'me', name: 'Preview Editor' }),
};
let pageN = 0;
const confluence = { createDraftPage: async () => ({ id: String(++pageN), url: 'https://example.atlassian.net/wiki/preview-draft' }) };
const graph = {
  all: async (op, vars) => {
    if (op === 'userTeams') return { ok: true, complete: true, nodes: SAMPLE_TEAM.teams };
    if (op === 'teamMembers') return { ok: true, complete: true, nodes: SAMPLE_TEAM.members };
    if (op === 'assignedWork') {
      const m = SAMPLE_TEAM.members.find((x) => x.id === vars.userId);
      return { ok: true, complete: true, nodes: Array.from({ length: m?.open || 0 }, (_, i) => ({ title: `Sample item ${i + 1}`, status: { name: 'In progress' } })) };
    }
    return { ok: false, nodes: [], error: 'no-data' };
  },
};
const svc = createService({ store, jira, confluence, graph, clock: () => clockValue });

const ready = (async () => {
  await svc.saveConfig(SAMPLE_CONFIG);
  for (const step of SAMPLE_SCRIPT) {
    clockValue = `${step.at}T03:00:00.000Z`;
    const rec = (await store.get(`ms:${step.issue}`)) || { reviewers: [] };
    const rid = step.reviewer != null ? rec.reviewers[step.reviewer].id : null;
    if (step.op === 'saveManuscript') await svc.saveManuscript(step.issue, step.args);
    else if (step.op === 'addReviewer') await svc.addReviewer(step.issue, step.args);
    else if (step.op === 'accept') await svc.setReviewerStatus(step.issue, rid, 'accepted');
    else if (step.op === 'decline') await svc.setReviewerStatus(step.issue, rid, 'declined');
    else if (step.op === 'submit') await svc.setReviewerStatus(step.issue, rid, 'submitted', step.extra);
  }
  clockValue = NOW;
})();

const params = new URLSearchParams(location.search);
const surface = params.get('surface') || 'issue';
const issueKey = params.get('issue') || 'MS-1';

const handlers = {
  boot: async () => (surface === 'board' ? { surface: 'board', projectKey: 'MS', siteUrl: '', ...(await svc.board('MS')) } : { surface: 'issue', issueKey, siteUrl: '', tab: params.get('tab') || undefined, autoPreview: params.has('letter'), ...(await svc.view(issueKey)) }),
  view: () => svc.view(issueKey),
  saveManuscript: (p) => svc.saveManuscript(issueKey, p),
  addReviewer: (p) => svc.addReviewer(issueKey, p),
  setReviewerStatus: (p) => svc.setReviewerStatus(issueKey, p.id, p.to, p.extra || {}),
  removeReviewer: (p) => svc.removeReviewer(issueKey, p.id),
  draftLetter: (p) => svc.draftLetter(issueKey, p?.decision),
  recordDecision: (p) => svc.recordDecision(issueKey, { decision: p.decision, by: { accountId: 'me', name: 'Preview Editor' } }),
  startNextRound: () => svc.startNextRound(issueKey),
  capacity: () => svc.capacity(issueKey, 'me'),
  getConfig: () => svc.getConfig(),
  saveConfig: (p) => svc.saveConfig(p),
  board: () => svc.board('MS'),
  publishBoard: () => svc.publishBoard('MS', ''),
};

export async function invoke(name, payload) {
  await ready;
  if (!handlers[name]) throw new Error(`No preview handler for ${name}`);
  return handlers[name](payload);
}
export const view = { theme: { enable: async () => {} } };
export const router = { open: async (url) => window.open(url, '_blank') };
