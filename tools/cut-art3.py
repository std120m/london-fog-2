# Нарезка картинок апдейта 3: art-src/update-3/N.png -> public/img. Запуск: python tools/cut-art3.py [номера листов]
import sys, os
from PIL import Image
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
SRC, IMG = os.path.join(ROOT, 'art-src', 'update-3'), os.path.join(ROOT, 'public', 'img')
SHEETS = {
    2: (3, 3, 'revolver stake hknife nest wary openmind crucifix garlic campfire'),
    3: (2, 3, 'physician satchel telegram timetable flowers wildrose'),
    6: (3, 3, 'alley decoy van bribe arson airgun bludgeon garrote sureshot'),
    7: (3, 3, 'falls asteroid spider alibi mutual recruit agents visit -'),
    10: (3, 3, 'murder outburst smile infamy youth aphorism manners boyface crowd'),
    11: (2, 3, 'invite attic opium blackmail yellow -'),
}
SOLO = {1: 'helsing', 4: 'moriarty', 5: 'henchmen', 8: 'dorian', 9: 'canvas'}

def cuts(im, n, axis):
    """Границы ячеек: возле ожидаемого места ищем чёрную полосу между сценами."""
    g = im.convert('L')
    size, other = (g.width, g.height) if axis == 'x' else (g.height, g.width)
    line = g.resize((size, 1) if axis == 'x' else (1, size), Image.BOX).tobytes()
    out, w = [(0, 0)], max(8, size // 60)
    for i in range(1, n):
        c = round(size * i / n)
        r = range(c - w, c + w + 1)
        lo = min(line[k] for k in r)
        m = min(r, key=lambda k: line[k])
        a = b = m
        while a - 1 >= c - w and line[a - 1] <= lo + 8: a -= 1
        while b + 1 <= c + w and line[b + 1] <= lo + 8: b += 1
        out.append((a, b + 1))
    out.append((size, size))
    return [(out[i][1], out[i + 1][0]) for i in range(n)]

only = {int(x) for x in sys.argv[1:]}
for k, name in SOLO.items():
    if only and k not in only: continue
    im = Image.open(os.path.join(SRC, f'{k}.png')).convert('RGB')
    im.save(os.path.join(IMG, name + '.webp'), quality=86, method=6)
    print(k, name, im.size)
for k, (cols, rows, names) in SHEETS.items():
    if only and k not in only: continue
    im = Image.open(os.path.join(SRC, f'{k}.png')).convert('RGB')
    xs, ys, names = cuts(im, cols, 'x'), cuts(im, rows, 'y'), names.split()
    print(k, xs, ys)
    for i, nm in enumerate(names):
        if nm == '-': continue
        (x0, x1), (y0, y1) = xs[i % cols], ys[i // cols]
        c = im.crop((x0 + 3, y0 + 3, x1 - 3, y1 - 3))
        c = c.resize((640, round(c.height * 640 / c.width)), Image.LANCZOS)
        c.save(os.path.join(IMG, 'art2', nm + '.webp'), quality=84, method=6)
