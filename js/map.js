// World map of the places listed in dynamic-content.json ("places"): countries
// that were visited are tinted, every city gets a pin, pins that would overlap
// are merged into one with a count. The outlines are an SVG; the pins are HTML
// buttons laid over it, so they keep the same size on every screen and can
// show a label on hover or focus. d3-geo, topojson-client and the Natural Earth
// country outlines are fetched from the jsDelivr CDN on demand; if any of them
// fails the caller falls back to the plain list of places under the map.

const D3_GEO = 'https://cdn.jsdelivr.net/npm/d3-geo@3.1.1/+esm';
const TOPOJSON = 'https://cdn.jsdelivr.net/npm/topojson-client@3.1.0/+esm';
const WORLD = 'https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-110m.json';

const WIDTH = 1000;
const HEIGHT = 520;
const PADDING = 48;
const CLUSTER_PX = 22; // pins closer than this on screen are merged

// Country names as written in dynamic-content.json -> names used by world-atlas.
const COUNTRY_ALIASES = {
  'türkiye': 'Turkey',
  'turkiye': 'Turkey',
  'usa': 'United States of America',
  'united states': 'United States of America',
  'uk': 'United Kingdom',
  'the netherlands': 'Netherlands',
  'czech republic': 'Czechia',
};

const SVG_NS = 'http://www.w3.org/2000/svg';

function svgEl(name, attrs = {}) {
  const node = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  return node;
}

function canonicalCountry(name) {
  const key = String(name ?? '').trim().toLowerCase();
  return COUNTRY_ALIASES[key] ?? String(name ?? '').trim();
}

/** Groups projected places whose pins would overlap on screen. Greedy, in input
    order; a cluster stays anchored on its first point so that chains of nearby
    pins do not drift and swallow far-away ones. Repeat visits to the same city
    always land in the same cluster. */
function cluster(points, radius) {
  const clusters = [];
  for (const point of points) {
    const key = `${point.place.city}|${point.place.country}`.toLowerCase();
    const near = clusters.find((c) => c.keys.has(key)) ?? clusters.find((c) => Math.hypot(c.x - point.x, c.y - point.y) < radius);
    if (near) {
      near.items.push(point.place);
      near.keys.add(key);
    } else {
      clusters.push({ x: point.x, y: point.y, items: [point.place], keys: new Set([key]) });
    }
  }
  return clusters;
}

/** Cities in a cluster, each once, in input order. */
function cityNames(items) {
  return [...new Set(items.map((p) => p.city))];
}

function pinElement(c) {
  const cities = cityNames(c.items);
  const events = c.items.map((p) => `${p.event} · ${p.city}`);
  const pin = document.createElement('button');
  pin.type = 'button';
  pin.className = 'pin';
  if (c.items.every((p) => p.upcoming)) pin.classList.add('pin--upcoming');
  if (c.items.every((p) => p.kind === 'visit')) pin.classList.add('pin--visit');
  if (c.items.length > 1) pin.classList.add('pin--many');
  pin.style.left = `${((c.x / WIDTH) * 100).toFixed(2)}%`;
  pin.style.top = `${((c.y / HEIGHT) * 100).toFixed(2)}%`;
  pin.dataset.cities = cities.join('|');
  pin.dataset.label = cities.join(' · ');
  pin.title = events.join('\n');
  pin.setAttribute('aria-label', events.join('; '));
  const dot = document.createElement('span');
  dot.className = 'pin__dot';
  dot.textContent = c.items.length > 1 ? String(c.items.length) : '';
  pin.appendChild(dot);
  return pin;
}

/**
 * Draws the map into `container` (emptied first). `places` is the list from the
 * content file, each with numeric lat/lng. Resolves to { svg, layer } once the
 * map is in the DOM; rejects if the libraries or the outlines could not load.
 */
export async function renderMap(container, places) {
  const [{ geoNaturalEarth1, geoPath }, { feature }, world] = await Promise.all([
    import(D3_GEO),
    import(TOPOJSON),
    fetch(WORLD).then((res) => {
      if (!res.ok) throw new Error(`world-atlas: HTTP ${res.status}`);
      return res.json();
    }),
  ]);

  const countries = feature(world, world.objects.countries);
  const visited = new Set(places.map((p) => canonicalCountry(p.country).toLowerCase()));

  // Fit the projection to the pins rather than the whole world, so the visited part fills the frame.
  const projection = geoNaturalEarth1();
  const extent = [[PADDING, PADDING], [WIDTH - PADDING, HEIGHT - PADDING]];
  if (places.length > 1) {
    projection.fitExtent(extent, {
      type: 'FeatureCollection',
      features: places.map((p) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [p.lng, p.lat] } })),
    });
  } else {
    projection.fitExtent(extent, countries);
  }
  const path = geoPath(projection);

  const svg = svgEl('svg', { viewBox: `0 0 ${WIDTH} ${HEIGHT}`, class: 'world', 'aria-hidden': 'true' });
  const land = svgEl('g', { class: 'world__land' });
  for (const country of countries.features) {
    const d = path(country);
    if (!d) continue;
    const isVisited = visited.has(String(country.properties?.name ?? '').toLowerCase());
    land.appendChild(svgEl('path', { d, class: isVisited ? 'world__country world__country--visited' : 'world__country' }));
  }
  svg.appendChild(land);

  const points = places
    .map((place) => {
      const xy = projection([place.lng, place.lat]);
      return xy ? { x: xy[0], y: xy[1], place } : null;
    })
    .filter(Boolean);

  const frame = document.createElement('div');
  frame.className = 'map__frame';
  const layer = document.createElement('div');
  layer.className = 'map__pins';
  layer.setAttribute('aria-label', `Pins on ${cityNames(places).join(', ')}`);
  frame.append(svg, layer);
  container.replaceChildren(frame);

  // Pins are clustered by on-screen distance, so they are laid out again when the map changes width.
  const place = () => {
    const scale = WIDTH / Math.max(frame.clientWidth, 1);
    const clusters = cluster(points, CLUSTER_PX * scale);
    layer.replaceChildren(...clusters.map(pinElement));
  };
  place();
  if (typeof ResizeObserver !== 'undefined') {
    let lastWidth = frame.clientWidth;
    new ResizeObserver(() => {
      if (frame.clientWidth !== lastWidth) {
        lastWidth = frame.clientWidth;
        place();
      }
    }).observe(frame);
  }

  return { svg, layer };
}
