from math import hypot, cos, sin, pi
from io import BytesIO
from html import escape
import base64

from PIL import Image
import numpy as np


palette = {'novice': '#087950', 'easy': '#087950', 'intermediate': '#1764ae', 'advanced': '#bd3433', 'expert': '#212336', 'unknown': '#756774', 'lift': '#634328'}


def relief(grid, step):
    field = np.asarray(Image.fromarray(grid.astype('float32')).resize((1250, 1250), Image.Resampling.BICUBIC))
    south, east = np.gradient(field, step * (len(grid) - 1) / 1249)
    light = (0.81 + .52 * east + .44 * south) / np.sqrt(1 + east**2 + south**2)
    depth = np.clip((1 - light) * 1.36, 0, 1)
    depth += np.clip(1 - abs((field + 25) % 50 - 25) / 1.15, 0, 1) * .19
    rgb = np.stack([251 - 110 * depth, 251 - 82 * depth, 247 - 62 * depth], axis=2)
    stream = BytesIO()
    Image.fromarray(np.clip(rgb, 0, 255).astype('uint8')).save(stream, 'JPEG', quality=89, optimize=True)
    return base64.b64encode(stream.getvalue()).decode()


def sheet(path, meta, routes, grid, notice):
    width, height = 3000, 2160
    mid_x, mid_y, _ = meta['mid']
    bounds = max(max(abs(point[0] - mid_x), abs(point[1] - mid_y)) for route in routes for point in route['points'])
    scale = 864 / bounds
    def project(point):
        return round(1000 + (point[0] - mid_x) * scale, 1), round(1090 + (point[1] - mid_y) * scale, 1)
    size = round(scale * meta['step'] * (meta['size'] - 1))
    art = [f'<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="{width}" height="{height}" viewBox="0 0 {width} {height}" font-family="PingFang SC,Microsoft YaHei,sans-serif" fill="#1c3039">',
           f'<title>{meta["name"]}高清雪道索引图</title><rect width="100%" height="100%" fill="#faf9f6"/>',
           f'<text x="56" y="96" font-size="64" font-weight="700">{meta["name"]}</text><text x="1940" y="90" text-anchor="end" font-size="30">{meta.get("region", "崇礼")} / 雪道图集　　正北向上　　等高距 50 m</text>',
           f'<clipPath id="field"><rect x="55" y="145" width="1890" height="1890"/></clipPath><g clip-path="url(#field)"><image x="{1000-size/2}" y="{1090-size/2}" width="{size}" height="{size}" xlink:href="data:image/jpeg;base64,{relief(grid, meta["step"])}"/>']
    markers = []
    for route in routes:
        color = palette[route['level']]
        lift = route['level'] == 'lift'
        line = ' '.join(f'{xx},{yy}' for xx, yy in map(project, route['points']))
        dash = 'stroke-dasharray="13 10"' if lift else ''
        art.append(f'<g fill="none" stroke-linejoin="round" stroke-linecap="round"><polyline points="{line}" stroke="#fff" stroke-width="{9 if lift else 16}"/><polyline points="{line}" stroke="{color}" stroke-width="{5 if lift else 10}" {dash}/></g>')
        for stop in route.get('stations', []):
            xx, yy = project(stop['point'])
            art.append(f'<rect x="{xx-8}" y="{yy-8}" width="16" height="16" fill="white" stroke="{color}" stroke-width="5"/>')
        markers.extend(project(point) for point in route['points'][::3])
    placed = []
    for route in sorted(routes, key=lambda row: row['length']):
        color = palette[route['level']]
        pts = route['points']
        candidates = [project(pts[round((len(pts)-1)*ratio)]) for ratio in (.5,.36,.64,.22,.78,.09,.91)]
        def positions():
            for radius in [0, 46, 78, 108, 155, 210, 280, 370, 460, 580]:
                for x0, y0 in candidates:
                    for angle in range(0, 360, 30 if radius else 360):
                        xx = round(x0 + radius*cos(angle*pi/180))
                        yy = round(y0 + radius*sin(angle*pi/180))
                        if not (90 < xx < 1910 and 184 < yy < 2000):
                            continue
                        if any(hypot(xx-px, yy-py) < 56 for px, py in placed):
                            continue
                        if radius and any(hypot(xx-px, yy-py) < 27 for px, py in markers):
                            continue
                        yield xx, yy, x0, y0
        xx, yy, x0, y0 = next(positions())
        placed.append((xx, yy))
        art.append(f'<path d="M{xx} {yy}L{x0} {y0}" stroke="{color}" stroke-width="3"/><circle cx="{xx}" cy="{yy}" r="24" fill="{color}" stroke="#fff" stroke-width="4"/><text x="{xx}" y="{yy+9}" fill="white" text-anchor="middle" font-weight="700" font-size="26">{route["index"]}</text>')
    scale_m = max(num for num in (25,50,100,200,250,500,1000) if num * scale < 370)
    art.append(f'</g><path d="M90 1970v15h{scale_m*scale:.1f}v-15" fill="none" stroke="#1c3039" stroke-width="5"/><text x="90" y="1955" font-size="26">{scale_m} m</text>')
    art.append('<text x="2010" y="68" font-size="34" font-weight="700">图上索引 / 名称</text><text x="2935" y="68" text-anchor="end" font-size="26">平距 / 高差（估算，米）</text>')
    for slot, (key, title) in enumerate([('easy','入门与初级'),('intermediate','中级'),('advanced','高级'),('expert','专家'),('unknown','未分级'),('lift','索道与魔毯')]):
        xx = [2010,2220,2340,2460,2580,2730][slot]
        art.append(f'<text x="{xx}" y="123" fill="{palette[key]}" font-size="28" font-weight="600">{title}</text>')
    step_y = min(67, 1815 / len(routes))
    for index, route in enumerate(routes):
        yy = 185 + index * step_y
        color = palette[route['level']]
        title = escape(route['name'])
        font = min(27, int(step_y*.75))
        art.append(f'<path d="M2010 {yy+min(11,font//3+2)}h925" stroke="#c3cbcb"/><g font-size="{font}"><text x="2010" y="{yy}" fill="{color}" font-weight="700">{route["index"]:02d}</text><text x="2082" y="{yy}">{title}</text><text x="2935" y="{yy}" text-anchor="end">{route["length"]} / {route["delta"]}</text></g>')
    art.append('<text x="2010" y="2030" font-size="24">数字为本图索引，方框为站点或端点。〔 〕区分同名线段。</text>')
    art.append('<text x="56" y="2082" font-size="25">2026-12-23 开放数据快照，不代表本季运营。非官方导览，不可导航，听从现场标识。　© OpenStreetMap contributors / openstreetmap.org/copyright　ODbL 1.0　场区归属参考 OpenSkiMap</text>')
    art.append(f'<text x="56" y="2127" font-size="20">{escape(notice)}</text></svg>')
    path.write_text('\n'.join(art))
