import api from '@forge/api';
import { connection, interpret, namedQuery } from '../core/twg.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** One Teamwork Graph call as the current user, with retries on rate limits only. */
export async function twg(op, variables) {
  const { operationName, query } = namedQuery(op);
  for (let attempt = 0; ; attempt++) {
    let status = 0;
    let json = null;
    try {
      const res = await api.asUser().requestTeamworkGraph(query, variables, operationName);
      status = res.status;
      json = await res.json().catch(() => null);
    } catch (e) {
      json = { errors: [{ message: String(e?.message || e) }] };
    }
    const r = interpret(json, status);
    if (r.ok || !r.transient || attempt >= 3) return r;
    await sleep(Math.min(1200, 200 * 2 ** attempt) + Math.floor(Math.random() * 250));
  }
}

/** Read a curated connection page by page (25 per page). */
export async function twgAll(op, variables, maxPages = 4) {
  const nodes = [];
  let after = null;
  for (let page = 0; page < maxPages; page++) {
    const r = await twg(op, { ...variables, first: 25, after });
    if (!r.ok) return { ok: nodes.length > 0, nodes, complete: false, error: r.error };
    const c = connection(r.data);
    nodes.push(...c.nodes);
    if (!c.hasNextPage || !c.endCursor) return { ok: true, nodes, complete: true };
    after = c.endCursor;
  }
  return { ok: true, nodes, complete: false, error: 'stopped-after-max-pages' };
}
