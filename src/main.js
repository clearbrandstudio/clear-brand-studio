/* Entry point — Lenis smooth scroll, GSAP ScrollTrigger choreography,
   scene state wiring, micro-interactions. No framework, no jQuery-era patterns. */

import './styles.css';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { createScene } from './three/scene.js';

gsap.registerPlugin(ScrollTrigger);

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const isTouch = window.matchMedia('(hover: none)').matches;

/* ── 3D scene (graceful degradation if WebGL fails) ── */
let scene3d = null;
try {
  scene3d = createScene(document.getElementById('scene'));
} catch (err) {
  console.warn('[cbs] WebGL unavailable, running flat:', err);
  document.body.classList.add('no-webgl');
  document.getElementById('scene')?.remove();
}

/* ── Lenis smooth scroll, synced to GSAP's ticker ── */
let lenis = null;
if (!reducedMotion) {
  lenis = new Lenis({ lerp: 0.09, wheelMultiplier: 0.95 });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((time) => lenis.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);
}

/* anchor navigation through Lenis */
document.querySelectorAll('[data-scroll-to]').forEach((link) => {
  link.addEventListener('click', (e) => {
    const id = link.getAttribute('href');
    if (!id?.startsWith('#')) return;
    e.preventDefault();
    const el = document.querySelector(id);
    if (!el) return;
    if (lenis) lenis.scrollTo(el, { offset: -70, duration: 1.4 });
    else el.scrollIntoView({ behavior: 'smooth' });
  });
});

/* ── nav background on scroll ── */
const nav = document.getElementById('nav');
ScrollTrigger.create({
  start: 80,
  onUpdate: (self) => nav.classList.toggle('is-scrolled', self.scroll().y > 80),
});

/* ── section → scene state machine ── */
if (scene3d) {
  document.querySelectorAll('[data-scene]').forEach((section) => {
    ScrollTrigger.create({
      trigger: section,
      start: 'top 55%',
      end: 'bottom 45%',
      onToggle: (self) => { if (self.isActive) scene3d.applyState(section.dataset.scene); },
    });
  });
}

/* ── signature reveals: line masks + fades ── */
document.querySelectorAll('.line-mask-group, .hero__title').forEach((group) => {
  const inners = group.querySelectorAll('.line-mask__inner');
  gsap.to(inners, {
    y: 0,
    duration: reducedMotion ? 0 : 1.3,
    ease: 'expo.out', // deliberate, never bouncy
    stagger: reducedMotion ? 0 : 0.09,
    scrollTrigger: { trigger: group, start: 'top 78%', once: true },
  });
});

ScrollTrigger.batch('.reveal-fade', {
  start: 'top 85%',
  once: true,
  onEnter: (els) => gsap.to(els, {
    opacity: 1, y: 0, duration: reducedMotion ? 0 : 1.1, ease: 'expo.out', stagger: 0.08,
  }),
});

/* ── funnel stage cards ↔ 3D highlight ── */
const stageCards = document.querySelectorAll('.stage');
function setStage(idx) {
  scene3d?.highlightStage(idx);
  if (idx >= 0) scene3d?.pulse();
  stageCards.forEach((c, i) => {
    const on = i === idx;
    c.classList.toggle('is-active', on);
    c.setAttribute('aria-pressed', String(on));
  });
}
stageCards.forEach((card, i) => {
  card.addEventListener('pointerenter', () => setStage(i));
  card.addEventListener('focus', () => setStage(i));
  card.addEventListener('click', () => setStage(i)); // touch: tap to inspect
});
document.getElementById('funnel')?.addEventListener('pointerleave', () => setStage(-1));

/* ── magnetic CTAs + pulse on click ── */
if (!isTouch && !reducedMotion) {
  document.querySelectorAll('[data-magnetic]').forEach((btn) => {
    const strength = 14;
    btn.addEventListener('pointermove', (e) => {
      const r = btn.getBoundingClientRect();
      const dx = ((e.clientX - r.left) / r.width - 0.5) * 2;
      const dy = ((e.clientY - r.top) / r.height - 0.5) * 2;
      gsap.to(btn, { x: dx * strength, y: dy * strength * 0.6, duration: 0.6, ease: 'expo.out' });
    });
    btn.addEventListener('pointerleave', () => {
      gsap.to(btn, { x: 0, y: 0, duration: 0.9, ease: 'elastic.out(1, 0.6)' }); // settle only — no bounce on entry
    });
    btn.addEventListener('click', () => scene3d?.pulse());
  });
}

/* ── Monday report counters (count up once, in view) ── */
document.querySelectorAll('.metric[data-value]').forEach((el) => {
  const valEl = el.querySelector('.metric__val');
  const target = parseFloat(el.dataset.value);
  const prefix = el.dataset.prefix || '';
  const decimals = parseInt(el.dataset.decimals || '0', 10);
  const obj = { v: 0 };
  ScrollTrigger.create({
    trigger: el, start: 'top 85%', once: true,
    onEnter: () => gsap.to(obj, {
      v: target, duration: reducedMotion ? 0 : 1.8, ease: 'expo.out',
      onUpdate: () => { valEl.textContent = prefix + obj.v.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }); },
    }),
  });
});

/* ── audit form (no backend yet — honest success state) ── */
const form = document.getElementById('auditForm');
form?.addEventListener('submit', (e) => {
  e.preventDefault();
  if (!form.reportValidity()) return;
  const btn = form.querySelector('button[type="submit"]');
  btn.textContent = 'Request received ✓';
  btn.disabled = true;
  gsap.fromTo(btn, { scale: 0.97 }, { scale: 1, duration: 0.6, ease: 'expo.out' });
  scene3d?.pulse();
  // TODO(wire-up): POST to form endpoint / email API before launch — see CLAUDE.md
});

/* ── intro choreography ── */
window.addEventListener('load', () => {
  ScrollTrigger.refresh();
  if (scene3d) scene3d.playIntro();
  // hero title reveals immediately on load rather than waiting for scroll trigger
  gsap.to('.hero__title .line-mask__inner', { y: 0, duration: reducedMotion ? 0 : 1.4, ease: 'expo.out', stagger: 0.12, delay: 0.3 });
  gsap.fromTo('.nav', { opacity: 0, y: -14 }, { opacity: 1, y: 0, duration: 1, ease: 'expo.out', delay: 0.5 });
});

/* ── Jo-Ed avatar (lazy 3D — module loads on first scroll into view) ── */
let joedAvatar = null;
const joedStage = document.getElementById('joed-stage');
if (joedStage) {
  const joedIO = new IntersectionObserver((entries) => {
    if (!entries.some((en) => en.isIntersecting)) return;
    joedIO.disconnect();
    import('./three/avatar.js')
      .then(({ createAvatarScene }) => { joedAvatar = createAvatarScene(joedStage); })
      .catch((err) => { console.warn('[cbs] Jo-Ed 3D failed:', err); joedStage.classList.add('is-failed'); });
  }, { rootMargin: '240px' });
  joedIO.observe(joedStage);
}

/* ── teardown hygiene (SPA-friendliness / dev HMR) ── */
if (import.meta.hot) {
  import.meta.hot.dispose(() => { scene3d?.dispose(); lenis?.destroy(); joedAvatar?.dispose(); });
}