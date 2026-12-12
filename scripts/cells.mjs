// Build cells.json: each pub's Voronoi territory (in Web Mercator, so it looks right
// on the map), clipped to full-resolution UK land. Also rewrites each pub's area (km²).
// usage: node scripts/cells.mjs <ne_10m_admin_0_countries.geojson> <pubs.json> <cells.json>
import fs from 'node:fs';
import {Delaunay} from 'd3-delaunay';
import pc from 'polygon-clipping';

const [neFile, pubsFile, outFile] = process.argv.slice(2);
const ne = JSON.parse(fs.readFileSync(neFile, 'utf8'));
const pubs = JSON.parse(fs.readFileSync(pubsFile, 'utf8'));

const land = [];
for (const f of ne.features) {
  if (!['GBR', 'IMN', 'JEY', 'GGY'].includes(f.properties.ADM0_A3)) continue;
  const g = f.geometry;
  for (const p of g.type === 'MultiPolygon' ? g.coordinates : [g.coordinates]) land.push(p);
}
const bbox = r => r.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [180, 90, -180, -90]);
const landB = land.map(p => bbox(p[0]));

const R = Math.PI / 180;
const merc = ([lon, lat]) => [lon, Math.log(Math.tan(Math.PI / 4 + lat * R / 2)) / R];
const unmerc = ([x, y]) => [x, (2 * Math.atan(Math.exp(y * R)) - Math.PI / 2) / R];

const pts = pubs.map(p => merc([p.lon, p.lat]));
const vor = Delaunay.from(pts).voronoi([-12, 45, 6, 80]);

// planar area in km² of a lon/lat ring, using a local scale at the ring's mean latitude
const ringKm2 = r => {
  const lat0 = r.reduce((s, p) => s + p[1], 0) / r.length;
  const kx = 111.32 * Math.cos(lat0 * R), ky = 110.57;
  let a = 0;
  for (let i = 0; i < r.length - 1; i++) a += r[i][0] * kx * r[i + 1][1] * ky - r[i + 1][0] * kx * r[i][1] * ky;
  return Math.abs(a) / 2;
};
const round = r => r.map(([x, y]) => [Math.round(x * 1e4) / 1e4, Math.round(y * 1e4) / 1e4]);

const out = [];
let total = 0;
pubs.forEach((p, i) => {
  const cell = vor.cellPolygon(i).map(unmerc);
  const cb = bbox(cell);
  const near = land.filter((_, j) => landB[j][0] <= cb[2] && landB[j][2] >= cb[0] && landB[j][1] <= cb[3] && landB[j][3] >= cb[1]);
  const clipped = near.length ? pc.intersection([cell], near) : [];
  let a = 0;
  for (const poly of clipped) poly.forEach((ring, k) => { a += (k ? -1 : 1) * ringKm2(ring); });
  p.a = Math.round(a);
  total += a;
  out.push(clipped.map(poly => poly.map(round)));
  if (i % 100 === 0) process.stderr.write(`${i} `);
});
console.error(`\nland km² ${Math.round(total)}`);
pubs.sort((a, b) => b.a - a.a);
const order = new Map(pubs.map((p, i) => [p.id, i]));
const cellsById = Object.fromEntries(pubs.map(p => [p.id, null]));
JSON.parse(fs.readFileSync(pubsFile, 'utf8')).forEach((p, i) => { cellsById[p.id] = out[i]; });
fs.writeFileSync(pubsFile, '[\n' + pubs.map(p => JSON.stringify(p)).join(',\n') + '\n]\n');
fs.writeFileSync(outFile, JSON.stringify(cellsById));
