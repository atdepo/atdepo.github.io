// Home page: hero (with a few facts), the map of places, and the research area tiles,
// all filled from dynamic-content.json. The markup is static in index.html; this module
// fills the data-* placeholders. The map library loads lazily and never blocks the rest.

import { initPage, html, raw, iconLink, assetUrl } from './site.js';
import { keyOf } from './publications-logic.js';

initPage(render);

function render(data) {
  const { profile, research, publications, places } = data;

  renderHero(profile, research, publications, places);
  renderAreas(research, publications);
  renderTravels(places ?? []);
}

/* ---- Hero --------------------------------------------------------------- */

function renderHero(profile, research, publications, places) {
  setText('[data-title]', profile.title);
  setText('[data-name]', profile.name);
  setText('[data-tagline]', profile.tagline ?? profile.abstract);
  setText('[data-affiliation]', profile.affiliation ? `Usually at ${profile.affiliation}` : null);

  const photo = document.querySelector('[data-photo]');
  if (photo && profile.photo) {
    photo.src = assetUrl(profile.photo);
    photo.alt = `Portrait of ${profile.name}`;
  }

  const cv = document.querySelector('[data-cv-link]');
  if (cv) {
    if (profile.cvFile) cv.href = assetUrl(profile.cvFile);
    else cv.hidden = true;
  }

  const facts = document.querySelector('[data-facts]');
  if (facts) facts.innerHTML = heroFacts(profile, research, publications, places).map((f) => html`<li><i class="${f.icon}" aria-hidden="true"></i>${f.text}</li>`).join('');

  const links = document.querySelector('[data-links]');
  if (links) links.innerHTML = heroLinks(profile).map((link) => html`<li>${raw(iconLink(link))}</li>`).join('');
}

/** Quick facts with icons: areas and countries (no paper or talk counters; the affiliation is already under the portrait). */
function heroFacts(profile, research, publications, places) {
  const facts = [];
  const areas = (research?.areas ?? []).length;
  if (areas > 0) facts.push({ icon: 'fa-solid fa-flask', text: `${areas} ${areas === 1 ? 'thing' : 'things'} I can't stop thinking about` });
  const countries = new Set((places ?? []).map((p) => String(p.country ?? '').toLowerCase()).filter(Boolean)).size;
  if (countries > 0) facts.push({ icon: 'fa-solid fa-plane', text: `Talks in ${plural(countries, 'country', 'countries')}` });
  return facts;
}

/** Email and social links shown in the hero, in display order; missing ones are skipped. */
function heroLinks(profile) {
  const social = profile.socialLinks ?? {};
  const links = [];
  if (profile.email) links.push({ href: `mailto:${profile.email}`, icon: 'fa-solid fa-envelope', label: 'Email' });
  if (social.github) links.push({ href: social.github, icon: 'fa-brands fa-github', label: 'GitHub', external: true });
  if (social.linkedin) links.push({ href: social.linkedin, icon: 'fa-brands fa-linkedin', label: 'LinkedIn', external: true });
  if (social.googleScholar) links.push({ href: social.googleScholar, icon: 'fa-solid fa-graduation-cap', label: 'Google Scholar', external: true });
  if (social.orcid) links.push({ href: social.orcid, icon: 'fa-brands fa-orcid', label: 'ORCID', external: true });
  return links;
}

/* ---- Travels: map and list of places ------------------------------------ */

/** "IT" -> the Italian flag emoji; anything that is not two letters gives an empty string. */
function flagEmoji(cc) {
  const code = String(cc ?? '').trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(code)) return '';
  return String.fromCodePoint(...[...code].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
}

/** "2027-04" -> true when that month is still ahead of today. */
function isUpcoming(date) {
  const match = /^(\d{4})-(\d{2})/.exec(String(date ?? ''));
  if (!match) return false;
  const now = new Date();
  const [, year, month] = match;
  return Number(year) > now.getFullYear() || (Number(year) === now.getFullYear() && Number(month) > now.getMonth() + 1);
}

/** Places grouped by city, most recent first; each group lists its events in date order (newest first). */
function groupByCity(places) {
  const groups = new Map();
  for (const place of places) {
    const key = `${place.city}|${place.country}`.toLowerCase();
    if (!groups.has(key)) groups.set(key, { city: place.city, country: place.country, cc: place.cc, items: [] });
    groups.get(key).items.push(place);
  }
  const sortByDate = (a, b) => String(b.date ?? '').localeCompare(String(a.date ?? ''));
  const result = [...groups.values()];
  for (const group of result) group.items.sort(sortByDate);
  result.sort((a, b) => sortByDate(a.items[0], b.items[0]));
  return result;
}

function renderTrip(group) {
  const upcoming = group.items.every((p) => p.upcoming);
  const flag = flagEmoji(group.cc);
  const events = group.items.map((p) => (p.kind === 'visit' ? p.event : `${p.event}`)).join(' · ');
  return html`
    <li class="trip${upcoming ? ' trip--upcoming' : ''}" data-city="${group.city}">
      <span class="trip__flag" aria-hidden="true">${flag}</span>
      <span class="trip__text">
        <span class="trip__place">${group.city}, ${group.country}</span>
        <span class="trip__events">${events}</span>
      </span>
      ${upcoming ? raw(html`<span class="tag tag--status trip__soon">Next stop</span>`) : ''}
    </li>`;
}

function renderTravels(rawPlaces) {
  const section = document.querySelector('[data-travels]');
  if (!section) return;
  const places = rawPlaces
    .filter((p) => p && p.city && Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lng)))
    .map((p) => ({ ...p, lat: Number(p.lat), lng: Number(p.lng), upcoming: isUpcoming(p.date) }));
  if (places.length === 0) return;
  section.hidden = false;

  // One line under the heading, deliberately without counts.
  const hasVisit = places.some((p) => p.kind === 'visit');
  const lede = document.querySelector('[data-travels-lede]');
  if (lede) lede.textContent = `Every pin is a talk${hasVisit ? ' or a research stay' : ''}, and each one came with more airport coffee than I'd like to admit.`;

  const trips = document.querySelector('[data-trips]');
  const groups = groupByCity(places);
  if (trips) trips.innerHTML = groups.map(renderTrip).join('');

  const mapBox = document.querySelector('[data-map]');
  if (!mapBox) return;
  import('./map.js')
    .then(({ renderMap }) => renderMap(mapBox, places))
    .then(({ layer }) => {
      mapBox.removeAttribute('aria-busy');
      linkTripsAndPins(trips, layer);
    })
    .catch((error) => {
      console.warn('The map could not be drawn; the list of places is still shown.', error);
      mapBox.hidden = true;
      mapBox.removeAttribute('aria-busy');
    });
}

/** Hovering a trip in the list lights up its pin; clicking a pin highlights its trips and scrolls to the first. */
function linkTripsAndPins(trips, layer) {
  if (!trips || !layer) return;
  const pinsFor = (city) => [...layer.querySelectorAll('.pin')].filter((pin) => (pin.dataset.cities ?? '').split('|').includes(city));
  const tripsFor = (pin) => {
    const cities = (pin.dataset.cities ?? '').split('|');
    return [...trips.querySelectorAll('.trip')].filter((trip) => cities.includes(trip.dataset.city));
  };
  const toggle = (event, on) => {
    const trip = event.target.closest('.trip');
    if (!trip) return;
    for (const pin of pinsFor(trip.dataset.city)) pin.classList.toggle('pin--active', on);
  };
  trips.addEventListener('mouseover', (e) => toggle(e, true));
  trips.addEventListener('mouseout', (e) => toggle(e, false));

  layer.addEventListener('click', (event) => {
    const pin = event.target.closest('.pin');
    if (!pin) return;
    for (const trip of trips.querySelectorAll('.trip--active')) trip.classList.remove('trip--active');
    const matches = tripsFor(pin);
    for (const trip of matches) trip.classList.add('trip--active');
    matches[0]?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });
}

/* ---- Research areas ----------------------------------------------------- */

// Accent colours a tile may use (research.areas[].accent); areas without one cycle through these.
const ACCENTS = ['teal', 'amber', 'plum', 'coral', 'teal-dark'];
const DEFAULT_AREA_ICON = 'fa-solid fa-flask';

/** One tile per research area: icon, title and how many papers it has, linking to the area on the research page. */
function renderAreas(research, publications) {
  const list = document.querySelector('[data-area-tiles]');
  const areas = research?.areas ?? [];
  if (!list) return;
  if (areas.length === 0) {
    list.closest('section')?.setAttribute('hidden', '');
    return;
  }
  const keys = new Set((publications ?? []).map(keyOf));
  list.innerHTML = areas
    .map((area, index) => {
      const accent = ACCENTS.includes(area.accent) ? area.accent : ACCENTS[index % ACCENTS.length];
      const count = (area.related ?? []).filter((key) => keys.has(key)).length;
      const papers = count > 0 ? plural(count, 'paper') : 'Just getting started';
      return html`
        <li>
          <a class="area-tile area-tile--${accent}" href="research/#${area.id}">
            <span class="icon-badge area-tile__icon" aria-hidden="true"><i class="${area.icon || DEFAULT_AREA_ICON}"></i></span>
            <span class="area-tile__text">
              <span class="area-tile__title">${area.title}</span>
              <span class="area-tile__meta">${papers}</span>
            </span>
            <i class="fa-solid fa-arrow-right area-tile__arrow" aria-hidden="true"></i>
          </a>
        </li>`;
    })
    .join('');
}

/* ---- Helpers ------------------------------------------------------------ */

function setText(selector, value) {
  const el = document.querySelector(selector);
  if (el && value != null) el.textContent = value;
}

/** "1 paper", "3 papers", "2 countries". */
function plural(count, word, words = `${word}s`) {
  return `${count} ${count === 1 ? word : words}`;
}
