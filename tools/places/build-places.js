// Usage: npm i all-the-cities pbf (outside the app), then: node tools/places/build-places.js public/vendor/drawup-places.js
// Build public/vendor/drawup-places.js from all-the-cities (GeoNames, CC BY 4.0).
const cities = require(process.env.ALL_THE_CITIES || 'all-the-cities');
const out = [], seen = new Set();
const keep = c => c.population >= 100000 || (c.country === 'US' && c.population >= 15000) || (['CA','GB','AU'].includes(c.country) && c.population >= 40000);
// largest city per country and per US state (fallback centroids)
const bigC = {}, bigS = {};
for (const c of cities) {
  if (!bigC[c.country] || c.population > bigC[c.country].population) bigC[c.country] = c;
  if (c.country === 'US' && (!bigS[c.adminCode] || c.population > bigS[c.adminCode].population)) bigS[c.adminCode] = c;
}
const sorted = cities.filter(keep).sort((a, b) => b.population - a.population);
const r = n => Math.round(n * 100) / 100;
for (const c of sorted) {
  const key = c.name + '|' + c.country + '|' + (c.country === 'US' ? c.adminCode : '');
  if (seen.has(key)) continue; seen.add(key);
  const [lon, lat] = c.loc.coordinates;
  out.push([c.name, c.country, c.country === 'US' ? c.adminCode : '', r(lat), r(lon)].join('|'));
}
// add any country capital-ish fallback not already present
const dn = new Intl.DisplayNames(['en'], { type: 'region' });
const countries = {};
for (const [cc, c] of Object.entries(bigC)) { const [lon, lat] = c.loc.coordinates; let name = cc; try { name = dn.of(cc); } catch (_e) {} countries[cc] = [name, r(lat), r(lon)]; }
const states = {};
for (const [st, c] of Object.entries(bigS)) { const [lon, lat] = c.loc.coordinates; states[st] = [r(lat), r(lon)]; }
const src = `/* DrawUp places: about ${out.length} cities for placing firms, people and projects on the Explore globe without any map service.
 * Data: GeoNames (geonames.org), CC BY 4.0, via the all-the-cities package (MIT). Rows: name|country code|US state|lat|lon.
 * Built by tools/places/build-places.js. */
window.DRAWUP_PLACES={cities:${JSON.stringify(out.join('\n'))},countries:${JSON.stringify(countries)},states:${JSON.stringify(states)}};
`;
require('fs').writeFileSync(process.argv[2], src);
console.log(out.length, src.length);
