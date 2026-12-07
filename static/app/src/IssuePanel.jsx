import React, { useEffect, useMemo, useState } from 'react';
import { call, openUrl } from './api.js';
import { Button, Card, Empty, ErrorBar, Field, Pill, Segmented, STAGE_TONE, STATE_TONE, fmtDate } from './ui.jsx';

const DECISIONS = ['accept', 'minor', 'major', 'reject'];
const AGREEMENT = { none: 'No reviews', unanimous: 'Unanimous', mixed: 'Mixed', split: 'Split' };

export default function IssuePanel({ initial }) {
  const [data, setData] = useState(initial);
  const [tab, setTab] = useState(initial.tab || (initial.brief.stage === 'setup' ? 'details' : 'brief'));
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null);
  const { brief, record, config } = data;
  const labels = config.profile === 'legal'
    ? { item: 'matter', reviewer: 'counsel', decisions: { accept: 'Approve', minor: 'Approve with changes', major: 'Revise and resubmit', reject: 'Decline' } }
    : { item: 'manuscript', reviewer: 'reviewer', decisions: { accept: 'Accept', minor: 'Minor revision', major: 'Major revision', reject: 'Reject' } };

  async function run(key, name, payload, after) {
    setBusy(key);
    setError(null);
    try {
      const res = await call(name, payload);
      if (res?.brief) setData((d) => ({ ...d, brief: res.brief, record: res.record || d.record, config: res.config || d.config }));
      if (after) after(res);
      return res;
    } catch (e) {
      setError(e.message);
      return null;
    } finally {
      setBusy(null);
    }
  }

  const riskCount = brief.risks.length;
  return (
    <div className="panel">
      <Hero brief={brief} />
      <ErrorBar error={error} onClose={() => setError(null)} />
      <Segmented
        value={tab}
        onChange={setTab}
        options={[
          { value: 'brief', label: 'Brief', badge: riskCount || null },
          { value: 'reviewers', label: config.profile === 'legal' ? 'Counsel' : 'Reviewers', badge: brief.summary.total || null },
          { value: 'decision', label: 'Decision' },
          { value: 'details', label: 'Details' },
          { value: 'settings', label: 'Settings' },
        ]}
      />
      {tab === 'brief' && <BriefTab brief={brief} goto={setTab} />}
      {tab === 'reviewers' && <ReviewersTab brief={brief} record={record} labels={labels} run={run} busy={busy} />}
      {tab === 'decision' && <DecisionTab brief={brief} record={record} labels={labels} run={run} busy={busy} autoPreview={initial.autoPreview} />}
      {tab === 'details' && <DetailsTab record={record} labels={labels} run={run} busy={busy} />}
      {tab === 'settings' && <SettingsTab config={config} run={run} busy={busy} onSaved={(c) => setData((d) => ({ ...d, config: c }))} />}
      <footer className="foot">Rule-based and auditable. No AI-generated text in letters. Ask the BoardBrief agent in Rovo for a spoken brief.</footer>
    </div>
  );
}

function Hero({ brief }) {
  return (
    <div className="hero glass">
      <div className="hero-top">
        <Pill tone={STAGE_TONE[brief.stage]}>{brief.stageLabel}</Pill>
        <span className="meta">
          {brief.ref}
          {brief.daysOpen != null ? ` · ${brief.daysOpen} days open` : ''}
          {brief.latestDecision ? ` · round ${brief.latestDecision.round}` : ''}
        </span>
      </div>
      <h2 className="headline">{brief.headline}</h2>
      <div className="dots" aria-label="Reviewer states">
        {brief.reviewers.map((r) => (
          <span key={r.id} className={`dot dot-${STATE_TONE[r.state]}`} title={`${r.label}: ${r.stateLabel}`} />
        ))}
      </div>
    </div>
  );
}

function BriefTab({ brief, goto }) {
  const c = brief.consensus;
  return (
    <div className="stack">
      <Card title="Suggested decision" aside={c.suggestedLabel ? <Pill tone={c.disagreement ? 'danger' : c.agreement === 'unanimous' ? 'ok' : 'info'}>{AGREEMENT[c.agreement]}</Pill> : null}>
        {c.suggestedLabel ? <p className="big">{c.suggestedLabel}{!c.ready ? <span className="muted"> · provisional</span> : null}</p> : <Empty>No reviews submitted yet.</Empty>}
        <ul className="reasons">
          {c.reasons.map((r, i) => (
            <li key={i}>{r}</li>
          ))}
        </ul>
        {c.ready ? (
          <Button variant="primary" onClick={() => goto('decision')}>
            Draft the letter
          </Button>
        ) : null}
      </Card>
      <div className="grid2">
        <Card title="Risks">
          {brief.risks.length ? (
            <ul className="risks">
              {brief.risks.map((r, i) => (
                <li key={i} className={`risk-${r.severity}`}>
                  {r.text}
                </li>
              ))}
            </ul>
          ) : (
            <Empty>Nothing at risk.</Empty>
          )}
        </Card>
        <Card title="Next actions">
          {brief.actions.length ? (
            <ol className="actions">
              {brief.actions.map((a, i) => (
                <li key={i}>{a}</li>
              ))}
            </ol>
          ) : (
            <Empty>No action needed.</Empty>
          )}
        </Card>
      </div>
    </div>
  );
}

const EMPTY_REVIEWER = { name: '', email: '', affiliation: '', expertise: '' };

function ReviewersTab({ brief, record, labels, run, busy }) {
  const [form, setForm] = useState(EMPTY_REVIEWER);
  const [reviewing, setReviewing] = useState(null);
  const [cap, setCap] = useState(null);
  const raw = useMemo(() => Object.fromEntries(record.reviewers.map((r) => [r.id, r])), [record]);

  function add(e) {
    e.preventDefault();
    run('add', 'addReviewer', form, () => setForm(EMPTY_REVIEWER));
  }

  return (
    <div className="stack">
      <Card title={`${labels.reviewer === 'counsel' ? 'Counsel' : 'Reviewers'} · round ${record.round}`}>
        {brief.reviewers.length ? (
          <ul className="rlist">
            {brief.reviewers.map((r) => (
              <li key={r.id} className="rrow">
                <div className="rmain">
                  <div className="rname">
                    <strong>{r.name}</strong> <span className="muted">{r.label}{r.affiliation ? ` · ${r.affiliation}` : ''}</span>
                  </div>
                  <div className="rmeta">
                    <Pill tone={STATE_TONE[r.state]}>{r.stateLabel}</Pill>
                    {r.state === 'overdue' ? <span className="late">{r.daysLate}d late</span> : null}
                    {r.dueAt && r.status === 'accepted' ? <span className="muted">due {fmtDate(r.dueAt)}</span> : null}
                    {r.recommendationLabel ? <Pill tone="dark">{r.recommendationLabel}</Pill> : null}
                    {r.coi.length ? (
                      <Pill tone={r.coi.some((f) => f.severity === 'high') ? 'danger' : 'warn'} title={r.coi.map((f) => f.message).join(' ')}>
                        {r.coi.length === 1 ? 'Possible conflict' : `${r.coi.length} possible conflicts`}
                      </Pill>
                    ) : null}
                  </div>
                  {r.coi.length ? <div className="coi">{r.coi.map((f) => f.message).join(' ')}</div> : null}
                </div>
                <div className="ractions">
                  {r.status === 'invited' && (
                    <>
                      <Button variant="ghost" busy={busy === `acc${r.id}`} onClick={() => run(`acc${r.id}`, 'setReviewerStatus', { id: r.id, to: 'accepted' })}>Accepted</Button>
                      <Button variant="ghost" busy={busy === `dec${r.id}`} onClick={() => run(`dec${r.id}`, 'setReviewerStatus', { id: r.id, to: 'declined' })}>Declined</Button>
                    </>
                  )}
                  {r.status === 'accepted' && <Button variant="primary" onClick={() => setReviewing(r.id)}>Log review</Button>}
                  {(r.status === 'declined' || r.status === 'withdrawn') && (
                    <Button variant="ghost" busy={busy === `inv${r.id}`} onClick={() => run(`inv${r.id}`, 'setReviewerStatus', { id: r.id, to: 'invited' })}>Re-invite</Button>
                  )}
                  {(r.status === 'invited' || r.status === 'accepted') && (
                    <Button variant="ghost" busy={busy === `wd${r.id}`} onClick={() => run(`wd${r.id}`, 'setReviewerStatus', { id: r.id, to: 'withdrawn' })}>Withdraw</Button>
                  )}
                  {r.status !== 'submitted' && (
                    <Button variant="ghost" busy={busy === `rm${r.id}`} onClick={() => run(`rm${r.id}`, 'removeReviewer', { id: r.id })}>Remove</Button>
                  )}
                </div>
                {reviewing === r.id && <ReviewForm reviewer={raw[r.id]} labels={labels} busy={busy} onCancel={() => setReviewing(null)} onSubmit={(extra) => run(`sub${r.id}`, 'setReviewerStatus', { id: r.id, to: 'submitted', extra }, () => setReviewing(null))} />}
              </li>
            ))}
          </ul>
        ) : (
          <Empty>No {labels.reviewer}s yet. Add one below, or find who on your board has capacity.</Empty>
        )}
      </Card>

      <Card
        title="Who has capacity?"
        aside={
          <Button variant="ghost" busy={busy === 'cap'} onClick={() => run('cap', 'capacity', {}, setCap)}>
            Check with Teamwork Graph
          </Button>
        }
      >
        {!cap ? (
          <Empty>Ranks your editorial board or review team by open Jira work, skipping anyone with a high conflict flag.</Empty>
        ) : (
          <>
            {cap.team ? <p className="muted">From team <strong>{cap.team.name}</strong></p> : null}
            {cap.suggestions.length ? (
              <ul className="cap">
                {cap.suggestions.map((s) => (
                  <li key={s.accountId}>
                    <span>
                      <strong>{s.name}</strong> <span className="muted">{s.reason}</span>
                      {s.cautions.length ? <span className="coi"> {s.cautions.join(' ')}</span> : null}
                    </span>
                    <Button variant="ghost" onClick={() => setForm({ ...EMPTY_REVIEWER, name: s.name, accountId: s.accountId })}>Use</Button>
                  </li>
                ))}
              </ul>
            ) : null}
            {cap.skipped?.length ? <p className="muted small">Skipped: {cap.skipped.map((s) => `${s.name} (${s.reason})`).join('; ')}</p> : null}
            {cap.notes?.map((n, i) => (
              <p key={i} className="note">{n}</p>
            ))}
          </>
        )}
      </Card>

      <Card title={`Invite a ${labels.reviewer}`}>
        <form className="form" onSubmit={add}>
          <div className="grid2">
            <Field label="Name"><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></Field>
            <Field label="Email"><input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
            <Field label="Affiliation" hint="Used for the conflict-of-interest screen"><input value={form.affiliation} onChange={(e) => setForm({ ...form, affiliation: e.target.value })} /></Field>
            <Field label="Expertise"><input value={form.expertise} onChange={(e) => setForm({ ...form, expertise: e.target.value })} /></Field>
          </div>
          <Button type="submit" busy={busy === 'add'}>Add as invited</Button>
        </form>
      </Card>
    </div>
  );
}

function ReviewForm({ labels, onSubmit, onCancel, busy, reviewer }) {
  const [rec, setRec] = useState('minor');
  const [toAuthor, setToAuthor] = useState('');
  const [confidential, setConfidential] = useState('');
  return (
    <form className="form review-form" onSubmit={(e) => { e.preventDefault(); onSubmit({ recommendation: rec, commentsToAuthor: toAuthor, confidentialComments: confidential }); }}>
      <div className="choices">
        {DECISIONS.map((d) => (
          <button type="button" key={d} className={`choice ${rec === d ? 'on' : ''}`} onClick={() => setRec(d)}>{labels.decisions[d]}</button>
        ))}
      </div>
      <Field label="Comments to the author" hint="Goes into the decision letter, anonymised"><textarea rows={4} value={toAuthor} onChange={(e) => setToAuthor(e.target.value)} /></Field>
      <Field label="Confidential comments to the editor" hint="Never included in letters or Rovo answers"><textarea rows={2} value={confidential} onChange={(e) => setConfidential(e.target.value)} /></Field>
      <div className="row">
        <Button type="submit" busy={busy === `sub${reviewer.id}`}>Save review</Button>
        <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}

function DecisionTab({ brief, record, labels, run, busy, autoPreview }) {
  const [decision, setDecision] = useState(brief.consensus.suggested || 'minor');
  const [letter, setLetter] = useState(null);
  const [saved, setSaved] = useState(null);
  const thisRound = record.decisions.filter((d) => d.round === record.round);
  useEffect(() => {
    if (autoPreview) run('draft', 'draftLetter', { decision }, setLetter);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const canNextRound = thisRound.length && ['minor', 'major'].includes(thisRound[thisRound.length - 1].decision);

  return (
    <div className="stack">
      <Card title="Decision" aside={brief.consensus.suggestedLabel ? <span className="muted">Suggested: {brief.consensus.suggestedLabel}</span> : null}>
        <div className="choices">
          {DECISIONS.map((d) => (
            <button key={d} className={`choice ${decision === d ? 'on' : ''}`} onClick={() => { setDecision(d); setLetter(null); }}>
              {labels.decisions[d]}
              {brief.consensus.suggested === d ? <span className="tick"> ✓</span> : null}
            </button>
          ))}
        </div>
        {brief.consensus.suggested && decision !== brief.consensus.suggested ? <p className="note">This differs from the rule-based suggestion. BoardBrief will record that you overrode it.</p> : null}
        <div className="row">
          <Button variant="ghost" busy={busy === 'draft'} onClick={() => run('draft', 'draftLetter', { decision }, setLetter)}>Preview letter</Button>
          <Button busy={busy === 'rec'} onClick={() => run('rec', 'recordDecision', { decision }, (r) => { setSaved(r); setLetter(r?.letter || null); })}>Record decision and save draft</Button>
        </div>
        {saved?.page?.url ? (
          <p className="ok-note">Saved as a Confluence draft. <button className="link" onClick={() => openUrl(saved.page.url)}>Open the draft</button></p>
        ) : null}
        {saved?.pageError ? <p className="note">{saved.pageError}</p> : null}
      </Card>
      {letter ? (
        <Card title={letter.subject} aside={letter.missing.length ? <Pill tone="warn">{letter.missing.length} to fill</Pill> : <Pill tone="ok">Complete</Pill>}>
          <pre className="letter">{letter.text}</pre>
          {letter.missing.length ? <p className="note">Fill before sending: {letter.missing.join(', ')}. Set them in Settings or Details.</p> : null}
          <p className="muted small">{letter.note}</p>
        </Card>
      ) : null}
      <Card title="History">
        {record.decisions.length ? (
          <ul className="history">
            {[...record.decisions].reverse().map((d, i) => (
              <li key={i}>
                <strong>Round {d.round}: {d.label}</strong> <span className="muted">{fmtDate(d.at)}{d.byName ? ` · ${d.byName}` : ''}{d.overrodeSuggestion ? ' · overrode suggestion' : ''}</span>
                {d.letterUrl ? <button className="link" onClick={() => openUrl(d.letterUrl)}>Letter</button> : null}
              </li>
            ))}
          </ul>
        ) : (
          <Empty>No decisions yet.</Empty>
        )}
        {canNextRound ? (
          <Button variant="ghost" busy={busy === 'round'} onClick={() => run('round', 'startNextRound', {})}>Start revision round {record.round + 1}</Button>
        ) : null}
      </Card>
    </div>
  );
}

function DetailsTab({ record, labels, run, busy }) {
  const m = record.manuscript || {};
  const [ref, setRef] = useState(m.ref || '');
  const [submittedAt, setSubmittedAt] = useState((m.submittedAt || '').slice(0, 10));
  const [authors, setAuthors] = useState(m.authors?.length ? m.authors : [{ name: '', email: '', affiliation: '', corresponding: true }]);
  const [excluded, setExcluded] = useState((m.excludedReviewers || []).join('\n'));
  const set = (i, k, v) => setAuthors(authors.map((a, j) => (j === i ? { ...a, [k]: v } : k === 'corresponding' && v ? { ...a, corresponding: false } : a)));
  return (
    <Card title={`${labels.item === 'matter' ? 'Matter' : 'Manuscript'} details`}>
      <form className="form" onSubmit={(e) => { e.preventDefault(); run('details', 'saveManuscript', { ref, submittedAt: submittedAt || null, authors, excludedReviewers: excluded.split('\n') }); }}>
        <div className="grid2">
          <Field label={labels.item === 'matter' ? 'Matter number' : 'Manuscript ID'} hint="Defaults to the Jira key"><input value={ref} onChange={(e) => setRef(e.target.value)} /></Field>
          <Field label="Submitted on" hint="Defaults to the Jira created date"><input type="date" value={submittedAt} onChange={(e) => setSubmittedAt(e.target.value)} /></Field>
        </div>
        <span className="field-label">{labels.item === 'matter' ? 'Requesters' : 'Authors'}</span>
        {authors.map((a, i) => (
          <div key={i} className="author">
            <input placeholder="Name" value={a.name} onChange={(e) => set(i, 'name', e.target.value)} />
            <input placeholder="Email" value={a.email} onChange={(e) => set(i, 'email', e.target.value)} />
            <input placeholder="Affiliation" value={a.affiliation} onChange={(e) => set(i, 'affiliation', e.target.value)} />
            <label className="check"><input type="radio" checked={!!a.corresponding} onChange={() => set(i, 'corresponding', true)} /> Letter to</label>
            <button type="button" className="link" onClick={() => setAuthors(authors.filter((_, j) => j !== i))}>Remove</button>
          </div>
        ))}
        <button type="button" className="link" onClick={() => setAuthors([...authors, { name: '', email: '', affiliation: '', corresponding: false }])}>+ Add another</button>
        <Field label={`${labels.reviewer === 'counsel' ? 'Counsel' : 'Reviewers'} the ${labels.item === 'matter' ? 'requester' : 'authors'} asked to exclude`} hint="One name per line"><textarea rows={2} value={excluded} onChange={(e) => setExcluded(e.target.value)} /></Field>
        <Button type="submit" busy={busy === 'details'}>Save details</Button>
      </form>
    </Card>
  );
}

function SettingsTab({ config, run, busy, onSaved }) {
  const [c, setC] = useState(config);
  const p = c.policy;
  const setP = (k, v) => setC({ ...c, policy: { ...p, [k]: Number(v) } });
  return (
    <Card title="Board settings" aside={<span className="muted small">Shared by every work item on this site</span>}>
      <form className="form" onSubmit={(e) => { e.preventDefault(); run('cfg', 'saveConfig', c, (r) => r && onSaved(r)); }}>
        <div className="choices">
          <button type="button" className={`choice ${c.profile === 'journal' ? 'on' : ''}`} onClick={() => setC({ ...c, profile: 'journal' })}>Journal editorial board</button>
          <button type="button" className={`choice ${c.profile === 'legal' ? 'on' : ''}`} onClick={() => setC({ ...c, profile: 'legal' })}>Legal review team</button>
        </div>
        <div className="grid2">
          <Field label={c.profile === 'legal' ? 'Team name' : 'Journal name'}><input value={c.venue} onChange={(e) => setC({ ...c, venue: e.target.value })} /></Field>
          <Field label="Letters signed by"><input value={c.editorName} onChange={(e) => setC({ ...c, editorName: e.target.value })} /></Field>
          <Field label="Default Jira project key" hint="Used by the Rovo agent when no project is in context"><input value={c.jiraProjectKey || ''} onChange={(e) => setC({ ...c, jiraProjectKey: e.target.value })} /></Field>
          <Field label="Confluence space key" hint="Letters and board briefs are saved here as drafts"><input value={c.confluenceSpaceKey} onChange={(e) => setC({ ...c, confluenceSpaceKey: e.target.value })} /></Field>
          <Field label="Reviews needed"><input type="number" min="1" value={p.minReviews} onChange={(e) => setP('minReviews', e.target.value)} /></Field>
          <Field label="Days to answer an invitation"><input type="number" min="1" value={p.responseDays} onChange={(e) => setP('responseDays', e.target.value)} /></Field>
          <Field label="Days to submit a review"><input type="number" min="1" value={p.reviewDays} onChange={(e) => setP('reviewDays', e.target.value)} /></Field>
          <Field label="Target days to first decision"><input type="number" min="1" value={p.targetDecisionDays} onChange={(e) => setP('targetDecisionDays', e.target.value)} /></Field>
        </div>
        <Button type="submit" busy={busy === 'cfg'}>Save settings</Button>
      </form>
    </Card>
  );
}
