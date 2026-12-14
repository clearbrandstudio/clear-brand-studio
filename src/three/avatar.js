/* Jo-Ed avatar — lazy interactive 3D section module.
   Rules pinned in CLAUDE.md: THREE.Timer (never Clock), pixel ratio capped,
   damped pointer motion (no snapping), no per-frame allocations, dispose on
   pagehide + HMR, pause rAF when hidden/offscreen, prefers-reduced-motion →
   static single frame. GLB rigged with pivot empties; all 8 idle clips play
   together on one mixer. */

import * as THREE from 'three';
import gsap from 'gsap';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import avatarUrl from '../assets/joed-avatar.glb?url'; // ?url: emit as static asset, never parsed as code

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
/* frame-rate independent damping — same idea as the main scene's lerp targets */
const damp = (cur, target, lambda, dt) => cur + (target - cur) * (1 - Math.exp(-lambda * dt));

export function createAvatarScene(container) {
  const isMobile = window.matchMedia('(max-width: 768px)').matches;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const disposables = []; // geometries, materials, textures, render targets

  /* ── renderer (transparent — section background shows through) ── */
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, isMobile ? 1.5 : 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace; // r187 API — never outputEncoding
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.domElement.classList.add('joed-canvas');
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 40);
  camera.position.set(0, 1.12, 4.5);
  camera.lookAt(0, 0.92, 0);

  /* lighting matched to the main scene: warm amber key + cool slate rim */
  const hemi = new THREE.HemisphereLight(0x3a4252, 0x0a0b0d, 0.55);
  const key = new THREE.DirectionalLight(0xf2c98a, 1.7);
  key.position.set(-4, 5, 3);
  const rim = new THREE.DirectionalLight(0x7fa0d0, 1.15);
  rim.position.set(4, -1.5, -4);
  scene.add(hemi, key, rim);

  /* soft studio reflections — same cheap PMREM as scene.js, disposed on teardown */
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.35;
  disposables.push(envRT);

  /* ── state ─────────────────────────────────────── */
  const timer = new THREE.Timer(); // r187: Timer, never Clock
  let mixer = null;
  let rig = null;        // wrapper group — click reaction + body yaw
  let lookNode = null;   // inserted under head_pivot — cursor pitch/yaw (mixer-safe)
  let root = null;       // gltf.scene
  let running = false;
  let inView = false;
  let rafId = 0;
  let disposed = false;

  /* pointer targets (normalized -1..1 relative to container center) */
  const ptr = { x: 0, y: 0 };
  const look = { yaw: 0, pitch: 0 };   // damped live values
  const bodyYaw = { v: 0 };

  /* pre-allocated — no per-frame garbage */
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();

  function resize() {
    const w = container.clientWidth || 1;
    const h = container.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  /* ── load model ────────────────────────────────── */
  new GLTFLoader().load(avatarUrl, (gltf) => {
    if (disposed) { // loaded after teardown
      gltf.scene.traverse(disposeObject);
      return;
    }
    root = gltf.scene;

    /* wrapper for reaction tweens + subtle body yaw */
    rig = new THREE.Object3D();
    rig.add(root);
    scene.add(rig);

    /* insert a look node under head_pivot so cursor tracking never fights
       the mixer (mixer writes head_pivot.quaternion; we write lookNode) */
    const headPivot = root.getObjectByName('head_pivot');
    if (headPivot) {
      lookNode = new THREE.Object3D();
      while (headPivot.children.length) lookNode.add(headPivot.children[0]);
      headPivot.add(lookNode);
    }

    /* play every idle clip together — each targets a different pivot/node */
    mixer = new THREE.AnimationMixer(root);
    for (const clip of gltf.animations) {
      mixer.clipAction(clip).play();
    }

    if (reducedMotion) {
      mixer.update(0); // pose at frame 0, then one static render — no loop
      resize();
      renderer.render(scene, camera);
      return;
    }

    bindEvents();
    resize();
    setRunning(true);
  }, undefined, (err) => {
    console.warn('[cbs] Jo-Ed GLB failed to load:', err);
    container.classList.add('is-failed');
  });

  /* ── interaction ───────────────────────────────── */
  function onPointerMove(e) {
    const r = container.getBoundingClientRect();
    ptr.x = clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1, 1);
    ptr.y = clamp(((e.clientY - r.top) / r.height) * 2 - 1, -1, 1);
  }

  function onClick(e) {
    if (!root || !rig) return;
    const r = container.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    if (raycaster.intersectObject(root, true).length === 0) return;
    /* reaction: nod + lean-in + scale pulse on the wrapper — no clip conflicts.
       power2.inOut in, expo.out settle (no bounce/elastic on entry). */
    const tl = gsap.timeline({ overwrite: 'auto' });
    tl.to(rig.rotation, { x: 0.14, duration: 0.18, ease: 'power2.in' })
      .to(rig.scale, { x: 1.035, y: 1.035, z: 1.035, duration: 0.18, ease: 'power2.out' }, 0)
      .to(rig.rotation, { x: 0, duration: 0.7, ease: 'expo.out' })
      .to(rig.scale, { x: 1, y: 1, z: 1, duration: 0.7, ease: 'expo.out' }, '<');
  }

  function onVisibility() { setRunning(!document.hidden && inView); }

  const io = new IntersectionObserver((entries) => {
    inView = entries.some(en => en.isIntersecting);
    setRunning(inView && !document.hidden && !reducedMotion);
  }, { threshold: 0.05 });

  function bindEvents() {
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    renderer.domElement.addEventListener('click', onClick);
    document.addEventListener('visibilitychange', onVisibility);
    io.observe(container);
    window.addEventListener('resize', resize, { passive: true });
  }

  function setRunning(next) {
    if (disposed || reducedMotion) return;
    if (next === running) return;
    running = next;
    if (running && !rafId) {
      timer.reset?.(); // avoid a huge first delta after pause
      rafId = requestAnimationFrame(tick);
    } else if (!running && rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function tick(ts) {
    rafId = running ? requestAnimationFrame(tick) : 0;
    timer.update(ts);
    const dt = Math.min(timer.getDelta(), 0.1); // clamp after tab-switch stalls

    if (mixer) mixer.update(dt);

    /* damped cursor tracking — head leads, body follows a touch */
    look.yaw = damp(look.yaw, ptr.x * 0.5, 6, dt);
    look.pitch = damp(look.pitch, ptr.y * 0.28, 6, dt);
    bodyYaw.v = damp(bodyYaw.v, ptr.x * 0.14, 5, dt);
    if (lookNode) {
      lookNode.rotation.y = look.yaw;
      lookNode.rotation.x = look.pitch;
    }
    if (rig && !gsap.isTweening(rig.rotation)) rig.rotation.y = bodyYaw.v;

    renderer.render(scene, camera);
  }

  /* ── teardown ──────────────────────────────────── */
  function disposeObject(o) {
    if (o.geometry) { o.geometry.dispose(); disposables.push(o.geometry); }
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of mats) {
      for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap']) {
        if (m[k]) disposables.push(m[k]);
      }
      disposables.push(m);
    }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    running = false;
    if (rafId) cancelAnimationFrame(rafId);
    io.disconnect();
    window.removeEventListener('pointermove', onPointerMove);
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('resize', resize);
    renderer.domElement.removeEventListener('click', onClick);
    if (mixer) mixer.stopAllAction();
    if (root) root.traverse(disposeObject);
    for (const d of disposables) d.dispose?.();
    pmrem.dispose();
    renderer.dispose();
    renderer.domElement.remove();
  }

  window.addEventListener('pagehide', dispose, { once: true });
  if (import.meta.hot) import.meta.hot.dispose(dispose);

  return { dispose };
}