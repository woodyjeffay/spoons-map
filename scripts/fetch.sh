#!/bin/sh
# Rebuild pubs.json and uk.json from OpenStreetMap and Natural Earth.
set -e
cd "$(dirname "$0")/.."
mkdir -p .data
curl -s -m 180 --data-urlencode 'data=[out:json][timeout:170];area["ISO3166-1"="GB"]->.uk;(nwr["brand:wikidata"="Q6109362"](area.uk);nwr["brand"~"Wetherspoon",i](area.uk);nwr["operator"~"Wetherspoon",i](area.uk););out center tags;' \
  https://overpass-api.de/api/interpreter -o .data/spoons.json
curl -s -L -o .data/ne10.geojson https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_0_countries.geojson
python3 scripts/coastline.py .data/ne10.geojson uk.json
python3 scripts/territories.py .data/spoons.json uk.json pubs.json
