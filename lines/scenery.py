import math
import random
from io import BytesIO

import numpy as np
from PIL import Image, ImageDraw


def encode(image, quality):
    output = BytesIO()
    image.save(output, 'WEBP', quality=quality, method=4)
    return output.getvalue()


def panorama(slug):
    alpine = slug == 'jikepulin'
    basin = slug == 'xueruyi'
    randomizer = np.random.default_rng(398 if alpine else 915 if basin else 719)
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
    haze = np.array([199, 219, 236] if alpine else [232, 222, 207] if basin else [199, 222, 241])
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
        ridge -= np.maximum(0, 1 - np.arange(depth)[:, None]/32)*150
        ridge -= np.maximum(0, (np.arange(depth)[:, None]-248)/31)*230
        dy, dx = np.gradient(ridge)
        diffuse = np.clip((.52 - .67*dx - .064*dy)/np.sqrt(1 + dx*dx + (dy*.14)**2), 0, 1)
        sharp = np.abs(dx)+np.abs(dy)*.085
        snow = np.clip((2.62 if alpine else .66 if basin else .46) - sharp*.88 + ridge*.0015, 0, 1)
        rock = np.array([56, 64, 81] if alpine else [97, 78, 67] if basin else [59, 60, 63])
        shade = rock + diffuse[:, :, None]*[73, 63, 53]
        bright = [129, 156, 192] + diffuse[:, :, None]*[140, 108, 76]
        color = shade + (bright-shade)*snow[:, :, None]
        fog = (.68, .49, .29, .11)[layer] + (.085 if basin else 0)
        color = color*(1-fog) + haze*fog
        edge = np.rint(.70*pixels-ridge).astype(int).clip(0, height-1)
        for line in range(depth-1):
            start = edge[line]
            span = np.maximum(1, edge[line+1]-start)
            image[start, cols] = color[line]
            for step in range(1, int(span.max())):
                active = span > step
                image[start[active]+step, cols[active]] = color[line, active]
    return Image.fromarray(np.uint8(image.clip(0, 255)))


def grove():
    atlas = Image.new('RGBA', (2048, 4096))
    rng = random.Random(9203)
    jitter = rng.uniform
    for slot in range(16):
        tile = Image.new('RGBA', (512, 1024))
        draw = ImageDraw.Draw(tile)
        tip = jitter(20, 71)
        turn = jitter(-25, 25)
        trunk = (70, 55, 45)

        def branch(xpos, ypos, angle, length, diameter, levels, needles):
            end = (xpos + length*math.cos(angle), ypos + length*math.sin(angle))
            shade = jitter(.66, 1.16) * (1.1 if xpos < 239 else .89)
            wood = trunk if levels > 1 or not needles else (39, 61, 59)
            draw.line([(xpos, ypos), end], fill=tuple(int(value*shade) for value in wood), width=max(1, round(diameter)))
            if not levels:
                if needles:
                    for _ in range(8):
                        base = jitter(0, 1)
                        needle = (xpos+(end[0]-xpos)*base, ypos+(end[1]-ypos)*base)
                        light = jitter(.58, 1.4)*shade
                        tint = (42, 69, 62) if slot > 3 else (48, 72, 77)
                        if rng.random() < (.25 if slot < 3 else .045) and needle[1] < ypos:
                            tint = (187, 202, 217)
                        draw.line([needle, (needle[0]+jitter(-6,6), needle[1]+jitter(-9,8))],
                                  fill=tuple(min(255, int(value*light)) for value in tint), width=rng.randint(1,3))
                return
            for direction in (-1, 1, 0):
                fraction = jitter(.38,.93) if direction else 1
                branch(xpos+(end[0]-xpos)*fraction, ypos+(end[1]-ypos)*fraction,
                       angle+jitter(.28,.95)*direction+jitter(-.14,.14)-.12,
                       length*jitter(.45,.79), diameter*.65, levels-1, needles)

        if slot < 12:
            for side, thick, tint in [(0,15,trunk),(-4,5,(148,138,116) if slot >= 8 else (103,83,63))]:
                draw.polygon([(256+side-thick/2,1018),(256+turn,tip),(256+side+thick/2,1018)], fill=tint)
            spruce = slot < 8
            for _ in range(213 if spruce else 76):
                ratio = jitter(.025, .92 if spruce else .84)
                xpos = 256 + turn*(1-ratio)
                height = tip + (1015-tip)*ratio
                direction = rng.choice([-1, 1])
                angle = jitter(-.26,.48) if spruce else jitter(-1.35,-.53)
                scale = ratio**.82 if spruce else min(1,(ratio*3)**.72)
                branch(xpos,height,angle if direction==1 else -math.pi-angle,
                       jitter(38,100)*scale if spruce else jitter(23,78)*scale,
                       1+ratio*3.2,3 if spruce else 5,spruce)
        else:
            for _ in range(58):
                branch(jitter(177,335),1019,jitter(-2.74,-.43),jitter(26,117 if slot < 14 else 69),2.4,3,False)
        atlas.paste(tile, (slot%4*512, slot//4*1024))
    return atlas
