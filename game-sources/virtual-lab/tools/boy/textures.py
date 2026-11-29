# تجهيز خامات الطالب من خامات Rocketbox الأصلية (2048×2048):
#  - الجسم: قماش السترة الزرقاء يتحول إلى قماش أبيض مع الإبقاء على ظلال الطيّات الفوتوغرافية، وتُزال الطبعة عن الصدر،
#           وأسفل البنطال يصير أبيض (سروال تحت الثوب)، ومسحة دافئة لبشرة اليدين.
#  - الرأس: قزحية بنية.
# الاستعمال: python3 tools/boy/textures.py <مجلد raw فيه ملفات tga> <مجلد الإخراج>
import sys, numpy as np, cv2
from PIL import Image
RAW, OUT = sys.argv[1], sys.argv[2]
SKIN = np.array([0.975, 0.91, 0.855])   # مسحة دافئة خفيفة للبشرة

def load(n): return np.asarray(Image.open(f'{RAW}/{n}.tga').convert('RGB')).astype(np.float32) / 255.0
def save(a, n, q=86, size=None):
    img = Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))
    if size: img = img.resize((size, size), Image.LANCZOS)
    img.save(f'{OUT}/{n}', quality=q)

# ————— الجسم —————
im = load('cm001_body_color'); H, W = im.shape[:2]
yy, xx = np.mgrid[0:H, 0:W]; u, v = xx / W, yy / H
torso = (u > 0.315) & (u < 0.695) & (v < 0.875)
sleeve = ((u <= 0.315) | (u >= 0.695)) & (v > 0.43) & (v < 0.9)
jeans = ((u <= 0.315) | (u >= 0.695)) & (v <= 0.43)
hands = (v > 0.825) & ((u < 0.25) | (u > 0.755))
lum = 0.2 * im[..., 0] + 0.3 * im[..., 1] + 0.5 * im[..., 2]
hsv = cv2.cvtColor((im * 255).astype(np.uint8), cv2.COLOR_RGB2HSV).astype(np.float32); hue, sat, val = hsv[..., 0] * 2, hsv[..., 1] / 255, hsv[..., 2] / 255
blue = (hue > 195) & (hue < 240) & (sat > 0.4) & (val > 0.1)
# الطبعة على الصدر: كل ما ليس أزرق القماش داخل صندوقها يُرمَّم من الجوار
pbox = (u > 0.43) & (u < 0.575) & (v > 0.535) & (v < 0.705)
pm = (pbox & ~blue).astype(np.uint8); pm = cv2.dilate(pm, np.ones((9, 9), np.uint8), iterations=2)
l8 = (np.clip(lum, 0, 1) * 255).astype(np.uint8); l8 = cv2.inpaint(l8, pm, 9, cv2.INPAINT_TELEA); lum = l8.astype(np.float32) / 255
sm = cv2.GaussianBlur(lum, (0, 0), 6); lum = np.where(pm > 0, sm, lum)   # تنعيم خفيف لمنطقة الترميم

def whiten(mask, lo_p, hi_p, floor, tint):
    vals = lum[mask & (val > 0.1)]; lo, hi = np.percentile(vals, lo_p), np.percentile(vals, hi_p)
    t = np.clip((lum - lo) / (hi - lo), 0, 1) ** 0.85
    return (floor + (1 - floor) * t)[..., None] * np.array(tint)[None, None, :]

out = im.copy()
cloth = torso | sleeve
wc = whiten(cloth & blue, 3, 97, 0.66, (0.975, 0.975, 0.965))
# حواف الجزر (خلفية سوداء) تُملأ بلون القماش حتى لا تظهر خطوط داكنة عند الدرزات
inside = cloth & blue; fill = cv2.dilate(inside.astype(np.uint8), np.ones((5, 5), np.uint8), iterations=6) > 0
blur = cv2.blur(np.where(inside[..., None], wc, 0), (41, 41)) / np.maximum(cv2.blur(inside.astype(np.float32), (41, 41)), 1e-3)[..., None]
keep_hand = hands & ~fill   # داخل صندوق الكم السفلي تبقى بكسلات اليد كما هي
sel = cloth & ~keep_hand
out[sel] = np.where(inside[..., None], wc, np.where(fill[..., None], blur, 0.9))[sel]
jm = jeans & (val > 0.08)
out[jeans] = np.where(jm[..., None], whiten(jm, 5, 97, 0.7, (0.97, 0.968, 0.955)), 0.9)[jeans]
hs = hands & ~cv2.dilate((blue & sleeve).astype(np.uint8), np.ones((3, 3), np.uint8), iterations=2).astype(bool)
out[hs] = (im * SKIN[None, None, :])[hs]
save(out, 'body_color.jpg', 82)
Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8)).resize((512, 512), Image.LANCZOS).save(f'{OUT}/_body_preview.png')
print('coat mean colour', out[cloth & blue].mean(0))

# الخريطة العادية للجسم: تُسطَّح عند الطبعة (لا شيء) وتبقى الطيّات
save(load('cm001_body_normal'), 'cm001_body_normal.jpg', 86, 1024)

# ————— الرأس —————
hd = load('cm001_head_color'); cx, cy, r0, r1 = 539, 1909, 35.0, 42.0
yy, xx = np.mgrid[0:hd.shape[0], 0:hd.shape[1]]; d = np.hypot(xx - cx, yy - cy)
L = 0.3 * hd[..., 0] + 0.5 * hd[..., 1] + 0.2 * hd[..., 2]
brown = np.stack([np.clip(L * 1.22 + 0.015, 0, 1), L * 0.74, L * 0.42], -1)
hi = (L > 0.62)[..., None]                       # بريق العين يبقى أبيض
brown = np.where(hi, hd, brown)
k = np.clip((r1 - d) / (r1 - r0), 0, 1)[..., None]
hd = hd * (1 - k) + brown * k
save(hd, 'head_color.jpg', 88)
save(load('cm001_head_normal'), 'cm001_head_normal.jpg', 86, 1024)
spec = load('cm001_head_specular').mean(-1)
save(np.repeat(np.clip(0.84 - 0.6 * spec, 0.3, 0.86)[..., None], 3, -1), 'head_rough.jpg', 80, 512)   # خشونة البشرة من خريطة اللمعان
print('spec range', float(spec.min()), float(spec.mean()), float(spec.max()))
print('done')
