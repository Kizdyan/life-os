"""Read-only proof of type spacing and colour roles. No model or network.
Run python tools/persona-proof-pixels.py job.json (Pillow required).
Coordinates use the displayed raster, [left, top, right, bottom), integer pixels.
Use an isolated title render or flat background with one complete line per box.
"""
import json
import hashlib
import sys
from pathlib import Path
from PIL import Image, ImageChops


def raster(root, item):
    path = (root / item["file"]).resolve()
    with Image.open(path) as image:
        if image.format != "PNG" or image.width * image.height > 16_000_000:
            raise ValueError("Expected bounded PNG")
        if image.convert("RGBA").getchannel("A").getextrema()[0] != 255:
            raise ValueError("Flatten the proof on a solid background first")
        return image.convert("RGB"), hashlib.sha256(path.read_bytes()).hexdigest()


def region(image, box):
    x, y, r, b = box
    if not (all(type(v) is int for v in box) and 0 <= x < r <= image.width
            and 0 <= y < b <= image.height):
        raise ValueError("Invalid probe box")
    return image.crop(box)


def measure(image, box):
    tile = region(image, box)
    bg = tile.getpixel((0, 0))
    channels = ImageChops.difference(tile, Image.new("RGB", tile.size, bg)).split()
    mask = ImageChops.lighter(ImageChops.lighter(*channels[:2]), channels[2]).point(
        [255 if v > 60 else 0 for v in range(256)])
    bounds = mask.getbbox()
    if not bounds:
        return {"flags": ["NO_DISTINCT_INK"]}
    x, y, r, b = bounds
    width, height = r - x, b - y
    fill = mask.histogram()[255] / (width * height)
    flags = []
    if min(x, y, tile.width - r, tile.height - b) == 0:
        flags.append("CHECK_CLIPPING_OR_BACKGROUND")
    if fill > .80:
        flags.append("DENSE_INK")
    return dict(width=width, height=height, aspect=round(width / height, 4),
                fill=round(fill, 4), flags=flags)


def check(root, job):
    before, h0 = raster(root, job["control"])
    after, h1 = raster(root, job["candidate"])
    if job.get("mode") != "screenshot" and (
            before.size != (1080, 1350) or after.size != (1080, 1350)):
        raise ValueError("Expected two 1080x1350 exports")
    rows, flags = [], []
    if not job["lines"]:
        raise ValueError("Missing paired line boxes")
    for line in job["lines"]:
        a = measure(before, line["control"])
        b = measure(after, line["candidate"])
        warnings = list(b["flags"])
        if a["flags"]:
            warnings.append("CHECK_CONTROL")
        ratio = None
        if a.get("aspect") and b.get("aspect"):
            ratio = round(b["aspect"] / a["aspect"], 3)
            if ratio < .80:
                warnings.append("HORIZONTAL_COLLAPSE")
            if ratio < .95 and b["fill"] > a["fill"] + .12:
                warnings.append("SPACING_REGRESSION")
        flags.extend(warnings)
        rows.append(dict(text=line["text"], control=a, candidate=b,
                         relativeAspect=ratio, flags=warnings))
    roles = []
    for item in job.get("roles", []):
        target = bytes.fromhex(item["hex"].removeprefix("#"))
        if len(target) != 3 or not 0 < item["minShare"] <= 1:
            raise ValueError("Invalid colour role")
        tile = region(after, item["box"])
        diff = ImageChops.difference(tile, Image.new("RGB", tile.size, tuple(target))).split()
        hist = ImageChops.lighter(ImageChops.lighter(*diff[:2]), diff[2]).histogram()
        fraction = sum(hist[:25]) / (tile.width * tile.height)
        if fraction < item["minShare"]:
            flags.append("ROLE_MISSING:" + item["role"])
        roles.append(dict(role=item["role"], fraction=round(fraction, 4)))
    return dict(controlSha256=h0, candidateSha256=h1, lines=rows, roles=roles,
                flags=sorted(set(flags)), approved=False, published=False,
                status="NEEDS_REVISION" if flags else "VISUAL_REVIEW_REQUIRED")


if __name__ == "__main__":
    path = Path(sys.argv[1]).resolve()
    report = check(path.parent, json.loads(path.read_text(encoding="utf-8-sig")))
    print(json.dumps(report, indent=2))
    sys.exit(2 if report["flags"] else 0)
