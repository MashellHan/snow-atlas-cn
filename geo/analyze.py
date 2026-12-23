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

from crop import dates

project = Transformer.from_crs(4326, 32650, always_xy=True).transform
evidence = Path('evidence')
output = Path('layers')
output.mkdir(exist_ok=True)
features = json.loads((evidence / 'features.json').read_text())
cover = rasterio.open(evidence / 'WC-Map.tif')
trees = cover.read(1) == 10
scenes = [json.loads(path.read_text()) for path in sorted(Path('assets/maps').glob('*.json'))]
samples = []
results = []
records = []


def band(scene, name):
    with rasterio.open(evidence / f'{scene}-{name}.tif') as source:
        return source.read(1)


rasters = [(band(scene, 'B03').astype('float32') - 1000, band(scene, 'B11').astype('float32') - 1000,
            band(scene, 'SCL')) for scene in dates]


def snow_mask(east, north):
    row, col = (4545000 - north) / 10, (east - 352000) / 10
    assert 0 < row.min() < row.max() < 2800 and 0 < col.min() < col.max() < 2500
    masks = []
    for green, swir, classes in rasters:
        light = map_coordinates(green, [row - .5, col - .5], order=1)
        infrared = np.maximum(0, map_coordinates(swir, [row / 2 - .5, col / 2 - .5], order=1))
        label = classes[(row / 2).astype(int), (col / 2).astype(int)]
        masks.append((light > 2500) & ((light - infrared) > .45 * (light + infrared)) & (label == 11))
    return np.stack(masks)


def cross_sections(route, east, north, others):
    line = LineString(np.c_[east, north])
    chain = np.arange(50, line.length - 49, 40)
    if len(chain) < 3:
        return [], 0
    positions = np.array([line.interpolate(at).coords[0] for at in chain])
    forward = np.array([line.interpolate(at+20).coords[0] for at in chain])
    back = np.array([line.interpolate(at-20).coords[0] for at in chain])
    vector = forward - back
    norm = np.linalg.norm(vector, axis=1)
    perpendicular = vector[:, ::-1] * [-1, 1] / np.maximum(norm[:, None], 1)
    offsets = np.arange(-100, 101, 2)
    xy = positions[:, None] + perpendicular[:, None] * offsets[None, :, None]
    masks = snow_mask(xy[:, :, 0], xy[:, :, 1])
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
        if len(widths) != len(dates):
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
        return [], len(chain)
    samples.extend([[route['id'], *item] for item in good])
    return good, len(chain)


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


def world(scene, route):
    return project(*local(scene, np.asarray(route['points'])[:, :2]).T)


def scenery(scene, routes):
    size, step = scene['size'], scene['step']
    xx, yy = np.meshgrid(*[mid + (np.arange(size)-(size-1)/2)*step for mid in scene['mid'][:2]])
    bounds = box(xx.min(), yy.min(), xx.max(), yy.max())
    coords = np.c_[xx.ravel(), yy.ravel()]
    lon, lat = local(scene, coords).T
    rows, cols = rasterio.transform.rowcol(cover.transform, lon, lat)
    forest = trees[rows, cols] & ~snow_mask(*project(lon, lat)).any(axis=0)
    tracks = MultiLineString([np.array(route['points'])[:, :2] for route in routes])
    lifts = MultiLineString([np.array(route['points'])[:, :2] for route in routes if route['level']=='lift'])
    buffer = tracks.buffer(32)
    prepare(buffer)
    forest &= ~contains_xy(buffer, coords[:, 0], coords[:, 1])
    pylons, buildings, water, roads = [], [], [], []
    for kind, oid, raw in features:
        xy = (np.asarray(raw)-scene['center'])*scene['scale']*[1, -1]
        if kind == 'pylon':
            if lifts.distance(Point(xy)) <= 10:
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
    assert forest.sum() > 0 and not contains_xy(buffer, *coords[forest].T).any()
    return dict(wood=base64.b64encode(np.packbits(forest, bitorder='little')).decode(), cells=int(forest.sum()),
                pylons=pylons, buildings=buildings, water=water, roads=roads)


all_runs = {route['id']: LineString(np.column_stack(world(scene, route))) for scene in scenes for route in scene['routes'][:scene['count']]}
assert len(all_runs) == 192
levels = dict(easy='初级', novice='入门', intermediate='中级', advanced='高级', expert='专家', unknown='未分级', lift='索道')
for scene in scenes:
    slug, routes = scene['slug'], scene['routes']
    extra = scenery(scene, routes)
    metrics = {}
    for route in routes[:scene['count']]:
        oid = route['id']
        rest = MultiLineString([line for key, line in all_runs.items() if key != oid and line.distance(all_runs[oid]) < 180])
        good, candidates = cross_sections(route, *world(scene, route), rest)
        slope_length, peak = profile(route)
        average = round(float(np.mean([item[1] for item in good]))/10)*10 if good else None
        metrics[oid] = [slope_length, average, peak, len(good), candidates]
        results.append([scene['short'], route['index'], route['name'], levels[route['level']], slope_length, average, route['angle'], peak,
                        route['length'], route['delta'], route['points'][0][2], route['points'][-1][2], len(good), candidates,
                        f'https://www.openstreetmap.org/way/{oid}', '2026-12-23', '2026-11-29 / 12-19 / 12-22' if good else ''])
    extra.update(slug=slug, metrics=metrics)
    (output / f'{slug}.json').write_text(json.dumps(extra, separators=(',', ':')))
    counts = [scene['short'], len(metrics), sum(bool(item[1]) for item in metrics.values()), sum(item[2] is not None for item in metrics.values()),
              extra['cells'], *[len(extra[key]) for key in ['pylons','buildings','water','roads']]]
    records.append(counts)
    print(*counts, flush=True)


def csv_file(name, header, rows):
    with (output / name).open('w', encoding='utf-8-sig', newline='') as target:
        writer = csv.writer(target)
        writer.writerow(header.split(','))
        writer.writerows(rows)


csv_file('runs.csv', '场区,本图图号,线段名称,开放地图难度,估算坡面长m,三期卫星有效断面平均雪带宽约m,平均倾角估算度,连续90m最大下倾估算度,平距m,端点高差估算m,起点估算海拔m,终点估算海拔m,有效断面数,候选断面数,线位,快照,影像日期', results)
csv_file('sections.csv', 'OSM_way,起点沿线平距m,三期左右中位数之和m,20261129雪带宽m,20261219雪带宽m,20261222雪带宽m', samples)
csv_file('coverage.csv', '场区,雪道段,有雪带宽估算,有90米最大坡估算,林地点,杆塔,建筑,水面,道路', records)
