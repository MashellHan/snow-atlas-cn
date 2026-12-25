from collections import Counter, defaultdict
from pathlib import Path
from math import atan2, cos, degrees, hypot, radians
import base64
import hashlib
import json
import re

import numpy as np
from PIL import Image
from shapely.geometry import LineString, Point, Polygon

from sheets import sheet
from regions import destinations
from tiles import sampler

root = Path(__file__).resolve().parents[1]
source = root / 'source'
site = root / 'assets'
output = site / 'maps'
output.mkdir(parents=True, exist_ok=True)
(root / 'qa').mkdir(exist_ok=True)
resorts = [
    ('cuiyunshan', '翠云山', '翠云山银河滑雪场', 920010115, '翠云山奥雪小镇一带', 'https://www.hblvt.com/system/2023/09/14/030249838.shtml'),
    ('fulong', '富龙', '富龙滑雪场', 920010114, '崇礼城区东侧，拾雪川以西', ''),
    ('shixuechuan', '拾雪川', '拾雪川滑雪场', 920010113, '富龙以东，独立场区，不含长城岭', ''),
    ('wanlong', '万龙', '万龙滑雪场', 533578599, '万龙度假天堂，云顶以西', 'https://www.wlski.com/'),
    ('yunding', '云顶', '密苑云顶乐园', 533579023, '云顶滑雪公园，万龙以东', 'https://www.secretgardenresorts.com/'),
    ('duolemeidi', '多乐美地', '多乐美地滑雪场', 533580382, '多乐美地度假山庄，太舞西南侧', 'http://www.duolemeidi.com.cn/'),
    ('thaiwoo', '太舞', '太舞滑雪场', 507703932, '太舞滑雪小镇，云顶东南侧', 'https://www.thaiwoo.com/'),
    ('xueruyi', '雪如意', '雪如意滑雪场', 1313133992, '国家跳台滑雪中心东北侧，不含跳台赛道', '')
]
types = {'magic_carpet': '魔毯', 'chair_lift': '吊椅', 'gondola': '吊厢', 'mixed_lift': '混合缆车', 'drag_lift': '拖牵', 'rope_tow': '绳牵'}
license_text = 'Contains modified Copernicus DEM data. Produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.'
types.update({'t-bar': 'T 杆拖牵', 'platter': '圆盘拖牵'})


def read(name):
    return json.loads((source / (name + '.json')).read_text())


def write(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':'), allow_nan=False))


ways = {oid: (tags, pts) for kind, oid, tags, pts in read('local') if kind == 'w'}
areas = {int(row['sources'][0]['id'].split('/')[1]): row for row in read('local-areas').values()}
belongs = defaultdict(dict)
for layer in ['runs', 'lifts']:
    for feature in read('local-' + layer):
        info = feature['properties']
        assert feature['geometry']['type'] == 'LineString' and len(info['skiAreas']) == 1
        for ref in info['sources']:
            assert ref['type'] == 'openstreetmap' and ref['id'].startswith('way/')
            oid = int(ref['id'][4:])
            belongs[info['skiAreas'][0]][oid] = info

tiles = []
for band in [41, 40]:
    tile = Image.open(source / f'Copernicus_DSM_COG_10_N{band}_00_E115_00_DEM.tif')
    assert tile.size == (3600, 3600) and tile.tag_v2[33922][3:5] == (115., band + 1.)
    assert tile.tag_v2[34735][11:16] == (2, 2048, 0, 1, 4326)
    tiles.append(np.asarray(tile))
terrain = np.vstack(tiles)


def sample(lon, lat):
    col = (lon - 115) * 3600
    row = (42 - lat) * 3600
    left, top = np.floor(col).astype(int), np.floor(row).astype(int)
    dx, dy = col - left, row - top
    return ((1 - dx) * terrain[top, left] + dx * terrain[top, left + 1]) * (1 - dy) + ((1 - dx) * terrain[top + 1, left] + dx * terrain[top + 1, left + 1]) * dy


def order(entry):
    return [part.zfill(5) if part.isdigit() else part for part in re.split(r'(\d+)', entry['name'])]


def build(slug, short, name, area_id, location, website):
    area = areas[area_id]
    polygon = Polygon(ways[area_id][1]).buffer(0)
    rows = [(oid, info, *ways[oid]) for oid, info in belongs[area['id']].items() if oid != 846769091]
    assert all(LineString(coords).distance(polygon) < .0003 for _, _, _, coords in rows)
    return render(slug, short, name, area_id, location, website, area['id'], area['viewportHint']['center'], rows, sample)


def regional(slug, area):
    rows = []
    for oid, info, tags, coords in read(slug)['rows']:
        if oid == 1353603433 or tags.get('piste:difficulty') == 'freeride' or tags.get('piste:grooming') == 'backcountry':
            continue
        if tags.get('access') in ('private', 'no') or re.search('废弃|高危|预估|严禁|规划|封闭', tags.get('name', '')):
            continue
        if oid == 761204297:
            tags = {'aerialway': 'unspecified'}
        rows.append((oid, info, tags, coords))
    key = area['key'] if '/' in area['key'] else {'tianchi': 'node/9407570806', 'jizhou': 'way/194294972'}.get(slug)
    return render(slug, area['short'], area['name'], key, area['location'], '', area['area'], area['center'], rows, sampler(slug), area['region'])


def changlong(routes):
    first, last = routes[:2]
    ways = [first['id'], last['id']]
    if ways != [1353185032, 771169386] or first['points'][-1] != last['points'][0]:
        raise ValueError('Recheck Wanlong W01 geometry')
    points = first['points'] + last['points'][1:]
    distance = round(sum(hypot(end[0]-start[0], end[1]-start[1]) for start, end in zip(points, points[1:])))
    drop = points[0][2] - points[-1][2]
    first.update(name='1 长龙道', level='easy', guide='W01', ways=ways, points=points,
                 length=distance, delta=drop, angle=round(degrees(atan2(drop, distance)), 1),
                 joins=[other['id'] for other in routes[2:] if other['id'] in first['joins'] + last['joins']])
    routes.remove(last)
    for other in routes[1:]:
        if last['id'] in other.get('joins', []):
            other['joins'] = list(dict.fromkeys(first['id'] if key == last['id'] else key for key in other['joins']))


def render(slug, short, name, area_id, location, website, area, center, rows, sample, region=None):
    lon, lat = center
    east, north = 111320 * cos(radians(lat)), 111060

    def local(point):
        return [(point[0] - lon) * east, (lat - point[1]) * north]

    routes = []
    stations = []
    nodes = {oid: set(map(tuple, coords)) for oid, _, _, coords in rows}
    for oid, info, tags, coords in rows:
        lift = tags.get('aerialway')
        assert (lift and info['type'] == 'lift') or (tags.get('piste:type') == 'downhill' and info['type'] == 'run')
        kind = types.get(lift, '索道') if lift else '高山滑雪'
        xy = np.array([local(point) for point in coords])
        distance = np.r_[0, np.linalg.norm(np.diff(xy, axis=0), axis=1).cumsum()]
        along = np.unique(np.r_[distance, np.linspace(0, distance[-1], int(np.ceil(distance[-1] / 15)) + 1)])
        xx, yy = [np.interp(along, distance, values) for values in xy.T]
        heights = sample(lon + xx / east, lat - yy / north)
        assert 0 < heights.min() <= heights.max() < 5000 and distance[-1] > 1, (slug, oid)
        points = np.stack((xx, yy, heights), axis=1)
        if (heights[0] > heights[-1]) == bool(lift):
            points = points[::-1]
        label = tags.get('name:zh') or tags.get('name') or tags.get('ref') or tags.get('piste:ref')
        label = label.replace(' - ', ' ') if label else ('未命名' + (kind if lift else '雪道'))
        metric = round(distance[-1])
        drop = abs(heights[0] - heights[-1])
        entry = dict(id=oid, name=label, level='lift' if lift else tags.get('piste:difficulty', 'unknown'),
                     kind=kind, length=metric, delta=round(drop), angle=round(degrees(atan2(drop, metric)), 1),
                     points=points.round().astype(int).tolist(), tags={key: value for key, value in tags.items() if key in ['name:en', 'name', 'lit', 'piste:grooming', 'width', 'piste:width'] or key.startswith('aerialway:')})
        if region:
            entry['tags'].update({key: tags[key] for key in ['ref', 'piste:ref', 'alt_name'] if key in tags})
        if lift:
            ends = [entry['points'][0], entry['points'][-1]]
            stops = [{'point': point, 'title': title, 'source': ''} for point, title in zip(ends, ['低端', '高端'])]
            for station in info.get('stations', []):
                fields = station['properties']
                if not fields.get('name') or not fields.get('sources'):
                    continue
                coords_station = station['geometry']['coordinates']
                sx, sy = local(coords_station)
                pos = [round(sx), round(sy), round(float(sample(*coords_station[:2])))]
                stop = dict(point=pos, title=fields['name'], source=fields['sources'][0]['id'])
                distances = [hypot(sx - point[0], sy - point[1]) for point in ends]
                if min(distances) < 60 and '中站' not in stop['title']:
                    stops[distances.index(min(distances))] = stop
                elif LineString(xy).distance(Point(sx, sy)) < 60:
                    stops.append(stop)
            entry['stations'] = sorted(stops, key=lambda stop: stop['point'][2])
            for stop in entry['stations']:
                stations.append((oid, stop))
        routes.append(entry)
    routes.sort(key=lambda entry: (entry['level'] == 'lift', order(entry), -entry['points'][0][2]))
    repeats = Counter(entry['name'] for entry in routes)
    seen = Counter()
    for index, entry in enumerate(routes, 1):
        entry['index'] = index
        label = entry['name']
        if repeats[label] > 1:
            seen[label] += 1
            entry['name'] += f'〔{seen[label]}〕'
        if entry['level'] == 'lift':
            continue
        top = entry['points'][0]
        choices = sorted((round(hypot(top[0] - stop['point'][0], top[1] - stop['point'][1])), oid, stop['title']) for oid, stop in stations if abs(top[2] - stop['point'][2]) <= 45)
        entry['near'] = [choice for choice in choices if choice[0] <= 150][:3]
        entry['joins'] = [other['id'] for other in routes if other['level'] != 'lift' and other is not entry and nodes[entry['id']] & nodes[other['id']]]
    if slug == 'wanlong':
        changlong(routes)
    runs = [entry for entry in routes if entry['level'] != 'lift']
    all_points = np.array([point for entry in routes for point in entry['points']])
    mid = (all_points.min(axis=0) + all_points.max(axis=0)) / 2
    span = max(np.ptp(all_points, axis=0)[:2])
    step = max(14, int(np.ceil(span * 1.76 / 230)))
    half = int(np.ceil(span * .88 / step))
    grid = np.arange(-half, half + 1) * step
    heights = sample(lon + (mid[0] + grid[None, :]) / east, lat - (mid[1] + grid[:, None]) / north)
    assert heights.min() > 0 and heights.max() < 5000 and runs, slug
    vectors = np.array([np.subtract(entry['points'][0], entry['points'][-1]) for entry in routes if entry['level'] == 'lift'])
    mean = np.sum(vectors * -vectors[:, 2:3], axis=0) if len(vectors) else [0, 1]
    angle = round(degrees(atan2(mean[0], mean[1])))
    meta = dict(slug=slug, short=short, name=name, location=location, website=website, osm=area_id, area=area, center=[lon, lat],
                count=len(runs), lifts=len(routes) - len(runs), angle=angle, mid=mid.tolist(), step=step, size=len(grid), scale=[round(east, 3), north],
                bounds=[int(all_points[:, 2].min()), int(all_points[:, 2].max())], date='2026-12-23')
    if region:
        meta['region'] = region
    grid_data = base64.b64encode(np.rint(heights).astype('<u2').tobytes()).decode('ascii')
    write(output / (slug + '.json'), {**meta, 'routes': routes, 'grid': grid_data, 'notice': '© OpenStreetMap contributors, ODbL 1.0 / OpenSkiMap. ' + license_text})
    sheet(output / (slug + '.svg'), meta, routes, heights, license_text)
    print(short, len(runs), len(routes) - len(runs), '有标识', sum(not entry['name'].startswith('未命名') for entry in runs), '有分级', sum(entry['level'] != 'unknown' for entry in runs), '近站', sum(bool(entry['near']) for entry in runs), '海拔', meta['bounds'], '方位', angle)
    return meta


if __name__ == '__main__':
    summary = [build(*args) for args in resorts]
    assert sum(entry['count'] for entry in summary) == 191 and sum(entry['lifts'] for entry in summary) == 54
    summary.extend(regional(slug, area) for slug, area in destinations().items())
    write(root / 'qa/summary.json', summary)
    write(root / 'qa/source-digests.json', {path.name: hashlib.sha256(path.read_bytes()).hexdigest() for path in source.glob('*') if path.is_file() and path.stat().st_size < 150000000})
