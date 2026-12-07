// Local preview only (vite --mode preview). Runs the real service against in-memory fakes.
// Preview issue keys stay MS-1…MS-4; the Codegeist demo site uses project MSB and space EO1.
import { createService } from '../../../src/service.js';
import { replaySample, SAMPLE_CONFIG, SAMPLE_ISSUES, SAMPLE_TEAM } from '../../../src/sample-data.js';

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
  createIssue: async () => { throw new Error('Sample data is already loaded in the preview.'); },
};
let pageN = 0;
const confluence = { createDraftPage: async () => ({ id: String(++pageN), url: 'https://example.atlassian.net/wiki/preview-draft' }) };
const graph = {
  all: async (op, vars) => {
    if (op === 'userTeams') return { ok: true, complete: true, nodes: SAMPLE_TEAM.teams };
    if (op === 'teamMembers') return { ok: true, complete: true, nodes: SAMPLE_TEAM.members };
    if (op === 'assignedWork') {
      const m = SAMPLE_TEAM.members.find((x) => x.id === vars.userId);
      return { ok: true, complete: true, nodes: Array.from({ length: m?.open || 0 }, (_, i) => ({ key: `SAMPLE-${i + 1}`, summary: `Sample item ${i + 1}`, status: { name: 'In progress' } })) };
    }
    return { ok: false, nodes: [], error: 'no-data' };
  },
};
const svc = createService({ store, jira, confluence, graph, clock: () => clockValue });

const ready = (async () => {
  await svc.saveConfig(SAMPLE_CONFIG);
  await replaySample({ makeService: (c) => createService({ store, jira, confluence, graph, clock: c }), store });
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
