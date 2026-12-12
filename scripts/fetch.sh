#!/bin/sh
# Rebuild pubs.json and uk.json from OpenStreetMap and Natural Earth.
set -e
cd "$(dirname "$0")/.."
mkdir -p .data
curl -s -m 180 --data-urlencode 'data=[out:json][timeout:170];area["ISO3166-1"="GB"]->.uk;(nwr["brand:wikidata"="Q6109362"](area.uk);nwr["brand"~"Wetherspoon",i](area.uk);nwr["operator"~"Wetherspoon",i](area.uk););out center tags;' \
  https://overpass-api.de/api/interpreter -o .data/spoons.json
NE=https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson
curl -s -L -o .data/ne10.geojson $NE/ne_10m_admin_0_countries.geojson
for f in ne_10m_roads ne_10m_rivers_lake_centerlines ne_10m_rivers_europe ne_10m_lakes ne_10m_lakes_europe ne_10m_admin_0_map_units; do
  curl -s -L -o .data/$f.geojson $NE/$f.geojson
done
curl -s -L -o .data/cities15000.zip https://download.geonames.org/export/dump/cities15000.zip
unzip -o -q .data/cities15000.zip -d .data
python3 scripts/coastline.py .data/ne10.geojson uk.json
python3 scripts/territories.py .data/spoons.json uk.json pubs.json
npm install --silent
node scripts/cells.mjs .data/ne10.geojson pubs.json cells.json
python3 scripts/basemap.py .data .data/cities15000.txt uk.json base.json
