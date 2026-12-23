from collections import defaultdict
from pathlib import Path
import json

import osmium

root = Path(__file__).resolve().parents[1]
source = root / 'source'
regions = json.loads((root / 'geo/regions.json').read_text())
entries = {entry[3]: (region, *entry) for region, items in regions.items() if region != '崇礼' for entry in items}
provinces = {'CN-BJ': 'beijing', 'CN-JL': 'jilin', 'CN-XJ': 'xinjiang', 'CN-HE': 'hebei', 'CN-TJ': 'tianjin'}


def destinations():
    areas = {}
    for area in json.loads((source / 'areas.geojson').read_text())['features']:
        info = area['properties']
        for ref in info['sources']:
            if ref['id'] not in entries:
                continue
            region, slug, short, name, key, location = entries[ref['id']]
            province = provinces[info['places'][0]['iso3166_2']]
            assert slug not in areas and info['status'] == 'operating' and 'downhill' in info['activities']
            areas[slug] = dict(region=region, short=short, name=name, key=key, location=location,
                               province=province, area=info['id'], center=info['viewportHint']['center'], original=info['name'])
    assert len(areas) == len(entries), set(entries)-{item['key'] for item in areas.values()}
    return areas


def memberships(areas):
    keys = {area['area']: slug for slug, area in areas.items()}
    selected = defaultdict(dict)
    for layer in ['runs', 'lifts']:
        with (source / f'{layer}.geojson').open('rb') as stream:
            for line in stream:
                if b'"iso3166_1Alpha2":"CN"' not in line:
                    continue
                feature = json.loads(line.rstrip().rstrip(b','))
                info = feature['properties']
                hits = {key for key in (row['properties']['id'] for row in info['skiAreas']) if key in keys}
                if not hits or info['status'] != 'operating' or feature['geometry']['type'] != 'LineString':
                    continue
                if len(hits) > 1 or (layer == 'runs' and 'downhill' not in info['uses']):
                    print('Exclude ambiguous or non-downhill', info['sources'])
                    continue
                slug = keys[hits.pop()]
                for ref in info['sources']:
                    if ref['type'] == 'openstreetmap' and ref['id'].startswith('way/'):
                        selected[slug][int(ref['id'][4:])] = dict(type=info['type'], stations=info.get('stations', []))
    return selected


class Extract(osmium.SimpleHandler):
    def __init__(self, areas, wanted):
        super().__init__()
        self.wanted = wanted
        self.ways = {}
        self.features = defaultdict(list)
        self.tiles = defaultdict(list)
        for slug, area in areas.items():
            lon, lat = area['center']
            for col in range(int((lon-.12)*10), int((lon+.12)*10)+1):
                for row in range(int((lat-.09)*10), int((lat+.09)*10)+1):
                    self.tiles[col, row].append((slug, lon, lat))

    def nearby(self, lon, lat):
        return [slug for slug, east, north in self.tiles.get((int(lon*10), int(lat*10)), [])
                if abs(lon-east) < .12 and abs(lat-north) < .09]

    def node(self, node):
        if node.tags.get('aerialway') == 'pylon':
            for slug in self.nearby(node.location.lon, node.location.lat):
                self.features[slug].append(['pylon', node.id, [node.location.lon, node.location.lat]])

    def way(self, way):
        if not way.nodes or not way.nodes[0].location.valid():
            return
        first = way.nodes[0]
        near = self.nearby(first.lon, first.lat)
        if way.id in self.wanted:
            tags = dict(way.tags)
            if tags.get('piste:type') == 'downhill' or 'aerialway' in tags:
                self.ways[way.id] = [tags, [[node.lon, node.lat] for node in way.nodes]]
        if not near:
            return
        if way.is_closed() and ('building' in way.tags or way.tags.get('natural') == 'water'):
            kind = 'building' if 'building' in way.tags else 'water'
        elif way.tags.get('highway') in {'primary', 'secondary', 'tertiary', 'residential', 'service', 'unclassified'}:
            kind = 'road'
        else:
            return
        if all(node.location.valid() for node in way.nodes):
            for slug in near:
                self.features[slug].append([kind, way.id, [[node.lon, node.lat] for node in way.nodes]])


if __name__ == '__main__':
    areas = destinations()
    selected = memberships(areas)
    for province in provinces.values():
        subset = {slug: area for slug, area in areas.items() if area['province'] == province}
        wanted = {oid for slug in subset for oid in selected[slug]}
        print(province, len(wanted), flush=True)
        path = str(source / f'{province}.osm.pbf')
        with osmium.io.Reader(path) as reader:
            assert reader.header().get('osmosis_replication_timestamp') == '2026-12-22T21:21:12Z'
        extract = Extract(subset, wanted)
        extract.apply_file(path, locations=True, idx='flex_mem')
        for slug, area in subset.items():
            rows = [[oid, info, *extract.ways[oid]] for oid, info in selected[slug].items() if oid in extract.ways]
            print(slug, area['original'], len(rows), 'unmatched:', sorted(set(selected[slug])-extract.ways.keys()), flush=True)
            assert rows, slug
            data = dict(**area, rows=rows, features=extract.features[slug])
            (source / f'{slug}.json').write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')))
