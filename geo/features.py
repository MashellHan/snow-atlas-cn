from pathlib import Path
import json
import sys

import osmium


class Features(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.rows = []

    def node(self, node):
        if node.tags.get('aerialway') == 'pylon' and 115.245 < node.location.lon < 115.55 and 40.78 < node.location.lat < 41.045:
            self.rows.append(['pylon', node.id, [node.location.lon, node.location.lat]])

    def way(self, way):
        if not way.nodes or not way.nodes[0].location.valid():
            return
        first = way.nodes[0]
        if not 115.245 < first.lon < 115.55 or not 40.78 < first.lat < 41.045:
            return
        if way.is_closed() and ('building' in way.tags or way.tags.get('natural') == 'water'):
            kind = 'building' if 'building' in way.tags else 'water'
        elif way.tags.get('highway') in {'primary', 'secondary', 'tertiary', 'residential', 'service', 'unclassified'}:
            kind = 'road'
        else:
            return
        if all(node.location.valid() for node in way.nodes):
            self.rows.append([kind, way.id, [[node.lon, node.lat] for node in way.nodes]])


if __name__ == '__main__':
    source = sys.argv[1]
    with osmium.io.Reader(source) as reader:
        assert reader.header().get('osmosis_replication_timestamp') == '2026-12-22T21:21:12Z'
    features = Features()
    features.apply_file(source, locations=True, idx='flex_mem')
    Path('evidence/features.json').write_text(json.dumps(features.rows, separators=(',', ':')))
    print(len(features.rows))
