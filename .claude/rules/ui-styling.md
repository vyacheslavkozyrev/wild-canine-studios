# UI Styling Rules — pages and components of `web`

Read for every task that adds or changes a page, a component or a stylesheet in `source/apps/web` (`architecture.md` §5 "Styling", §6 decision 28).

## Stylesheets
- Styles are CSS Modules next to their component (`header.module.css` beside `header.tsx`), imported as `styles` and used as `styles.<class>`. No UI kit, no CSS-in-JS, no inline `style` attributes for look (a computed value with no token, such as a position, is the only exception).
- Global CSS lives only in `source/apps/web/app/`: `tokens.css` (the design tokens) and `globals.css` (reset and element defaults; the font imports, unless the locale layout holds them). Components never add global selectors; use `:global` only for a state set by a library, with a comment giving the reason.
- Class names in camelCase (`navLink`, `menuButton`); state as a separate class or an ARIA attribute selector (`[aria-current="page"]`, `[aria-expanded="true"]`), not a second set of rules.

## Tokens only
- Colours, font families, type sizes, radii, shadows, spacing and the page width come from the tokens in `app/tokens.css` (`var(--rust)`, `var(--text-sm)`, `var(--radius)`), whose values are the approved F-02 prototype's `styles.css`.
- No literal colour in a CSS Module: no hex, `rgb()`, `hsl()` or named colour (`white`, `black`); `transparent`, `currentColor` and `inherit` are allowed. A colour the brand lacks is added to `tokens.css` first, with its role, and its contrast checked.
- A size the screens give that has no token (the 76 px header, a 44 px touch target) may be written in `px` or `rem` in the module, once, with the screen as its source.
- Every text and background pair keeps a contrast of at least 4.5:1 (3:1 for text of 24 px and larger), checked from the token values.

## Fonts
- The brand fonts are Fraunces (logo and headings, `var(--font-display)`) and Nunito (everything else, `var(--font-body)`), from `@fontsource-variable/fraunces` and `@fontsource-variable/nunito`, imported once for the whole site (the locale layout or `globals.css`), never per component. Fallbacks Georgia and Trebuchet MS.
- Never load a font from a third-party service (Google Fonts, `next/font/google`, a CDN URL).

## Breakpoints (mobile first)
- Write the phone layout first and widen with `min-width` media queries. The breakpoints of the frame are fixed (§6 decision 28):

  | Width | Layout |
  |---|---|
  | below 1024 px | phone and tablet: logo, language switch and "Menu" button; footer in one column |
  | 1024 px to 1279 px | compact desktop header (the mark alone, 15 px navigation); footer in four columns |
  | 1280 px and wider | full desktop header |

- CSS custom properties cannot be used in media queries; write these values as literals (`@media (min-width: 1024px)`, `@media (min-width: 1280px)`) and add no other breakpoint without a screen that needs it.
- Touch targets are at least 44 × 44 px below 1024 px. Keep a visible focus outline as the screens draw it (`var(--amber)`); never remove `outline` without a replacement.

## Texts
- Every text a user sees or hears (labels, headings, links, `aria-label`, `alt`, the document title) comes from the message files through `next-intl` (`source/apps/web/messages/en.json` and `es.json` for the public site, `admin.en.json` for the admin area); no text is written in a component. The brand name and the studio email may appear in the message values of both languages.
- `en.json` and `es.json` (the public site's message files) have the same keys; Spanish texts use "usted".
- The admin area (`/admin`) is in English only (`architecture.md` §6 decision 31): its labels come from `source/apps/web/messages/admin.en.json` through `next-intl`, never from `en.json` or `es.json`, and it has no Spanish file. The same-keys rule does not apply to it.
