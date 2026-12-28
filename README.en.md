# Snow Atlas CN · 雪道图集

English | [简体中文](./README.md)

Pick a region, then select a resort tab. Swipe horizontally on mobile; press Left / Right arrow keys to cycle through resorts, and `Home` / `End` to jump to the first or last. Every switch updates the shareable URL and restores the selected region and resort tab when you return.

**[Live Demo · Wanlong](https://mxhan.com/ski/chongli/#wanlong)**　[Huaibei](https://mxhan.com/ski/chongli/#huaibei)　[Jinshanling](https://mxhan.com/ski/chongli/#jinshanling)　[Beidahu](https://mxhan.com/ski/chongli/#beidahu)　[Jikepulin](https://mxhan.com/ski/chongli/#jikepulin)　[Per-Segment CSV](layers/runs.csv)　[Sources & Gaps by Resort](docs/regions.md)

![Desktop browser screenshot of terrain, forest cover, and graded run catalog for Jikepulin, Hemu, Xinjiang](docs/regions.png)

| 39 Resort Areas | 753 Run Segments | 281 Uplift Facilities | 39 High-Res Maps |
|:---|:---|:---|:---|
| Independent elevation grids & shareable links | 642 segments with names or codes | Aerial lifts & magic carpets listed separately | 3000 × 2160 SVG |

## See the Mountain, and Every Segment

Click a named link such as **滑长龙道全程** next to the map title or below the profile after selecting a run to enter the [fullscreen descent simulation](https://mxhan.com/ski/lines/). Runs without a dedicated scene show the map, elevation profile, and parameters only. Day and night lighting can be toggled; the simulation is not real footage, and screen width does not represent run width. [Controls & simulation boundaries](docs/descent.md)

<img align="right" src="docs/phone.png" alt="Mobile interface of the National Alpine Skiing Centre with public-access notice" width="225">

- **Pick a region first**: 8 resorts in Chongli, 9 in Beijing, 6 around Beijing (excluding Chongli), 9 in Jilin, and 7 in Xinjiang. Each resort has its own URL hash; refreshing or using browser back/forward restores the matching region and resort. Links to the original 8 Chongli resorts remain unchanged.
- **Choose a view**: "Flat" (平面) keeps the original oblique relief grid and is enabled by default; "3D" shows slope-draped ski corridors, tree lines, and ridge occlusion in perspective; "Top-down" (俯视) shows planimetric alignment. Switching views keeps the selected run. Flat and Top-down still work when WebGL 2 is unavailable. Corridor widths are drawn from applicable sources or satellite width estimates; missing widths are schematic only and cannot be measured on the map; tree shapes are not surveyed tree locations.
- **Navigate the map**: Left-drag or single-finger drag to pan; scroll wheel or pinch to zoom. In Flat and 3D views, click "Rotate" (旋转) to drag horizontally for azimuth and vertically for tilt, and click again to return to panning. In 3D you can also right-drag, or focus the map and press `Q` / `E` to rotate, `PageUp` / `PageDown` to tilt, and `0` to reset. Resetting or switching resorts restores pan mode. Features and labels can be toggled off.
- **Compare runs**: Click "Compare parameters" (比较参数) on desktop or "Find runs" (找雪道) on mobile. Click column headers to sort, and filter by name, code, or difficulty. Click a row to inspect the surface profile, endpoint elevation drop, and nearby lifts; click "Back to table" (返回参数表) to return to the same row.
- **Check elevations & historical figures**: Profiles mark the highest and lowest estimated elevations along the mapped segment. Expand "Elevation & historical parameters" (海拔与历史参数) under the table to view whole-run, race-course, and resort-level figures within their original source scopes, and click IDs to trace back to sources. [Itemized evidence](layers/evidence.csv) · [Scope & conflict notes](SOURCES.md)
- **Inspect uplift facilities**: Lifts are hidden on the map by default; click "Lifts" (索道) to toggle. The browser remembers your manual choice (or keeps it for the current page when storage is disabled). Expand "Uplift facilities" (上山设施) below the run table to select chairlifts, gondolas, or magic carpets, or open a direct link such as `?lift=761204303#huaibei` to temporarily highlight a facility without changing your saved preference. Switching lifts or returning to run parameters does not clear run filters. Proximity is estimated only and does not imply passable access. Sources and attributions expand separately in the footer.
- **View the full map**: High-res maps open in-page with pinch/wheel zoom and pan; press `0` to reset, `Esc` to close, or download separately. Closing preserves the selected run, view mode, and scroll position.
- **Trace every source**: Every row links back to its OpenStreetMap geometry; [satellite cross-sections](layers/sections.csv) join by way ID. Missing numbers are never zero-filled, and resort marketing figures are never substituted for segments.

**Estimates are not field surveys.** All 753 segments have estimated slope length and mean gradient, and 730 segments support a horizontal 90 m continuous max-downgrade calculation. Only 55 segments pass the three-epoch satellite corridor cross-section screen; 698 segments have no satellite width estimate. Corridor width is not skiable width. There are no certified per-segment official length, width, or gradient values, and mapped segments do not correspond one-to-one with named runs.

**Not for on-slope navigation, backcountry routing, or safety decisions.** The National Alpine Skiing Centre includes competition lines whose public opening scope is unconfirmed; Jizhou has only one segment, and Panshan is missing lift data. All resort areas are OpenStreetMap snapshots, not live operating status or completeness guarantees.

<br clear="all">

![First-edition Wanlong table sorted by corridor width, with high/low points and per-row geometry sources](docs/table.png)

<details><summary>Expand Chongli first edition: Wanlong map, high-res map popup, and Xue Ruyi run table</summary>

![Chongli first edition Wanlong](docs/atlas.png)

![In-page Wanlong high-res map viewer with reset, open original, and download](docs/popup.png)

<img src="docs/mobile.png" alt="Xue Ruyi per-segment table at mobile width" width="225">

</details>

Screenshots were captured in Microsoft Edge on desktop and in a 390 CSS-px viewport with window borders cropped and screen dimming corrected; they are not physical phone tests.

## Local Development

Requires Node.js 20+, npm, and Python 3 for the example static server. After cloning the repository, run from the project root:

```sh
npm ci
npm test
python3 -m http.server 8080 --bind 127.0.0.1 --directory site
```

Open `http://127.0.0.1:8080/#wanlong`. To build only, run `npm run build`; do not open via `file://`. Deploying `site/` standalone points descent links to the public site; when deploying under `chongli/`, also deploy the [standalone descent pages](lines/README.md) to a sibling `lines/` directory. See the [rebuild guide](docs/build.md) for browser verification and regenerating from geographic sources.

## Why Only the Active Resort Is Fetched

`geo/` converts vector networks and surface data into `assets/maps/` and `layers/`. `build.mjs` computes 2D grid differences and per-point track differences, verifies values by reading them back, and emits fingerprinted assets. `src/loader.js` preloads the current resort from the URL hash; `src/relief.js` renders terrain on Canvas, followed by features and cross-section parameters. WebGL resources are created only when switching to 3D; `src/perspective.js` handles projection, occlusion, and picking, while `src/landscape.js` reuses the same terrain and forest layers. High-res maps load only on user action. There are zero external script, font, or tile requests at runtime.

## License & Contributing

Original code is licensed under [MIT](LICENSE). Maps, derived databases, fonts, and screenshots carry their own rights and attributions and are **not relicensed under MIT**. © OpenStreetMap contributors (ODbL 1.0), with resort groupings referencing OpenSkiMap; elevation incorporates modified Copernicus DEM; forest cover is based on ESA WorldCover 2021 v200 (CC BY 4.0); Contains modified Copernicus Sentinel data 2026; Figtree uses [SIL OFL 1.1](assets/figtree-OFL.txt). See [SOURCES.md](SOURCES.md) for full notices.

When submitting corrections, include the resort area, segment ID, date or season, units, and a verifiable public source, and specify whether the note covers a whole run or a single segment. Do not submit raw files containing personal GPS tracks, unlicensed photos, or third-party trail maps.
