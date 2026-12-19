# Movely design system

Updated 2026-12-19. See `src/app/globals.css` and `src/app/welcome.css`.

## Product direction

Hebrew-first moving services with English and Russian routes. The home page uses a hand-drawn moving van, indigo actions and a warm accent for small moves. Visitors can prepare their own summary. Keep booking and payments labelled as unavailable.

## Tokens

| Role | Value |
| --- | --- |
| Text / secondary text | #142248 / #495774 |
| Primary / primary hover | #3d4fd4 / #293baa |
| Canvas / surface | #f6f8fe / #ffffff |
| Warm accent | #fff0d7 |
| Border | #dce2f1 |

Typography uses local Noto Sans Hebrew and Manrope Variable from Fontsource for Latin and Cyrillic. Keep explanatory text at 16px or larger. Avoid clipping long labels.

## Layout and interactions

- Mobile first. Verify 320, 390, 768, 1024 and desktop widths; no hidden horizontal overflow as a workaround.
- Containers max 1180px, gutters 16px mobile / 24px wider screens.
- Hero uses one column on mobile, text first, and two columns from 768px. The van has intrinsic dimensions.
- Cards: one column mobile, two from 768px. Plain labels, icon plus text, no emoji or fake statistics.
- Primary controls at least 48px high; prominent calls to action 56px. Keep visible keyboard focus and native zoom.
- Inline expandable mobile navigation with labelled toggle, aria-expanded, Escape closing and focus return. Skip link leads to main content.
- Native details/summary for FAQs; no motion needed for comprehension. Respect reduced motion.
- Use logical CSS properties for RTL. Arrow icons point left for forward navigation in Hebrew.
- Test every change in Hebrew, English and Russian. Use the shared language menu. The first-visit invitation follows the move choices.

## Media

The original vector in `public/images/movely-van.svg` has a one-time route animation for visitors who allow motion. Keep the image decorative. See `docs/VISUAL_ASSETS.md` for the photography on the mover page and the sharing image.

## Outstanding release work

This is a visual foundation, not accessibility certification. Form simplification, persistent drafts, legal pages, account consent, real device checks, keyboard/screen-reader audit, and production flows remain tracked in the release plan. Do not mark them complete based on a homepage screenshot.


## Request flow refinement (2026-10-29)

Six form stages with a separate publication result. Related access fields belong with each address; comments belong with date/budget. Additional services use a native optional disclosure with selected count. Mobile inventory uses two columns, room choices four compact columns. Keep one publication action in the footer. Label navigation by current stage rather than claiming percentage completion. Existing anonymous drafts migrate to the matching stage without losing content; new draft storage excludes publication confirmation.


## Field validation (2026-10-29)

Incomplete drafts remain editable. On review/publication, show a linked error summary and a plain-language message beside each invalid field. Use stable field IDs with aria-invalid/aria-describedby; give numerical rows names independent of CSS layout. Focus the first relevant field, open enclosing disclosures, and scroll instantly clear of the sticky header. Do not silently replace invalid numbers or require optional budget/access details. Values from another move type must remain accessible for correction when still included in the request.

## Account entry (2026-10-29)

Use the same account and phone controls in the request flow and /auth. Separate new registration from returning login, with visible pressed state and one-column choices on mobile. Load the official Google button only after required registration choices or the user's switch to returning login; do not recreate its brand in CSS. Match its width to the container on resize. Service lookup, provider loading, busy, error/retry and unavailable states use readable Hebrew copy and a stable help link. Never show developer credentials, prefilled sample phones or debug OTPs. OTP appears after successful send; editing the phone clears the old code, and expiry/resend limits remain visible. Browser and real-device visual validation of these new controls remains outstanding when local browser access is disabled.

## Customer request account (2026-10-29)

Owner requests use an account route separate from the mover marketplace. Use a readable status, request reference and update date to distinguish cards; viewing and resuming a draft are different actions. Filters are wrapping pressed buttons, not incomplete ARIA tabs. Error, signed-out and genuinely empty states must be distinct. Details use labelled sections and one-column mobile layout, with explicit pickup/destination labels instead of a direction-only arrow. Closing or cancelling uses an inline confirmation with focus management and a clear explanation; an uncertain network outcome requires refreshing server state before another action. Deep links restore exactly one owned draft and never fall back to a blank form. Preserve fields the current editor does not expose when saving another change. Browser/device validation remains outstanding.
