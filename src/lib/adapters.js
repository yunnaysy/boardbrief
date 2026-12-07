import api, { route } from '@forge/api';
import { kvs, WhereConditions } from '@forge/kvs';
import { twgAll } from './twgClient.js';

export const store = {
  get: (key) => kvs.get(key),
  set: (key, value) => kvs.set(key, value),
  async list(prefix) {
    const out = [];
    let cursor;
    do {
      let q = kvs.query().where('key', WhereConditions.beginsWith(prefix)).limit(100);
      if (cursor) q = q.cursor(cursor);
      const page = await q.getMany();
      out.push(...page.results);
      cursor = page.nextCursor;
    } while (cursor && out.length < 1000);
    return out;
  },
};

async function asJson(res, what) {
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`${what} failed (${res.status}) ${body.slice(0, 160)}`);
  }
  return res.json();
}

/** Jira calls run as the signed-in user, so Jira permissions apply. */
export const jira = {
  async myself() {
    const res = await api.asUser().requestJira(route`/rest/api/3/myself`, { headers: { Accept: 'application/json' } });
    const j = await asJson(res, 'Reading the current user');
    return { accountId: j.accountId, name: j.displayName };
  },
  async getIssue(key) {
    const res = await api.asUser().requestJira(route`/rest/api/3/issue/${key}?fields=summary,status,created,project`, {
      headers: { Accept: 'application/json' },
    });
    const j = await asJson(res, `Reading ${key}`);
    return {
      key: j.key,
      summary: j.fields?.summary || '',
      status: j.fields?.status?.name || '',
      created: j.fields?.created || null,
      projectKey: j.fields?.project?.key || '',
    };
  },
  async createIssue(projectKey, summary, text) {
    const tres = await api.asUser().requestJira(route`/rest/api/3/issue/createmeta/${projectKey}/issuetypes`, { headers: { Accept: 'application/json' } });
    const types = await asJson(tres, `Reading issue types for ${projectKey}`);
    const list = (types.issueTypes || types.values || []).filter((t) => !t.subtask);
    const type = list.find((t) => /^(task|manuscript|matter|story)$/i.test(t.name)) || list[0];
    if (!type) throw new Error(`No issue type available in ${projectKey}.`);
    const res = await api.asUser().requestJira(route`/rest/api/3/issue`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fields: {
          project: { key: projectKey },
          issuetype: { id: type.id },
          summary,
          description: { type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] },
        },
      }),
    });
    const j = await asJson(res, 'Creating a sample work item');
    return j.key;
  },
  async searchProject(projectKey) {
    const res = await api.asUser().requestJira(route`/rest/api/3/search/jql`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jql: `project = "${projectKey}" AND statusCategory != Done ORDER BY created ASC`,
        fields: ['summary', 'status', 'created'],
        maxResults: 100,
      }),
    });
    const j = await asJson(res, `Searching ${projectKey}`);
    return (j.issues || []).map((i) => ({
      key: i.key,
      summary: i.fields?.summary || '',
      status: i.fields?.status?.name || '',
      created: i.fields?.created || null,
    }));
  },
};

/** Confluence: letters and board briefs are saved as drafts, never published. */
export const confluence = {
  async createDraftPage({ spaceKey, title, storage }) {
    const sres = await api.asUser().requestConfluence(route`/wiki/api/v2/spaces?keys=${spaceKey}`, {
      headers: { Accept: 'application/json' },
    });
    const spaces = await asJson(sres, `Finding space ${spaceKey}`);
    const space = (spaces.results || [])[0];
    if (!space) throw new Error(`Confluence space ${spaceKey} was not found or you cannot see it.`);
    const pres = await api.asUser().requestConfluence(route`/wiki/api/v2/pages`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ spaceId: space.id, status: 'draft', title, body: { representation: 'storage', value: storage } }),
    });
    const page = await asJson(pres, 'Saving the Confluence draft');
    const base = page?._links?.base || '';
    return { id: page.id, url: page?._links?.editui ? `${base}${page._links.editui}` : page?._links?.webui ? `${base}${page._links.webui}` : null };
  },
};

export const graph = { all: (op, variables, maxPages) => twgAll(op, variables, maxPages) };
