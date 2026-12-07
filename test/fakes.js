/** In-memory stand-ins for Forge KVS, Jira, Confluence and Teamwork Graph. */
export function fakeStore() {
  const m = new Map();
  return {
    m,
    get: async (k) => (m.has(k) ? structuredClone(m.get(k)) : undefined),
    set: async (k, v) => void m.set(k, structuredClone(v)),
    list: async (p) => [...m].filter(([k]) => k.startsWith(p)).map(([key, value]) => ({ key, value })),
  };
}

export function fakeJira(issues) {
  return {
    getIssue: async (key) => {
      const i = issues.find((x) => x.key === key);
      if (!i) throw new Error(`Reading ${key} failed (404)`);
      return i;
    },
    searchProject: async (p) => issues.filter((i) => i.key.startsWith(`${p}-`)),
    myself: async () => ({ accountId: 'me', name: 'Editor Me' }),
    createIssue: async (projectKey, summary) => {
      const key = `${projectKey}-${100 + issues.length}`;
      issues.push({ key, summary, status: 'To Do', created: new Date().toISOString(), projectKey });
      return key;
    },
  };
}

export function fakeConfluence({ fail = false } = {}) {
  const pages = [];
  return {
    pages,
    createDraftPage: async (p) => {
      if (fail) throw new Error('Saving the Confluence draft failed (403)');
      pages.push(p);
      return { id: String(100 + pages.length), url: `https://x.atlassian.net/wiki/pages/edit-v2/${100 + pages.length}` };
    },
  };
}

/** Teamwork Graph fake keyed by operation; records calls. */
export function fakeGraph(data) {
  const calls = [];
  return {
    calls,
    all: async (op, vars) => {
      calls.push({ op, vars });
      const fn = data[op];
      if (!fn) return { ok: false, nodes: [], complete: false, error: 'no-data' };
      const result = fn(vars);
      if (result && !Array.isArray(result) && result.error) {
        return { ok: false, nodes: result.nodes || [], complete: false, error: result.error };
      }
      return { ok: true, nodes: result, complete: true };
    },
  };
}
