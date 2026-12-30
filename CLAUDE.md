# CLAUDE.md

Reedly's bilingual (FR/EN) marketing site. Reedly is the field intelligence platform for field sales: reps who cover a portfolio of accounts run their meeting, the mobile app transcribes it, and an 11-section structured report lands in the Manager Hub for sales leadership.

Durable product truth lives in [PRODUCT.md](PRODUCT.md) — audience, positioning, what is shipped, what may be claimed. Read it before writing any marketing copy.

## Stack

- **Astro 6** in `output: 'static'` with the `@astrojs/vercel` adapter — static-first, with a few endpoints server-rendered via `export const prerender = false`.
- **Node 20+**, **pnpm 10** (declared in `packageManager`). Use `pnpm`, not npm.
- **TypeScript strict** (`astro/tsconfigs/strict`) with `@/*` → `src/*` path alias.
- **Resend** for the booking emails.
- **PostHog** for analytics (snippet in `src/components/PostHog.astro`).
- **No CSS framework** — vanilla CSS in `src/styles/global.css`.
- **Light theme only.** There is no theme switcher and no dark palette on the marketing site; `/docs` (Starlight) keeps its own dark surface, which is unrelated.

Common commands:

```bash
pnpm dev      # http://localhost:4321
pnpm build    # → dist/
pnpm preview
pnpm test     # vitest (booking slot logic)
```

## Architecture

### Routing — bilingual mirror

Every public page exists under both `/en/...` and `/fr/...`. Root `/` redirects to `/en` (see `vercel.json`). Trailing slashes are stripped (`trailingSlash: 'never'`).

The whole site is 14 pages:

| | FR | EN |
| --- | --- | --- |
| Home | `/fr` | `/en` |
| Book a demo | `/fr/demo` | `/en/demo` |
| AI transcription | `/fr/features/transcription-ia` | `/en/features/ai-transcription` |
| Manager Hub | `/fr/features/hub-manager` | `/en/features/manager-hub` |
| Legal notice | `/fr/mentions-legales` | `/en/legal-notice` |
| Privacy | `/fr/confidentialite` | `/en/privacy-policy` |
| Cookies | `/fr/cookies` | `/en/cookie-policy` |
| Terms | `/fr/cgu` | `/en/terms-of-service` |

Plus `/docs/*` (Starlight, English only) and the API endpoints.

There is **no blog, no pricing page, no alternatives/comparison pages** — pricing lives in the home's `#pricing` section. `vercel.json` holds 301s from every legacy path (`/blog/*`, `/tarifs`, `/pricing`, `/alternatives/*`, `/comparatif`…). Keep redirects there, not in Astro.

**404.** `src/pages/404.astro` is the one server-rendered page (`prerender = false`): a prerendered `404.html` is a single file for every wrong URL, so it could not answer `/fr/...` in French and `/en/...` in English. Its language comes from the path prefix, else `Accept-Language`, else English, and is passed down to `Nav` / `Footer` through their `lang` prop. It is `noindex` with no canonical (`Layout`'s `noindex` prop) and fires a `page_not_found` PostHog event carrying the path and referrer, which is how to find the next broken inbound link. Starlight's own 404 stays disabled in `astro.config.mjs`. The ten product pages dropped in the redesign (`rapport-ia`, `syntheses-territoriales`, `integrations-crm`…) are 301'd in `vercel.json` to the closer of the two surviving ones, so they no longer land on it.

When adding a page, **add both language halves** and the redirect pair in `vercel.json` if a legacy URL needs preserving.

### Home sections

`src/pages/{fr,en}/index.astro` composes, in order: `Nav`, `Hero`, `Video`, `Demo`, `Hub`, `Compliance`, `Pricing`, `Testimonials`, `Faq`, `FinalCta`, `Footer`.

The booking block is not on the home any more: it lives on `/fr/demo` · `/en/demo`, and every "book a demo" CTA (nav, hero, pricing, final CTA, footer, product pages, 404) links there. An inline script on each home still sends a legacy `#rdv` URL to the demo page, since a fragment cannot be redirected server-side.

Copy for all of these lives server-side in `src/lib/i18n.ts` (`t(lang, key)`). Nothing in `public/main.js` renders copy — it only drives behaviour.

### Product video

`Video.astro` plays the product film right under the hero, one render per language, from `public/video/`: `reedly-{fr,en}.mp4` (1080p), `reedly-{fr,en}-720.mp4` (chosen by `<source media>` under 760px), the `.webp` poster (the frame at 3.5 s) and `.vtt` captions. The films are made in the HyperFrames project at `../reedly-videos` (its README has the rebuild steps). A new render is re-encoded with `ffmpeg -c:v libx264 -preset slow -crf 23 -movflags +faststart` (`+faststart` is what lets it start before the whole file is down); then update the durations and `uploadDate` in `Video.astro`.

It sits in its own ink band (`section section--dark`, `data-nav-dark`) between the grey hero and the white Demo section, the frame carrying the Hub window's shadow. Behaviour: a muted loop while at least 40% of it is on screen (skipped under reduced motion or Save-Data); a click anywhere restarts it from the top with sound and native controls; at the end, real CTAs replace the end card's drawn buttons, which are not clickable. Without JS it is a plain `<video controls>`. It emits its own `VideoObject` (`videoObject()` in `schema.ts`) and the `landing_video_played` / `landing_video_completed` events (`tracking-plan.md`).

The captions were generated from the voice-over's word timings (`reedly-promo/assets/vo/vo-*.words.json`, offset by the voice's 0.6 s start), with the brand name fixed by hand: whisper hears "Ridley" and "Readly".

### Phone mockups

The two app screens in `Demo` are **markup, not screenshots** (`src/components/app/`): `PhoneReport.astro`, `PhoneRecord.astro` and the shared `StatusBar.astro`, all fed from `i18n.ts` (`app.*`), so the phone speaks the page's language. `report-light.webp` / `record-light.webp` are gone.

They were traced pixel by pixel off those captures in a **390 × 845 design frame** (the recording screen crops to 390 × 760: the capture's empty bottom made the phone read as too long a slab). `.appui` is a CSS container (`container-type: inline-size`) that defines `--u: 0.25641cqw` — one design pixel — and every size in the block is `calc(var(--u) * N)`, including the `size` prop of `AppIcon`. So the screens scale with the phone shell and nothing is a fixed number of CSS pixels. Keep it that way: an absolute `px` anywhere inside `.appui` breaks at the size the phone actually renders (~252px wide).

Two calibrations are load-bearing:

- The body font sizes (`15.14` / `14.6`) sit in a narrow window where Inter reproduces the capture's exact line breaks. Nudging them re-wraps the cards.
- `(3‑4 jours)` / `(3‑4 days)` use a **non-breaking hyphen** (U+2011); a plain `-` lets the line break after it and desyncs the wrap.

Inter is loaded `wght@200..800`: `200` for the recording screen's thin timer, `800` for the buttons' uppercase labels.

### Product (feature) pages

Not an Astro content collection: loaded manually from YAML.

- Registry: `src/data/features.yaml` maps `feature.id` → `{ slugs: { fr, en } }`. **Slugs differ per language.**
- Content: `src/content/features/{fr,en}/{slug}.yaml` — `seo`, `hero`, `problem`, `solution`, `benefits`, `use_cases`, `faq`.
- Loader: `src/lib/load-features.ts`.
- Photography: `src/lib/feature-media.ts` maps a feature id to its hero image and supplies the four use-case photos (keyed by id so both languages show the same visuals).
- Routed by `src/pages/{fr,en}/features/[...slug].astro` via `getStaticPaths` from the registry.

`hero` carries two labels, not one: `badge` sits over the hero photo, `sticky` labels the bottom bar. `problem.cards` and `benefits.cards` carry an `icon` naming an entry in the icon registry (below). `use_cases.cards` carry no icon, and the section has two shapes, chosen by `use_cases.variant`:

- default (AI transcription) — `FeatureUseCases.astro`: an accordion whose selected row swaps the photo beside it.
- `variant: roles` (Manager Hub) — `FeatureRoles.astro`: role tabs over a darkened photo, each revealing a card with a heading, a paragraph and three bullets. Those cards also carry `heading` (two-line, with `<br />`) and `bullets`.

Both pages end with `FeatureStickyCta.astro`, a bottom bar that slides in past the scroll threshold, labelled with `hero.eyebrow`.

There is no "related features" section: the canvas has none, so the pages cross-link only through the footer.

### Icons

`src/components/Icon.astro` is the single icon registry, lifted verbatim from the design canvas (solid style, 24×24 viewBox). Paths carry no fill or size of their own: they inherit `currentColor` and the `size` prop.

**Use this registry for every icon.** Don't hand-write new SVG paths in components — add the entry to `Icon.astro` instead, taken from the design canvas.

The only exceptions live in `src/components/icons/` (country flags), `Footer.astro` (App Store / Google Play / LinkedIn / Instagram marks) and `src/components/app/AppIcon.astro` — the first two are brand assets rather than UI icons, the last is the *product's* own UI (outline strokes, iOS status-bar marks) drawn inside the phone mockups, not the marketing layout.

### Interactivity

`public/main.js` (loaded with `<script src="/main.js" is:inline>`) owns the global behaviours: analytics helpers + `window.reedlyTrackEvent`, scroll reveal (`.reveal` → `.is-visible`), the nav's compact pill and its light-ink flip over `[data-nav-dark]` sections, the language dropdown, the FAQ accordion. It also mirrors the scroll threshold onto `<html class="is-scrolled">`, which is what reveals the product pages' sticky CTA.

Three behaviours are component-scoped inline scripts instead, because they are local to one block: the booking flow in `BookDemo.astro`, the use-case accordion in `FeatureUseCases.astro`, and the role tabs in `FeatureRoles.astro`.

### API endpoints (server-rendered)

- `src/pages/api/availability.ts` and `src/pages/api/book.ts` — the native demo booking (below). Both set `prerender = false`; they are the only two.

`/api/contact` and `/api/notify` were removed: the contact form and the "notify me" modal that called them went away in the redesign, leaving two unauthenticated endpoints that anyone could POST to make Resend send mail. Don't reintroduce an email endpoint without a caller.

### Native demo booking

The demo page (`src/pages/{fr,en}/demo.astro`) opens on `BookDemo.astro` (the page's h1; what the demo covers, pinned over a photo, beside the form card), then `Testimonials` and `Faq` (which brings its own `FAQPage` JSON-LD) as reassurance. The flow is a self-hosted, Calendly-like flow: the qualifying form (email, role, sector, team size) reveals a 15-minute slot picker. Availability = Mon–Fri 09:00–18:00 Europe/Paris minus the host calendar's Google FreeBusy; booking creates a Google Meet event and invites the visitor. No database — the calendar is the source of truth. Pure logic (`generateSlots`, `isSlotBookable`) lives in `src/lib/booking/*` and is unit-tested with vitest; the Google client is `src/lib/booking/google.ts`; parameters are in `src/lib/booking/config.ts`.

The inline script reads its UI strings from a `<script type="application/json" id="bd-i18n">` island rendered from `src/lib/i18n.ts`, so there is no second dictionary to keep in sync.

## Conventions

- **Imports**: always `@/...` (e.g. `import Nav from '@/components/Nav.astro'`), not relative `../`.
- **Astro frontmatter** uses single-quoted strings, semicolons, 2-space indent.
- **Section headings** are two lines: the first plain, the second wrapped in `<em>` (rendered in slate, or green on dark sections). Titles carry literal `<br />` and `<em>` and are rendered with `set:html`.
- **Product-page copy is the canvas copy, verbatim**, including the `<b>` around the key phrase of a card text or section lead. Those fields are rendered with `set:html`, so keep the markup in the YAML rather than stripping it.
- **Bilingual symmetry is mandatory.** Any new page, redirect or feature needs both `fr` and `en` versions.
- **SEO**: every page sets `title` ≤ 60 chars including "Reedly", `description` ≤ 155 chars, canonical URL, hreflang.
- **Structured data** lives in `src/lib/schema.ts`, never inline in a page. `Layout.astro` emits one `@graph` per indexable page: `Organization` + `WebSite` + `WebPage` everywhere, `SoftwareApplication` where the product is the subject (home and feature pages), `BreadcrumbList` when a page passes the `breadcrumb` prop. Every node carries a stable `@id` (`/#organization`, `/#website`, `/#software`, `<canonical>#webpage`) so the nodes cross-reference instead of being re-declared anonymously. The `noindex` pages (the 404) emit none.
  - Prices are quoted per company and never shown on the site, so `SoftwareApplication` carries no `Offer`. The home adds the plan feature list only.
  - `FAQPage` stays with the component that renders the FAQ (`Faq.astro`, or the feature page), so a page never carries two. Build it with `faqPage()`, which links it back to the page's `WebPage`.
- **Comments**: existing code has minimal comments — don't add commentary unless non-obvious.
- **Don't fabricate product claims.** Verify against existing copy (`src/lib/i18n.ts`, `src/content/features/`) before writing marketing text.

## Design system

`src/styles/global.css` is the whole system, ported from the design canvas:

- Surfaces `#f8fafc` (default), `#ffffff` (`.section--white`), `#0f172a` (`.section--dark`, which also flips the nav via `data-nav-dark`).
- Ink `#0f172a` / muted `#475569` / faint `#64748b`; brand green `#16a34a`, light `#4ade80`.
- Display font **Lanterosy** (`public/fonts/Lanterosy.ttf`, self-hosted), body font **Inter**.
- Container 1240px, section padding `clamp(80px, 9vw, 140px)`, radius 24px.
- Utility classes: `.section`, `.inner`, `.display` (`--xl` / `--lg`), `.lead`, `.btn` (`--primary` / `--ink` / `--ghost` / `--onDark` / `--block`), `.frame`, `.reveal`, `.center-mobile`.
- **Buttons are in relief**, as in the canvas: a 2px contour and a hard bottom edge one shade darker than the fill (4px on `.btn`, 3px on the compact `.nav__cta` / `.store-badge` / `.hub__composer-send`), with no blur anywhere. Labels are uppercase, `800`, `.06em`. Hover sinks the button 2px and shortens the edge to match; `:active` takes the last 2px and the button sits flush. Each variant only sets `--btn-edge` (and `--btn-inset`, the ink variant's top highlight) — the hover and press geometry is written once on `.btn`. Don't add a hover colour: the press *is* the feedback.

## Product facts (canonical)

- Mobile app (iOS + Android) for B2B field sales reps; Manager Hub on the web for managers.
- **Transcribes** the meeting in the background — in real time during the conversation, or the rep dictates the report right afterwards. **95%+ transcription accuracy**, then an **11-section structured report in under 2 minutes**. Both figures are official but **not measured**: leave the existing instances alone, don't put them on new surfaces, don't build a proof section on them, don't derive new numbers from them.
- Sections: executive summary, client profile, needs, objections, commitments, next steps, opportunities, risks, recommendations.
- **Recordings are not kept permanently**: the recording is stored while the report is being created, then deleted (kept for 7 days if the report could not be created); the transcript is kept for 30 days to check quality, then deleted. Never write that the voice is "neither recorded nor stored": it contradicts the privacy policy (`src/pages/{fr,en}`), which is the reference and must match the mobile app's legal texts.
- Works offline: the app holds with no network; transcription and the report generate as soon as the connection is back.
- **Sector-agnostic.** Reedly is for any field sales team visiting a portfolio of accounts: tourism, industry & construction, retail, services, health. That list is the demo form's sector picker and the FAQ's answer, and it is the canonical scope. B2B tourism is where the first customers are, not a positioning — tourism examples in the copy (the Horizon Voyage report, the "Commerciale TO" testimonials) are illustrations, not a market boundary. Audiences: field sales reps covering a portfolio of accounts, and the sales directors who run that network.
- **Client memory across visits**: each report starts from the account's history rather than a blank page, and briefs the next visit. This is the lead differentiator, ahead of the "built for the field, not for video calls" framing.
- Also shipped: **Max**, the conversational assistant in the Hub (`hub.reedly.ai/max`); **CRM connectors** (HubSpot, Salesforce, Slack); **periodic and territorial syntheses** for managers.
- Pricing is quoted per company and is not displayed on the site. The plans section shows Team (from 3 reps) and Enterprise (16+ reps) features, both "on quote", with contact CTAs to the demo page. There is no free plan, only a trial.

## Environment

Required env (`.env`):

- `RESEND_API_KEY`, `CONTACT_TO_EMAIL`, `CONTACT_FROM_EMAIL` — the internal "demo booked" email. It is best-effort: if it fails the booking still succeeds, and `reportAlert` (`src/lib/alert.ts`) writes a `booking_internal_email_failed` error line to the runtime logs.
- `SENTRY_DSN` (optional) — when set, that alert is also sent to Sentry.
- `PUBLIC_POSTHOG_KEY`, `PUBLIC_POSTHOG_HOST`, `PUBLIC_POSTHOG_DEFAULTS` — analytics (the `PUBLIC_` prefix exposes them to the client).
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN`, `GOOGLE_CALENDAR_ID` (default `primary`) — native demo booking. Generate the refresh token once with `node scripts/google-oauth.mjs`.

## Deployment

Deployed to Vercel. `astro.config.mjs` uses `output: 'static'` + `@astrojs/vercel` — the server endpoints are emitted as Vercel Functions because of `prerender = false`. Don't switch to `output: 'hybrid'` unless intentionally.

## Gotchas

- The README describes the current site. CLAUDE.md stays the deeper reference; where they disagree, the code wins. On product truth — who Reedly is for, what is shipped, what may be claimed — PRODUCT.md wins over both.
- `docs/positioning/2026-07-07-positionnement-concurrence.md` is research, not strategy, and it is stale: it states 29 €/user/month against the former live 49 € (prices are no longer displayed), a Pro/Business/Enterprise structure that no longer exists, and an "audio deleted after the report" shorthand that leaves out the retention periods. Don't take copy from it.
- `vercel.json` legacy redirect `/solutions/:slug` → `/features/:slug` — the product pages live at `/features/...`, not `/solutions/...`.
- `Layout.astro` defaults to **French** title/description if none provided — always pass `lang` and explicit `title`/`description` for English pages.
- `hero.cta_label` / `hero.cta_url` still exist in the feature YAMLs but are no longer rendered; the hero CTAs point at the `/{lang}/demo` page.
- The layout was verified against the canvas by loading each maquette in a same-origin iframe and diffing computed geometry at a 1440px viewport. If you change spacing or an icon size, re-check against the canvas rather than eyeballing it.
- `public/` holds no dead weight any more: the four promo `.mp4`s, `favicon.svg`, `portrait-b.webp`, `integration/discord.png` and the two `app/*-light.webp` app screenshots were all unreferenced and are gone (recoverable from git history).
- `.astro/` is gitignored. It used to be committed, which meant every build dirtied the tree and kept a stale schema for a `blog` collection that no longer exists.
- The sitemap excludes `/` on purpose (`astro.config.mjs`): `vercel.json` 301s it to `/en`, and a sitemap listing a redirecting URL is a Search Console error.
