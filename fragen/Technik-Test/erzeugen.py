# Erzeugt die Testbilder für den Technik-Test (selbst gemacht, keine fremden Rechte).
# Aufruf: python3 fragen/Technik-Test/erzeugen.py
import math, os, random
from PIL import Image, ImageDraw, ImageFont

ORDNER = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'bilder')
os.makedirs(ORDNER, exist_ok=True)
W, H, BG = 1280, 720, (24, 28, 40)

def schrift(gr):
    for f in ('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', '/usr/share/fonts/dejavu/DejaVuSans-Bold.ttf'):
        if os.path.exists(f): return ImageFont.truetype(f, gr)
    return ImageFont.load_default()

def titel(d, text):
    d.text((W // 2, 40), text, font=schrift(36), fill=(200, 200, 210), anchor='mt')

def stern(d, cx, cy, r, farbe):
    p = []
    for i in range(10):
        a = -math.pi / 2 + i * math.pi / 5
        rr = r if i % 2 == 0 else r * 0.42
        p.append((cx + rr * math.cos(a), cy + rr * math.sin(a)))
    d.polygon(p, fill=farbe)

# Formen: 3 rote Kreise, 2 blaue Quadrate, 1 gelber Stern, 4 grüne Dreiecke
im = Image.new('RGB', (W, H), BG); d = ImageDraw.Draw(im); titel(d, 'TESTBILD · FORMEN')
for x in (180, 330, 480): d.ellipse((x - 55, 170, x + 55, 280), fill=(230, 70, 60))
for x in (760, 930): d.rectangle((x - 60, 160, x + 60, 280), fill=(60, 140, 240))
stern(d, 1120, 225, 80, (250, 205, 40))
for x in (240, 480, 720, 960):
    d.polygon([(x, 420), (x - 75, 560), (x + 75, 560)], fill=(80, 190, 80))
im.save(os.path.join(ORDNER, 'formen.png'))

# Punkte zum Schätzen (fester Zufall, damit die Zahl stimmt)
def punkte(name, n, seed, farbe):
    rnd = random.Random(seed)
    im = Image.new('RGB', (W, H), BG); d = ImageDraw.Draw(im); titel(d, 'TESTBILD · PUNKTE')
    pos = []
    while len(pos) < n:
        x, y = rnd.randint(90, W - 90), rnd.randint(120, H - 60)
        if all((x - a) ** 2 + (y - b) ** 2 > 70 ** 2 for a, b in pos): pos.append((x, y))
    for x, y in pos: d.ellipse((x - 18, y - 18, x + 18, y + 18), fill=farbe)
    im.save(os.path.join(ORDNER, name))
punkte('punkte-47.png', 47, 47, (240, 240, 240))
punkte('punkte-23.png', 23, 23, (250, 160, 40))

# Flagge Rot-Weiß-Rot (Österreich), selbst gezeichnet
im = Image.new('RGB', (900, 600), (237, 41, 57)); d = ImageDraw.Draw(im)
d.rectangle((0, 200, 900, 400), fill=(255, 255, 255))
im.save(os.path.join(ORDNER, 'flagge.png'))

# Antwortbilder: je Form ein eigenes Bild (hochkant, quer und quadratisch gemischt, damit man den Zuschnitt sieht)
def formbild(name, w, h, zeichne):
    im = Image.new('RGB', (w, h), BG); d = ImageDraw.Draw(im)
    d.rectangle((6, 6, w - 7, h - 7), outline=(90, 95, 120), width=4)   # Rand: zeigt, wie viel abgeschnitten wird
    zeichne(d, w // 2, h // 2, min(w, h) // 3)
    im.save(os.path.join(ORDNER, name))
formbild('form-stern.png', 600, 800, lambda d, x, y, r: stern(d, x, y, r, (250, 205, 40)))
formbild('form-kreis.png', 800, 600, lambda d, x, y, r: d.ellipse((x - r, y - r, x + r, y + r), fill=(230, 70, 60)))
formbild('form-quadrat.png', 700, 700, lambda d, x, y, r: d.rectangle((x - r, y - r, x + r, y + r), fill=(60, 140, 240)))
formbild('form-dreieck.png', 600, 800, lambda d, x, y, r: d.polygon([(x, y - r), (x - r, y + r), (x + r, y + r)], fill=(80, 190, 80)))

# Breite Antwortbilder (wie Logos/Flaggen): der Fernseher zeigt sie ganz statt zugeschnitten
def schild(name, farbe):
    im = Image.new('RGB', (1200, 360), (243, 234, 216)); d = ImageDraw.Draw(im)
    d.rounded_rectangle((20, 20, 1180, 340), radius=40, fill=farbe)
    d.text((40, 180), 'LINKS', font=schrift(70), fill=(243, 234, 216), anchor='lm')
    d.text((1160, 180), 'RECHTS', font=schrift(70), fill=(243, 234, 216), anchor='rm')
    im.save(os.path.join(ORDNER, name))
schild('schild-blau.png', (40, 90, 200))
schild('schild-rot.png', (200, 50, 50))

print('Testbilder erzeugt in', ORDNER)
