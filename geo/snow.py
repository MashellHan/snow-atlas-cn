from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urlencode
import json
import math
import subprocess
import sys

import rasterio
from pyproj import Transformer
from rasterio.windows import from_bounds
from shapely.geometry import box, shape

from regions import destinations, root
from tiles import out

catalog = root / 'geo/imagery.json'


def choose(slug):
    with rasterio.open(out / f'{slug}-cover.tif') as cover:
        footprint = box(*cover.bounds)
    params = urlencode(dict(collections='sentinel-2-l2a', bbox=','.join(map(str, footprint.bounds)), limit=90,
                            datetime='2026-11-25T00:00:00Z/2026-12-23T12:00:00Z'))
    payload = subprocess.check_output(['curl', '-q', '-fsS', '--max-time', '25', '--retry', '1',
                                       'https://earth-search.aws.element84.com/v1/search?' + params])
    records = json.loads(payload)
    assert records['numberMatched'] == len(records['features'])
    chosen = {}
    for item in sorted(records['features'], key=lambda row: row['properties']['eo:cloud_cover']):
        date = item['id'][10:18]
        if item['properties']['eo:cloud_cover'] > 30 or not shape(item['geometry']).covers(footprint):
            continue
        if chosen and item['properties']['proj:epsg'] != next(iter(chosen.values()))['properties']['proj:epsg']:
            continue
        chosen.setdefault(date, item)
        if len(chosen) == 3:
            break
    result = [chosen[key]['id'] for key in sorted(chosen)] if len(chosen) == 3 else []
    print(slug, result, flush=True)
    return slug, result


def crop(task):
    slug, scene, band = task
    path = out / f'{slug}-{scene}-{band}.tif'
    if path.exists():
        return
    code, date = scene.split('_')[1:3]
    bucket = 'https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs'
    url = f'{bucket}/{code[:2]}/{code[2]}/{code[3:]}/{date[:4]}/{int(date[4:6])}/{scene}/{band}.tif'
    with rasterio.open(out / f'{slug}-cover.tif') as cover:
        transform = Transformer.from_crs(4326, 32600 + int(code[:2]), always_xy=True)
        bounds = transform.transform_bounds(*cover.bounds)
        extent = [math.floor(value/20)*20-40 if idx < 2 else math.ceil(value/20)*20+40 for idx, value in enumerate(bounds)]
    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', GDAL_HTTP_TIMEOUT='20', AWS_NO_SIGN_REQUEST='YES',
                      GDAL_HTTP_MAX_RETRY='1', GDAL_HTTP_RETRY_DELAY='1'), rasterio.open(url) as src:
        assert src.crs.to_epsg() == 32600 + int(code[:2])
        window = from_bounds(*extent, transform=src.transform).round_offsets().round_lengths()
        data = src.read(1, window=window)
        assert data.max() and data.shape == (window.height, window.width), (slug, scene, band)
        with rasterio.open(path, 'w', height=window.height, width=window.width, count=1, dtype=data.dtype,
                           driver='GTiff', compress='deflate', crs=src.crs, transform=src.window_transform(window)) as writer:
            writer.write(data, 1)
        print(slug, scene, band, flush=True)


if __name__ == '__main__':
    if '--select' in sys.argv:
        with ThreadPoolExecutor(max_workers=3) as workers:
            images = dict(workers.map(choose, sorted(destinations())))
        catalog.write_text(json.dumps(images, indent=2) + '\n')
    images = json.loads(catalog.read_text())
    tasks = [(slug, scene, band) for slug, dates in images.items() for scene in dates for band in ['B03', 'B11', 'SCL']]
    with ThreadPoolExecutor(max_workers=6) as workers:
        jobs = {workers.submit(crop, task): task for task in tasks}
        failures = [(task, str(job.exception())) for job, task in jobs.items() if job.exception()]
    if failures:
        sys.exit(str(failures))
