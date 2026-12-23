# 雪道图集 · Snow Atlas CN

在一张可以转动的山上选道，看坡度如何变化，再对照整座雪场的高清图。首版收录河北张家口崇礼八个场区，手机和电脑都能使用，不需要地图密钥。

**[在线体验 · 万龙](https://mxhan.com/ski/chongli/#wanlong)**　[拾雪川](https://mxhan.com/ski/chongli/#shixuechuan)　[雪如意](https://mxhan.com/ski/chongli/#xueruyi)　[逐段 CSV](layers/runs.csv)　[资料与缺口](SOURCES.md)

![万龙立体图与分级线路目录，桌面浏览器截图](docs/atlas.png)

| 8 座场区 | 192 段雪道 | 54 条上山设施 | 8 张高清图 |
|:---|:---|:---|:---|
| 独立高程网格与分享链接 | 183 段有名称或编号 | 索道及魔毯单列 | 3000 × 2160 SVG |

## 看山，也看每一段

<img align="right" src="docs/mobile.png" alt="雪如意手机宽度下的逐段表格" width="225">

- **转动山体**：单指拖动，双指平移和缩放。也可切到正北俯视，隐藏地物或文字，辨认交汇点。树形是林区符号，不是实测树位。
- **比较雪道**：点列头排序，按名称、编号或难度筛选。点行回到地图高亮该段，查看地表剖面、端点高差和邻近设施。
- **看整张图**：高清图在当前页打开，可双指、滚轮缩放和拖动；按 `0` 复位、`Esc` 退出，或单独下载。退出保留选道、视角和页面位置。
- **追查依据**：每一行可回到开放地图线位；[卫星断面](layers/sections.csv) 按 way ID 关联。缺数不补零，也不套用场区宣传指标。

**估算不是实测。** 192 段有坡面长和均坡估算，190 段可算水平连续 90 米最大下倾角。仅 36 段有可信度有限的三期卫星雪带均宽估算，另外 156 段无可靠边界。雪带不等于可滑宽度。没有逐段认证的官方长宽坡度值。图集不代表当季开放状况，不用于滑行导航、跨场穿越或安全决策。

<br clear="all">

![万龙表格按雪带宽度排序，含高低点与逐行线位来源](docs/table.png)

<details><summary>展开查看高清图弹窗实拍</summary>

![同页查看万龙高清图，支持复位、打开原图与下载](docs/popup.png)

</details>

截图来自 Microsoft Edge 桌面及 390 CSS 像素视窗，裁去窗口边框、校正屏幕变暗；不是实体手机测试。

## 本地运行

需要 Node.js 20+、npm，示例静态服务使用 Python 3。克隆仓库后，在项目根目录执行：

```sh
npm ci
npm test
python3 -m http.server 8080 --bind 127.0.0.1 --directory site
```

打开 `http://127.0.0.1:8080/#wanlong`。只构建用 `npm run build`。部署整个 `site/`，任意相对路径均可；不要通过 `file://` 打开。浏览器验收与从地理源重新生成的流程见 [复建指南](docs/build.md)。

## 为什么只请求当前场

`geo/` 将线网和地表数据转换为 `assets/maps/` 与 `layers/`。`build.mjs` 对格网做二维差分、对轨迹做逐点差分，逐值回读校验再生成带指纹的资源。`src/loader.js` 从锚点提前请求当前场；`src/relief.js` 以 Canvas 渲染山体，地物和断面参数随后加载。高清图仅应用户操作加载。运行时无外域脚本、字体或瓦片依赖。

## 许可与贡献

原创代码使用 [MIT](LICENSE)。地图、衍生数据库、字体和截图随附各自的权利与署名，**不统一改授 MIT**。© OpenStreetMap contributors（ODbL 1.0），场区归属参考 OpenSkiMap；地形含修改后的 Copernicus DEM；林区基于 ESA WorldCover 2021 v200（CC BY 4.0）；Contains modified Copernicus Sentinel data 2026；Figtree 使用 [SIL OFL 1.1](assets/figtree-OFL.txt)。完整声明见 [数据来源](SOURCES.md)。

纠错请附场区、线段 ID、日期或雪季、指标单位与可核查的公开出处，说明是整道还是局部。不要提交含个人轨迹的原始文件、未授权照片或第三方导览图。
