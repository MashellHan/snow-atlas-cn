# 从快照构建，或重算地理数据

日常开发只需要 Node.js 和锁定依赖。`npm ci && npm test` 在 `site/` 输出可直接托管的静态站，`qa/roundtrip.json` 列出文件名、数据点数和估计传输量。保持 HTML 可重新验证；仅对 `data/` 内带校验和的文件设置长期不可变缓存。更新时先传数据，再传 HTML，保留旧哈希文件。旧地址 `maps/*.json` 是带完整性校验的原格式回退。

`npm run preview` 后在 115 秒内打开 `http://127.0.0.1:18779/?test`。两个同源视窗分别为 1440 × 900 与 390 × 844。页面会模拟触控，验证灯箱、选道剖面、点击命中、搜索、排序、地物开关、不同入口、404/503 及竞争切场；完成后写入 `qa/verify.json` 并停止。`node preview.mjs bench-paired 18780` 搭配 `http://127.0.0.1:18780/?stages=site` 模拟每次请求前等待 180 ms、传输速率 200 kB/s；`bench-wifi` 对应 100 ms、1000 kB/s。若另有前一版本的静态产物放入 `base/`，可传入 `?stages=base,site` 交替测量。仅作本地回归比较。

## 可选：从上游再生产

万龙估宽另取 2026-12-02（已有原三期时可用 `python geo/crop.py 3` 单独补取）。`analyze.py` 读取 `layers/widths.csv` 避免替代已有资料；万龙 `images` 为场区四个日期，`widthDates` 为每个已估图段实际使用的三期，`widthChecks` 是未达标两组各自通过单点检查的个数，不是保留断面。少于 3 个候选直接跳过。详见[选景与断面口径](../SOURCES.md#万龙雪带复核--2026-12-25)。

以仓库根目录为运行目录。`assets/maps` 和 `layers` 已保存渲染所需的衍生快照；以下是希望核查或更新地理处理时才需要的步骤。不得将当前的滚动数据源冒充历史版本。

在单独的干净检出中准备 `source/`，下列命令会覆盖生成文件。先核对[十个源文件的 SHA-256](regions.md#上游文件-sha-256)。滚动导出可能不再提供同一日期；如换版本，先审核场区 ID、季节、站名与线路差异，同步更新日期和回归值。不要直接放宽断言。

- [Geofabrik 中国分区](https://download.geofabrik.de/asia/china.html)：分别取 `beijing`、`tianjin`、`hebei`、`jilin`、`xinjiang`，保存为 `source/<分区>.osm.pbf`。历史文件路径形如 `https://download.geofabrik.de/asia/china/hebei/hebei-261222.osm.pbf`，以归档列表和头部 UTC 时间 `2026-12-22T21:21:12Z` 为准。
- [OpenSkiMap 三个导出文件及崇礼两张 GLO-30 TIFF](../SOURCES.md#数据层和许可)：前者依次存为 `source/areas.geojson`、`source/runs.geojson`、`source/lifts.geojson`，后者保留原文件名放入 `source/`。扩区的 DEM、地类和三期光谱通过公开 COG 范围读取。
- 建议 Python 3.9 隔离环境，需可访问公开数据源、支持 HTTPS 的 GDAL。文件更新后不要沿用旧的 `evidence/` 缓存。原始大文件、缓存和调试日志不入库。

```sh
python -m pip install -r geo/requirements.txt
python geo/extract.py
python geo/regions.py
python geo/tiles.py
python geo/snow.py
python geo/build.py
python geo/crop.py
python geo/features.py source/hebei.osm.pbf
python geo/analyze.py
python geo/catalog.py
npm test
```

`extract.py` 和 `regions.py` 分别提取崇礼与新增场区的 OSM way 和归属。`tiles.py` 拼接裁切各场的高程和地类，`snow.py` 按 [影像清单](../geo/imagery.json) 取新增场区数据。仅需重新选景时才用 `python geo/snow.py --select`（需 curl，会重写清单并下载），逐项核实投影、偏置、日期和质量。`build.py` 重算地形、路线、剖面、相邻节点及高清图；`crop.py`、`features.py` 读取崇礼三期影像、地类和 OSM 地物。`analyze.py` 生成断面、坡度、林区和 CSV，`catalog.py` 从生成数据和栅格元信息整理逐场来源。

地形点为以每场参考中心为原点的东、南和海拔米数；`mid` 为显示格网中心，`step` 为间距。格网是小端无符号 16 位整数，按行排列。`layers/*.json` 中 `wood` 按低位在前每格一位，地物元组首项为 OSM ID，塔是 node，其余为 way。`metrics[way]` 依次是坡面长、雪带样本均宽、连续 90 米最大坡、有效与候选断面数。缺值为 null；无三期影像时不统计候选数。`npm test` 核对格网、线位、统计、断面、图层隔离和压缩还原。更新后检查每条引用、署名与导出差异。
