#!/usr/bin/env python3
"""Rebuild the animated ORBIX logo in legacy/Styles.html.

The wordmark only exists as a 360x82 PNG (base64 in Styles.html). This keeps
"RBIX" from that PNG and redraws the planet "O" as vectors, with the moon
travelling round the orbit (behind the planet on the far side, in front on the
near side). Animation is SVG SMIL, so it runs inside a CSS background image.
Users who prefer reduced motion get the original still PNG.

Usage: python3 scripts/gen-logo.py   (rewrites the block between the
/*logo:start*/ and /*logo:end*/ markers, or the first .brandlogo rule)
"""
import base64, io, math, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
STYLES = ROOT / 'legacy' / 'Styles.html'

# Geometry measured from the original PNG (360x82 coordinates).
CX, CY = 65.75, 40.75          # planet centre (also orbit centre)
R_OUT, R_IN = 40.75, 25.6      # planet ring outer / inner radius
RX, RY, TILT = 66.8, 20.4, -19.8   # orbit ellipse
ORBIT_W = 5.8                  # orbit stroke width
MOON_R, MOON_STROKE = 6.4, 2.2
GAP = 2.2                      # clear space around the moon
CYAN, PURPLE, NAVY = '#22D3EE', '#5B5BF6', '#0B1630'
BACK_OPACITY = 0.46            # far side of the orbit
DUR = '4s'                     # one full orbit
PAD = 9                        # room on the left so the moon isn't cut off
CROP_X = 145                   # "RBIX" starts at x=153 in the PNG


def pt(t):
    """Point on the tilted orbit at parameter t (t in (0,pi) = near side)."""
    a = math.radians(TILT)
    x, y = RX * math.cos(t), RY * math.sin(t)
    return (CX + x * math.cos(a) - y * math.sin(a), CY + x * math.sin(a) + y * math.cos(a))


def f(v):
    return ('%.2f' % v).rstrip('0').rstrip('.')


def P(t):
    x, y = pt(t)
    return f(x) + ' ' + f(y)


def arc(t0, t1):
    large = 1 if (t1 - t0) > math.pi else 0
    return 'A%s %s %s %d 1 %s' % (f(RX), f(RY), f(TILT), large, P(t1))


def build_svg(png_bytes):
    from PIL import Image  # pillow
    im = Image.open(io.BytesIO(png_bytes)).convert('RGBA')
    W, H = im.size
    crop = im.crop((CROP_X, 0, W, H))
    buf = io.BytesIO(); crop.save(buf, 'PNG', optimize=True)
    rbix = base64.b64encode(buf.getvalue()).decode()

    # The moon starts where it sits in the still logo (right end, a touch to
    # the far side) and moves down across the near side first.
    t0 = -0.02
    orbit = 'M%s %s %s' % (P(t0), arc(t0, t0 + math.pi), arc(t0 + math.pi, t0 + 2 * math.pi))
    near = 'M%s %s' % (P(0), arc(0, math.pi))
    far = 'M%s %s' % (P(math.pi), arc(math.pi, 2 * math.pi))
    # Fraction of the loop spent on the near side (both halves have equal length).
    s = 0.5 + t0 / (2 * math.pi)       # time the moon reaches the left end
    e = 1 + t0 / (2 * math.pi)         # time it reaches the right end again
    ks = '0;%s;%s;1' % (f(s), f(e))
    near_vis = '<animate attributeName="opacity" dur="%s" repeatCount="indefinite" calcMode="discrete" keyTimes="%s" values="1;0;1;1"/>' % (DUR, ks)
    far_vis = '<animate attributeName="opacity" dur="%s" repeatCount="indefinite" calcMode="discrete" keyTimes="%s" values="0;1;0;0"/>' % (DUR, ks)
    motion = '<animateMotion dur="%s" repeatCount="indefinite" path="%s"/>' % (DUR, orbit)
    def moon(r_extra=0.0, fill=PURPLE, stroke=NAVY, sw=MOON_STROKE):
        # Slight perspective: a touch larger on the near side, smaller behind.
        r = MOON_R + r_extra
        vals = ';'.join(f(v + r_extra) for v in (MOON_R, MOON_R * 1.1, MOON_R, MOON_R * 0.86, MOON_R))
        size = ('<animate attributeName="r" dur="%s" repeatCount="indefinite" values="%s" '
                'keyTimes="0;0.25;0.5;0.75;1" calcMode="spline" keySplines="%s"/>') % (
            DUR, vals, ';'.join(['.45 0 .55 1'] * 4))
        return '<circle r="%s" fill="%s" stroke="%s" stroke-width="%s">%s%s</circle>' % (
            f(r), fill, stroke, f(sw), motion, size)

    def mask(mid, vis):
        # white = keep; a black disc a little larger than the moon = gap
        return ('<mask id="%s" maskUnits="userSpaceOnUse" x="%d" y="0" width="%d" height="%d">' % (mid, -PAD, W + PAD, H) +
                '<rect x="%d" width="%d" height="%d" fill="#fff"/>' % (-PAD, W + PAD, H) +
                '<g>%s%s</g></mask>' % (moon(r_extra=GAP, fill='#000', stroke='none', sw=0), vis))

    ring_r = (R_OUT + R_IN) / 2
    ring_w = R_OUT - R_IN
    svg = (
        '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" '
        'viewBox="%d 0 %d %d" width="%d" height="%d">' % (-PAD, W + PAD, H, W + PAD, H) +
        '<defs>' + mask('a', '') + mask('n', near_vis) + '</defs>'
        '<image x="%d" y="0" width="%d" height="%d" xlink:href="data:image/png;base64,%s"/>' % (CROP_X, W - CROP_X, H, rbix) +
        # far side: dim orbit arc (always cut around the moon), then the moon when behind the planet
        '<path d="%s" fill="none" stroke="%s" stroke-opacity="%s" stroke-width="%s" stroke-linecap="round" mask="url(#a)"/>' % (far, CYAN, BACK_OPACITY, ORBIT_W) +
        '<g opacity="0">%s%s</g>' % (moon(), far_vis) +
        # planet and near orbit arc, cut around the moon while it passes in front,
        # so the moon still reads when the logo is shown in one solid colour
        '<g mask="url(#n)">'
        '<circle cx="%s" cy="%s" r="%s" fill="none" stroke="#fff" stroke-width="%s"/>' % (f(CX), f(CY), f(ring_r), f(ring_w)) +
        '<path d="%s" fill="none" stroke="%s" stroke-width="%s" stroke-linecap="round"/>' % (near, CYAN, ORBIT_W) +
        '</g>'
        '<g>%s%s</g>' % (moon(), near_vis) +
        '</svg>'
    )
    return svg


def main():
    css = STYLES.read_text()
    m = re.search(r'/\*logo:start\*/.*?/\*logo:end\*/', css, re.S)
    block = m.group(0) if m else re.search(r'\.brandlogo\{[^}]*base64,[^)]*\)[^}]*\}', css).group(0)
    png_b64 = re.search(r'data:image/png;base64,([A-Za-z0-9+/=]+)', block).group(1)
    svg = build_svg(base64.b64decode(png_b64))
    if '--svg' in sys.argv:
        print(svg); return
    svg_b64 = base64.b64encode(svg.encode()).decode()
    new = ('/*logo:start*/.brandlogo{width:150px;height:32px;background:url(data:image/svg+xml;base64,%s) left center/contain no-repeat}'
           '@media(prefers-reduced-motion:reduce){.brandlogo{background-image:url(data:image/png;base64,%s)}}/*logo:end*/') % (svg_b64, png_b64)
    STYLES.write_text(css.replace(block, new, 1))
    print('logo: svg %d bytes, png %d bytes' % (len(svg), len(png_b64)))


if __name__ == '__main__':
    main()
