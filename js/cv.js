// CV page: renders the hero, the dated sections (education, experience, teaching, awards),
// professional service and a closing download button from dynamic-content.json into [data-cv].

import { initPage, html, raw, assetUrl, scrollToDeepLink } from './site.js';

// The sections in page order. `key` is the property of data.cv to read;
// `icon` is its Font Awesome glyph; `kind` picks the renderer: 'entries' (dated items) or 'service' (roles with venue/year lists).
const SECTIONS = [
  { id: 'education', title: 'Education', icon: 'fa-solid fa-graduation-cap', key: 'education', kind: 'entries' },
  { id: 'experience', title: 'Experience', icon: 'fa-solid fa-briefcase', key: 'experience', kind: 'entries' },
  { id: 'teaching', title: 'Teaching', icon: 'fa-solid fa-chalkboard-user', key: 'teaching', kind: 'entries' },
  { id: 'awards', title: 'Awards', icon: 'fa-solid fa-trophy', key: 'awards', kind: 'entries' },
  { id: 'service', title: 'Professional Service', icon: 'fa-solid fa-people-group', key: 'service', kind: 'service' },
];

const RENDERERS = {
  entries: renderEntries,
  service: renderService,
};

// html`` returns a string that a parent template would escape, so every
// piece of markup built here is wrapped in raw() before being nested.
const fragment = (strings, ...values) => raw(html(strings, ...values));

initPage((data) => {
  const container = document.querySelector('[data-cv]');
  if (!container) return;

  const cv = data.cv ?? {};
  const profile = data.profile ?? {};
  const pdf = profile.cvFile ? assetUrl(profile.cvFile) : null;
  const sections = SECTIONS.filter((section) => Array.isArray(cv[section.key]) && cv[section.key].length > 0);

  container.innerHTML = html`
    ${renderHero(sections, pdf, profile.updated)}
    <div class="section">
      <div class="wrap cv-body">
        ${sections.length > 0
          ? sections.map((section) => renderSection(section, cv[section.key]))
          : fragment`<p class="muted">The CV is being updated. Please check back soon.</p>`}
        ${pdf ? renderClosing(pdf) : ''}
      </div>
    </div>
  `;

  scrollToDeepLink(container);
});

function renderHero(sections, pdf, updated) {
  const jumps = sections.map((section) => fragment`<a class="btn btn--outline-light btn--sm" href="#${section.id}"><i class="${section.icon}" aria-hidden="true"></i> ${section.title}</a>`);
  return fragment`
    <section class="band hero cv-hero">
      <div class="hero__scene" aria-hidden="true">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M0 88 C 20 88, 20 15, 40 15 C 60 15, 60 75, 80 75 C 90 75, 95 40, 100 20" fill="none" vector-effect="non-scaling-stroke"/></svg>
        <span class="stop" style="left:0%;top:88%"><i class="fa-solid fa-graduation-cap"></i></span>
        <span class="stop" style="left:40%;top:15%"><i class="fa-solid fa-briefcase"></i></span>
        <span class="stop" style="left:80%;top:75%"><i class="fa-solid fa-chalkboard-user"></i></span>
        <span class="stop stop--now" style="left:100%;top:20%"><i class="fa-solid fa-trophy"></i></span>
      </div>
      <div class="wrap">
        <div class="cv-hero__top">
          <div class="hero__title">
            <span class="icon-badge icon-badge--hero" aria-hidden="true"><i class="fa-solid fa-id-card"></i></span>
            <h1>Curriculum Vitae</h1>
          </div>
          <div class="cv-hero__actions">
            ${pdf ? fragment`<a class="btn btn--light" href="${pdf}" download><i class="fa-solid fa-file-arrow-down" aria-hidden="true"></i> Download PDF</a>` : ''}
            ${updated ? fragment`<p class="meta cv-hero__updated"><i class="fa-regular fa-clock" aria-hidden="true"></i> Last updated ${updated}</p>` : ''}
          </div>
        </div>
        ${jumps.length > 0 ? fragment`
          <nav class="cv-jump" aria-label="CV sections">${jumps}</nav>
        ` : ''}
      </div>
    </section>
  `;
}

function renderSection(section, items) {
  return fragment`
    <section class="cv-section card" id="${section.id}" aria-labelledby="${section.id}-title">
      <div class="cv-section__head">
        <span class="icon-badge" aria-hidden="true"><i class="${section.icon}"></i></span>
        <h2 id="${section.id}-title">${section.title}</h2>
      </div>
      <div class="cv-section__body">
        ${RENDERERS[section.kind](items)}
      </div>
    </section>
  `;
}

function renderEntries(items) {
  return fragment`<ol class="timeline">${items.map(renderEntry)}</ol>`;
}

function renderEntry(item) {
  const description = String(item.description ?? '').trim();
  return fragment`
    <li class="timeline__item">
      <span class="timeline__period">${item.period}</span>
      <p class="timeline__title">${item.title}</p>
      <p class="timeline__inst">${item.institution}</p>
      ${description ? fragment`<p class="timeline__desc">${raw(description)}</p>` : ''}
    </li>
  `;
}

function renderService(roles) {
  return roles
    .filter((role) => Array.isArray(role.items) && role.items.length > 0)
    .map((role) => fragment`
      <div class="cv-role">
        <h3 class="cv-role__title"><i class="fa-solid fa-user-check" aria-hidden="true"></i> ${role.role}</h3>
        <ul class="cv-service">
          ${role.items.map((item) => fragment`
            <li class="cv-service__item">
              <span class="cv-service__year">${item.year}</span>
              <span class="cv-service__venue">${item.venue}</span>
            </li>
          `)}
        </ul>
      </div>
    `);
}

function renderClosing(pdf) {
  return fragment`
    <div class="cv-closing">
      <a class="btn" href="${pdf}" download><i class="fa-solid fa-file-arrow-down" aria-hidden="true"></i> Download the PDF version</a>
    </div>
  `;
}
