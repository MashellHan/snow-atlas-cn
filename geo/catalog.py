from hashlib import sha256
import json
import re

import rasterio

from crop import cover, dates
from regions import provinces, regions, root, source


def digest(path):
    checksum = sha256()
    with path.open('rb') as stream:
        for chunk in iter(lambda: stream.read(1048576), b''):
            checksum.update(chunk)
    return checksum.hexdigest()


def tiles(slug, kind):
    if slug in regions['崇礼']:
        if kind == 'cover':
            return [cover]
        return [f'https://copernicus-dem-30m.s3.amazonaws.com/{path.stem}/{path.name}'
                for path in sorted(source.glob('Copernicus_DSM_COG_10_N*_00_E115_00_DEM.tif'))]
    with rasterio.open(root / f'evidence/{slug}-{kind}.tif') as raster:
        return raster.tags()['sources'].split()


def links(slug, kind):
    urls = tiles(slug, kind)
    assert urls
    return '、'.join(f'[{re.search("N[0-9]+(?:_00_)?E[0-9]+", url)[0]}]({url})' for url in urls)


catalog = ['# 分场核对表', '', '线网快照：2026-12-23（北京时间）。[方法、署名与例外](../SOURCES.md) · '
           '[逐段线位与参数](../layers/runs.csv) · [地物计数](../layers/coverage.csv)', '',
           '点击场名进入交互图。万龙长龙道按整道计，其余按线段计，索道含魔毯。长度、平均坡、最大坡、雪带均宽均为**可估段数 / 缺失段数**，'
           '各项逐段官方与实测覆盖为零。最大坡窗口为水平 90 米；雪带不是压雪宽度或可滑宽度。', '',
           '地形为 Copernicus GLO-30，地类为 ESA WorldCover 2021 v200。影像链接指向对应 Sentinel-2 L2A 场景，'
           '日期为 2026 年月日。场所记录不一定是场界，开放雪图以 WGS84 参考中心定位。']
for region, group in regions.items():
    catalog.extend(['', f'## {region}', '', '| 场名与高清图 | 位置 | 雪道 / 索道 | 长度 | 平均坡 | 最大坡 | 雪带宽 | 位置核对 | 地形 | 地类 | 影像 |',
                    '|---|---|---:|---:|---:|---:|---:|---|---|---|---|'])
    for entry in group:
        slug = entry if isinstance(entry, str) else entry[0]
        scene = json.loads((root / f'assets/maps/{slug}.json').read_text())
        layer = json.loads((root / f'layers/{slug}.json').read_text())
        assert scene.get('region', '崇礼') == region and layer['slug'] == slug
        total = scene['count']
        lon, lat = scene['center']
        ref = scene['osm'] if scene.get('region') else f"way/{scene['osm']}"
        area = f'[OSM](https://www.openstreetmap.org/{ref}) · ' if ref else ''
        lookup = f'{area}[开放雪图](https://openskimap.org/#14/{lat:.6f}/{lon:.6f})'
        images = '、'.join(f'[{key[14:18]}](https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/{key})'
                         for key in layer.get('images', dates)) or '缺三期'
        widths = sum(row[1] is not None for row in layer['metrics'].values())
        peaks = sum(row[2] is not None for row in layer['metrics'].values())
        name = f"[{scene['name']}](https://mxhan.com/ski/chongli/#{slug}) · [图](../assets/maps/{slug}.svg)"
        catalog.append(f"| {name} | {scene['location']} | {total}/{scene['lifts']} | {total}/0 | {total}/0 | "
                       f"{peaks}/{total-peaks} | {widths}/{total-widths} | {lookup} | {links(slug, 'dem')} | {links(slug, 'cover')} | {images} |")

catalog.extend(['', '## 上游文件 SHA-256', '', '滚动地址内容会变动；哈希用于识别制图时使用的输入，不保证旧版仍可下载。', '',
                '| 保存名 | SHA-256 |', '|---|---|'])
inputs = [f'{name}.osm.pbf' for name in provinces.values()] + ['areas.geojson', 'runs.geojson', 'lifts.geojson']
inputs.extend(path.name for path in sorted(source.glob('Copernicus_DSM_COG_10_N*_00_E115_00_DEM.tif')))
for name in sorted(inputs):
    catalog.append(f'| `{name}` | `{digest(source / name)}` |')
(root / 'docs/regions.md').write_text('\n'.join(catalog) + '\n')
