# Spoons map

A Voronoi map of the UK with one territory per Wetherspoon pub. Every patch of land belongs to its nearest Spoons. Mark a pub as visited and you claim its territory. The page totals your land in km² and as a share of the UK.

A fan-made project, not affiliated with J D Wetherspoon.

## Run it

It's a static page. Serve the folder and open it:

```sh
python3 -m http.server 8000
```

Then go to http://localhost:8000, or use the live version at https://woodyjeffay.github.io/spoons-map/. Your visits are saved in your browser's localStorage.

## Data

- `pubs.json`: 832 pubs from OpenStreetMap (December 2026), each with its territory's land area in km².
- `uk.json`: a simplified UK coastline (plus the Isle of Man and Channel Islands) from Natural Earth 1:10m.
- `base.json`: the map underlay: towns over 15,000 people from GeoNames, plus major roads, rivers, lakes and the England/Scotland/Wales borders from Natural Earth. Town labels thin out or appear as you zoom.

To rebuild all three (needs Python 3 with numpy):

```sh
./scripts/fetch.sh
```

Territory areas are estimated by sampling a 1.5 km grid over land and assigning each point to its nearest pub.

## Credits

Pub locations © OpenStreetMap contributors, available under the [Open Database License](https://www.openstreetmap.org/copyright). Coastline, roads, rivers and lakes from [Natural Earth](https://www.naturalearthdata.com/) (public domain). Town names from [GeoNames](https://www.geonames.org/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Map drawn with [D3](https://d3js.org/).
