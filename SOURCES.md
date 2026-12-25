# 雪道图集｜数据来源与读图说明

## 一列宽度的取值 · 2026-12-25

表格、详情与 `runs.csv` 的「页面宽度」使用同一规则。优先取可对照的资料值（2 段具名分段、49 段整道），再取通过三期断面检查的卫星估算（38 段）。两者都缺时，只展示有明确范围的整道参考（84 段）或末端加宽值（1 段）。其余 14 段的宽度有异文，566 段没有可用资料或估宽。排序用显示数值，空缺与争议始终置后。下载保留卫星原值、断面、线位和资料索引，末三列追加页面值、口径及适用的整道参考长度。

能否优先采用与资料范围分开判断。按分项资料的适用范围标注；旧转述和雪如意改编图按道名或道号列整道参考，改编图的长度是水平距离。共 133 段标「整道」，其中 132 段同时列资料长度；庙香山 7 号道的历史资料 R027 没有长度，不补造。例如富龙 B2 选用 R212 的整道均宽 18 米，整道长 1830 米，图段估长 1719 米，原卫星估宽 50 米仍留在下载表。不同口径不能当作同一批实测值。

雪如意 B7（R118）采用整道均宽 **35 米**。[帝和道表](https://www.chonglihuaxue.com/info.asp?id=165)（2026-06-11）第 13 行和[总览图](https://www.chonglihuaxue.com/uploadfile/image/x/xdt/2000xryq.jpg)左下「中级道 15 条」均只列一条 B7，水平长 561 米、落差 54 米；旧改编图中重复的 1021 米一组对应 B5。[本站线位](https://www.openstreetmap.org/way/1313133095)与 B5、B6、B8 分别共点；总览图中 B8 交点受 G2 标识遮挡，不能单凭图片确认。图段平距 585 米（相差 4.3%）、端点高差 62 米（相差 8 米），符合相近标准。图文同源，图版雪季未标，不是对 589 米坡面图段的独立测量。

例如国家高山的回村雪道（下）按具名下段列均宽 13 米（R030）；海陀穿越整道长 9600 米、均宽 9 米（R029），图段估长 7814 米。瑞雪雪道的 33 米不用于瑞雪连接道。已将原分项资料中有卫星值但缺宽度索引的 R034、R035、R114、R115、R120、R121 加入索引，共 186 条资料关联 168 段（含 24 条未定位的资料）。雪如意 B1、B7、B12、C1 同号，平距差不超过 6%、落差差不超过 18 米；A6、彩虹、瑞雪仍优先用卫星估算。原始影像、线位及资料数值未更改。

## 海拔、道表和引文复核 · 2026-12-25（合列前）

按 39 场原有线网查录，**没有新增经独立实测的图段**。地表模型、卫星断面、整道资料三者不能互换。下载版 `runs.csv` 保留旧字段顺序，末尾新增模型沿线最高、最低海拔和相关资料编号。754 段中 137 段的沿线极值与端点值不完全相同；端点高差按未取整高程计算，与两个整数海拔相减可差 1 米。短段和连续 90 米窗口不直接比较。`coverage.csv` 末列是有相关资料的图段数，非已核实数。

[分项资料及位置](layers/evidence.csv) 共 467 条，按编号回查。没有资料的场区也列出排查说明。同一来源的不同表、同道异文和分段关联不算独立验证。资料日期不自动等于测量雪季。只引用数值和位置，未转载原图。

- R：12 月 24 日的 289 条图文记录，含原文位置与异文。12 月 25 日重读[北京图文](https://zhuanlan.zhihu.com/p/337586919)的[国家高山配图](https://pic2.zhimg.com/v2-4b1f5529ec10ec77d8451cee4579dde9_1440w.jpg)留存截图，R028–039 共 12 行，均坡和最大坡为百分比，图中无海拔列。R042、R043 为 FIS 技术资料，仅代表对应比赛线；即便与公众道同山，也不覆盖图段。R077 的长度及落差有矛盾，不采用。军都山 7 号、渔阳高级一道的落差不归于官网或票务表，见 T13116、T13518。
- W：留存《万龙度假天堂雪道全景图》顶部红框与底表 31 行，雪季和原链接待核。最高海拔只作最高值，不能替代起点。小龙的 856 米与地形明显不合，雨龙的平均与最大坡疑似倒置，疑误项留空。未核清的翔龙与祥龙不强配。
- S、T、L、J：固定版本的 [Skivista 场区记录](https://github.com/alanxuyiyao-hash/skivista/blob/73051b7fdcd46f9f510e81c97688155b844f66e9/data/resorts.json)、逐道表及[万达历史名录转录](https://github.com/alanxuyiyao-hash/skivista/blob/73051b7fdcd46f9f510e81c97688155b844f66e9/data/wanda-changbaishan/index.json)，分别为 39、66、17、24 条。行号为索引，二手线索不等于本季官网核验。保留万达道号与地图差异，不用设施高差、基地海拔或宣传落差补雪道起终点。万龙、富龙、太舞的转述起点疑为最高值，不计入资料起点。

[宽度索引](layers/widths.csv) 现为 16 场 180 条，关联 162 段。无卫星估宽的 703 段中，37 段可对照资料宽，100 段仅有关联，566 段两类均缺。原缺口中新增 12 段可对照、24 段仅关联（含疑似重号的雪如意 B7）；原可对照的怀北 2、6 号因版本冲突改为仅关联。北大湖阳光大道均宽 100 米、最宽 120 米分开；E5 更正引文且不配 D5；大奔头 90 米限银龙末端。宽度表的 R 编号指分项资料，纯数字是社区表行号，留空是雪如意改编图。银龙整道关联图 16 和 17，宽度索引仅由图 16 回查整道，图 17 单列末端。

## 历史基线：宽度资料增补 · 2026-12-24

[旧版 147 条资料](https://github.com/MashellHan/snow-atlas-cn/blob/930e88ada01183eae889388c4c77432511b8e59f/layers/widths.csv)按道名或编号独立存放，不修改下方 51 段卫星估宽、703 段无边界的基线。13 场中 123 条资料关联到 126 段，原缺中 101 段有了可对照的资料或线索，602 段两类均缺。24 条只展示原道名，例如蓟州 6 条不强配到唯一未命名段。多段共用一个资料索引，不对整道均宽求和或分摊。旧下载版 runs.csv 末六列是关联名、限制、仅可对照时的资料道宽及口径、来源索引和雪季；coverage.csv 另列交集与缺口。宽度指来源的原口径，未说明平均或最大时不擅自分类。所有这些资料都不是逐段测量、实时可滑宽度或安全承诺。

- 雪如意 22 条：用户提供的改编图，雪季未标，非官方；人工放大复读图例，与道号、本站平距和端点高差比对。平距差不超过图列值 6% 且高差差不超过 18 米仅标为相近，不认定等同。B1、D5 字形不清、B7 重号、B12 疑似重复等未采信。万龙图未列宽度；大奔头资料另有来源且仅指末端。未转载参考图。
- 另 125 条为 [Skivista 资料库](https://github.com/alanxuyiyao-hash/skivista/blob/73051b7fdcd46f9f510e81c97688155b844f66e9/data/README.md) 中的公开数值线索。仅核对其[版本固定的逐道记录](https://github.com/alanxuyiyao-hash/skivista/blob/73051b7fdcd46f9f510e81c97688155b844f66e9/data/trails_lifts.json)；CSV 提供行号和引文入口。未独立核实上游运营方、票务、攻略或社媒原文，不把二次整理认作官方。对照同场同名或同号，里程差超过来源 12% 标明差异；富龙 B8、C3 与云顶 22A 各有两段。可可托海大道和丝路冲突数字保留异说。鸣谢 Skivista contributors，原网页及图像权利归原作者；未转授第三方素材。
- 逐场对比 [OpenSki](https://github.com/Answer42Answer/openski/tree/9083cdd0ae669c2d201b36d84da8868b674c46ff/public/data/resorts) 目录和可得线位，未将推断栅格、模拟宽度、缺测或来源冲突项用作证实。未访问受限图文。遇当季变更，以运营方现场信息为准。

## 原始线网与卫星估算

线网快照：2026 年 12 月 23 日（北京时间）。[在线交互图](https://mxhan.com/ski/chongli/) 和 39 张高清图均为独立制图，不是雪场发行的导览图。请勿用于滑行导航、跨场穿越或安全决策。

**[逐场核对表：39 场线位、地形、地类与影像原始链接](docs/regions.md)** · [各场统计 CSV](layers/coverage.csv) · [雪道段 CSV](layers/runs.csv) · [450 个保留断面](layers/sections.csv) · [重算流程及源文件校验](docs/build.md)

| 地区 | 场区 | 雪道段 | 上山设施 | 坡面长与平均坡各自可估 | 雪带均宽可估 / 缺 | 90 米最大坡可估 / 缺 |
|---|---:|---:|---:|---:|---:|---:|
| 崇礼 | 8 | 192 | 54 | 192 | 36 / 156 | 190 / 2 |
| 北京 | 9 | 101 | 83 | 101 | 2 / 99 | 97 / 4 |
| 北京周边（不重复崇礼） | 6 | 53 | 16 | 53 | 2 / 51 | 53 / 0 |
| 吉林 | 9 | 222 | 74 | 222 | 11 / 211 | 215 / 7 |
| 新疆 | 7 | 186 | 54 | 186 | 0 / 186 | 176 / 10 |
| 合计 | 39 | 754 | 281 | 754 | 51 / 703 | 731 / 23 |

这四项逐段指标的官方、实测、可核实个人记录均为 0。未取得可核对的当季运营表或社交媒体原文。没有用全场参数、宣传里程、运动员速度或转弯姿态替代。场名与归属按公开地理记录标注，非运营主体认证；`operating` 不等于当天开放。

**扩区核对。** 以 OpenSkiMap 场区 ID 确认省级归属和线路关联，再从五个省级 OSM 快照逐条取线；排除非高山滑雪、归属冲突、野雪、禁止进入及明显废弃或规划中的记录。不以相近的场中心合并场区。雪飞燕采用 [国家高山滑雪中心](https://www.openstreetmap.org/way/997113561)，含竞赛线位，未能核实公众分区、预约与能力限制，不能据此进入。完全重合的 1353603433 与 1354055458 仅保留后者。怀北 [761204297](https://www.openstreetmap.org/way/761204297) 的设备类型存在冲突，只列上山设施，不推断具体类型。

金山岭银河按河北承德滦平，七山按河北保定涞源；天津蓟州国际滑雪中心只有一条局部雪道和一条魔毯，与盘山、河北玉田的玉龙湾分列。盘山没有匹配索道，不等于现场没有。吉林长白山万达对应开放雪图的 ChangBaiShan International Resort，未找到可靠场界，不补画；与华美胜地分列。天山天池仅有场所点位和线路，不将点位当边界。

扩区原始线位中，另有 84 条标为 `backcountry` 或 `freeride` 的记录不纳入：可可托海 44、将军山 26、北大湖 7、吉克普林 5、庙香山和松花湖各 1。可可托海 [1595642693](https://www.openstreetmap.org/way/1595642693) 未与本次提取的可用 OSM 线位匹配，也不展示。地图覆盖少不意味着雪场实际雪道少。

**影像。** 崇礼使用下列共同瓦片。扩区按场查询 2026-11-25 至 12-23 12:00 UTC 的 [Earth Search](https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a)，按整景云量由低到高选取覆盖场景、云量 ≤30%、同一 UTM 投影、三个不同日期的 L2A 影像，按日期排序。北大湖、松花湖、万峰通化、将军山未取得合格三期，不提取雪带；其他场即使有三期影像，也可能无法区分雪道与天然积雪。采用各场投影和下述相同断面口径。无三期数据时林区仍按地类及线位、地物避让，不做光谱排除。

## 崇礼八个独立场区

各行链接依次为本站交互图、OpenStreetMap 场界、本站高清索引图。坐标为取景参考中心（WGS84，北纬、东经），不代表入口。数量按独立线段计算，索道一栏含魔毯；「分级」是有难度记录的雪道段数。

| 场区 | 开放地图中的场名与场界 | 参考中心 | 雪道段 | 分级 | 索道 | 高清图 |
|---|---|---|---:|---:|---:|---|
| [翠云山](https://mxhan.com/ski/chongli/#cuiyunshan) | [翠云山银河滑雪场](https://www.openstreetmap.org/way/920010115) | 40.9963, 115.3088 | 11 | 10 | 5 | [SVG](https://mxhan.com/ski/chongli/maps/cuiyunshan.svg) |
| [富龙](https://mxhan.com/ski/chongli/#fulong) | [富龙滑雪场](https://www.openstreetmap.org/way/920010114) | 40.9687, 115.3038 | 38 | 36 | 9 | [SVG](https://mxhan.com/ski/chongli/maps/fulong.svg) |
| [拾雪川](https://mxhan.com/ski/chongli/#shixuechuan) | [拾雪川滑雪场](https://www.openstreetmap.org/way/920010113) | 40.9717, 115.3208 | 11 | 9 | 4 | [SVG](https://mxhan.com/ski/chongli/maps/shixuechuan.svg) |
| [万龙](https://mxhan.com/ski/chongli/#wanlong) | [万龙度假天堂 / Wanlong Paradise Resort](https://www.openstreetmap.org/way/533578599) | 40.9584, 115.3885 | 35 | 34 | 8 | [SVG](https://mxhan.com/ski/chongli/maps/wanlong.svg) |
| [云顶](https://mxhan.com/ski/chongli/#yunding) | [密苑云顶乐园 / 云顶滑雪公园](https://www.openstreetmap.org/way/533579023) | 40.9493, 115.4180 | 35 | 35 | 7 | [SVG](https://mxhan.com/ski/chongli/maps/yunding.svg) |
| [多乐美地](https://mxhan.com/ski/chongli/#duolemeidi) | [多乐美地度假山庄及滑雪场](https://www.openstreetmap.org/way/533580382) | 40.8327, 115.3730 | 9 | 9 | 4 | [SVG](https://mxhan.com/ski/chongli/maps/duolemeidi.svg) |
| [太舞](https://mxhan.com/ski/chongli/#thaiwoo) | [太舞滑雪场](https://www.openstreetmap.org/way/507703932) | 40.8806, 115.4400 | 24 | 24 | 10 | [SVG](https://mxhan.com/ski/chongli/maps/thaiwoo.svg) |
| [雪如意](https://mxhan.com/ski/chongli/#xueruyi) | [雪如意滑雪场](https://www.openstreetmap.org/way/1313133992) | 40.9247, 115.4849 | 29 | 29 | 7 | [SVG](https://mxhan.com/ski/chongli/maps/xueruyi.svg) |

拾雪川在富龙以东，依单独场区收录，未把长城岭当成拾雪川。雪如意指高山滑雪场，不含国家跳台滑雪中心的跳台赛道。开放雪图的场区档案均标记为 `operating`，只说明数据库分类，并非当日开场证明。八场的 2026–27 雪季运营日期、开放列表、官方最新图版、夜场安排和逐道宽度均未独立核实。未转载任何雪场原版图。

## 崇礼逐段口径与缺口

下表为有依据的**估算段数 / 缺失段数**。四项指标均无逐段核实的官方值、独立测绘实测值或可引用的个人记录（各场各项 0）；地图名称、难度是开放地图记录。未查到不等于零。未确认当季运营方表格或社交媒体原图，未用宣传数字倒填。点击 [逐段记录](layers/runs.csv) 最后几列的 OSM 链接核对位置，以 way ID 与 [302 个断面](layers/sections.csv) 关联。

| 场区 | 段数 | 坡面长 | 雪带均宽 | 平均坡 | 连续 90 m 最大坡 |
|---|---:|---:|---:|---:|---:|
| 翠云山 | 11 | 11/0 | 3/8 | 11/0 | 11/0 |
| 富龙 | 38 | 38/0 | 7/31 | 38/0 | 36/2 |
| 拾雪川 | 11 | 11/0 | 1/10 | 11/0 | 11/0 |
| 万龙 | 35 | 35/0 | 3/32 | 35/0 | 35/0 |
| 云顶 | 35 | 35/0 | 8/27 | 35/0 | 35/0 |
| 多乐美地 | 9 | 9/0 | 1/8 | 9/0 | 9/0 |
| 太舞 | 24 | 24/0 | 3/21 | 24/0 | 24/0 |
| 雪如意 | 29 | 29/0 | 10/19 | 29/0 | 29/0 |
| 合计 | 192 | 192/0 | 36/156 | 192/0 | 190/2 |

**范围。** 万龙长龙道、银龙道（上段和大奔头）、海龙道，富龙 B8、C3 和云顶 22A 各有两段相接；万龙五彩龙道两段端点相差约 15 米，不填缝。每对在详情中互链，不相加、不把某段坡度复制给另一段。练习道等泛称不自动合并。图号按各场内部排列，非官方编号。地图不证明跨场可滑。

**长和坡。** 雪道表累计相邻剖面采样点的三维距离（水平间隔约 15 米），侧栏和 SVG 标平距。均坡用两端高差、累计平距取反正切。最大坡自高端起每米移动一次，以水平 90 米内净下降量取最大倾角。富龙两段不足 90 米，未外推；小数取整与窗口差异可能使短段均坡略高。角度与百分比换算为 `坡度 % = 100 × tan(角度 × π/180)`。格网不能反映雪面压整或短陡坎。

**雪带宽不等于雪道宽。** 河北快照的相关线位没有可用的逐道宽度标签。沿 UTM 50N 中心线避开两端约 50 米，每隔 40 米取一个垂直断面。三期均须在中心判为雪（SCL 11、校正后绿光反射率 > 0.25、NDSI > 0.45），两侧均有边界。剔除转弯、临近其他雪道、严重偏心及宽度不稳定的样本。左右边界逐侧取三期中位数；至少 3 个、占候选 ≥25%、覆盖跨度 ≥35%，才对有效断面求算术均值并取整到 10 米。筛选更容易保留较宽且独立的雪带，故不可据此排名，未记录的也不代表窄。10–20 米像元、2 米插值步距、自然积雪、林荫及地图偏移可导致数十米误差。不能用于判断可滑边界。

## 数据层和许可

原创程序使用 [MIT](LICENSE)。下列独立数据层、字体及含有它们的地图和截图不因代码许可而改授 MIT。再利用地图须保留署名及数据来源，发布衍生数据库须遵守相应共享条件。图内嵌的阴影为自行计算，不含商业底图或第三方攻略原图。

- 植被：[ESA WorldCover 2021 v200](https://doi.org/10.5281/zenodo.7254221)，© ESA WorldCover project 2021，依据 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 对 [N39E114](https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_N39E114_Map.tif) 的 10 米树木类重采样、掩膜。避开三期雪带、场内索道和雪道约 32 米及转绘建筑、道路和水体。树符号不是单株位置或实测树高；屋高和塔高同为示意。各场可能同时覆盖邻近地物，统计不表示独立物体总数。
- 雪带及林区避让：Contains modified Copernicus Sentinel data 2026. [使用条件](https://dataspace.copernicus.eu/terms-and-conditions)。Sentinel-2 L2A 瓦片 50TLL 的 B03（10 米）、B11 和 SCL（20 米），[11 月 29 日](https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/S2A_50TLL_20261129_0_L2A)、[12 月 19 日](https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/S2A_50TLL_20261219_0_L2A)、[12 月 22 日](https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/S2B_50TLL_20261222_0_L2A)。仅分发推导的掩膜和断面数据，不分发原始影像。

- 线位、场界、名称、编号和分级：[© OpenStreetMap 贡献者](https://www.openstreetmap.org/copyright)，[Geofabrik 分省提取包](https://download.geofabrik.de/asia/china.html)，源时间 2026-12-22 21:21:12 UTC，即北京时间 12 月 23 日 05:21:12。每个详情的「查看线位记录」指向对应的 OSM way；地图记录可能在制图后变化。线网衍生数据库按 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) 提供，39 份机器可读数据均可在对应场区的「依据与限制」中下载。
- [OpenSkiMap](https://openskimap.org/) 2026-12-23 取用：[场区](https://tiles.openskimap.org/geojson/ski_areas.geojson)、[雪道](https://tiles.openskimap.org/geojson/runs.geojson)、[索道](https://tiles.openskimap.org/geojson/lifts.geojson)。只用于核对场区归属、匹配带来源的站名与坐标等，不使用第三方绘制的底图。归属与 OSM 原始线逐 ID 对照，同一 way 不重复计。剔除了场界外不明确的万龙索道 846769091。场界并非测绘边界，拾雪川与场界相接且归属明确的线段予以保留。
- 地形：[Copernicus DEM GLO-30](https://registry.opendata.aws/copernicus-dem/)，[N40 E115](https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N40_00_E115_00_DEM/Copernicus_DSM_COG_10_N40_00_E115_00_DEM.tif)、[N41 E115](https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N41_00_E115_00_DEM/Copernicus_DSM_COG_10_N41_00_E115_00_DEM.tif)，[产品与许可](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM)。Contains modified Copernicus DEM data. Produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.
- 西文字体 [Figtree](https://github.com/erikdkennedy/figtree)，SIL Open Font License 1.1，随附 `figtree-OFL.txt`。中文使用设备本地字体。

## 如何理解数字

754 段雪道中，643 段有名称或编号，674 段有难度。缺失的难度不按坡度推定。同名分段用〔 〕标识，圆点图号仅用于本版自制图，不是场方编号。281 条上山设施中标注的站名来自带出处的站点记录，未命名的用「高端」「低端」表示，不能据此判断上下客位置。

平距为局部投影折线的水平累积长度，非贴地里程。沿原线保留节点，并加密至不超过约 15 米一次采样；以 1 角秒（约 30 米）地表格网双线性插值估算海拔。地形可能含树冠、建筑，且早于雪道施工。取两端高差绝对值，平均倾角为高差除以平距后的反正切，不是最大坡度。图中整数米、角度小数和 14–46 米显示网格均不表示实测精度。立体图垂直放大 1.25 倍，线路绘在上层，可能穿透山脊显示。

653 段雪道与其他雪道段有重合坐标节点。407 段雪道的高端可匹配平距不超过约 150 米、高差不超过约 45 米的站点或索道端点，每段最多显示三个。距离是直线估算，不代表步行路径、可滑行连接或安全通行。请遵守现场封闭标志和巡逻人员指示。
