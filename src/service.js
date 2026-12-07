/**
 * BoardBrief application service. All side effects are injected so the whole
 * flow runs in tests with in-memory fakes:
 *   store      { get(key), set(key, value), list(prefix) -> [{key, value}] }
 *   jira       { getIssue(key), searchProject(projectKey) }
 *   confluence { createDraftPage({spaceKey, title, storage}) -> {id, url} }
 *   graph      { all(op, variables) -> {ok, nodes, complete, error} }
 *   clock      () -> ISO string
 */
import { boardBrief, boardBriefStorage, briefForAgent, manuscriptBrief } from './core/brief.js';
import { rankCapacity } from './core/capacity.js';
import { checkConflicts, normName } from './core/coi.js';
import { draftLetter } from './core/letters.js';
import { DECISIONS, decisionLabel, getProfile, mergePolicy } from './core/profiles.js';
import { cleanText, makeReviewer, transition } from './core/reviewers.js';
import { accountIdFromAri, isOpenItem, pickBoardTeam, userAri, workItemLabel } from './core/twg.js';
import { replaySample, SAMPLE_BASE, SAMPLE_CONFIG, SAMPLE_ISSUES } from './sample-data.js';

export const ISSUE_KEY = /^[A-Z][A-Z0-9_]+-\d+$/;
export const PROJECT_KEY = /^[A-Z][A-Z0-9_]+$/;

export function isIssueKey(k) {
  return typeof k === 'string' && ISSUE_KEY.test(k);
}

/** Project keys that already have BoardBrief records (`ms:<ISSUE-KEY>` in the store). */
export function projectKeysFromRecords(entries) {
  const keys = new Set();
  for (const e of entries || []) {
    const raw = String(e?.key ?? e ?? '');
    const issueKey = raw.startsWith('ms:') ? raw.slice(3) : raw;
    if (isIssueKey(issueKey)) keys.add(issueKey.split('-')[0]);
  }
  return [...keys].sort();
}

const recordKey = (issueKey) => `ms:${issueKey}`;
const CONFIG_KEY = 'config';

export const DEFAULT_CONFIG = {
  profile: 'journal',
  venue: '',
  editorName: '',
  jiraProjectKey: '',
  confluenceSpaceKey: '',
  boardTeamAri: '',
  policy: {},
};

function emptyRecord() {
  return { version: 1, round: 1, manuscript: { authors: [], excludedReviewers: [] }, reviewers: [], decisions: [], rounds: [] };
}

function cleanAuthors(list) {
  if (!Array.isArray(list)) return [];
  const out = list
    .map((a) => ({
      name: cleanText(a?.name, 120),
      email: cleanText(a?.email, 200).toLowerCase(),
      affiliation: cleanText(a?.affiliation, 200),
      corresponding: !!a?.corresponding,
    }))
    .filter((a) => a.name)
    .slice(0, 40);
  if (out.length && !out.some((a) => a.corresponding)) out[0].corresponding = true;
  return out;
}

export function createService(deps) {
  const { store, jira, confluence, graph, clock = () => new Date().toISOString() } = deps;
  async function getConfig() {
    const c = (await store.get(CONFIG_KEY)) || {};
    return { ...DEFAULT_CONFIG, ...c, policy: mergePolicy(c.policy) };
  }

  async function saveConfig(input) {
    const current = await getConfig();
    const next = {
      ...current,
      profile: getProfile(input?.profile ?? current.profile).id,
      venue: cleanText(input?.venue ?? current.venue, 160),
      editorName: cleanText(input?.editorName ?? current.editorName, 120),
      jiraProjectKey: cleanText(input?.jiraProjectKey ?? current.jiraProjectKey, 32).toUpperCase(),
      confluenceSpaceKey: cleanText(input?.confluenceSpaceKey ?? current.confluenceSpaceKey, 64).toUpperCase(),
      boardTeamAri: cleanText(input?.boardTeamAri ?? current.boardTeamAri, 200),
      policy: mergePolicy({ ...current.policy, ...(input?.policy || {}) }),
    };
    await store.set(CONFIG_KEY, next);
    return next;
  }

  async function load(issueKey) {
    if (!isIssueKey(issueKey)) throw new Error('Open BoardBrief from a Jira work item.');
    const [issue, record, config] = await Promise.all([jira.getIssue(issueKey), store.get(recordKey(issueKey)), getConfig()]);
    return { issue, record: record || emptyRecord(), config };
  }

  async function save(issueKey, record) {
    record.updatedAt = clock();
    await store.set(recordKey(issueKey), record);
  }

  async function view(issueKey) {
    const { issue, record, config } = await load(issueKey);
    return { brief: manuscriptBrief(record, issue, config, clock()), record: publicRecord(record), config };
  }

  /** The UI gets everything except nothing hidden; the agent gets briefForAgent. */
  function publicRecord(record) {
    return {
      round: record.round,
      manuscript: record.manuscript,
      reviewers: record.reviewers,
      decisions: record.decisions,
      rounds: (record.rounds || []).map((r) => ({ round: r.round, decision: r.decision, closedAt: r.closedAt, reviewerCount: r.reviewers.length })),
    };
  }

  async function mutate(issueKey, fn) {
    const { issue, record, config } = await load(issueKey);
    const policy = mergePolicy(config.policy);
    const now = clock();
    const result = await fn(record, { issue, config, policy, now });
    await save(issueKey, record);
    return { ...(result || {}), brief: manuscriptBrief(record, issue, config, now), record: publicRecord(record), config };
  }

  const svc = {
    getConfig,
    saveConfig,
    view,

    async saveManuscript(issueKey, input) {
      return mutate(issueKey, (record) => {
        record.manuscript = {
          ...record.manuscript,
          ref: cleanText(input?.ref ?? record.manuscript.ref, 60),
          title: cleanText(input?.title ?? record.manuscript.title, 300),
          articleType: cleanText(input?.articleType ?? record.manuscript.articleType, 80),
          submittedAt: cleanText(input?.submittedAt ?? record.manuscript.submittedAt, 40) || null,
          authors: input?.authors ? cleanAuthors(input.authors) : record.manuscript.authors,
          excludedReviewers: Array.isArray(input?.excludedReviewers)
            ? input.excludedReviewers.map((s) => cleanText(s, 120)).filter(Boolean).slice(0, 20)
            : record.manuscript.excludedReviewers || [],
        };
      });
    },

    async addReviewer(issueKey, input) {
      return mutate(issueKey, (record, { policy, now }) => {
        const r = makeReviewer(input, now, policy);
        const dupe = record.reviewers.find(
          (x) => (r.email && x.email === r.email) || normName(x.name) === normName(r.name)
        );
        if (dupe && dupe.status !== 'declined' && dupe.status !== 'withdrawn') {
          throw new Error(`${r.name} is already on this round.`);
        }
        if (record.reviewers.length >= 12) throw new Error('A round can have at most 12 reviewers.');
        record.reviewers.push(r);
        return { added: r.id, conflicts: checkConflicts(r, record.manuscript).flags };
      });
    },

    async setReviewerStatus(issueKey, reviewerId, to, extra = {}) {
      return mutate(issueKey, (record, { policy, now }) => {
        const i = record.reviewers.findIndex((r) => r.id === reviewerId);
        if (i < 0) throw new Error('That reviewer is not on this round.');
        record.reviewers[i] = transition(record.reviewers[i], to, now, policy, extra);
      });
    },

    async removeReviewer(issueKey, reviewerId) {
      return mutate(issueKey, (record) => {
        const r = record.reviewers.find((x) => x.id === reviewerId);
        if (!r) throw new Error('That reviewer is not on this round.');
        if (r.status === 'submitted') throw new Error('A submitted review cannot be removed; it is part of the record.');
        record.reviewers = record.reviewers.filter((x) => x.id !== reviewerId);
      });
    },

    async draftLetter(issueKey, decision) {
      const { issue, record, config } = await load(issueKey);
      const now = clock();
      const brief = manuscriptBrief(record, issue, config, now);
      const d = decision || brief.consensus.suggested;
      if (!d) throw new Error('No decision yet: submit at least one review or choose a decision.');
      const manuscript = { ...record.manuscript, title: brief.title, ref: brief.ref };
      return {
        ...draftLetter({ decision: d, manuscript, reviewers: record.reviewers, config, policy: mergePolicy(config.policy), now }),
        suggested: brief.consensus.suggested,
        agreesWithSuggestion: d === brief.consensus.suggested,
      };
    },

    /** Record the board's decision and (optionally) save the letter as a Confluence draft. */
    async recordDecision(issueKey, { decision, saveDraft = true, by = {} } = {}) {
      if (!DECISIONS.includes(decision)) throw new Error('Choose a decision: accept, minor, major or reject.');
      const letter = await svc.draftLetter(issueKey, decision);
      const config = await getConfig();
      let page = null;
      let pageError = null;
      if (saveDraft) {
        if (!config.confluenceSpaceKey) pageError = 'Set a Confluence space in BoardBrief settings to save letters as drafts.';
        else {
          try {
            page = await confluence.createDraftPage({
              spaceKey: config.confluenceSpaceKey,
              title: `${letter.subject} (${clock().slice(0, 10)})`,
              storage: letter.storage,
            });
          } catch (e) {
            pageError = `The letter was not saved to Confluence: ${String(e.message || e).slice(0, 200)}`;
          }
        }
      }
      const out = await mutate(issueKey, (record, { now }) => {
        record.decisions.push({
          round: record.round,
          decision,
          label: decisionLabel(config.profile, decision),
          final: true,
          at: now,
          byAccountId: by.accountId || null,
          byName: cleanText(by.name, 120) || null,
          suggested: letter.suggested,
          overrodeSuggestion: !!letter.suggested && letter.suggested !== decision,
          letterPageId: page?.id || null,
          letterUrl: page?.url || null,
        });
      });
      return { ...out, letter, page, pageError };
    },

    /** Close this round (after a revision decision) and open the next one. */
    async startNextRound(issueKey) {
      return mutate(issueKey, (record, { now }) => {
        const last = record.decisions[record.decisions.length - 1];
        if (!last || last.round !== record.round) throw new Error('Record a decision for this round first.');
        if (last.decision === 'accept' || last.decision === 'reject') throw new Error('This item has a final decision; there is no next round.');
        record.rounds.push({ round: record.round, reviewers: record.reviewers, decision: last.decision, closedAt: now });
        record.round += 1;
        // Keep reviewers who submitted, re-invited for the revision.
        record.reviewers = record.reviewers
          .filter((r) => r.status === 'submitted')
          .map((r) => ({ ...r, id: `${r.id}-r${record.round}`, status: 'invited', invitedAt: now, respondedAt: null, dueAt: null, submittedAt: null, recommendation: null, commentsToAuthor: '', confidentialComments: '' }));
        record.decisions = record.decisions.map((d) => ({ ...d, final: d.decision === 'accept' || d.decision === 'reject' ? d.final : false }));
      });
    },

    async board(projectKey) {
      if (!PROJECT_KEY.test(projectKey || '')) throw new Error('Open the board brief from a Jira project.');
      const [issues, config] = await Promise.all([jira.searchProject(projectKey), getConfig()]);
      const now = clock();
      const records = await Promise.all(issues.map((i) => store.get(recordKey(i.key))));
      const briefs = issues
        .map((issue, idx) => ({ issue, record: records[idx] }))
        .filter((x) => x.record)
        .map((x) => manuscriptBrief(x.record, x.issue, config, now));
      return { board: boardBrief(briefs, config, now), config, untracked: issues.filter((_, i) => !records[i]).map((i) => ({ key: i.key, summary: i.summary })) };
    },

    async publishBoard(projectKey, siteUrl) {
      const { board, config } = await svc.board(projectKey);
      if (!config.confluenceSpaceKey) throw new Error('Set a Confluence space in BoardBrief settings first.');
      const page = await confluence.createDraftPage({
        spaceKey: config.confluenceSpaceKey,
        title: `${board.title} (${projectKey})`,
        storage: boardBriefStorage(board, siteUrl),
      });
      return { page, board };
    },

    /**
     * Who on the board has capacity? Uses Teamwork Graph as the current user:
     * my teams -> board team -> members -> each member's assigned Jira work items.
     */
    async capacity(issueKey, accountId) {
      const { record, config } = await load(issueKey);
      const me = userAri(accountId);
      if (!me) throw new Error('No signed-in user.');
      const notes = [];
      const teams = await graph.all('userTeams', { userId: me });
      if (!teams.ok) return { suggestions: [], skipped: [], notes: [`Teamwork Graph could not read your teams (${teams.error}).`] };
      const team = pickBoardTeam(teams.nodes, config.boardTeamAri);
      if (!team) {
        return {
          suggestions: [],
          skipped: [],
          teams: teams.nodes.map((t) => ({ id: t.id, name: t.displayName })),
          notes: ['No editorial board or review team found. Pick your board team in BoardBrief settings, or name a team with "Editorial", "Board", "Review" or "Legal".'],
        };
      }
      const members = await graph.all('teamMembers', { teamAri: team.id });
      if (!members.ok) return { suggestions: [], skipped: [], notes: [`Members of ${team.displayName} could not be read (${members.error}).`] };
      if (!members.complete) notes.push('Only the first 100 team members were read.');
      const people = members.nodes.slice(0, 25);
      if (members.nodes.length > 25) notes.push('Workload was read for the first 25 members only.');
      const loads = await Promise.all(
        people.map(async (m) => {
          const work = await graph.all('assignedWork', { userId: m.id }, 2);
          if (!work.ok) notes.push(`Workload for ${m.name || 'a member'} could not be read (${work.error}).`);
          const open = (work.nodes || []).filter(isOpenItem);
          return {
            accountId: m.accountId || accountIdFromAri(m.id),
            name: m.name || 'Unknown member',
            openItems: work.ok ? open.length : null,
            workloadUnknown: !work.ok,
            truncated: !work.complete,
            sampleItems: work.ok ? open.slice(0, 3).map(workItemLabel).filter(Boolean) : [],
            ok: work.ok,
          };
        })
      );
      // Keep members whose assigned-work query failed; rank them after known workloads
      // instead of dropping the whole suggestion list.
      const ranked = rankCapacity(loads, record.manuscript, record.reviewers);
      return { team: { id: team.id, name: team.displayName }, ...ranked, notes };
    },


    /**
     * Judges' shortcut: create four fictional sample manuscripts in this project
     * and replay a realistic review history through the real service.
     */
    async loadSample(projectKey) {
      if (!PROJECT_KEY.test(projectKey || '')) throw new Error('Open the board brief from a Jira project.');
      const keyMap = {};
      for (const s of SAMPLE_ISSUES) {
        keyMap[s.key] = await jira.createIssue(projectKey, `${s.summary} (sample)`, 'Fictional sample manuscript created by BoardBrief. Safe to delete.');
      }
      const config = await getConfig();
      const patch = {};
      for (const k of ['venue', 'editorName']) if (!config[k]) patch[k] = SAMPLE_CONFIG[k];
      if (!config.jiraProjectKey) patch.jiraProjectKey = projectKey;
      if (Object.keys(patch).length) await saveConfig(patch);
      const shiftMs = Date.parse(clock()) - Date.parse(SAMPLE_BASE);
      await replaySample({ makeService: (c) => createService({ ...deps, clock: c }), store, keyMap, shiftMs });
      return { created: Object.values(keyMap), ...(await svc.board(projectKey)) };
    },

    /**
     * Resolve a Jira project for Rovo / board actions.
     * Order: an explicit key, the configured default, a single project that
     * already has BoardBrief data. Never falls back to a hardcoded key.
     */
    async resolveProjectKey(hint) {
      const requested = typeof hint === 'string' ? hint.trim().toUpperCase() : '';
      if (PROJECT_KEY.test(requested)) return { key: requested, source: 'hint' };
      const config = await getConfig();
      if (PROJECT_KEY.test(config.jiraProjectKey || '')) return { key: config.jiraProjectKey, source: 'config' };
      const keys = projectKeysFromRecords(await store.list('ms:'));
      if (keys.length === 1) return { key: keys[0], source: 'data' };
      if (keys.length > 1) {
        return {
          error: `I need a Jira project key. BoardBrief has data in: ${keys.join(', ')}. Tell me which project to use.`,
          projects: keys,
        };
      }
      return { error: 'I need a Jira project key. Open a BoardBrief project or tell me its key.' };
    },

    agentBrief: async (issueKey) => {
      const v = await view(issueKey);
      return briefForAgent(v.brief);
    },
  };
  return svc;
}
