// Pure helpers for the publications page. No DOM access: the page module owns rendering.

/** Citation key of a publication: its PDF file name without the extension ("C13.pdf" -> "C13"). */
export function keyOf(pub) {
  return String(pub.pdfFile ?? '').replace(/\.[^.]*$/, '');
}

/** Full name of the publication's track, or null when it has none or it is not listed in tracks. */
export function trackName(pub, tracks) {
  if (!pub.track) return null;
  const track = (tracks ?? []).find((t) => t.acronym === pub.track);
  return track ? track.full_name : null;
}

/** Text prepared for matching: tags stripped, accents removed, lower-cased, whitespace collapsed and trimmed. */
export function normalize(text) {
  return String(text ?? '')
    .replace(/<[^>]*>/g, ' ')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** The query's non-empty normalized tokens. */
export function tokenize(query) {
  return normalize(query).split(' ').filter(Boolean);
}

/** Normalized text a query is matched against: key, title, authors, venue, year, status, type and track. */
export function searchableText(pub, tracks) {
  const fields = [
    keyOf(pub),
    pub.title,
    pub.authors,
    pub.venue,
    pub.year,
    pub.status,
    pub.type,
    pub.track,
    trackName(pub, tracks),
  ];
  return normalize(fields.filter((field) => field != null).join(' '));
}

/** True when every query token occurs in the publication's searchable text; an empty query matches everything. */
export function matchesQuery(pub, query, tracks) {
  const tokens = tokenize(query);
  if (tokens.length === 0) return true;
  const text = searchableText(pub, tracks);
  return tokens.every((token) => text.includes(token));
}

/** Publications of the given type ('all' for any) that match the query, in their original order. */
export function filterPublications(pubs, { type = 'all', query = '' } = {}, tracks = []) {
  return pubs.filter((pub) => (type === 'all' || pub.type === type) && matchesQuery(pub, query, tracks));
}

/** Totals shown on the filter buttons: { all, journal, conference }. */
export function countByType(pubs) {
  return {
    all: pubs.length,
    journal: pubs.filter((pub) => pub.type === 'journal').length,
    conference: pubs.filter((pub) => pub.type === 'conference').length,
  };
}

/** Groups publications by year, newest first, keeping their order; ones without an integer year go last under year null. */
export function groupByYear(pubs) {
  const byYear = new Map();
  const undated = [];
  for (const pub of pubs) {
    if (!Number.isInteger(pub.year)) {
      undated.push(pub);
    } else if (byYear.has(pub.year)) {
      byYear.get(pub.year).push(pub);
    } else {
      byYear.set(pub.year, [pub]);
    }
  }
  const groups = [...byYear]
    .sort(([a], [b]) => b - a)
    .map(([year, items]) => ({ year, items }));
  if (undated.length > 0) groups.push({ year: null, items: undated });
  return groups;
}
