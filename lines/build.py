import base64
import json
import re
from pathlib import Path

from PIL import Image

from scenery import encode, grove, panorama
from tracks import ROOT, RUNS, load

HERE = Path(__file__).resolve().parent
DEST = ROOT / 'qa/lines'
STORIES = {
    'wanlong': ('穿过林间长弯，滑向尖顶酒店。', 'FREE滑雪', '7707088534142373738',
                '长龙道进度按全景图的整道长度模拟，8° 是图列均坡，图未标雪季。林口参考 00:03，后段建筑按导览图和制作说明模拟。'),
    'xueruyi': ('沿山肩折返，在 G1 站前收板。', '豆哥周末去哪儿', '7472040104194854179',
                '依据 A1 线位，参考 00:09 的开阔入口、03:04 的山沟残雪与红网、05:58 的站房。图列水平长 3,518 米，与模型坡长口径不同。'),
    'huaibei': ('沿灌木坡转入谷地，到 8 号道交点。', '我不好吃a', 'BV1yRfsBZEvF',
                '按怀北 6 号道图线重建，止于与 8 号道的共点。两侧红网、左侧高灯和林缘参考场区视频 00:06、00:24，视频未定位到 6 号道。'),
    'huaibei-10': ('从连接道右转入谷，穿过索道，滑到下站区。', '金矿翻斗车', 'BV1mM6EBcEiE',
                   '连接道 163 米、10 号图段 625 米、共用滑出段 156 米，合计模拟 944 米，非图列整道 946 米。'
                   '夜滑原作 00:11 右岩坡、00:40 索缆、00:49 左岩壁、01:16 站区。日景为推演。'
                   '<a href="https://www.bilibili.com/video/BV1nZkbBsEea/">连接道与汇流实拍 · 00:05 / 01:54 / 02:08</a>'),
    'jikepulin': ('从雪脊划过长弧，落入静泉谷。', 'Tim老师爱滑雪', '7722334396187120890',
                  '沿望泉道图线模拟至静泉谷交点，不是山脚。00:08 的高山雪沟与压雪棱用于材质参考，未定位到具体路段。'),
    'alpine': ('穿过山顶风栅，沿发卡弯滑到回村下段交点。', '佚之狐_ty', '7616052477004602856',
               '只滑海陀穿越的山顶至回村下段交点，不进入回村雪道。组合视频 00:05、00:07 用于起点风栅、红网、蓝白小屋与雪痕；终点按图线共点截取。整道资料 9,600 米、参考宽度 9 米不用于本段计量。'),
}


def inline(image):
    return 'data:image/webp;base64,' + base64.b64encode(image).decode('ascii')


def render(template, fields):
    return re.sub(r'@@(\w+)@@', lambda match: str(fields[match[1]]), template)


def poster(slug, sky, wood):
    image = sky.crop((1270, 204 if slug == 'jikepulin' else 252, 2820, 660)).convert('RGBA')
    if slug == 'wanlong':
        for number in range(49):
            xpos = (number*197) % 1640 - 95
            height = 106 + (number*43)%260
            slot = number%12
            left, top = slot%4 * 512, slot//4 * 1024
            pine = wood.crop((left, top, left+512, top+1024)).resize((height//2,height),Image.Resampling.LANCZOS)
            image.alpha_composite(pine, (xpos,422-height))
    return inline(encode(image.convert('RGB'), 84))


def build():
    template = (HERE/'slope.html').read_text()
    wood = grove()
    texture = inline(encode(wood, 74))
    items = []
    for slug, (resort, name, latin, _, length, intro, _) in RUNS.items():
        info = load(slug)
        sky = panorama(slug)
        tagline, author, film, story = STORIES[slug]
        source = 'https://www.bilibili.com/video/'+film+'/' if film.startswith('BV') else 'https://www.douyin.com/video/'+film
        banner = poster(slug, sky, wood)
        items.append(f'''<a id="{slug}" href="{slug}/index.html" style="--scene:url('{banner}')">
          <div class="inner"><div><div class="line"><h2>{name}</h2><span>{resort}</span></div><p>{tagline}</p></div>
          <div class="run">{length:,} m<svg aria-hidden="true" viewBox="0 0 42 30"><path d="M1 15h38M27 3l12 12-12 12"/></svg></div></div></a>''')
        links = ''.join(f'<a href="../{other}/index.html">{record[0]} · {record[1]}</a>'
                        for other, record in RUNS.items() if other != slug)
        junctions = [[distance, '图上交点 · ' + ' / '.join(names[:2])] for distance, names in info['joins'].items()
                     if 35 <= distance < length-35]
        if slug == 'huaibei-10':
            joins = info['joins']
            if ([position for position, names in joins.items() if '9' in names][-2:] != [323, 862]
                    or '9' not in joins.get(163, []) or '6' not in joins.get(788, []) or '8' not in joins.get(length, [])):
                raise ValueError('怀北 10 号的共线关系变化，请复核场景')
            junctions = [[163, '连接道右转 · 进入 9 / 10 共用段'], [323, '与 9 号道分开 · 靠右'],
                         [575, '索道下方'], [788, '与 6 号道汇合 · 共用滑出段'],
                         [862, '9 / 11 号道汇入'], [length, '下站区 · 减速收板']]
        entry = render(template, dict(slug=slug, area=info['data']['slug'], name=name, resort=resort, latin=latin, length=length,
                       km=f'{length/1000:.2f}', formatted=f'{length:,}', intro=intro, story=story, links=links,
                       credit=info['notice'], film=source, author=author,
                       valley=round(length*.89), grooves='.081' if slug=='jikepulin' else '.033',
                       finish='下站区 · 连续模拟' if slug=='huaibei-10' else name+('模拟段' if slug=='alpine' else '全程'),
                       wear='.63' if slug=='jikepulin' else '1.14' if slug=='xueruyi' else '1.',
                       track=json.dumps(info['track'], separators=(',',':')), junctions=json.dumps(junctions,ensure_ascii=False),
                       range=inline(encode(sky,82)), grove=texture if slug!='jikepulin' else inline(encode(Image.new('RGBA',(4,4)),80))))
        target = DEST / slug / 'index.html'
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(entry)
        print(slug, len(info['track']), target.stat().st_size)
    (DEST/'index.html').write_text(render((HERE/'index.html').read_text(), {'runs': '\n'.join(items)}))


if __name__ == '__main__':
    build()
