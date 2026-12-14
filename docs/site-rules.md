# Site rules — Clear Brand Studio

Project rules for this site. (Named `site-rules.md` rather than CLAUDE.md because the
harness guards agent-instruction files; content is identical to what a CLAUDE.md would hold.)
Read this before touching any code. It keeps the project from degrading into a generic
Three.js demo or AI-slop agency template.

## Commands

```bash
npm install        # deps are pinned below — do not bump casually
npm run dev        # local dev server (HMR)
npm run build      # production build → dist/
npm run preview    # serve the production build locally
```

## Pinned stack (do not upgrade without a full visual + perf pass)

| Package  | Version   | Why pinned |
|----------|-----------|------------|
| three    | ^0.187.0  | r187 API surface; `Timer`, `outputColorSpace`, `environmentIntensity` all stable here |
| gsap     | ^3.13.0   | ScrollTrigger + core; free license covers this use |
| lenis    | ^1.3.x    | smooth scroll synced to GSAP ticker |
| vite     | ^7.x      | build tooling only, never ships to the page |

## Three.js rules (hard bans)

- **Never** `THREE.Clock` → use `THREE.Timer` (`timer.update()` every frame, then `getDelta()`).
- **Never** `renderer.outputEncoding` / `sRGBEncoding` → use `renderer.outputColorSpace = THREE.SRGBColorSpace`.
- **Never** the old `Geometry` class → BufferGeometry family only (`CylinderGeometry`, `TorusGeometry`, …).
- Pixel ratio capped: `Math.min(devicePixelRatio, 1.5)` mobile / `1.75` desktop. No exceptions.
- Every geometry/material/texture created must be registered in the module's `disposables` list and disposed in `dispose()`.
- No per-frame allocations inside animation loops (reuse temp objects; flat Float32Arrays for particle state).
- Draw calls stay under ~25. Lighting and materials carry the look — do NOT add geometry complexity to "improve" visuals.
- Translucent stacked materials use `depthWrite: false` to avoid sorting artifacts.

## Motion rules

- GSAP for everything scroll/motion-related. Easing vocabulary is restricted to:
  `expo.out`, `power2/3.inOut`, `sine.inOut`. **No bounce, no elastic on entry** (elastic only as a settle-out on pointerleave).
- Durations: reveals ≥ 0.9s; camera/state damping via exponential lerp (`1 - exp(-dt * k)`), never CSS transitions for scene motion.
- `prefers-reduced-motion`: all intro/reveal animations collapse to instant; Lenis disabled; mouse parallax off. Keep this working — it's a trust signal.
- ScrollTrigger instances that fire once use `once: true`.

## Visual rules

- Palette is fixed in `src/styles.css` `:root`. ONE warm accent (`--accent` amber) for CTAs and key numbers only; `--cool` slate and `--ember` are reserved for funnel zones. No new hues, no gradients on text, no rainbow anything.
- Type: Space Grotesk (display/body), IBM Plex Mono (data/labels). Numbers in the Monday report always render in mono.
- Dark base `#0a0b0d`. Panels are translucent (`--bg-panel`) so the 3D scene stays continuous behind content — never make sections fully opaque slabs except form/report cards.

## Copy rules (conversion contract)

- Tone: precise, confident, anti-hype, specific. Banned words: synergy, elevate your journey, next-generation, unleash, supercharge, game-changing, "in today's digital landscape".
- The primary CTA is always exactly **"Request a free growth audit"**. Never reword it.
- Proof points that must stay visible: specialized Philippines VA team · Monday one-page reports (spend / inquiries / cost per inquiry / next test) · free audit → 30-day pilot → retainer only if it works · full account ownership · founder-led strategy.
- All copy is human-audited in tone. If a sentence could appear on any agency site unchanged, delete it.

## Architecture map

```
index.html            — page structure; section order IS the conversion funnel; data-scene attrs drive 3D states
src/main.js           — Lenis + ScrollTrigger orchestration, micro-interactions, form handling
src/styles.css        — design tokens → components → sections → responsive (single file on purpose)
src/three/scene.js    — renderer/lights/state machine/camera; STATES table = per-section choreography
src/three/funnel.js   — funnel layers, rims, particles, glow sprites; exposes setTargets/highlightStage/pulse/dispose
```

Section → scene state mapping lives in `scene.js` `STATES`: hero / problem / system / funnel / calm / final.
Adding a section = add its `data-scene` name + a STATES entry. Do not hardcode section names elsewhere.

## Known TODOs before launch

1. **Form has no backend.** `#auditForm` submit shows an honest success state only. Wire to a real endpoint (Formspree/Resend/self-hosted) and remove the TODO in `main.js`.
2. Sample campaign gallery is illustrative mockups — replace with real client work (anonymized OK) before running ads to it.
3. OG image: add a real 1200×630 share image; current og tags have no `og:image`.

## Verification checklist (run before calling any change done)

- [ ] `npm run build` passes with zero warnings
- [ ] Dev server tested in a real browser at desktop + mobile viewport widths
- [ ] Scroll through every section: scene transitions fire, no console errors
- [ ] Funnel stage cards highlight the matching 3D zone on hover/tap
- [ ] Reduced-motion emulation shows content instantly with no animation
- [ ] FPS stays ~60 on a mid-range device (throttle CPU 4× in devtools to approximate)