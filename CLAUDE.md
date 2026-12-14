# CLAUDE.md — Clear Brand Studio site rules

Read this before touching any file. These rules are non-negotiable.

## Pinned versions (do not upgrade without boss approval)

| Package | Version | Notes |
|---|---|---|
| three | 0.187.x (r187) | ES modules only, import from `three` bare specifier |
| gsap | 3.15.x | ScrollTrigger registered once in `src/main.js` |
| lenis | 1.3.x | Smooth scroll; integrated with GSAP ticker + ScrollTrigger.update |
| vite | 8.x | Build tool only, no plugins required |

## Forbidden APIs and patterns (Three.js)

- ❌ `THREE.Geometry` — removed long ago. Use `BufferGeometry` family (`BoxGeometry`, `CylinderGeometry`, `LatheGeometry`, …).
- ❌ `renderer.outputEncoding` / `sRGBEncoding` — use `renderer.outputColorSpace = THREE.SRGBColorSpace`.
- ❌ `THREE.Clock` — use `THREE.Timer` (import `{ Timer }` from `three`).
- ❌ `MeshPhysicalMaterial.transmission > 0` on mobile-targeted scenes — transmission forces extra render passes; we fake glass with opacity + envMap reflections.
- ❌ Allocating objects inside the render loop (no `new THREE.Vector3()` per frame). Preallocate and reuse.
- ❌ `setPixelRatio(window.devicePixelRatio)` uncapped — cap at 1.75 desktop / 1.5 mobile.
- ❌ Post-processing chains (bloom passes etc.) — glow is faked with additive sprites + emissive materials. Draw calls stay < 25.

## Motion rules

- ✅ GSAP for everything scroll/motion related. Eases: `expo.out`, `power3.inOut`, `sine.inOut` only.
- ❌ No bounce, elastic, or cartoon easing anywhere. Motion is slow and expensive-feeling (durations ≥ 0.6s for reveals).
- ✅ Mouse/scroll response uses damping (lerp), never direct assignment.
- ✅ Respect `prefers-reduced-motion`: disable Lenis smoothing + camera drift; keep static scene.

## Design rules

- Palette: near-black charcoal base `#0A0B0D`, warm off-white ink `#ECEAE4`, ONE warm accent (amber) for CTAs/key numbers, cool slate only inside the 3D rim light and "cold" funnel stage. No rainbow, no saturated AI-default gradients.
- Fonts: Space Grotesk (display/body) + IBM Plex Mono (labels/data). Never Inter/Roboto/system-ui as identity fonts.
- Copy tone: precise, confident, anti-hype, specific. Banned words: synergy, elevate, journey, next-generation, unleash, supercharge, game-changer. No fabricated metrics or client names — sample work is labeled SAMPLE.
- Every section must keep the "Request a free growth audit" path visible (nav CTA + final section form).

## Performance budget

- 60 fps on mid-range devices: particle count ≤ 1200 desktop / ≤ 600 mobile, funnel layers ≤ 7 meshes + rims.
- Dispose geometries/materials/textures on `pagehide`; pause render loop on `visibilitychange` hidden.
- Resize handler debounced via rAF; update camera aspect + renderer size only.

## File map

```
index.html            page structure (semantic, all sections)
src/styles.css        design system + section styles
src/main.js           entry: Lenis + GSAP wiring, scene init, UI modules
src/three/scene.js    renderer/camera/lights/env/fog + scroll state machine
src/three/funnel.js   funnel layers, rims, particles, glow sprite
src/ui/reveal.js      line-mask reveals, counters, magnetic CTA
src/ui/interactions.js funnel-stage ↔ 3D link, report viz, FAQ, gallery
```

## Content governance

- All copy comes from the boss's brief (2026-12-14) — see CONTENT-NOTES.md for items still needing his input (pricing numbers, real client work, team names). Never invent metrics, testimonials, or client logos.