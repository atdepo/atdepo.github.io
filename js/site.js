// Shared helpers for every page: data loading, footer, HTML templating, deep links.

/** Root of the site (the folder holding index.html), derived from this module's own URL so the site
    works at the domain root, under a sub-path (IDE preview servers) or on GitHub Pages alike. */
export const SITE_ROOT = new URL('../', import.meta.url);

const DATA_URL = new URL('dynamic-content.json', SITE_ROOT).href;
const LOAD_ERROR = '<p class="error">Could not load the site content. Please reload.</p>';

// profile.socialLinks keys and the footer labels shown for them, in display order.
const SOCIAL_LINKS = [
  ['github', 'GitHub'],
  ['linkedin', 'LinkedIn'],
  ['googleScholar', 'Google Scholar'],
  ['orcid', 'ORCID'],
];

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** Trusted markup that html() inserts without escaping. */
class RawHtml {
  constructor(value) {
    this.value = value;
  }

  toString() {
    return this.value;
  }
}

let dataPromise = null;

/** Fetches /dynamic-content.json once and shares the promise; rejects with the HTTP status on a failed request. */
export function loadSiteData() {
  if (!dataPromise) {
    dataPromise = fetch(DATA_URL, { cache: 'no-cache' }).then((response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status} while loading ${DATA_URL}`);
      return response.json();
    });
  }
  return dataPromise;
}

/** Resolves a site-relative path ("assets/papers/C1.pdf", "/assets/x.jpg") against the site root. */
export function assetUrl(path) {
  return new URL(String(path ?? '').replace(/^\/+/, ''), SITE_ROOT).href;
}

/** Mobile navigation: the toggle button shows and hides .site-nav. */
export function initNav() {
  const toggle = document.querySelector('.nav-toggle');
  const nav = document.querySelector('.site-nav');
  if (!toggle || !nav) return;
  toggle.addEventListener('click', () => {
    const open = nav.classList.toggle('is-open');
    toggle.setAttribute('aria-expanded', String(open));
    const icon = toggle.querySelector('i');
    if (icon) icon.className = open ? 'fa-solid fa-xmark' : 'fa-solid fa-bars';
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && nav.classList.contains('is-open')) toggle.click();
  });
}

/** Loads the data, renders the footer and awaits render(data); on any failure shows an error message in #main. */
export async function initPage(render) {
  initNav();
  try {
    const data = await loadSiteData();
    renderFooter(data.profile);
    await render(data);
  } catch (error) {
    console.error('Could not render the page:', error);
    const main = document.getElementById('main');
    if (main) main.innerHTML = LOAD_ERROR;
  }
}

/** Fills the footer: [data-footer-line] gets "© year name · affiliation", [data-footer-links] gets email + social links. */
export function renderFooter(profile) {
  const line = document.querySelector('[data-footer-line]');
  const links = document.querySelector('[data-footer-links]');
  if (line) {
    const parts = [html`© ${new Date().getFullYear()} ${profile.name}`];
    if (profile.affiliation) parts.push(html`${profile.affiliation}`);
    line.innerHTML = parts.join(' · ');
  }
  if (links) {
    const social = profile.socialLinks ?? {};
    const items = [];
    if (profile.email) items.push(html`<a href="mailto:${profile.email}">${profile.email}</a>`);
    for (const [key, label] of SOCIAL_LINKS) {
      if (social[key]) items.push(html`<a href="${social[key]}" target="_blank" rel="noopener">${label}</a>`);
    }
    links.innerHTML = items.join('');
  }
}

/** Escapes & < > " ' for safe insertion into HTML; null and undefined become ''. */
export function escapeHtml(text) {
  return String(text ?? '').replace(/[&<>"']/g, (char) => ESCAPES[char]);
}

/** Marks trusted HTML from our own JSON (authors, descriptions) so html() inserts it as-is. */
export function raw(htmlString) {
  if (htmlString instanceof RawHtml) return htmlString;
  return new RawHtml(htmlString == null || htmlString === false ? '' : String(htmlString));
}

/** Tagged template returning a string; values are escaped unless wrapped in raw(), which nested markup must be. */
export function html(strings, ...values) {
  let out = strings[0];
  for (let i = 0; i < values.length; i++) out += toHtml(values[i]) + strings[i + 1];
  return out;
}

/** Returns <a> markup with a Font Awesome icon and a text label; download and external add their attributes. */
export function iconLink({ href, icon, label, download, external }) {
  const attrs = [`href="${escapeHtml(href)}"`];
  if (download === true) attrs.push('download');
  else if (typeof download === 'string') attrs.push(`download="${escapeHtml(download)}"`);
  if (external) attrs.push('target="_blank" rel="noopener"');
  return `<a ${attrs.join(' ')}><i class="${escapeHtml(icon)}" aria-hidden="true"></i> ${escapeHtml(label)}</a>`;
}

/** Scrolls to the element named by the URL fragment once it has been rendered inside container
    (/publications/#J2, /research/#prompt-engineering). The content appears after the page's own fragment
    navigation, so the fragment is re-navigated in place (no history entry, no hashchange) to make the
    browser scroll there and apply the :target style. */
export function scrollToDeepLink(container) {
  const target = document.getElementById(location.hash.slice(1));
  if (!target || !container.contains(target)) return;
  location.replace(location.hash);
  target.scrollIntoView({ block: 'start' });
}

// One interpolated value as HTML: raw() as-is, arrays joined, numbers stringified, nullish/false dropped, else escaped.
function toHtml(value) {
  if (value == null || value === false) return '';
  if (value instanceof RawHtml) return value.value;
  if (Array.isArray(value)) return value.map(toHtml).join('');
  if (typeof value === 'number') return String(value);
  return escapeHtml(value);
}
