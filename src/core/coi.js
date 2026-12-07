/**
 * Conflict-of-interest screen between a reviewer and a manuscript's authors.
 * Rule-based and explainable; it flags, it never blocks. The editor decides.
 */

const GENERIC_DOMAINS = new Set([
  'gmail.com', 'googlemail.com', 'yahoo.com', 'yahoo.co.id', 'outlook.com', 'hotmail.com', 'live.com',
  'icloud.com', 'me.com', 'proton.me', 'protonmail.com', 'aol.com', 'mail.com', 'gmx.com', 'yandex.com',
]);

const STOP = new Set(['university', 'universitas', 'universidad', 'of', 'the', 'and', 'institute', 'institut', 'college', 'school', 'faculty', 'fakultas', 'department', 'dept', 'law', 'firm', 'llp', 'inc', 'ltd', 'pt', 'tbk', 'de', 'di']);

export function normName(s) {
  return String(s || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Distinctive tokens of an affiliation, e.g. "Universitas Sumatera Utara" -> ["sumatera","utara"]. */
export function affiliationTokens(s) {
  return normName(s)
    .split(' ')
    .filter((t) => t.length > 1 && !STOP.has(t));
}

export function sameAffiliation(a, b) {
  const x = affiliationTokens(a);
  const y = affiliationTokens(b);
  if (x.length === 0 || y.length === 0) return false;
  const ys = new Set(y);
  const shared = x.filter((t) => ys.has(t));
  // all distinctive tokens of the shorter name appear in the longer one
  return shared.length === Math.min(new Set(x).size, ys.size);
}

export function emailDomain(email) {
  const m = String(email || '').toLowerCase().match(/@([a-z0-9.-]+)$/);
  return m ? m[1] : '';
}

function personKey(name) {
  // "Wahyuni, Sri" and "Sri Wahyuni" -> "sri wahyuni"
  const n = String(name || '').includes(',') ? String(name).split(',').reverse().join(' ') : name;
  return normName(n).split(' ').sort().join(' ');
}

/**
 * @param reviewer {name,email,affiliation,recentCoauthors[]}
 * @param manuscript {authors:[{name,email,affiliation}], excludedReviewers:[name]}
 * @returns {flags:[{severity:'high'|'medium', code, message}], clear:boolean}
 */
export function checkConflicts(reviewer, manuscript) {
  const flags = [];
  const authors = manuscript?.authors || [];
  const rKey = personKey(reviewer.name);
  for (const a of authors) {
    if (rKey && personKey(a.name) === rKey) {
      flags.push({ severity: 'high', code: 'is-author', message: `${reviewer.name} is listed as an author.` });
    }
  }
  const coauthorKeys = new Set((reviewer.recentCoauthors || []).map(personKey));
  for (const a of authors) {
    if (coauthorKeys.has(personKey(a.name))) {
      flags.push({ severity: 'high', code: 'recent-coauthor', message: `${reviewer.name} recently co-authored with ${a.name}.` });
    }
  }
  for (const ex of manuscript?.excludedReviewers || []) {
    if (personKey(ex) === rKey) {
      flags.push({ severity: 'high', code: 'author-excluded', message: `The authors asked not to be reviewed by ${reviewer.name}.` });
    }
  }
  for (const a of authors) {
    if (reviewer.affiliation && a.affiliation && sameAffiliation(reviewer.affiliation, a.affiliation)) {
      flags.push({ severity: 'medium', code: 'same-affiliation', message: `${reviewer.name} and ${a.name} share an affiliation (${a.affiliation}).` });
      break;
    }
  }
  const rd = emailDomain(reviewer.email);
  if (rd && !GENERIC_DOMAINS.has(rd)) {
    const hit = authors.find((a) => emailDomain(a.email) === rd);
    if (hit) flags.push({ severity: 'medium', code: 'same-email-domain', message: `${reviewer.name} and ${hit.name} use the same email domain (${rd}).` });
  }
  // de-duplicate by code+message
  const seen = new Set();
  const unique = flags.filter((f) => (seen.has(f.code + f.message) ? false : seen.add(f.code + f.message)));
  return { flags: unique, clear: unique.length === 0 };
}
