# Movely editorial images

The homepage uses an original vector drawing of the Movely van with a dashed route, a lifted pin and a city backdrop. Reduced motion keeps it still. The editorial photographs below were generated on 29 November 2026. The active movers page labels its scene as AI-generated in all three languages.

| Asset | Used on | Output |
| --- | --- | --- |
| `apps/web/public/images/movely-van.svg` | Homepage and share cards | Responsive SVG |
| `apps/web/public/og-{he,en,ru}.png` | Localized link previews | 1200 × 630 PNG |
| `apps/web/public/images/moving-day.webp` | Previous homepage | 1280 × 853 WebP |
| `apps/web/public/images/mover-at-work.webp` | For movers, all locales | 1280 × 853 WebP, 127,876 bytes |
| `apps/web/public/og.png` | Previous share URL retained for older links | 1200 × 630 PNG |

To regenerate the cards with a local Chrome installation and a running web app, run `node scripts/render-social.mjs http://127.0.0.1:3000` from `apps/web`. Check the three PNGs for line breaks and alignment. The cards use the actual headings, local fonts and original vector artwork.

The homepage illustration is decorative. The movers photograph and link previews have localized alternative text. The original 1536 × 1024 home scene remains in `apps/web/public/images/moving-day.png`.

## Generation prompts

### Homepage

> A single natural editorial interior photograph for Movely, a modern Israeli home-moving service. Shoot a real, lived-in contemporary Mediterranean apartment on moving morning: at center foreground a small, tidy and asymmetric group of three closed kraft moving cartons of varied sizes, with perfectly straight believable brown tape seams. Folded navy woven moving blanket rests loosely atop just one. One small olive tree in a matte terra-cotta planter slightly behind, a simple moss-green sofa edge at right, large natural window at left with pale limestone apartment buildings softly out of focus. Warm ivory plaster, subtle terrazzo, muted navy and sage accents; soft side daylight, slightly desaturated warm-neutral colors and natural film grain, 40mm full-frame editorial lifestyle photograph. Honest modest setting. Compose like a professional real-estate/editorial campaign, eye level, focal subject central for a compact responsive website crop, horizontally framed 3:2. Clearly about packing for a move. Keep objects distinct, with uncluttered breathing room around the edges. No people, no lettering or glyphs, no labels, no numbers, no brands, no watermarks, no overlaid elements, no collage, no stylized 3D render.

### For movers

> A single natural editorial documentary photograph for Movely, an Israeli home-moving service, of a professional mover working on an ordinary Israeli residential street. One capable adult male worker in plain muted navy short-sleeve work polo and neutral trousers, in three-quarter side view, guiding a sturdy two-wheeled steel hand truck with two firmly stacked neatly taped kraft cartons towards the open back of a plain off-white cargo van. Dolly tilted naturally towards worker as he guides it with hands on the handles, body posture physically plausible, stacked boxes at waist to chest level with no graphics. Small portion of van interior, soft low-rise warm limestone apartment facade and one tree in background. Do not pose for a portrait, moment of actual work. Warm ivory, kraft, muted navy and sage colors, soft natural side daylight with open shade, slightly desaturated warm-neutral grade, natural film grain, eye-level 40mm full-frame professional editorial photography. Horizontally framed 3:2; person and two boxes form one clear central group within the middle 65% of the frame to survive a compact responsive website crop. No other people, no readable street signs, no visible license plate, no lettering, no logos or brands, no graphic overlays or watermarks, no collage, no stylized 3D render.
