import base64
import json
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
RUNS = {
    'wanlong': ('崇礼万龙', '长龙道', 'Changlong', [1353185032], 4160,
                '模板里程 4,160 米 · 资料均坡 8°', [11, 9, 12, 10, 12, 11, 19, 25]),
    'xueruyi': ('崇礼雪如意', 'A1', 'Xueruyi', [1313133090], 3586,
                '模型坡长 3,586 米 · 图列均宽 36 米', [21, 18, 14, 16, 17, 15, 19, 24]),
    'huaibei': ('北京怀北', '6 号道', 'Huaibei', [761204310], 846,
                '沿山肩滑到 8 号道交点 · 模型坡长 846 米', [10, 10, 11, 11, 12, 15, 19, 22]),
    'huaibei-10': ('北京怀北', '10 号道', 'Huaibei', [761204314], 625,
                   '从共用坡面到 6 号道交点 · 模型段 625 米', [16, 18, 14, 17, 19, 15, 17, 23]),
    'jikepulin': ('禾木吉克普林', '望泉道', 'Wangquan', [1127891890], 858,
                  '模型坡长 858 米 · 模型均坡 10.8°', [18, 16, 14, 14, 17, 19, 21, 25]),
    'alpine': ('延庆国家高山', '海陀穿越', 'Haituo', [746140127], 7678,
               '山顶至回村下段交点 · 模拟段 7,678 米', [8, 7, 4.8, 4.9, 5.1, 4.6, 5.4, 4.8, 5.6, 7, 9]),
}


def haituo_section(run, village, length):
    points = run['points']
    junction = village['points'][0]
    if points.count(junction) != 1:
        raise ValueError('Expected a single junction with lower Ski Out')
    stop = points.index(junction) + 1
    coords = np.array(points, dtype=float)
    along = np.r_[0, np.linalg.norm(np.diff(coords[:, :2], axis=0), axis=1).cumsum()]
    along *= run['length'] / along[-1]
    steps = np.linspace(0, run['length'], int(np.ceil(run['length']/15))+1)
    height = np.interp(steps, along, coords[:, 2])
    slope = np.r_[0, np.hypot(np.diff(steps), np.diff(height)).cumsum()]
    chain = np.interp(along[:stop], steps, slope)
    if round(chain[-1]) != length or stop == len(points):
        raise ValueError('Recheck Haituo section length and exit')
    return points[:stop], chain


def load(slug):
    area = 'huaibei' if slug == 'huaibei-10' else slug
    data = json.loads((ROOT / 'assets/maps' / f'{area}.json').read_text())
    layers = json.loads((ROOT / 'layers' / f'{area}.json').read_text())
    by_id = {route['id']: route for route in data['routes']}
    _, _, _, ids, length, _, widths = RUNS[slug]
    points = []
    for way in ids:
        segment = by_id[way]['points']
        if points and points[-1] != segment[0]:
            raise ValueError('Disconnected geometry: ' + slug)
        points.extend(segment[1:] if points else segment)
    haituo = slug == 'alpine'
    if haituo:
        points, chain = haituo_section(by_id[ids[0]], by_id[975941398], length)
    else:
        chain = np.r_[0, np.cumsum(np.linalg.norm(np.diff(points, axis=0), axis=1))]
    coordinates = np.array(points, dtype=float)
    chain *= length / chain[-1]
    nodes = {tuple(point): round(float(distance)) for distance, point in zip(chain, points)}
    joins = {}
    for route in data['routes']:
        if route['id'] in ids:
            continue
        for position in sorted({nodes[tuple(point)] for point in route['points'] if tuple(point) in nodes}):
            joins.setdefault(position, []).append(route['name'])
    metre = np.arange(length + 1)
    east, south, altitude = [np.interp(metre, chain, axis) for axis in coordinates.T]

    def smooth(values, sigma):
        pad = sigma * 3
        kernel = np.exp(-.5 * (np.arange(-pad, pad+1) / sigma)**2)
        return np.convolve(np.pad(values, pad, mode='edge'), kernel / kernel.sum(), mode='valid')

    if haituo:
        east, south = smooth(east, 5), smooth(south, 5)
    heading = smooth(np.unwrap(np.arctan2(np.gradient(east), -np.gradient(south))), 23 if haituo else 42 if length > 1000 else 27)
    grade = np.clip(smooth(-np.gradient(altitude), 21 if slug == 'huaibei-10' else 28),
                    .025, .43 if slug == 'huaibei-10' else .32)
    grade *= (altitude[0] - altitude[-1]) / grade[:-1].sum()
    if haituo:
        half = np.interp(metre, [0, 28, 85, 425, 2222, 3602, 4323, 6150, 6842, 7491, length], widths)
    else:
        half = np.interp(metre / length, [0, .09, .29, .46, .62, .78, .93, 1], widths)
    size = data['size']
    tree = np.unpackbits(np.frombuffer(base64.b64decode(layers['wood']), dtype=np.uint8), bitorder='little')[:size**2]
    terrain = np.frombuffer(base64.b64decode(data['grid']), dtype='<u2').astype(float)

    def sample(distance):
        column = (east + np.cos(heading)*distance - data['mid'][0]) / data['step']
        row = (south + np.sin(heading)*distance - data['mid'][1]) / data['step']
        index = np.rint(np.stack([column, row]) + (size-1)/2).astype(int)
        if index.min() < 0 or index.max() >= size:
            raise ValueError('Off map: ' + slug)
        return index[1]*size + index[0]

    exposure = smooth((terrain[sample(-75)] - terrain[sample(75)]) / 52, 43).clip(-1, 1)
    fringes = [smooth(np.mean([tree[sample(side * offset)] for offset in (55, 85, 115)], axis=0), 37)
               for side in (-1, 1)]
    profile = np.stack([metre, heading - heading[0], np.arcsin(grade), half, exposure, *fringes], axis=1)
    stops = np.unique(np.r_[metre[::12], length])
    return {'id': slug, 'track': np.round(profile[stops], 5).tolist(), 'joins': dict(sorted(joins.items())),
            'altitude': altitude, 'points': coordinates, 'chain': chain, 'notice': data['notice'], 'data': data}
