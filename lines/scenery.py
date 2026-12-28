import math
import random
from io import BytesIO

import numpy as np
from PIL import Image, ImageDraw


def encode(image, quality):
    output = BytesIO()
    image.save(output, 'WEBP', quality=quality, method=4)
    return output.getvalue()


def winter_slope(slug, layer, ridge, light, sharp, field):
    ice = [120, 151, 190] + light[:, :, None]*[144, 110, 74]
    if slug == 'jikepulin':
        cover = np.clip(2.62 - sharp*.88 + ridge*.0015, 0, 1)
        rock = [56, 64, 81] + light[:, :, None]*[73, 63, 53]
        return rock + (ice-rock)*cover[:, :, None]

    valley = slug in ('huaibei', 'huaibei-10')
    forest = slug == 'wanlong'
    drainage = sum((np.roll(ridge, offset, 1) + np.roll(ridge, -offset, 1) - 2*ridge)/offset
                   for offset in (6, 22, 60))
    hollow = np.clip(drainage*.55, -1, 1)
    wind = np.clip(field*.55 + (light-.5)*.42, -1, 1)
    basin = slug == 'xueruyi'
    cover = (.41 if basin else .47 if valley else .73 if forest else .62) + .55*hollow - .28*wind
    cover += np.clip(ridge/120, 0, 1)*(.12 if valley or basin else .35) - np.minimum(sharp*.16, .35)
    snow = np.clip((cover-.13)*1.8, 0, 1)
    if slug == 'huaibei-10':
        frost = np.clip(.19 + hollow*.64 - wind*.18 - sharp*.08, 0, .84)
        canopy = [31, 48, 58] + light[:, :, None]*[52, 55, 57]
        return canopy + (ice-canopy)*frost[:, :, None]
    rock = [61, 65, 77] + light[:, :, None]*[89, 79, 70]
    bare = rock + (ice-rock)*snow[:, :, None]
    timber = np.clip((.93 if forest else .59 if valley else .68) - wind*.6 - hollow*.51, 0, 1)
    timber *= np.clip(1.16 - ridge/(175 if valley else 125), 0, 1)
    trees = np.clip(timber*1.16, 0, 1)*(.94 if forest else .34 if basin else .74)
    wood = ([26, 45, 52] if forest else [38, 56, 70]) + light[:, :, None]*[52, 47, 40]
    wood += (snow*.17)[:, :, None]*(ice-wood)
    return bare + (wood-bare)*trees[:, :, None]


def tree_line(image, edge, layer, slug, haze, fog):
    forest = slug in ('wanlong', 'alpine', 'huaibei-10')
    randomizer = np.random.default_rng(1726+layer)
    width = image.shape[1]
    count = (21000 if forest else 3700 if slug == 'xueruyi' else 9200)*layer
    cols = randomizer.integers(0, width, count)
    skyline = edge.min(axis=0)
    rows = skyline[cols]+randomizer.integers(0, 275, count)
    bearing = cols*(2*math.pi/width)
    belt = np.sin(bearing*11 + layer + rows*.029) + .55*np.sin(bearing*31-rows*.05)
    keep = (belt > (-1 if forest else .14)) & (rows < image.shape[0])
    if slug == 'jikepulin':
        keep &= rows > 472 + 19*np.cos(7*bearing)
    rows, cols = rows[keep], cols[keep]
    height = randomizer.integers(1, 2+layer*(3 if forest else 2), len(rows))
    shade = np.array([30, 49, 58] if forest else [44, 61, 77])*(1-fog) + haze*fog
    tint = shade + randomizer.uniform(-9, 24, (len(rows), 1))
    for step in range(height.max(initial=0)):
        active = height>step
        row, col = rows[active]-step, cols[active]
        image[row, col] = image[row, col]*.39 + tint[active]*.61
        if forest and step%2==1:
            fringe = (col+1)%width
            image[row, fringe] = image[row, fringe]*.6 + tint[active]*.4


def panorama(slug):
    alpine = slug == 'jikepulin'
    basin = slug == 'xueruyi'
    ravine = slug == 'huaibei-10'
    valley = ravine or slug == 'huaibei'
    haituo = slug == 'alpine'
    randomizer = np.random.default_rng(746140127 if haituo else 761204314 if ravine else 761204310 if valley else 398 if alpine else 915 if basin else 719)
    width, height = 4096, 928
    pixels = width / (math.pi * 2)
    cols = np.arange(width)
    rows = np.arange(height)[:, None]

    def noise(count, depth, shape):
        base = randomizer.standard_normal((depth, count)).astype('f')
        sample = np.pad(base, ((0, 0), (2, 2)), mode='wrap')
        return np.array(Image.fromarray(sample).resize(shape, Image.Resampling.BICUBIC,
                        box=(2, 0, count+2, depth)))

    altitude = .70 - rows/pixels
    zenith = np.array([16, 85, 160] if alpine else [19, 72, 139] if basin else [14, 92, 173])
    haze = np.array([199, 219, 236] if alpine else [192, 213, 235] if basin else [199, 222, 241])
    if valley:
        zenith, haze = np.array([45, 107, 164]), np.array([205, 222, 237])
    if haituo:
        zenith, haze = np.array([30, 102, 194]), np.array([180, 205, 232])
    sky = zenith + np.exp(-4.9*np.maximum(0, altitude))[:, :, None]*(haze-zenith)
    mist = sum(noise(14*2**part, 23*2**part, (width, height)) * .57**part for part in range(5))
    clouds = np.clip((mist-1.05)*.092, 0, .29) * np.clip(altitude*3, 0, 1)
    image = sky + (255-sky) * clouds[:, :, None]
    for layer in range(4):
        depth = 280
        field = np.zeros((depth, width), dtype='f')
        for part in range(8):
            band = noise(10*2**part, 4*2**part, (width, depth))
            field += (1 - np.abs(band)) * (.532 if alpine else .47)**part
        field -= field.mean()
        amplitude = (52 if alpine else 23 if basin else 28) * (1 + layer*.07)
        ridge = (field*amplitude + (150 if alpine else 49 if basin else 54) - layer*(47 if alpine else 25))
        ridge -= ((np.arange(depth)[:, None]-58)/depth)**2 * 815
        ridge += np.sin(cols*(2*math.pi/width)*(5+layer)+layer*1.7)*amplitude*.65
        if valley:
            bearing = cols/pixels - math.pi
            if ravine:
                shoulder = np.sin(bearing-2.08)**2
                ridge += (93 + 18*layer)*shoulder + 19*np.sin(11*bearing+layer) - 38
            else:
                ridge += (1-np.cos(2*(bearing+1.32)))*42 + 23*np.sin(9*bearing) - 12
        if haituo:
            bearing = cols/pixels - math.pi
            ridge += (30+layer*12)*np.cos(bearing+.57) + 13*np.sin(6*bearing+layer) - 41
        ridge -= np.maximum(0, 1 - np.arange(depth)[:, None]/32)*150
        ridge -= np.maximum(0, (np.arange(depth)[:, None]-248)/31)*230
        dy, dx = np.gradient(ridge)
        diffuse = np.clip((.52 - .67*dx - .064*dy)/np.sqrt(1 + dx*dx + (dy*.14)**2), 0, 1)
        sharp = np.abs(dx)+np.abs(dy)*.085
        color = winter_slope(slug, layer, ridge, diffuse, sharp, field)
        fog = (.63, .43, .25, .085)[layer]
        if haituo:
            fog = (.83, .65, .48, .27)[layer]
        color = color*(1-fog) + haze*fog
        edge = np.rint(.70*pixels-ridge).astype(int).clip(0, height-1)
        for line in range(depth-1):
            start = edge[line]
            span = np.maximum(1, edge[line+1]-start)
            image[start, cols] = color[line]
            for step in range(1, int(span.max())):
                active = span > step
                blend = (step/span[active])[:, None]
                image[start[active]+step, cols[active]] = color[line, active]*(1-blend) + color[line+1, active]*blend
        if layer:
            tree_line(image, edge, layer, slug, haze, fog)
    return Image.fromarray(np.uint8(image.clip(0, 255)))


def spruce(draw, rng, slot, tip, turn):
    jitter = rng.uniform
    spread = jitter(176, 222)
    tiers = rng.randint(14, 23)
    skirt = jitter(747, 882)
    for tier in reversed(range(tiers)):
        ratio = (tier+1)/tiers
        center = 256 + turn*(1-ratio)
        crown = tip + (skirt-tip)*ratio
        reach = spread*ratio**(.52+.08*(slot%4))
        for limb in range(7):
            side = -1 if limb%2 else 1
            length = reach*jitter(.76, 1.04) * (1 if limb < 2 else jitter(.18, .85))
            start = crown+jitter(-17, 17)
            drop = length*jitter(.23, .59)+jitter(3, 17)
            shade = jitter(.72, 1.08)*(1.08 if side < 0 else .87)
            needles = tuple(int(shade*value) for value in ((33, 66, 67) if slot%2 else (35, 57, 74)))
            snow = tuple(int(value*(.69+.29*shade)) for value in (202, 220, 237))
            depth = jitter(15, 32)*(.58+.42*ratio)
            phase = jitter(0, 6)
            load = jitter(.39, .98) if slot < 5 else jitter(.08, .46)
            for step in range(1+int(length*.67)):
                u = step*1.5/length
                xpos = center+side*length*u
                ypos = start+drop*(u+.17*math.sin(4.8*u)) + depth*.15*math.sin(17*u+phase)
                size = depth*(1.16-.66*u)*jitter(.52, 1.47)*(1+.34*math.sin(29*u+phase))
                draw.line((xpos, ypos-3, xpos+side*size*.66, ypos+size), needles, rng.randint(2, 6))
                if step%3 == 0:
                    draw.line((xpos, ypos, xpos+side*size*.26, ypos+size*1.45), needles, rng.randint(1, 3))
                if rng.random() < load+.22*math.cos(13*u+phase):
                    draw.line((xpos, ypos+1, xpos+side*size*.64, ypos-size*.51), snow, rng.randint(2, 6))


def grove():
    atlas = Image.new('RGBA', (2048, 3072))
    rng = random.Random(9203)
    jitter = rng.uniform
    for slot in range(12):
        tile = Image.new('RGBA', (512, 1024))
        draw = ImageDraw.Draw(tile)
        tip = jitter(20, 71)
        turn = jitter(-25, 25)
        trunk = (70, 55, 45)

        def branch(xpos, ypos, angle, length, diameter, levels):
            end = (xpos + length*math.cos(angle), ypos + length*math.sin(angle))
            shade = jitter(.66, 1.16) * (1.1 if xpos < 239 else .89)
            draw.line([(xpos, ypos), end], fill=tuple(int(value*shade) for value in trunk), width=max(1, round(diameter)))
            if not levels:
                return
            for direction in (-1, 1, 0):
                fraction = jitter(.38,.93) if direction else 1
                branch(xpos+(end[0]-xpos)*fraction, ypos+(end[1]-ypos)*fraction,
                       angle+jitter(.28,.95)*direction+jitter(-.14,.14)-.12,
                       length*jitter(.45,.79), diameter*.65, levels-1)

        for side, thick, tint in [(0,22,trunk),(-6,7,(148,138,116) if slot >= 8 else (103,83,63))]:
            draw.polygon([(256+side-thick/2,1022),(256+turn,tip),(256+side+thick/2,1022)], fill=tint)
        if slot < 8:
            spruce(draw, rng, slot, tip, turn)
        else:
            for _ in range(76):
                ratio = jitter(.025, .84)
                xpos = 256 + turn*(1-ratio)
                height = tip + (1015-tip)*ratio
                direction = rng.choice([-1, 1])
                angle = jitter(-1.35,-.53)
                scale = min(1,(ratio*3)**.72)
                branch(xpos,height,angle if direction==1 else -math.pi-angle,
                       jitter(23,78)*scale, 1+ratio*3.2, 5)
        atlas.paste(tile, (slot%4*512, slot//4*1024))
    return atlas
