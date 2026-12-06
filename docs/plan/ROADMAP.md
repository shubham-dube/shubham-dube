# dubey.app: rebuild plan

Status: **Draft for review.** Nothing is built or deleted until you approve each phase.

The site is rebuilt from scratch. The current code is removed in Phase 2, after the design is
approved. It stays in git history, so nothing is lost.

---

## How we work

Every phase follows the same loop:

1. **Plan**: I write what the phase delivers and how.
2. **You review**: approve it or change it.
3. **Build**: in small commits, each one working.
4. **Review the result**: on a live preview, not in a written description.

A phase starts only when the one before it is approved.

---

## Phase 0: Plan and content decisions (this step)

- This roadmap.
- Answers to the open questions at the end of this file. They decide what appears in public.

## Phase 1: Design direction ← **you review this first**

The most important phase. I will spend the most time here.

- **1a: Direction.** Three directions are drawn as real, interactive pages in
  `docs/plan/design-directions.html`. You pick one, or mix them ("A's hero with C's type").
- **1b: Design language.** Once we have a direction, I write it out completely: colour (dark and
  light), typography scale, spacing, grid, radii, elevation, motion curves and timings, cursor
  behaviour, iconography, how imagery is handled, and the rules for the 3D work and for keeping
  it fast.
- **1c: Key screens.** I design high-fidelity mockups of the home page, one project case study,
  the experience section and the phone layout before any production code. You approve these.

## Phase 2: Foundation (engineering)

- Clean slate: remove the old app and keep only the tooling we choose.
- **Stack**: Next.js 16 (App Router, statically generated), React 19, TypeScript in strict mode.
- **Styling**: Tailwind CSS v4. Every raw value lives in one `@theme` token file, and components
  use tokens only. This is fast to work with, keeps the CSS bundle small, and has no runtime cost.
- **Motion**: the `motion` library for UI transitions, plus the native View Transitions API for
  moving between pages. I add Lenis smooth scroll only if it feels right on the preview.
- **3D**: three.js, loaded in its own chunk after the page has painted, and only where the design
  calls for it (see the performance budget below).
- **Quality gates**: ESLint, typecheck, Vitest for content and logic, Playwright for visual and
  smoke tests, and a Lighthouse budget in CI.

## Phase 3: Design system in code

- The tokens from Phase 1b, built as CSS variables with dark and light themes.
- Primitives: `Text`, `Heading`, `Button`, `Link`, `Tag`, `Container`, `Grid`, `Section`,
  `Reveal`, `Cursor`, `Magnetic`, `TiltCard`, `Kbd`.
- A private `/system` page that shows every token and component. Use it to review the design
  system on its own, before any real page exists.

## Phase 4: Content layer (one source of truth)

**Recommendation: content written as typed code, with no CMS.** You are the only editor, and you
are an engineer. A CMS would add a login, a network call and something that can break, and it
gives you nothing in return.

```
src/content/
  profile.ts        name, roles, links, contact
  experience.ts     roles, linked to the projects built there
  projects/         one file per project: data plus a long-form MDX case study
    creditouch.mdx
    gstverify.mdx
    ...
  skills.ts         honest depth levels (no percentage bars)
  recognition.ts    awards, education
  schema.ts         Zod schemas, which check all content at build time
```

- One file per project, so adding a project means adding one file.
- Zod checks every entry at build time. A missing field, a broken link between a project and its
  role, or a percentage where it isn't allowed fails the build.
- Your rules are written into the schema (see the questions at the end).
- Media goes in `public/work/<slug>/` (screenshots, screen recordings, device frames) and is
  optimised by `next/image`.

## Phase 5: Pages and signature features

| # | Piece | What it does |
|---|---|---|
| 5.1 | **Home** | Hero (the 3D signature), proof numbers, selected work, experience, about, contact |
| 5.2 | **Project case study** `/work/[slug]` | Problem, what I built, an architecture diagram drawn from data, screens in device frames, outcomes, stack, links |
| 5.3 | **Work index** `/work` | Every project, filterable by domain (Founder, Mobile, Backend, AI, Security) |
| 5.4 | **Experience** | A timeline. Each role expands to show what was built there and links to its projects |
| 5.5 | **Role lens** ⭐ | A recruiter picks *Founder · Mobile · Backend · AI*, and the whole site reorders around that role: projects, skills, summary, and a matching résumé. This is built from your existing "résumé variant guide" |
| 5.6 | **⌘K command palette** | Jump to any project, copy your email, download the résumé, switch the lens. Recruiters are in a hurry, and engineers enjoy finding it |
| 5.7 | **Résumé** `/resume` | Generated from the same content, so it is never out of date. Prints cleanly to PDF, with one version per lens |
| 5.8 | **About / Now** | Who you are, what you're building now, how you work |
| 5.9 | Cursor and micro-interactions | Context-aware cursor, magnetic buttons, card tilt and spotlight. Pointer devices only, and off under reduced motion |

## Phase 6: Polish, performance, accessibility, SEO

**Performance budget (enforced in CI):**

- LCP under 1.8 s on mid-range 4G mobile. CLS under 0.05. INP under 200 ms.
- Under 120 KB of JS on first load before the 3D chunk. The 3D chunk loads after paint and is
  skipped on low-end devices.
- 3D: a fixed device-pixel-ratio cap, quality that scales down when frames are slow, pauses when
  off-screen or in a hidden tab, a still frame under `prefers-reduced-motion`, and a CSS fallback
  when WebGL is missing.
- Lighthouse 95 or higher in all four categories.

Also in this phase: WCAG AA contrast, full keyboard navigation, metadata and OpenGraph images
for every project, JSON-LD, a sitemap, and testing on a real phone.

## Phase 7: Screenshots and launch

- You add screenshots and screen recordings for each project, and I fit them into the device frames
  and case studies.
- Deploy to Vercel on `dubey.app`. Set up analytics (privacy-friendly) and add the domain.
- Regenerate the GitHub profile README from the same content (if you want to keep it, see Q6).

---

## Open questions (they decide what is public)

1. **Percentages**: "write percentage only where asked." My reading is that the site shows **no
   percentages anywhere** (no skill bars, no CGPA as a percentage). Where should they appear?
   Options: none at all · only Class 10 and Class 12 scores · plus the JEE percentile.
2. **Money**: stipends (₹40,000/month and the others) should **not** appear on a public portfolio.
   My recommendation is to leave them out completely. If any pay figure ever has to appear, it
   would be written in lakhs, as "5", per your rule. Do you agree with leaving them out?
3. **Phone numbers**: putting a phone number on a public site invites spam. My recommendation is
   that the website shows **email and socials only**. The printable résumé shows your number, with
   your friend Nandini Raj's number as the alternate (never your father's). Is that right?
4. **CGPA**: a public page must use real numbers. Should I show **7.69**, or leave CGPA off
   entirely? I recommend leaving it off: your shipped products speak louder.
5. **GitHub handle**: your document says `github.com/shubham-dub`, but this repo is
   `shubham-dube`. Which one is correct?
6. **GitHub profile README**: this repo is also your GitHub profile page. Should I keep the README
   generated from site content, or write a new one later?
7. **Theme**: dark only, or dark and light with a toggle? I recommend dark first with light as a
   full second theme, unless the direction you choose is a light one.
