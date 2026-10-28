// Research page: one card per research area with its icon, description and related publications.

import { initPage, html, raw, scrollToDeepLink } from './site.js';
import { keyOf } from './publications-logic.js';

const PUBLICATIONS_URL = '../publications/';

const DEFAULT_ICON = 'fa-solid fa-flask';

/** The Font Awesome classes for an area (data.research.areas[].icon), with a fallback. */
function iconOf(area) {
  return area.icon || DEFAULT_ICON;
}

/** One row of the related-publications list: key pill, title and venue/year, all pointing at the publications page. */
function renderRelatedItem(key, pub) {
  const href = `${PUBLICATIONS_URL}#${key}`;
  const meta = [pub.venue, pub.year].filter((part) => part != null && part !== '');
  return html`
    <li class="related__item">
      <a class="key" href="${href}">[${key}]</a>
      <div class="related__body">
        <a class="related__title" href="${href}">${pub.title}</a>
        <p class="related__meta meta">
          ${meta.join(' · ')}
          ${pub.status ? raw(html` <span class="tag tag--status">${pub.status}</span>`) : ''}
        </p>
      </div>
    </li>`;
}

/** The "Related publications" sub-block, or a work-in-progress note when the area has none. */
function renderRelated(keys, byKey) {
  const items = [];
  for (const key of keys ?? []) {
    const pub = byKey.get(key);
    if (!pub) {
      console.warn(`Research area references unknown publication key "${key}"`);
      continue;
    }
    items.push(raw(renderRelatedItem(key, pub)));
  }

  if (items.length === 0) {
    return html`
      <div class="related">
        <p class="related__label"><i class="fa-solid fa-book-open" aria-hidden="true"></i> Related publications</p>
        <p class="related__empty">Work in progress; no publications yet.</p>
      </div>`;
  }

  return html`
    <div class="related">
      <p class="related__label"><i class="fa-solid fa-book-open" aria-hidden="true"></i> Related publications <span class="related__count">${items.length}</span></p>
      <ul class="related__list">${items}</ul>
    </div>`;
}

function renderArea(area, byKey) {
  return html`
    <article class="area card" id="${area.id}" aria-labelledby="${area.id}-title">
      <span class="icon-badge icon-badge--lg area__icon" aria-hidden="true"><i class="${iconOf(area)}"></i></span>
      <div class="area__main">
        <h2 class="area__title" id="${area.id}-title">${area.title}</h2>
        <p class="area__desc">${area.description}</p>
        ${raw(renderRelated(area.related, byKey))}
      </div>
    </article>`;
}

/** In-page links to each area shown in the hero. */
function renderAreaNav(areas) {
  return areas
    .map((area) => html`<a href="#${area.id}"><i class="${iconOf(area)}" aria-hidden="true"></i>${area.title}</a>`)
    .join('');
}

initPage((data) => {
  const research = data.research ?? {};
  const areas = Array.isArray(research.areas) ? research.areas : [];
  const byKey = new Map((data.publications ?? []).map((pub) => [keyOf(pub), pub]));

  const intro = document.querySelector('[data-intro]');
  if (intro) intro.textContent = research.intro ?? '';

  const areaNav = document.querySelector('[data-area-nav]');
  if (areaNav && areas.length > 1) {
    areaNav.innerHTML = renderAreaNav(areas);
    areaNav.hidden = false;
  }

  const container = document.querySelector('[data-areas]');
  if (!container) return;
  container.innerHTML = areas.map((area) => renderArea(area, byKey)).join('');
  scrollToDeepLink(container);
});
