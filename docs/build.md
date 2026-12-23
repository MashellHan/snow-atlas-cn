# 从快照构建，或重算地理数据

日常开发只需要 Node.js 和锁定依赖。`npm ci && npm test` 在 `site/` 输出可直接托管的静态站，`qa/roundtrip.json` 列出文件名、数据点数和估计传输量。保持 HTML 可重新验证；仅对 `data/` 内带校验和的文件设置长期不可变缓存。更新时先传数据，再传 HTML，保留旧哈希文件。旧地址 `maps/*.json` 是带完整性校验的原格式回退。

`npm run preview` 后在 115 秒内打开 `http://127.0.0.1:18779/?test`。两个同源视窗分别为 1440 × 900 与 390 × 844。页面会模拟触控，验证灯箱、选道剖面、点击命中、搜索、排序、地物开关、不同入口、404/503 及竞争切场；完成后写入 `qa/verify.json` 并停止。`node preview.mjs bench-paired 18780` 搭配 `http://127.0.0.1:18780/?stages=site` 模拟每次请求前等待 180 ms、传输速率 200 kB/s；`bench-wifi` 对应 100 ms、1000 kB/s。若另有前一版本的静态产物放入 `base/`，可传入 `?stages=base,site` 交替测量。仅作本地回归比较。

## 可选：从上游再生产

以仓库根目录为运行目录。`assets/maps` 和 `layers` 已保存渲染所需的衍生快照；以下是希望核查或更新地理处理时才需要的步骤。不得将当前的滚动数据源冒充历史版本。

1. 依 [来源](../SOURCES.md) 下载 Geofabrik 河北 PBF 至 `source/hebei.osm.pbf`，基准 UTC 时间为 2026-12-22 21:21:12，SHA-256 为 `b971a7c9867c6fc94e626ea2df2c52b4d8169ac76b1ff438d98cb79f654eb291`。OpenSkiMap 的三个导出文件分别保存为 `source/areas.geojson`、`source/runs.geojson`、`source/lifts.geojson`。将两张 DEM TIFF 保持原文件名放入 `source/`。滚动导出可能不再提供同一日期；如换版本，先审核场区 ID、季节、站名与线路差异，同步更新日期和回归值。不要直接放宽断言。
2. 建议使用 Python 3.9 的隔离环境，安装 `python -m pip install -r geo/requirements.txt`。`python geo/extract.py` 按 OSM way 提取几何和归属，`python geo/build.py` 重算地形、路线、剖面、相邻节点及高清图。安全起见在单独检出中执行，生成会覆盖对应数据。地形点为以每场参考中心为原点的东、南和海拔米数；`mid` 为显示格网中心，`step` 为间距。格网是小端无符号 16 位整数，按行排列。
3. `python geo/crop.py` 通过公开 COG 范围读取三期光谱与地类，`python geo/features.py source/hebei.osm.pbf` 筛选 OSM 地物，`python geo/analyze.py` 计算断面、坡度、林区和 CSV。若使用新的影像，逐项核实投影、偏置、日期和质量。原始大文件不入库。
4. `layers/*.json` 中 `wood` 按低位在前每格一位，地物元组首项为 OSM ID，塔是 node，其余为 way。`metrics[way]` 依次是坡面长、雪带样本均宽、连续 90 米最大坡、有效与候选断面数，缺值为 null。`npm test` 核对格网、线位、统计、断面、图层隔离和压缩还原。更新调查表后检查每条引用、署名与导出差异。仅依赖打包快照的页面复建不需要重下上游文件。
