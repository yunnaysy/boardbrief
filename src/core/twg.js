/**
 * Teamwork Graph: query text and response parsing (pure, testable).
 * Curated queries only (raw Cypher is unavailable to new apps).
 * Every operation is named `boardbrief_<operation>`; an unnamed call fails with HTTP 200.
 */

export const OP_PREFIX = 'boardbrief_';

export const QUERIES = {
  userTeams: `query OP($userId: ID!, $first: Int, $after: String) {
  atlassianUserInTeams(userId: $userId, first: $first, after: $after) {
    edges { node { __typename ... on AtlassianTeam { id displayName } } }
    pageInfo { hasNextPage endCursor }
  }
}`,
  teamMembers: `query OP($teamAri: ID!, $first: Int, $after: String) {
  atlassianTeamMembers(teamAri: $teamAri, first: $first, after: $after) {
    edges { node { __typename ... on AtlassianUser { id accountId name } } }
    pageInfo { hasNextPage endCursor }
  }
}`,
  // JiraWorkItem fields from the official object-type schema
  // (https://developer.atlassian.com/platform/teamwork-graph/api-reference/object-types/JiraWorkItem/).
  // The curated-queries example still shows `title`, but that field is not on JiraWorkItem;
  // the title-like field is `summary`. Selecting `title` fails with ValidationError.
  assignedWork: `query OP($userId: ID!, $first: Int, $after: String) {
  atlassianUserAssignedJiraWorkItems(userId: $userId, first: $first, after: $after) {
    edges { node { __typename ... on JiraWorkItem { id key summary webUrl status { name statusCategory { key } } } } }
    pageInfo { hasNextPage endCursor }
  }
}`,
};

export const TWG_SCOPES = [
  'read:graph:user:atlassian',
  'read:graph:team:atlassian',
  'read:graph:issue:jira',
  'read:graph:issue-status:jira',
];

export function namedQuery(op) {
  if (!QUERIES[op]) throw new Error(`Unknown Teamwork Graph query ${op}`);
  const operationName = `${OP_PREFIX}${op}`;
  return { operationName, query: QUERIES[op].replace('query OP', `query ${operationName}`) };
}

export function userAri(accountId) {
  if (!accountId) return null;
  return String(accountId).startsWith('ari:') ? String(accountId) : `ari:cloud:identity::user/${accountId}`;
}

export function accountIdFromAri(ari) {
  const m = String(ari || '').match(/user\/(.+)$/);
  return m ? m[1] : String(ari || '');
}

/** HTTP 200 is not success: we need data and no errors. */
export function interpret(json, status = 200) {
  const errors = Array.isArray(json?.errors) ? json.errors : [];
  if (errors.length) {
    const e = errors[0];
    const msg = String(e?.message || 'error').slice(0, 200);
    const transient = /RATE_LIMIT|THROTTL/i.test(msg) || [429, 502, 503, 504].includes(status);
    return { ok: false, transient, error: `${e?.extensions?.classification || 'error'}: ${msg}` };
  }
  if (status >= 400) return { ok: false, transient: [429, 502, 503, 504].includes(status), error: `http-${status}` };
  if (!json?.data) return { ok: false, transient: false, error: 'no-data' };
  return { ok: true, data: json.data };
}

/** Return nodes + pageInfo from the first (only) root field of a curated query. */
export function connection(data) {
  const root = data && Object.values(data)[0];
  const nodes = (root?.edges || []).map((e) => e?.node).filter(Boolean);
  return { nodes, hasNextPage: !!root?.pageInfo?.hasNextPage, endCursor: root?.pageInfo?.endCursor || null };
}

const DONE = /^(done|closed|resolved|published|accepted|rejected|declined|cancel+ed|complete[d]?|won't do|archived)$/i;

/** Human label for a JiraWorkItem node. Official title-like field is `summary`. */
export function workItemLabel(node) {
  return (node?.summary || node?.title || node?.key || node?.id || '').toString();
}

export function isOpenItem(node) {
  const cat = node?.status?.statusCategory?.key;
  if (typeof cat === 'string' && cat.toLowerCase() === 'done') return false;
  const s = node?.status?.name;
  return !(s && DONE.test(String(s).trim()));
}

/** Pick the board team: configured id first, then a name match, then nothing. */
export function pickBoardTeam(teams, configuredTeamAri, pattern = /(editor|editorial|board|review|reviewer|legal|counsel)/i) {
  if (configuredTeamAri) {
    const hit = teams.find((t) => t.id === configuredTeamAri);
    if (hit) return hit;
  }
  return teams.find((t) => pattern.test(t.displayName || '')) || null;
}
