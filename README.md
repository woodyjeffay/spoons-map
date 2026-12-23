# Spoons map

A Voronoi map of the UK with one territory per Wetherspoon pub, drawn over a street map. Every patch of land belongs to its nearest Spoons. Mark a pub as visited and you claim its territory. The page totals your land in km² and as a share of the UK.

Click a pub or its territory to open a card with a button to mark it as visited. Search by pub, town or postcode from the box on the map (arrow keys and Enter work).

A fan-made project, not affiliated with J D Wetherspoon.

Live at **https://spoons-map.vercel.app**. The old GitHub Pages address forwards there and brings your visits with it.

## Leaderboard

Pick a name and submit your territory, and you're ranked by land claimed (then by pub count). Your entry updates as you mark more pubs. Click anyone on the board to see their territory in orange.

How it's kept honest and safe:

- The server works out every total from its own copy of `pubs.json`. Unknown pub ids are dropped, and any numbers the browser sends are ignored.
- Creating an entry returns a secret token that only your browser keeps. Updates need it, and the database stores only its SHA-256 hash.
- Names are unique (case-insensitive), 2–24 letters, numbers, spaces or `. ' _ -`, and always shown as plain text.
- Writes must come from the site itself (Origin check), must be JSON and are size-capped. They're rate-limited per IP: 20 updates per 10 minutes, and 3 new entries a day.
- The site sends a strict Content-Security-Policy and other security headers (see `vercel.json`).
- Visits are self-reported, so nothing stops someone claiming pubs they haven't been to. To remove an entry:

```sh
curl -X DELETE -H "Authorization: Bearer $ADMIN_TOKEN" "https://spoons-map.vercel.app/api/admin?id=<entry id>"
```

`ADMIN_TOKEN` is a sensitive environment variable in the Vercel project. Entry ids are in `/api/leaderboard`.

## Run it

Hosted on Vercel: static files plus the functions in `api/`, with Upstash Redis storage. All keys are prefixed `spoons:`, because the database is shared with another project. To run it locally with the API:

```sh
npm install
vercel link
vercel env pull .env.local
vercel dev
```

Without the leaderboard, any static server works: `python3 -m http.server 8000`. Your visits are saved in your browser's localStorage.

## Data

- `pubs.json`: 832 pubs from OpenStreetMap (December 2026), each with its territory's land area in km².
- `cells.json`: each pub's territory as a polygon, clipped to the full-resolution Natural Earth coastline. Cells are built in Web Mercator so they match the map.
- `uk.json`: a simplified UK coastline (plus the Isle of Man and Channel Islands) from Natural Earth 1:10m.
- `base.json`: a backup map, used only when the street map can't load: towns over 15,000 people from GeoNames, plus major roads, rivers, lakes and the England/Scotland/Wales borders from Natural Earth.

The map is drawn on the GPU by [MapLibre GL JS](https://maplibre.org/) 6.23.1, kept in `vendor/`. The street map is [OpenFreeMap](https://openfreemap.org/)'s Positron style, recoloured in `app.js` to match the page's light and dark themes. It needs no API key.

To rebuild the data (needs Python 3 with numpy, and Node.js):

```sh
./scripts/fetch.sh
```

Territory areas are measured from the clipped cells.

## Credits

Pub locations © OpenStreetMap contributors, available under the [Open Database License](https://www.openstreetmap.org/copyright). Coastline, roads, rivers and lakes from [Natural Earth](https://www.naturalearthdata.com/) (public domain). Town names from [GeoNames](https://www.geonames.org/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Map by [OpenFreeMap](https://openfreemap.org/), © [OpenMapTiles](https://www.openmaptiles.org/), data from [OpenStreetMap](https://www.openstreetmap.org/copyright), drawn with [MapLibre](https://maplibre.org/) (BSD-3-Clause).
