"""Puts the 16 pictures of each icon into one strip with a soft glow, ready for the page (img/*.webp).
   python icon_strip.py     needs Pillow and numpy"""
import glob, os, sys
import numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__))
SRC, OUT = os.path.join(HERE, 'out', 'icons'), os.path.join(HERE, '..', 'img')


def blur(a, r):
    n = int(r * 3) + 1
    k = np.exp(-0.5 * (np.arange(-n, n + 1) / r) ** 2)
    k /= k.sum()
    for axis in (0, 1):
        a = np.apply_along_axis(lambda v: np.convolve(np.pad(v, n), k, 'valid'), axis, a)
    return a


def shine(path):
    im = np.asarray(Image.open(path).convert('RGBA')).astype('float32') / 255
    size, a = im.shape[0], im[:, :, 3:]
    rgb = im[:, :, :3] * a
    top = rgb.max(axis=2, keepdims=True)
    lit = rgb * np.clip((top - 0.45) / 0.4, 0, 1)
    halo = blur(lit, size * 0.022) * 0.55 + blur(lit, size * 0.07) * 0.75
    rgb = np.clip(rgb + halo * (1 - 0.35 * a), 0, 1)
    al = np.clip(1 - (1 - a) * (1 - np.clip(halo.max(axis=2, keepdims=True) * 1.25, 0, 1)), rgb.max(axis=2, keepdims=True), 1)
    return Image.fromarray((np.dstack([rgb / np.maximum(al, 1e-4), al]).clip(0, 1) * 255 + 0.5).astype('uint8'), 'RGBA')


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    names = sys.argv[1:] or sorted({os.path.basename(f).rsplit('-', 1)[0] for f in glob.glob(os.path.join(SRC, '*-00.png'))})
    for n in names:
        fs = sorted(glob.glob(os.path.join(SRC, f'{n}-[0-9][0-9].png')))
        pics = [shine(f) for f in fs]
        w = pics[0].width
        strip = Image.new('RGBA', (w * len(pics), w))
        for i, p in enumerate(pics):
            strip.paste(p, (i * w, 0))
        f = os.path.join(OUT, n + '.webp')
        strip.save(f, 'WEBP', quality=70, alpha_quality=70, method=6)
        print(n, len(pics), 'pictures', os.path.getsize(f) // 1024, 'KB')
