from pathlib import Path
import json
import osmium

root = Path(__file__).resolve().parents[1] / 'source'
areas = {920010115, 920010114, 920010113, 533578599, 533579023, 533580382, 507703932, 1313133992}
records = []


class Gather(osmium.SimpleHandler):
    def way(self, way):
        if way.id not in areas and way.tags.get('piste:type') != 'downhill' and way.tags.get('aerialway', 'station') == 'station':
            return
        if not way.nodes or not way.nodes[0].location.valid():
            return
        start = way.nodes[0]
        if 115.23 < start.lon < 115.55 and 40.78 < start.lat < 41.04:
            records.append(['w', way.id, dict(way.tags), [[node.lon, node.lat] for node in way.nodes]])


def save(name, value):
    (root / f'{name}.json').write_text(json.dumps(value, ensure_ascii=False, separators=(',', ':')))


if __name__ == '__main__':
    source = root / 'hebei.osm.pbf'
    reader = osmium.io.Reader(str(source))
    stamp = reader.header().get('osmosis_replication_timestamp')
    reader.close()
    assert stamp == '2026-12-22T21:21:12Z', '更新数据前应核实并修改来源日期、筛选与回归基准'
    Gather().apply_file(str(source), locations=True, idx='flex_mem')
    save('local', records)
    selected = {}
    for item in json.loads((root / 'areas.geojson').read_text())['features']:
        info = item['properties']
        if any(ref['id'] in {f'way/{number}' for number in areas} for ref in info['sources']):
            selected[info['id']] = info
    assert len(selected) == 8
    save('local-areas', selected)
    identifiers = [key.encode() for key in selected]
    for layer in ['runs', 'lifts']:
        features = []
        with (root / f'{layer}.geojson').open('rb') as stream:
            for line in stream:
                if b'115.' not in line or not any(key in line for key in identifiers):
                    continue
                feature = json.loads(line.rstrip().rstrip(b','))
                info = feature['properties']
                info['skiAreas'] = [area['properties']['id'] for area in info['skiAreas']]
                info.pop('elevationProfile', None)
                features.append(feature)
        save('local-' + layer, features)
