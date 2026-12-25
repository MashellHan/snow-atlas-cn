from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import sys

import rasterio
from rasterio.windows import from_bounds

out = Path('evidence')
out.mkdir(exist_ok=True)
dates = ['S2A_50TLL_20261129_0_L2A', 'S2A_50TLL_20261219_0_L2A', 'S2B_50TLL_20261222_0_L2A']
wanlong_extra = 'S2B_50TLL_20261202_0_L2A'
bucket = 'https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/50/T/LL/2026/'
cover = 'https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_N39E114_Map.tif'


def crop(job):
    scene, band = job
    path = out / f'{scene}-{band}.tif'
    if path.exists():
        return
    url = f'{bucket}{scene[14:16]}/{scene}/{band}.tif'
    if band == 'Map':
        url = str(out / 'cover.tif') if (out / 'cover.tif').exists() else cover
    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', GDAL_HTTP_TIMEOUT='25', AWS_NO_SIGN_REQUEST='YES'):
        with rasterio.open(url) as src:
            bounds = (115.245, 40.78, 115.55, 41.045) if band == 'Map' else (352000, 4517000, 377000, 4545000)
            window = from_bounds(*bounds, transform=src.transform).round_offsets().round_lengths()
            array = src.read(1, window=window)
            assert array.max() and array.shape == (window.height, window.width)
            with rasterio.open(path, 'w', height=window.height, width=window.width, count=1, dtype=array.dtype,
                               driver='GTiff', compress='deflate', crs=src.crs, transform=src.window_transform(window)) as writer:
                writer.write(array, 1)
            print(path, array.shape, flush=True)


if __name__ == '__main__':
    available = dates + [wanlong_extra]
    selected = available if len(sys.argv) == 1 else [available[int(sys.argv[1])]]
    with ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(crop, [('WC', 'Map')] + [(scene, band) for scene in selected for band in ('B03', 'B11', 'SCL')]))
