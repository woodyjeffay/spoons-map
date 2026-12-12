# Spoons map

A Voronoi map of the UK with one territory per Wetherspoon pub, drawn over an OpenStreetMap street map. Every patch of land belongs to its nearest Spoons. Mark a pub as visited and you claim its territory. The page totals your land in km² and as a share of the UK.

A fan-made project, not affiliated with J D Wetherspoon.

## Run it

It's a static page. Serve the folder and open it:

```sh
python3 -m http.server 8000
```

Then go to http://localhost:8000, or use the live version at https://woodyjeffay.github.io/spoons-map/. Your visits are saved in your browser's localStorage.

## Data

- `pubs.json`: 832 pubs from OpenStreetMap (December 2026), each with its territory's land area in km².
- `cells.json`: each pub's territory as a polygon, clipped to the full-resolution Natural Earth coastline. Cells are built in Web Mercator so they match the map.
- `uk.json`: a simplified UK coastline (plus the Isle of Man and Channel Islands) from Natural Earth 1:10m.
- `base.json`: a backup map, used only when map tiles can't load (for example where a page blocks outside images): towns over 15,000 people from GeoNames, plus major roads, rivers, lakes and the England/Scotland/Wales borders from Natural Earth. Town labels thin out or appear as you zoom.

The map itself is [Leaflet](https://leafletjs.com/) with OpenStreetMap's standard tiles, toned down with a CSS filter. Please keep traffic light: OpenStreetMap's [tile usage policy](https://operations.osmfoundation.org/policies/tiles/) asks heavy users to run their own tiles.

To rebuild the data (needs Python 3 with numpy, and Node.js):

```sh
./scripts/fetch.sh
```

Territory areas are measured from the clipped cells.

## Credits

Pub locations © OpenStreetMap contributors, available under the [Open Database License](https://www.openstreetmap.org/copyright). Coastline, roads, rivers and lakes from [Natural Earth](https://www.naturalearthdata.com/) (public domain). Town names from [GeoNames](https://www.geonames.org/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Map © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, drawn with [Leaflet](https://leafletjs.com/).
