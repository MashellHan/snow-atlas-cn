from concurrent.futures import ThreadPoolExecutor
from contextlib import ExitStack
from math import ceil, cos, floor, radians
import json
import sys

import numpy as np
import rasterio
from rasterio.merge import merge
from scipy.ndimage import map_coordinates

from regions import destinations, root, source

out = root / 'evidence'
out.mkdir(exist_ok=True)


def tile_urls(kind, bounds):
    size = 1 if kind == 'dem' else 3
    west, south, east, north = bounds
    for lon in range(floor(west/size)*size, ceil(east), size):
        for lat in range(floor(south/size)*size, ceil(north), size):
            if kind == 'dem':
                key = f'Copernicus_DSM_COG_10_N{lat}_00_E{lon:03}_00_DEM'
                yield f'https://copernicus-dem-30m.s3.amazonaws.com/{key}/{key}.tif'
            else:
                yield f'https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_N{lat}E{lon:03}_Map.tif'


def crop(job):
    slug, kind = job
    target = out / f'{slug}-{kind}.tif'
    if target.exists():
        return
    area = json.loads((source / f'{slug}.json').read_text())
    east, north = np.array([point for _, _, _, line in area['rows'] for point in line]).T
    scale = 111320 * cos(radians(area['center'][1]))
    half = max(np.ptp(east)*scale, np.ptp(north)*111060)*.9 + 250
    lon, lat = (east.max()+east.min())/2, (north.max()+north.min())/2
    bounds = lon-half/scale, lat-half/111060, lon+half/scale, lat+half/111060
    urls = list(tile_urls(kind, bounds))
    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', GDAL_HTTP_TIMEOUT='20', AWS_NO_SIGN_REQUEST='YES',
                      GDAL_HTTP_MAX_RETRY='1', GDAL_HTTP_RETRY_DELAY='1'), ExitStack() as stack:
        datasets = [stack.enter_context(rasterio.open(url)) for url in urls]
        sample = datasets[0]
        assert all(item.crs.to_epsg() == 4326 and item.res == sample.res for item in datasets)
        left = floor((bounds[0]-sample.bounds.left)/sample.res[0]) * sample.res[0] + sample.bounds.left
        top = ceil((bounds[3]-sample.bounds.top)/sample.res[1]) * sample.res[1] + sample.bounds.top
        data, transform = merge(datasets, bounds=(left, bounds[1], bounds[2], top), masked=True)
        assert not data.mask.any() and np.isfinite(data).all() and data.max() > 0, (slug, kind)
        with rasterio.open(target, 'w', height=data.shape[1], width=data.shape[2], count=1, dtype=data.dtype,
                           driver='GTiff', compress='deflate', crs=sample.crs, transform=transform) as writer:
            writer.write(data[0].data, 1)
            writer.update_tags(sources=' '.join(urls))
        print(slug, kind, data.shape, flush=True)


def sampler(slug):
    with rasterio.open(out / f'{slug}-dem.tif') as dataset:
        transform = ~dataset.transform
        terrain = dataset.read(1)

    def sample(lon, lat):
        col, row = transform * np.broadcast_arrays(lon, lat)
        assert np.min(col) >= .5 and np.min(row) >= .5 and np.max(col) <= terrain.shape[1]-.5 and np.max(row) <= terrain.shape[0]-.5
        coords = np.stack([row-.5, col-.5])
        return map_coordinates(terrain, coords.reshape(2, -1), order=1).reshape(coords.shape[1:])

    return sample


if __name__ == '__main__':
    jobs = [(slug, kind) for slug in (sys.argv[1:] or destinations()) for kind in ['dem', 'cover']]
    with ThreadPoolExecutor(max_workers=5) as workers:
        list(workers.map(crop, jobs))
