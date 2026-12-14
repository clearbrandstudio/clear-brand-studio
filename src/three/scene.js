/* Scene manager — renderer, lighting, scroll-driven state machine, camera choreography.
   Rules pinned in CLAUDE.md: THREE.Timer (never Clock), Timer.update() each frame,
   pixel ratio capped, dispose on teardown, no outputEncoding (use outputColorSpace). */

import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createFunnel } from './funnel.js';

/* Per-section camera + funnel choreography. Values are targets; the loop damps toward them. */
const STATES = {
  hero:    { sep: 0.18, rot: 0.055, dim: 0.00, camZ: 7.4, camY: 0.35, gx: 2.35, glow: 0.50 },
  problem: { sep: 0.92, rot: 0.020, dim: 0.62, camZ: 8.4, camY: 0.10, gx: 1.55, glow: 0.22 },
  system:  { sep: 0.38, rot: 0.075, dim: 0.14, camZ: 7.6, camY: 0.30, gx: 1.55, glow: 0.45 },
  funnel:  { sep: 0.72, rot: 0.045, dim: 0.04, camZ: 6.3, camY: 0.20, gx: 1.25, glow: 0.60 },
  calm:    { sep: 0.22, rot: 0.035, dim: 0.82, camZ: 9.6, camY: 0.40, gx: 0.00, glow: 0.28 },
  final:   { sep: 0.12, rot: 0.060, dim: 0.00, camZ: 6.9, camY: 0.25, gx: 0.00, glow: 0.72 },
};

export function createScene(canvas) {
  const isMobile = window.matchMedia('(max-width: 768px)').matches;
  const mqMobile = window.matchMedia('(max-width: 768px)'); // live — layout re-evaluates on resize
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const lowPower = (navigator.hardwareConcurrency || 4) <= 4;

  /* ── renderer ─────────────────────────────────── */
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: !isMobile && !lowPower, // MSAA off on weak devices; grain hides aliasing
    powerPreference: 'high-performance',
    alpha: false,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, isMobile ? 1.5 : 1.75));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace; // r187 API — never outputEncoding
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  /* ── scene / camera ───────────────────────────── */
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0a0b0d);
  scene.fog = new THREE.FogExp2(0x0a0b0d, 0.052);

  const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 60);
  camera.position.set(0, 0.35, isMobile ? 9.2 : 7.4);

  // soft studio reflections for the glass/metal materials — cheap PMREM, no HDR download
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.35;

  /* ── lighting: warm key + cool rim, restrained ── */
  const hemi = new THREE.HemisphereLight(0x3a4252, 0x0a0b0d, 0.5);
  const key = new THREE.DirectionalLight(0xf2c98a, 1.7);   // warm amber key
  key.position.set(-4, 5, 3);
  const rim = new THREE.DirectionalLight(0x7fa0d0, 1.15);  // cool slate rim from behind
  rim.position.set(4, -1.5, -4);
  scene.add(hemi, key, rim);

  /* ── funnel ───────────────────────────────────── */
  const particleCount = isMobile || lowPower ? 600 : 1200;
  const funnel = createFunnel({ particleCount });
  if (isMobile) funnel.group.scale.setScalar(0.82);
  scene.add(funnel.group);

  /* ── state machine ────────────────────────────── */
  let currentName = 'hero';
  const cur = { ...STATES.hero, gx: mqMobile.matches ? 0 : STATES.hero.gx }; // live values (damped)
  let target = { ...cur };

  function applyState(name) {
    if (!STATES[name] || name === currentName) return;
    currentName = name;
    const s = STATES[name];
    target = {
      sep: s.sep, rot: s.rot, dim: s.dim, glow: s.glow,
      camZ: mqMobile.matches ? s.camZ + 1.7 : s.camZ,
      camY: s.camY,
      gx: mqMobile.matches ? 0 : s.gx,
    };
    funnel.setTargets({ separation: s.sep, dim: s.dim, glow: s.glow });
  }

  /* ── mouse parallax (damped; disabled for touch/reduced motion) ── */
  const mouse = { x: 0, y: 0 };       // target
  const mouseCur = { x: 0, y: 0 };    // damped
  if (!isMobile && !reducedMotion) {
    window.addEventListener('pointermove', (e) => {
      mouse.x = (e.clientX / window.innerWidth - 0.5) * 2;
      mouse.y = (e.clientY / window.innerHeight - 0.5) * 2;
    }, { passive: true });
  }

  /* ── resize ───────────────────────────────────── */
  let resizeRaf = 0;
  function onResize() {
    cancelAnimationFrame(resizeRaf);
    resizeRaf = requestAnimationFrame(() => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
      // re-apply current state's layout values (breakpoint may have changed)
      const s = STATES[currentName];
      if (s) {
        target.camZ = mqMobile.matches ? s.camZ + 1.7 : s.camZ;
        target.gx = mqMobile.matches ? 0 : s.gx;
      }
    });
  }
  window.addEventListener('resize', onResize);

  /* ── render loop — THREE.Timer per project rules ── */
  const timer = new THREE.Timer();
  let running = true;

  function frame() {
    if (!running) return;
    timer.update();
    const dt = Math.min(timer.getDelta(), 0.1); // clamp after tab-switch stalls
    const elapsed = timer.getElapsed();

    // damp camera/state toward targets (frame-rate independent)
    const k = reducedMotion ? 1 : 1 - Math.exp(-dt * 2.2);
    cur.camZ += (target.camZ - cur.camZ) * k;
    cur.camY += (target.camY - cur.camY) * k;
    cur.gx += (target.gx - cur.gx) * k;

    mouseCur.x += (mouse.x - mouseCur.x) * (1 - Math.exp(-dt * 3));
    mouseCur.y += (mouse.y - mouseCur.y) * (1 - Math.exp(-dt * 3));

    camera.position.set(
      cur.gx * 0.55 + mouseCur.x * 0.4,
      cur.camY - mouseCur.y * 0.28,
      cur.camZ
    );
    camera.lookAt(cur.gx * 0.75, 0, 0);

    funnel.group.position.x = cur.gx;
    funnel.group.rotation.y += target.rot * dt * (reducedMotion ? 0.3 : 1);

    // light dimming follows section state (problem section goes cold/dark)
    const dimK = 1 - cur.dim * 0.55;
    key.intensity = 1.7 * dimK;
    rim.intensity = 1.15 * dimK;
    hemi.intensity = 0.5 * (0.6 + dimK * 0.4);

    funnel.update(elapsed, dt);
    renderer.render(scene, camera);
  }

  renderer.setAnimationLoop(frame);

  // pause when tab hidden — no wasted GPU cycles
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { running = false; timer.disconnect?.(); }
    else if (!running) { running = true; timer.reset?.(); frame(); }
  });

  /* ── intro: camera settles in, funnel assembles ── */
  function playIntro() {
    if (reducedMotion) return;
    camera.position.z += 3.4;
    cur.camZ = target.camZ + 3.4;
    funnel.setTargets({ separation: 1.5 });
    setTimeout(() => applyStateForce('hero'), 60);
  }
  // force re-apply even if name matches (intro override)
  function applyStateForce(name) {
    currentName = '';
    applyState(name);
  }

  /* ── teardown ─────────────────────────────────── */
  function dispose() {
    running = false;
    renderer.setAnimationLoop(null);
    window.removeEventListener('resize', onResize);
    funnel.dispose();
    envRT.dispose();
    pmrem.dispose();
    renderer.dispose();
  }

  return { applyState, playIntro, pulse: () => funnel.pulse(), highlightStage: (i) => funnel.highlightStage(i), dispose };
}