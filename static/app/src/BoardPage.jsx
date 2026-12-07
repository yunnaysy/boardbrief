import React, { useState } from 'react';
import { call, openUrl } from './api.js';
import { Button, Card, Empty, ErrorBar, Pill, STAGE_TONE } from './ui.jsx';

export default function BoardPage({ initial }) {
  const [data, setData] = useState(initial);
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);
  const [page, setPage] = useState(null);
  const { board, untracked, siteUrl } = data;
  const t = board.totals;

  async function refresh() {
    setBusy('refresh');
    try {
      const r = await call('board');
      setData((d) => ({ ...d, ...r }));
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(null);
    }
  }
  async function loadSample() {
    setBusy('sample');
    setError(null);
    try {
      const r = await call('loadSample');
      setData((d) => ({ ...d, ...r }));
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(null);
    }
  }
  async function publish() {
    setBusy('pub');
    setError(null);
    try {
      const r = await call('publishBoard');
      setPage(r.page);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="board">
      <div className="hero glass">
        <div className="hero-top">
          <Pill tone="dark">{data.projectKey}</Pill>
          <span className="meta">Generated from Jira · rule-based</span>
        </div>
        <h2 className="headline">{board.title}</h2>
        <div className="row">
          <Button busy={busy === 'pub'} onClick={publish}>Save to Confluence as draft</Button>
          <Button variant="ghost" busy={busy === 'refresh'} onClick={refresh}>Refresh</Button>
          {page?.url ? <button className="link" onClick={() => openUrl(page.url)}>Open the draft</button> : null}
        </div>
      </div>
      <ErrorBar error={error} onClose={() => setError(null)} />
      <div className="stats">
        <Stat n={t.ready} label="Ready for decision" />
        <Stat n={t.review} label="Under review" />
        <Stat n={t.inviting} label="Finding reviewers" />
        <Stat n={t.overdueReviews} label="Overdue reviews" tone={t.overdueReviews ? 'danger' : ''} />
        <Stat n={t.conflicts} label="Possible conflicts" tone={t.conflicts ? 'warn' : ''} />
        <Stat n={t.medianDaysOpen ?? '—'} label="Median days open" />
      </div>
      <Card title="Agenda">
        {board.items.length ? (
          <table className="agenda">
            <thead>
              <tr><th>Item</th><th>Stage</th><th>Brief</th><th>Days</th><th>Next action</th></tr>
            </thead>
            <tbody>
              {board.items.map((b) => (
                <tr key={b.key}>
                  <td>
                    <button className="link strong" onClick={() => openUrl(`${siteUrl || ''}/browse/${b.key}`)}>{b.key}</button>
                    <div className="muted small">{b.title}</div>
                  </td>
                  <td><Pill tone={STAGE_TONE[b.stage]}>{b.stageLabel}</Pill></td>
                  <td>
                    {b.headline}
                    {b.risks.filter((r) => r.severity === 'high').map((r, i) => (
                      <div key={i} className="risk-inline">{r.text}</div>
                    ))}
                  </td>
                  <td className="num">{b.daysOpen ?? ''}</td>
                  <td>{b.actions[0] || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="stack">
            <Empty>No work items use BoardBrief yet. Open a work item and fill in its BoardBrief panel, or load four fictional sample manuscripts to try it.</Empty>
            <div className="row"><Button busy={busy === 'sample'} onClick={loadSample}>Load sample manuscripts</Button></div>
          </div>
        )}
      </Card>
      {untracked.length ? (
        <Card title="Not tracked yet">
          <p className="muted small">{untracked.map((u) => u.key).join(', ')}</p>
        </Card>
      ) : null}
    </div>
  );
}

function Stat({ n, label, tone = '' }) {
  return (
    <div className={`stat glass ${tone}`}>
      <span className="stat-n">{n}</span>
      <span className="stat-l">{label}</span>
    </div>
  );
}
