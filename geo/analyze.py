import base64
import csv
import json
from math import atan2, degrees
from pathlib import Path

import numpy as np
import rasterio
from pyproj import Transformer
from scipy.ndimage import map_coordinates
from shapely import contains_xy, prepare
from shapely.geometry import LineString, MultiLineString, Point, Polygon, box

from crop import dates as original_dates, wanlong_extra
from regions import regions

evidence = Path('evidence')
output = Path('layers')
output.mkdir(exist_ok=True)
original_features = json.loads((evidence / 'features.json').read_text())
imagery = json.loads(Path('geo/imagery.json').read_text())
scenes = [json.loads(path.read_text()) for path in sorted(Path('assets/maps').glob('*.json'))]
samples = []
results = []
records = []


class Snow:
    def __init__(self, slug, dates=None):
        self.dates = imagery.get(slug, original_dates) if dates is None else dates
        self.rasters = []
        prefix = slug + '-' if slug in imagery else ''
        for scene in self.dates:
            bands = []
            for name in ('B03', 'B11', 'SCL'):
                with rasterio.open(evidence / f'{prefix}{scene}-{name}.tif') as source:
                    bands.append((source.read(1), source.transform, source.crs))
            (green, transform, crs), (swir, second, swir_crs), (classes, labels, label_crs) = bands
            assert crs == swir_crs == label_crs and second == labels == transform * transform.scale(2)
            assert swir.shape == classes.shape and green.shape == tuple(2*side for side in classes.shape)
            if not self.rasters:
                self.project = Transformer.from_crs(4326, crs, always_xy=True).transform
                self.crs = crs
            assert crs == self.crs
            self.rasters.append((green.astype('float32')-1000, swir.astype('float32')-1000, classes, transform))

    def mask(self, east, north):
        masks = []
        for green, swir, classes, transform in self.rasters:
            row, col = (transform.f - north) / 10, (east - transform.c) / 10
            assert 0 < row.min() < row.max() < green.shape[0] and 0 < col.min() < col.max() < green.shape[1]
            light = map_coordinates(green, [row - .5, col - .5], order=1)
            infrared = np.maximum(0, map_coordinates(swir, [row / 2 - .5, col / 2 - .5], order=1))
            label = classes[(row / 2).astype(int), (col / 2).astype(int)]
            masks.append((light > 2500) & ((light - infrared) > .45 * (light + infrared)) & (label == 11))
        return np.stack(masks)


def cross_sections(route, line, others, snow):
    chain = np.arange(50, line.length - 49, 40)
    if len(chain) < 3:
        return [], len(chain), 0
    positions = np.array([line.interpolate(at).coords[0] for at in chain])
    forward = np.array([line.interpolate(at+20).coords[0] for at in chain])
    back = np.array([line.interpolate(at-20).coords[0] for at in chain])
    vector = forward - back
    norm = np.linalg.norm(vector, axis=1)
    perpendicular = vector[:, ::-1] * [-1, 1] / np.maximum(norm[:, None], 1)
    offsets = np.arange(-100, 101, 2)
    xy = positions[:, None] + perpendicular[:, None] * offsets[None, :, None]
    masks = snow.mask(xy[:, :, 0], xy[:, :, 1])
    good = []
    for idx, at in enumerate(chain):
        if norm[idx] < 38 or not masks[:, idx, 50].all():
            continue
        widths = []
        for mask in masks[:, idx]:
            left = np.flatnonzero(~mask[50::-1])
            right = np.flatnonzero(~mask[50:])
            if len(left) < 5 or len(right) < 5 or min(left[0], right[0]) < 4:
                break
            if max(left[4] - left[0], right[4] - right[0]) > 5:
                break
            widths.append((int(left[0])*2 - 1, int(right[0])*2 - 1))
        if len(widths) != 3:
            continue
        sides = np.array(widths)
        if np.ptp(sides, axis=0).max() > 14 or np.ptp(sides.sum(axis=1)) > 20:
            continue
        left, right = np.median(sides, axis=0)
        if left + right < 30 or left + right > 140 or abs(left-right) > .55*(left+right):
            continue
        cross = LineString([positions[idx] - (left+5)*perpendicular[idx], positions[idx] + (right+5)*perpendicular[idx]])
        if cross.distance(others) < 12 or cross.intersection(line).geom_type != 'Point':
            continue
        good.append([int(at), int(left+right), *sides.sum(axis=1).tolist()])
    if len(good) < max(3, .25*len(chain)) or good[-1][0]-good[0][0] < .35*line.length:
        return [], len(chain), len(good)
    samples.extend([[route['id'], *item, *snow.dates] for item in good])
    return good, len(chain), len(good)


def profile(route):
    coords = np.array(route['points'], dtype=float)
    along = np.r_[0, np.linalg.norm(np.diff(coords[:, :2], axis=0), axis=1).cumsum()]
    along *= route['length']/along[-1]
    steps = np.linspace(0, route['length'], int(np.ceil(route['length']/15))+1)
    height = np.interp(steps, along, coords[:, 2])
    slope_length = int(round(np.hypot(np.diff(steps), np.diff(height)).sum()))
    peak = None
    if route['length'] >= 90:
        start = np.arange(0, route['length']-89, 1)
        loss = np.interp(start, along, coords[:, 2]) - np.interp(start+90, along, coords[:, 2])
        peak = round(degrees(atan2(float(loss.max()), 90)), 1) if loss.max() > 0 else None
    return slope_length, peak


def local(scene, xy):
    return np.asarray(scene['center']) + np.asarray(xy)/np.array(scene['scale'])*[1, -1]


def scenery(scene, routes, snow):
    size, step = scene['size'], scene['step']
    xx, yy = np.meshgrid(*[mid + (np.arange(size)-(size-1)/2)*step for mid in scene['mid'][:2]])
    bounds = box(xx.min(), yy.min(), xx.max(), yy.max())
    coords = np.c_[xx.ravel(), yy.ravel()]
    lon, lat = local(scene, coords).T
    slug = scene['slug']
    features = json.loads(Path(f'source/{slug}.json').read_text())['features'] if scene.get('region') else original_features
    with rasterio.open(evidence / (f'{slug}-cover.tif' if scene.get('region') else 'WC-Map.tif')) as cover:
        rows, cols = rasterio.transform.rowcol(cover.transform, lon, lat)
        assert rows.min() >= 0 and cols.min() >= 0 and rows.max() < cover.height and cols.max() < cover.width
        forest = cover.read(1)[rows, cols] == 10
    if snow.dates:
        forest &= ~snow.mask(*snow.project(lon, lat)).any(axis=0)
    tracks = MultiLineString([np.array(route['points'])[:, :2] for route in routes])
    lifts = MultiLineString([np.array(route['points'])[:, :2] for route in routes if route['level']=='lift'])
    buffer = tracks.buffer(32)
    prepare(buffer)
    forest &= ~contains_xy(buffer, coords[:, 0], coords[:, 1])
    pylons, buildings, water, roads = [], [], [], []
    for kind, oid, raw in features:
        xy = (np.asarray(raw)-scene['center'])*scene['scale']*[1, -1]
        if kind == 'pylon':
            if not lifts.is_empty and lifts.distance(Point(xy)) <= 10:
                pylons.append([oid, *np.rint(xy).astype(int).tolist()])
            continue
        if np.any(xy.min(axis=0) > [xx.max(), yy.max()]) or np.any(xy.max(axis=0) < [xx.min(), yy.min()]):
            continue
        shape = LineString(xy) if kind == 'road' else Polygon(xy).buffer(0)
        if shape.is_empty or not bounds.intersects(shape) or shape.distance(tracks) > 320:
            continue
        cut = shape.intersection(bounds).simplify(4, preserve_topology=True)
        if kind == 'road' and cut.geom_type == 'LineString' and cut.length > 45:
            roads.append([oid, np.rint(cut.coords).astype(int).tolist()])
        elif kind in ('building', 'water') and cut.geom_type == 'Polygon' and cut.area > 150 and not cut.interiors:
            (buildings if kind == 'building' else water).append([oid, np.rint(cut.exterior.coords).astype(int).tolist()])
        else:
            continue
        forest &= ~contains_xy(cut.buffer(9), coords[:, 0], coords[:, 1])
    assert not contains_xy(buffer, *coords[forest].T).any()
    return dict(wood=base64.b64encode(np.packbits(forest, bitorder='little')).decode(), cells=int(forest.sum()),
                pylons=pylons, buildings=buildings, water=water, roads=roads)


assert {scene['slug'] for scene in scenes} == set(regions['崇礼']) | set(imagery)
original_snow = Snow('wanlong')
with (output / 'widths.csv').open(encoding='utf-8-sig') as stream:
    wanlong_refs = {int(way) for row in csv.reader(stream) if row[0] == 'wanlong' for way in row[6].split()}
levels = dict(easy='初级', novice='入门', intermediate='中级', advanced='高级', expert='专家', unknown='未分级', lift='索道')
for scene in scenes:
    slug, routes = scene['slug'], scene['routes']
    snow = Snow(slug) if scene.get('region') else original_snow
    extra = scenery(scene, routes, snow)
    if scene.get('region'):
        extra['images'] = snow.dates
    if slug == 'wanlong':
        alternate = Snow(slug, [original_dates[0], wanlong_extra, original_dates[2]])
        assert alternate.crs == snow.crs
        extra['images'] = sorted(set(snow.dates + alternate.dates), key=lambda key: key[10:18])
        extra['widthDates'] = {}
        extra['widthChecks'] = {}
    nearby = [other for other in scenes if np.linalg.norm(np.subtract(other['center'], scene['center'])) < .20]
    all_runs = {item['id']: LineString(np.column_stack(snow.project(*local(other, np.asarray(item['points'])[:, :2]).T)))
                for other in nearby for item in other['routes'][:other['count']]} if snow.dates else {}
    metrics = {}
    for route in routes[:scene['count']]:
        oid = route['id']
        good, candidates = [], None
        used = snow.dates
        if snow.dates:
            rest = MultiLineString([line for key, line in all_runs.items() if key != oid and line.distance(all_runs[oid]) < 180])
            good, candidates, primary_count = cross_sections(route, all_runs[oid], rest, snow)
            if slug == 'wanlong':
                if not good and oid not in wanlong_refs and candidates >= 3:
                    good, candidates, alternate_count = cross_sections(route, all_runs[oid], rest, alternate)
                    if good:
                        used = alternate.dates
                    else:
                        extra['widthChecks'][oid] = [primary_count, alternate_count]
                if good:
                    extra['widthDates'][oid] = [key[10:18] for key in used]
        slope_length, peak = profile(route)
        average = round(float(np.mean([item[1] for item in good]))/10)*10 if good else None
        metrics[oid] = [slope_length, average, peak, len(good), candidates]
        results.append([scene['short'], route['index'], route['name'], levels[route['level']], slope_length, average, route['angle'], peak,
                        route['length'], route['delta'], route['points'][0][2], route['points'][-1][2], len(good), candidates,
                        f'https://www.openstreetmap.org/way/{oid}', '2026-12-23', ' / '.join(key[10:18] for key in used),
                        scene.get('region','崇礼'), scene['location'], slug])
    extra.update(slug=slug, metrics=metrics)
    (output / f'{slug}.json').write_text(json.dumps(extra, separators=(',', ':')))
    counts = [scene['short'], len(metrics), sum(bool(item[1]) for item in metrics.values()), sum(item[2] is not None for item in metrics.values()),
              extra['cells'], *[len(extra[key]) for key in ['pylons','buildings','water','roads']], scene.get('region','崇礼'),
              scene['lifts'], len(metrics), len(metrics), len(extra.get('images', snow.dates))]
    records.append(counts)
    print(*counts, flush=True)


def csv_file(name, header, rows):
    with (output / name).open('w', encoding='utf-8-sig', newline='') as target:
        writer = csv.writer(target)
        writer.writerow(header.split(','))
        writer.writerows(rows)


csv_file('runs.csv', '场区,本图图号,雪道名称,图集难度,估算坡面长m,三期卫星有效断面平均雪带宽约m,平均倾角估算度,连续90m最大下倾估算度,平距m,端点高差估算m,起点估算海拔m,终点估算海拔m,有效断面数,候选断面数,首条线位,线网快照,影像日期,地区,位置与说明,场区锚点', results)
csv_file('sections.csv', 'OSM_way,起点沿线平距m,三期左右中位数之和m,第一期雪带宽m,第二期雪带宽m,第三期雪带宽m,第一期影像,第二期影像,第三期影像', samples)
csv_file('coverage.csv', '场区,雪道段,有雪带宽估算,有90米最大坡估算,林地格点,杆塔,建筑,水面,道路,地区,索道及魔毯,有坡面长估算,有平均坡估算,影像期数', records)
