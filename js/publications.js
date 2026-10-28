// Publications page: the full bibliography grouped by year, with a type filter,
// live search (matches highlighted), stat tiles and deep links (publications/#C13).

import { initPage, html, raw, escapeHtml, iconLink, assetUrl, scrollToDeepLink } from './site.js';
import {
  keyOf,
  trackName,
  tokenize,
  filterPublications,
  countByType,
  groupByYear,
} from './publications-logic.js';

const TYPES = ['all', 'journal', 'conference'];
const CHIP_LABELS = { all: 'All', journal: 'Journals', conference: 'Conferences' };
const TYPE_NAMES = { journal: 'Journal', conference: 'Conference' };
const TYPE_ICONS = { all: 'fa-solid fa-layer-group', journal: 'fa-solid fa-book', conference: 'fa-solid fa-people-group' };
const URL_SYNC_DELAY = 300;

// ---- Highlighting --------------------------------------------------------

/** One character folded the way normalize() folds text: accents removed, lower-cased. */
function foldChar(char) {
  return char.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/** The folded text plus, for every folded index, the [start, end) of the original character it came from. */
function foldText(text) {
  let folded = '';
  const starts = [];
  const ends = [];
  let index = 0;
  for (const char of text) {
    const f = foldChar(char);
    for (let k = 0; k < f.length; k++) {
      starts.push(index);
      ends.push(index + char.length);
    }
    folded += f;
    index += char.length;
  }
  return { folded, starts, ends };
}

/** Sorted, merged [start, end) ranges of text where any token occurs (accent- and case-insensitive). */
export function matchRanges(text, tokens) {
  const { folded, starts, ends } = foldText(text);
  const ranges = [];
  for (const token of tokens) {
    if (!token) continue;
    let from = 0;
    for (;;) {
      const at = folded.indexOf(token, from);
      if (at === -1) break;
      ranges.push([starts[at], ends[at + token.length - 1]]);
      from = at + 1;
    }
  }
  ranges.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const merged = [];
  for (const [start, end] of ranges) {
    const last = merged[merged.length - 1];
    if (last && start <= last[1]) last[1] = Math.max(last[1], end);
    else merged.push([start, end]);
  }
  return merged;
}

/** Plain text escaped for HTML, with every token match wrapped in <mark>. */
export function highlightText(text, tokens) {
  const str = String(text ?? '');
  const ranges = tokens.length > 0 ? matchRanges(str, tokens) : [];
  if (ranges.length === 0) return escapeHtml(str);
  let out = '';
  let pos = 0;
  for (const [start, end] of ranges) {
    out += escapeHtml(str.slice(pos, start)) + '<mark>' + escapeHtml(str.slice(start, end)) + '</mark>';
    pos = end;
  }
  return out + escapeHtml(str.slice(pos));
}

const ENTITIES = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&apos;': "'", '&nbsp;': ' ' };

function decodeEntities(text) {
  return text.replace(/&(?:amp|lt|gt|quot|#39|apos|nbsp);/g, (entity) => ENTITIES[entity]);
}

/** Trusted markup (e.g. authors with <b>…</b>) with matches marked inside its text nodes only; tags are left intact. */
export function highlightHtml(markup, tokens) {
  return String(markup ?? '')
    .split(/(<[^>]*>)/)
    .map((part) => (/^<[^>]*>$/.test(part) ? part : highlightText(decodeEntities(part), tokens)))
    .join('');
}

// ---- Rendering -----------------------------------------------------------

function plural(count, word) {
  return `${count} ${word}${count === 1 ? '' : 's'}`;
}

function linkLabel(url) {
  return /^https?:\/\/([\w-]+\.)*doi\.org\//i.test(String(url)) ? 'DOI' : 'Publisher';
}

function renderLinks(pub) {
  const items = [];
  if (pub.pdfFile) {
    const pdf = assetUrl('assets/papers/' + pub.pdfFile);
    items.push(['pdf', iconLink({ href: pdf, icon: 'fa-solid fa-file-pdf', label: 'PDF', external: true })]);
    items.push(['download', iconLink({ href: pdf, icon: 'fa-solid fa-download', label: 'Download', download: pub.pdfFile })]);
  }
  if (pub.link) {
    items.push(['external', iconLink({ href: pub.link, icon: 'fa-solid fa-arrow-up-right-from-square', label: linkLabel(pub.link), external: true })]);
  }
  if (items.length === 0) return '';
  return html`<ul class="link-row pub__links">${items.map(([kind, item]) => raw(html`<li class="pub__link pub__link--${kind}">${raw(item)}</li>`))}</ul>`;
}

function renderEntry(pub, tracks, tokens, visible) {
  const key = keyOf(pub);
  const track = trackName(pub, tracks);
  const typeName = TYPE_NAMES[pub.type] ?? pub.type;
  return html`
    <li class="card pub pub--${pub.type}" id="${key}"${visible ? '' : raw(' hidden')}>
      <a class="key pub__key" href="#${key}">${key}</a>
      <div class="pub__body">
        <h3 class="pub__title">${raw(highlightText(pub.title, tokens))}</h3>
        <p class="pub__authors">${raw(highlightHtml(pub.authors, tokens))}</p>
        <p class="pub__venue">
          <em>${raw(highlightText(pub.venue, tokens))}</em>${pub.year != null ? raw(html`, <span class="pub__year">${raw(highlightText(String(pub.year), tokens))}</span>`) : ''}
        </p>
        <p class="pub__tags">
          ${typeName ? raw(html`<span class="tag tag--${pub.type}"><i class="${TYPE_ICONS[pub.type] ?? 'fa-solid fa-file-lines'}" aria-hidden="true"></i>${typeName}</span>`) : ''}
          ${track ? raw(html`<span class="tag tag--track"><i class="fa-solid fa-tag" aria-hidden="true"></i>${track}</span>`) : ''}
          ${pub.status ? raw(html`<span class="tag tag--status"><i class="fa-regular fa-hourglass-half" aria-hidden="true"></i>${pub.status}</span>`) : ''}
        </p>
        ${raw(renderLinks(pub))}
      </div>
    </li>`;
}

/** The whole list: every year group and entry is rendered; filtered-out ones carry the hidden attribute. */
function renderList(pubs, tracks, state) {
  const tokens = tokenize(state.query);
  const visible = new Set(filterPublications(pubs, state, tracks));
  return groupByYear(pubs)
    .map(({ year, items }) => {
      const anyVisible = items.some((pub) => visible.has(pub));
      return html`
        <section class="pub-year"${anyVisible ? '' : raw(' hidden')}>
          <h2 class="pub-year__head"><span class="pub-year__label"><i class="fa-regular fa-calendar" aria-hidden="true"></i>${year ?? 'Undated'}</span></h2>
          <ol class="pub-list" role="list">
            ${items.map((pub) => raw(renderEntry(pub, tracks, tokens, visible.has(pub))))}
          </ol>
        </section>`;
    })
    .join('');
}

function renderChips(counts, type) {
  return TYPES.map((t) =>
    raw(html`<button type="button" class="chip chip--${t}" data-type="${t}" aria-pressed="${t === type ? 'true' : 'false'}"><i class="${TYPE_ICONS[t]}" aria-hidden="true"></i>${CHIP_LABELS[t]} <span class="chip__count">${counts[t]}</span></button>`),
  ).join('');
}

function renderStats(counts) {
  const tiles = [
    ['all', counts.all, 'Papers'],
    ['conference', counts.conference, 'Conference'],
    ['journal', counts.journal, 'Journal'],
  ];
  return tiles
    .map(([kind, value, label]) => html`<div class="stat stat--${kind}"><i class="stat__icon ${TYPE_ICONS[kind]}" aria-hidden="true"></i><div class="stat__value">${value}</div><div class="stat__label">${label}</div></div>`)
    .join('');
}

function renderLede(counts) {
  return html`${plural(counts.all, 'paper')} so far: ${counts.conference} in conference proceedings and ${counts.journal} in ${counts.journal === 1 ? 'journal' : 'journals'}.`;
}

function renderStatus(counts, shown, filtering) {
  return filtering ? html`<i class="fa-solid fa-filter" aria-hidden="true"></i> Showing ${shown} of ${counts.all}` : '';
}

function renderEmpty(state) {
  const query = state.query.trim();
  const message = query ? html`No papers match “${query}”.` : html`No ${TYPE_NAMES[state.type]?.toLowerCase() ?? ''} papers to show.`;
  return html`<p class="pub-empty__text"><i class="fa-solid fa-magnifying-glass-minus" aria-hidden="true"></i> ${raw(message)}</p><button type="button" class="btn btn--ghost btn--sm" data-clear><i class="fa-solid fa-xmark" aria-hidden="true"></i> Clear</button>`;
}

// ---- URL ------------------------------------------------------------------

function queryFromUrl() {
  try {
    return new URLSearchParams(location.search).get('q') ?? '';
  } catch {
    return '';
  }
}

let urlTimer = null;

/** Reflects the query in ?q= (debounced, no history entry); the fragment is kept. */
function syncUrl(query) {
  clearTimeout(urlTimer);
  urlTimer = setTimeout(() => {
    try {
      const url = new URL(location.href);
      const q = query.trim();
      if (q) url.searchParams.set('q', q);
      else url.searchParams.delete('q');
      if (url.href !== location.href) history.replaceState(history.state, '', url);
    } catch (error) {
      // Some browsers rate-limit replaceState; the URL is a convenience, not a requirement.
      console.warn('Could not update the URL:', error);
    }
  }, URL_SYNC_DELAY);
}

// ---- Page -----------------------------------------------------------------

initPage((data) => {
  const pubs = data.publications ?? [];
  const tracks = data.tracks ?? [];
  const counts = countByType(pubs);

  const lede = document.querySelector('[data-lede]');
  const stats = document.querySelector('[data-stats]');
  const toolbar = document.querySelector('[data-toolbar]');
  const search = document.querySelector('[data-search]');
  const chips = document.querySelector('[data-chips]');
  const status = document.querySelector('[data-status]');
  const empty = document.querySelector('[data-empty]');
  const list = document.querySelector('[data-list]');

  const state = { type: 'all', query: queryFromUrl() };
  if (search) search.value = state.query;
  if (lede) lede.innerHTML = renderLede(counts);
  if (stats) stats.innerHTML = renderStats(counts);
  if (chips) chips.innerHTML = renderChips(counts, state.type);

  function update() {
    const shown = filterPublications(pubs, state, tracks).length;
    const filtering = state.type !== 'all' || tokenize(state.query).length > 0;
    list.innerHTML = renderList(pubs, tracks, state);
    if (status) status.innerHTML = renderStatus(counts, shown, filtering);
    if (empty) {
      empty.hidden = shown > 0;
      empty.innerHTML = shown > 0 ? '' : renderEmpty(state);
    }
  }

  function setType(type) {
    if (!TYPES.includes(type) || type === state.type) return;
    state.type = type;
    for (const chip of chips.querySelectorAll('.chip')) {
      chip.setAttribute('aria-pressed', chip.dataset.type === type ? 'true' : 'false');
    }
    update();
  }

  function setQuery(query) {
    state.query = query;
    if (search && search.value !== query) search.value = query;
    update();
    syncUrl(query);
  }

  if (chips) {
    chips.addEventListener('click', (event) => {
      const chip = event.target.closest('.chip[data-type]');
      if (chip) setType(chip.dataset.type);
    });
  }

  if (search) {
    search.addEventListener('input', () => setQuery(search.value));
    search.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && search.value) {
        event.preventDefault();
        setQuery('');
      }
    });
  }

  if (toolbar) toolbar.addEventListener('submit', (event) => event.preventDefault());

  if (empty) {
    empty.addEventListener('click', (event) => {
      if (!event.target.closest('[data-clear]')) return;
      if (state.query.trim()) setQuery('');
      else setType('all');
      search?.focus();
    });
  }

  update();
  scrollToDeepLink(list);
});
