import React from 'react';

export function Pill({ tone = 'neutral', children, title }) {
  return (
    <span className={`pill pill-${tone}`} title={title}>
      {children}
    </span>
  );
}

export function Button({ variant = 'primary', busy, children, ...rest }) {
  return (
    <button className={`btn btn-${variant}`} disabled={busy || rest.disabled} {...rest}>
      {busy ? <span className="spinner" aria-hidden /> : null}
      {children}
    </button>
  );
}

export function Card({ title, aside, children, className = '' }) {
  return (
    <section className={`card ${className}`}>
      {title || aside ? (
        <header className="card-head">
          {title ? <h3>{title}</h3> : <span />}
          {aside}
        </header>
      ) : null}
      {children}
    </section>
  );
}

export function Field({ label, hint, children }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {hint ? <span className="field-hint">{hint}</span> : null}
    </label>
  );
}

export function Segmented({ value, options, onChange }) {
  return (
    <div className="segmented" role="tablist">
      {options.map((o) => (
        <button key={o.value} role="tab" aria-selected={value === o.value} className={value === o.value ? 'on' : ''} onClick={() => onChange(o.value)}>
          {o.label}
          {o.badge ? <span className="seg-badge">{o.badge}</span> : null}
        </button>
      ))}
    </div>
  );
}

export function Empty({ children }) {
  return <p className="empty">{children}</p>;
}

export function ErrorBar({ error, onClose }) {
  if (!error) return null;
  return (
    <div className="errorbar" role="alert">
      <span>{error}</span>
      <button className="link" onClick={onClose}>
        Dismiss
      </button>
    </div>
  );
}

export const STATE_TONE = {
  'awaiting-response': 'neutral',
  'no-response': 'warn',
  'in-progress': 'info',
  'due-soon': 'warn',
  overdue: 'danger',
  submitted: 'ok',
  declined: 'muted',
  withdrawn: 'muted',
};

export const STAGE_TONE = { setup: 'muted', inviting: 'warn', review: 'info', ready: 'ok', decided: 'dark' };

export function fmtDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}
